import { actions, canAct, canRaise, inHand, preflopContext, preflopPosition } from './betting-state.js?v=0.57.0';
import { bestHand, compare } from './hand-rank.js?v=0.65.0';
export { bestHand, compare, actions, canRaise, preflopContext, preflopPosition };
import { decisionView, deepHeadsUp } from './tutor-view.js?v=0.76.0';
import { beginResults, finishResults, recordMove } from './results.js?v=0.81.0';
import { decisionSample } from './playing-style.js?v=0.81.0';
import { recordHand } from './preflop-reads.js?v=0.60.0';
import { recordDecision, recordShoves } from './tendencies.js?v=0.73.0';

export const ranks = '23456789TJQKA';
export const suits = ['♣', '♦', '♥', '♠'];
const streets = ['preflop', 'flop', 'turn', 'river'];
import { stakes } from './limits.js?v=0.81.0';
export { stakes };
export const bigBlind = 20; // Default for first play and saves from before the stake selector.
export const tableBlind = game => stakes.includes(game?.bigBlind) ? game.bigBlind : bigBlind;
export const buyIn = 2000;

const next = (game, seat, predicate = () => true) => {
  for (let offset = 1; offset <= game.players.length; offset++) {
    const index = (seat + offset) % game.players.length;
    if (predicate(game.players[index])) return index;
  }
  return null;
};

export const pot = game => game.players.reduce((sum, player) => sum + player.total, 0);

function post(player, amount) {
  const paid = Math.min(amount, player.stack);
  player.stack -= paid;
  player.bet += paid;
  player.total += paid;
}

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// Keep private styles separate from the public profiles used by the tutor.
// Seat zero is human. Older tables have no styles until their first restore.
export function tableStyles(count, saved, random = Math.random) {
  const styles = ['aggressive', 'neutral', 'defensive'];
  if (Array.isArray(saved) && saved.length === count && saved.every(s => styles.includes(s))) {
    return saved.slice();
  }
  // Reserve a risk-taker before shuffling, even with just one or two bots.
  if (!count) return [];
  const lineup = ['aggressive'];
  if (count === 2) lineup.push(random() < .5 ? 'neutral' : 'defensive');
  if (count >= 3) lineup.push('neutral', 'defensive');
  while (lineup.length < count) lineup.push(styles[Math.floor(random() * styles.length)]);
  return shuffle(lineup, random);
}

export function handStarted(game) {
  return game.street !== 'done' && (game.street !== 'preflop' || (game.preflopActions?.length ?? 0) > 0 ||
    game.players.some(player => player.action || player.actedAt != null));
}

export function chipsForNewTable(game) {
  if (!game) return buyIn;
  const hero = game.players[0];
  // Only an untouched deal can be cancelled with its blinds. Settlement already paid the winners.
  const refundBlind = game.street === 'preflop' && !handStarted(game);
  const chips = hero.stack + (refundBlind ? hero.total : 0);
  return Number.isSafeInteger(chips) && chips > 0 ? chips : buyIn;
}

export function newTable(seats, previous, random = Math.random, blind = tableBlind(previous)) {
  if (!stakes.includes(blind)) throw new RangeError('Unsupported table stakes');
  return createHand(seats, null, random, previous ? chipsForNewTable(previous) : Math.max(buyIn,20*blind), blind);
}

export function deal(seats, previous, random = Math.random) {
  if (previous?.players.length !== seats) return newTable(seats, previous, random);
  return createHand(seats, previous, random, previous.players[0].stack || Math.max(buyIn,20*tableBlind(previous)), tableBlind(previous));
}

function createHand(seats, previous, random, heroChips, blind) {
  if (!Number.isInteger(seats) || seats < 2 || seats > 9) throw new RangeError('Expected 2–9 seats');
  const game = {
    dealer: previous ? (previous.dealer + 1) % seats : 0,
    hand: previous ? previous.hand + 1 : 1, players: [],
    deck: Array.from({ length: 52 }, (_, index) => index), board: [], preflopActions: [],
    street: 'preflop', turn: null, bigBlind: blind, minRaise: blind, target: blind, payouts: [], showdown: false
  };
  shuffle(game.deck, random);
  game.botStyles = tableStyles(seats - 1, previous?.botStyles, random);
  game.players = Array.from({ length: seats }, (_, seat) => ({
    stack: seat === 0 ? heroChips : previous?.players[seat].stack || 100 * blind,
    cards: [], bet: 0, total: 0, folded: false, actedAt: null, action: null,
    ...(previous?.players[seat].reads ? { reads: { ...previous.players[seat].reads } } : {}),
    profile: previous?.players[seat].profile ? { ...previous.players[seat].profile } : null
  }));
  for (let round = 0; round < 2; round++) {
    for (let offset = 1; offset <= seats; offset++) {
      game.players[(game.dealer + offset) % seats].cards.push(game.deck.pop());
    }
  }
  const small = seats === 2 ? game.dealer : next(game, game.dealer);
  const big = next(game, small);
  game.small = small;
  game.big = big;
  post(game.players[small], blind / 2);
  post(game.players[big], blind);
  // A newcomer posts a live blind, not a call. Keep actedAt null so
  // they still have their full turn and credit the blind against raises.
  for (const seat of previous?.entrySeats ?? []) {
    const player = game.players[seat];
    if (player.bet || seat===game.dealer) throw new RangeError('Invalid entry blind');
    post(player, blind);
    player.entryBlind = player.bet;
  }
  continueFrom(game, big);
  return game;
}

// Capture only the public data needed for an ordinary first raise against
// a posted blind. A limper facing a raise has already acted, even at 1 BB.
function botBlindSpot(game, preflop, legal, opponents, observer) {
  const {players, turn, big, small, target, bigBlind} = game;
  if (game.street !== 'preflop' || preflop.stage !== 'open' || !legal.raise ||
      (turn !== big && turn !== small) || players[turn].actedAt !== null) return;
  const seat = preflop.aggressor?.seat ?? players.findIndex(p => p.raisedPreflop);
  if (seat < 0 || players[seat].bet !== target) return;
  const opener = players[seat];
  const history = game.preflopActions;
  const isolation = history?.slice(0, history.indexOf(preflop.aggressor)).some(a => a.type === 'call')
    ?? opponents.some(p => p.enteredPot && p.bet < target);
  // Only broad early/middle bands are used against isolation raises. Keep
  // the actual opener position for the opponent's observed frequencies.
  const position = players.length - 1 - preflopPosition(game, seat);
  const bb = players[big];
  return {
    invested:players[turn].bet, effective:Math.min(legal.max, target + opener.stack),
    position, behind:isolation ? (position > 3 ? 5 : 3) : position, isolation,
    callers:opponents.filter(p => p !== opener && p.bet === target).length,
    inPosition:turn === big && players.length > 2 && opponents.length === 1 && seat === small,
    reads:observer ? observer.memory[opener.id]?.reads : opener.reads,
    waiting:turn === small && canRaise(game, big)
      ? {profile:observer ? observer.memory[bb.id] : bb.profile} : null
  };
}

// The bot receives a snapshot without the deck or other players' cards.
export function botView(game) {
  const preflop = preflopContext(game);
  const observer = game.room?.members.find(m => m.id === game.players[game.turn].id);
  const opponents = game.players.filter((p, seat) => seat !== game.turn && !p.folded && p.stack > 0);
  const legal = actions(game);
  const committed = game.players.some(p => !p.folded && p.stack === 0);
  // Every street uses the same public snapshot. A bot can use only
  // observations from hands it played, never the tutor's private data.
  const response = decisionView(game, game.turn, String, observer, false);
  delete response.cards;
  const defence = !committed && botBlindSpot(game, preflop, legal, opponents, observer);
  return {
    ...(deepHeadsUp(game) && game.turn===game.dealer ? {headsUpButton:true} : {}),
    ...(observer?.personality ? {personality:observer.personality, preference:observer.preference,
      swing:observer.session?.swing ?? 0,
      ...(observer.skill && {skill:observer.skill,skillProgress:observer.skillProgress,temper:observer.temper,
        bankroll:observer.reserve+game.players[game.turn].stack+game.players[game.turn].total})} : {}),
    botStyle: game.botStyles?.[game.turn - 1] ?? 'neutral',
    cards: game.players[game.turn].cards.slice(), board: game.board.slice(),
    bigBlind: tableBlind(game), target: game.target, legal, pot: pot(game),
    preflopStage: preflop.stage,
    raisedLastPreflop: preflop.aggressor?.seat === game.turn,
    limpers: preflop.stage === 'limp' ? opponents.filter(p => p.enteredPot).length : 0,
    largestOpponentStack: Math.max(0, ...opponents.map(p => p.stack)),
    checkedAround: opponents.length > 0 && opponents.every(p => p.action?.type === 'check'),
    committed, response, ...(defence ? {defence} : {}),
    opponents: opponents.map(p => observer ? observer.memory[p.id] ?? null : p.profile),
    early: preflopPosition(game, game.turn) < game.players.length - 4
  };
}

export function act(game, type, amount, beforeAdvance, coach) {
  const legal = actions(game);
  if (!legal) return false;
  const seat = game.turn;
  // Classify the price before a raise changes it. Only compare responses to
  // ordinary opens, excluding overlimps, isolation raises and short all-ins.
  let context = null;
  if (legal.raise && legal.call) {
    if (game.street !== 'preflop') {
      if (game.target === game.minRaise) context = 'vsBet';
    } else if (game.target <= 5 * tableBlind(game) && preflopContext(game).stage === 'open' &&
      game.preflopActions?.find(a => a.type !== 'fold' && a.type !== 'check')?.type === 'raise') {
      context = 'vsOpen';
    }
  }
  const shortOnly = legal.max < game.target + game.minRaise;
  // Exclude forced or tiny raises. Capture the opportunity before posting.
  const shoveSpot = legal.raise && !shortOnly && (game.street==='preflop'
    ? legal.max>=15*tableBlind(game) : legal.max-game.target>=(pot(game)+legal.call)/2);
  const raisedBet = type === 'raise' && game.target > 0;
  const fullRaise = type === 'raise' && amount - game.target >= game.minRaise;
  const player = game.players[seat];
  const startTracking = game.room && !game.tracking && !handStarted(game);
  const sample = seat===0 && (game.tracking?.[0]?.decisions || startTracking)
    ? decisionSample(game,legal,type,amount,coach) : null;
  if (type === 'fold') player.folded = true;
  else if (type === 'call') post(player, legal.call);
  else if (type === 'raise' && legal.raise && Number.isInteger(amount) && amount >= legal.min && amount <= legal.max) {
    const increase = amount - game.target;
    if (increase >= game.minRaise) game.minRaise = increase;
    game.target = amount;
    post(player, amount - player.bet);
  } else return false;
  // An untouched deal restored from before statistics can be tracked in full.
  if (startTracking) beginResults(game);
  if (sample) game.tracking[0].decisions.push(sample);
  if (legal.raise || legal.check) {
    player.profile = recordDecision(player.profile, type, context);
    // Each regular saw only the decisions made while present. Never give a
    // newcomer the public history the human has collected in earlier sessions.
    if (game.room) for (const other of game.players) {
      if (!other.id || other === player) continue;
      const {memory} = game.room.members.find(m => m.id === other.id);
      memory[player.id] = recordDecision(memory[player.id], type, context);
    }
  }
  if (type === 'raise') {
    player.lastRaiseStreet = game.street;
    if (game.street === 'preflop') player.raisedPreflop = true;
  }
  if (game.street === 'preflop' && type === 'call' && !legal.check) player.enteredPot = true;
  player.actedAt = game.target;
  player.action = { type: type === 'call' && legal.check ? 'check' : type, amount: type === 'raise' ? amount : legal.call };
  if (raisedBet && game.street !== 'preflop') player.action.increase = true;
  recordMove(game,seat);
  if (game.street === 'preflop' && game.preflopActions) {
    game.preflopActions.push({ seat, ...player.action, fullRaise, ...(shoveSpot && {shoveSpot}),
      ...(!legal.raise ? { raiseBlocked:true } : {}),
      ...(shortOnly ? { shortOnly:true } : {}),
      ...(!player.stack ? { allIn:true } : {}) });
  } else if (game.street !== 'preflop') {
    // Preflop already has a log for the tutor. Preserve later rounds before
    // advancing clears the action and settlement changes the player's stack.
    if (!game.postflopActions) game.partialHistory = true;
    (game.postflopActions ??= []).push({ street: game.street, seat, ...player.action,
      pot: pot(game), allIn: !player.stack, ...(shoveSpot && {shoveSpot}) });
  }
  // The next street clears actions and settlement credits the winners immediately.
  // Capture the just-completed move for display without delaying either operation.
  beforeAdvance?.(game.players.map(player => ({ ...player })));
  continueFrom(game, seat);
  if (game.street==='done') finishResults(game);
  return true;
}

function continueFrom(game, seat) {
  for (;;) {
    const active = game.players.filter(inHand);
    if (active.length === 1) return settle(game, false);
    const able = active.filter(canAct);
    // A lone player with chips only has a decision if another player has put in more.
    const target = able.length <= 1 ? Math.max(...active.map(player => player.bet)) : game.target;
    game.target = target;
    const waiting = player => canAct(player) &&
      (player.bet < target || (able.length > 1 && player.actedAt === null));
    game.turn = next(game, seat, waiting);
    if (game.turn !== null) return;
    if (game.street === 'river') return settle(game, true);
    if (game.street === 'preflop') game.postflopActions = [];
    game.street = streets[streets.indexOf(game.street) + 1];
    game.deck.pop();
    for (let i = 0; i < (game.street === 'flop' ? 3 : 1); i++) game.board.push(game.deck.pop());
    game.target = 0;
    game.minRaise = tableBlind(game);
    for (const player of game.players) {
      player.bet = 0;
      player.actedAt = null;
      player.action = null;
    }
    seat = game.dealer;
  }
}

function settle(game, showdown) {
  game.showdown = showdown;
  recordHand(game, preflopPosition);
  recordShoves(game);
  const active = game.players.flatMap((player, seat) => inHand(player) ? [seat] : []);
  const score = game.players.map(player => showdown && inHand(player) ? bestHand([...player.cards, ...game.board]) : null);
  const levels = [...new Set(game.players.map(player => player.total))].filter(Boolean).sort((a, b) => a - b);
  let previous = 0;
  for (const level of levels) {
    const contributors = game.players.flatMap((player, seat) => player.total >= level ? [seat] : []);
    const chips = (level - previous) * contributors.length;
    previous = level;
    const eligible = contributors.filter(seat => active.includes(seat));
    const ranked = eligible.length ? eligible : contributors;
    const best = showdown && eligible.length ? ranked.reduce((a, b) => compare(score[a], score[b]) >= 0 ? a : b) : ranked[0];
    const winners = (showdown && eligible.length ? ranked.filter(seat => compare(score[seat], score[best]) === 0) : [best])
      .sort((a, b) => (a - game.dealer - 1 + game.players.length) % game.players.length -
        (b - game.dealer - 1 + game.players.length) % game.players.length);
    winners.forEach((seat, index) => {
      const amount = Math.floor(chips / winners.length) + Number(index < chips % winners.length);
      game.players[seat].stack += amount;
      game.payouts.push({ seat, amount, score: score[seat], returned: contributors.length === 1 });
    });
  }
  game.turn = null;
  game.street = 'done';
}

// Changing tables before the action starts refunds every blind. Otherwise
// the human forfeits the pot. Run out the board privately for the remaining
// players, including side pots, without teaching the tutor any hidden cards.
export function abandonedStacks(game) {
  if (game.street === 'done') return game.players.map(p=>p.stack);
  if (!handStarted(game)) return game.players.map(p=>p.stack+p.total);
  const copy = { ...game, players:game.players.map(p=>({...p})), board:game.board.slice(),
    payouts:[], preflopActions:[] };
  copy.players[0].folded = true;
  const active = copy.players.filter(inHand);
  const high = Math.max(...active.map(p=>p.total));
  // Folded chips above the last live contribution are dead money.
  const dead = copy.players.reduce((sum,p)=>sum+Math.max(0,p.total-high),0);
  for (const p of copy.players) p.total = Math.min(p.total,high);
  const deck = game.deck.slice();
  while (copy.board.length < 5) {
    deck.pop();
    for (let n=copy.board.length ? 1 : 3; n; n--) copy.board.push(deck.pop());
  }
  settle(copy,true);
  if (dead) {
    const scores = active.map(p=>bestHand([...p.cards,...copy.board]));
    const best = scores.reduce((a,b)=>compare(a,b)>=0 ? a : b);
    const winners = active.filter((p,i)=>compare(scores[i],best)===0);
    winners.forEach((p,i)=>{ p.stack += Math.floor(dead/winners.length) + Number(i<dead%winners.length); });
  }
  return copy.players.map(p=>p.stack);
}
