import { actions, canRaise, preflopContext, preflopPosition } from './betting-state.js?v=0.57.0';

export function positionCode(game,seat) {
  const count = game.players.length;
  if (seat === game.dealer) return count === 2 ? 'D / SB' : 'D · Button';
  if (seat === game.small) return 'SB';
  if (seat === game.big) return 'BB';
  const index = preflopPosition(game, seat);
  const behind = count - 1 - index;
  if (behind === 3) return 'CO';
  if (!index) return 'UTG';
  return ({ 4:'HJ', 5:'LJ' })[behind] || 'UTG+' + index;
}

// Only replay a clean raise and re-raise. Limps and calls would need
// their own hypothetical decisions at the lower price.
function directThreeBet(game, name, history, heroSeat, compare) {
  const bets = history.filter(a => a.type !== 'fold');
  if (bets.length !== 2 || !bets.every(a => a.type === 'raise' && a.fullRaise)) return;
  const [first, second] = bets;
  const original = game.players[first.seat];
  const raiser = game.players[second.seat];
  if (!original.stack || !raiser.stack || original.folded || raiser.folded || second.seat === heroSeat) return;
  const info = {
    first:name(first.seat), amount:first.amount, position:positionCode(game,first.seat),
    behind:game.players.length-1-preflopPosition(game,first.seat),
    second:name(second.seat), secondPosition:positionCode(game,second.seat),
    canReopen:canRaise(game,first.seat)
  };
  if (first.seat === heroSeat || !compare) return info; // Without the 3-bet, no decision returns to us.
  // Leave the folded player's blind in the pot. Recompute legal actions,
  // position and ranges from the alternate public state, without dealing.
  const posted = second.seat===game.small ? game.bigBlind/2 : second.seat===game.big ? game.bigBlind : raiser.entryBlind ?? 0;
  const players = game.players.slice();
  players[second.seat] = {folded:true, total:posted, bet:posted};
  info.without = tutorView({...game, players, target:first.amount, minRaise:first.amount-game.bigBlind,
    preflopActions:history.map(a => a===second ? {seat:a.seat,type:'fold'} : a)},name);
  return info;
}

// Count dealt seats, not players left after folds. Include posted chips
// when checking both starting stacks, even on a later street.
export function deepHeadsUp(game) {
  return game.players.length === 2 &&
    game.players.every(p => p.stack + p.total >= 25 * (game.bigBlind ?? 20));
}

// Pass only information visible at seat zero. In particular, never pass
// player objects, private styles, folded cards or the remaining deck.
export function tutorView(game, name = seat => 'Bot ' + seat) {
  return decisionView(game, 0, name, null, true);
}

export function decisionView(game, heroSeat, name, observer, compare) {
  const hero = game.players[heroSeat];
  const headsUpButton = deepHeadsUp(game);
  const rivals = game.players.filter(player => player !== hero && !player.folded);
  const hasAction = player => !player.folded && player.stack > 0 &&
    (player.actedAt === null || player.bet < game.target);
  const playersBehind = rivals.filter(hasAction).length;
  const bothBlindsBehind = playersBehind === 2 && game.small !== heroSeat && game.big !== heroSeat &&
    hasAction(game.players[game.small]) && hasAction(game.players[game.big]);
  const position = seat => (seat - game.dealer - 1 + game.players.length) % game.players.length;
  const inPosition = game.players.every((player, seat) =>
    seat === heroSeat || player.folded || !player.stack || position(seat) < position(heroSeat));
  const legal = actions(game);
  const unopened = game.street === 'preflop' && game.target === game.bigBlind &&
    game.players.every(player => !player.enteredPot && !player.lastRaiseStreet &&
      player.action?.type !== 'call' && player.action?.type !== 'raise');
  const potCap = hero.total + hero.stack;
  const eligiblePot = game.players.reduce((sum, player) => sum + Math.min(player.total, potCap), 0);
  const preflop = preflopContext(game);
  const pendingRaise = game.players.some((player, seat) => seat !== heroSeat &&
    hasAction(player) && canRaise(game, seat));
  const history = game.preflopActions ?? [];
  const firstRaise = history.findIndex(action => action.type === 'raise');
  const limpers = firstRaise < 0 ? [] : history.slice(0, firstRaise)
    .filter(action => action.type === 'call')
    .map(({ seat, amount }) => {
      const player = game.players[seat];
      const remaining = seat !== heroSeat && hasAction(player) ? Math.min(player.stack, game.target - player.bet) : 0;
      return { name:name(seat), amount, remaining };
    });
  const post = game.postflopActions ?? [];
  const ranges = rivals.map(player => {
    const seat = game.players.indexOf(player);
    const profile = observer ? observer.memory[player.id] : player.profile;
    const lastRaise = history.findLast(action => action.seat === seat && action.type === 'raise');
    const raiseLevel = lastRaise ? history.slice(0, history.indexOf(lastRaise) + 1)
      .filter(action => action.fullRaise).length : 0;
    const aggression = player.lastRaiseStreet ?? (player.action?.type === 'raise' ? game.street : null);
    const lastBet = game.board.length ? post.findLast(a=>a.street===game.street && a.seat===seat) : lastRaise;
    const called = player.action?.type === 'call';
    return {
      ...(!game.board.length && lastRaise?.allIn && {shoved:true}),
      ...(lastBet?.type==='raise' && lastBet.shoveSpot && lastBet.allIn && player.bet===game.target && {shoveSpot:true}),
      preflop: player.raisedPreflop || aggression === 'preflop' ? 'raise' : player.enteredPot || (called && !game.board.length) ? 'call' : 'wide',
      current: game.board.length && aggression === game.street ? 'raise' : game.board.length && called ? 'call' : 'wide',
      raiseLevel, order:position(seat), actedAt:player.actedAt, stack: player.stack, contributed:player.total,
      ...(game.board.length ? {
        checked:player.action?.type==='check',
        raised:!!player.action?.increase,
        barrels:new Set(post.filter(a=>a.seat===seat && a.street!==game.street && a.type==='raise').map(a=>a.street)).size,
        calledOpen:firstRaise>=0 && history.slice(firstRaise+1).some(a=>a.seat===seat && a.type==='call')
      } : {}),
      canReraise: game.street === 'preflop' && hasAction(player) && canRaise(game, seat),
      name: name(seat), reads: observer ? profile?.reads : player.reads, wager: player.bet,
      aggressor: preflop.aggressor?.seat === seat,
      actsBeforeHero: position(seat) < position(heroSeat),
      ...(lastRaise?.fullRaise && lastRaise === history[firstRaise] ? {
        position:positionCode(game,seat),
        ...(headsUpButton && seat===game.dealer ? {headsUpButton:true} : {}),
        behindAtOpen: game.players.length - 1 - preflopPosition(game, seat),
        ...(limpers.length ? { limpers } : {})
      } : {}),
      early: preflopPosition(game, seat) < game.players.length - 4,
      profile: profile ?? null
    };
  });
  const threeBet = game.street==='preflop' && preflop.stage==='reraise' && preflop.fullRaises===2
    ? directThreeBet(game,name,history,heroSeat,compare) : null;
  return {
    ...(threeBet ? {threeBet} : {}),
    ...(preflop.fullRaises === 2 && firstRaise >= 0 ? {
      firstOpen:history[firstRaise].amount,
      firstBehind:game.players.length - 1 - preflopPosition(game, history[firstRaise].seat)
    } : {}),
    ...(headsUpButton && heroSeat===game.dealer ? {headsUpButton:true} : {}),
    cards: hero.cards.slice(), board: game.board.slice(), opponents: rivals.length, playersBehind, bothBlindsBehind,
    bigBlind: game.bigBlind, legal, pot: eligiblePot, target: game.target, ranges, unopened, inPosition, pendingRaise,
    ...(game.board.length ? {raisedLastPreflop:preflop.aggressor?.seat===heroSeat} : {}),
    preflopStage: preflop.stage, fullRaises: preflop.fullRaises,
    fullRaiseMin: game.target + game.minRaise,
    ...(hero.entryBlind ? {entryBlind:hero.entryBlind} : {}),
    heroBlind: game.big === heroSeat ? game.bigBlind : game.small === heroSeat ? game.bigBlind / 2 : 0,
    heroRaised: !!hero.raisedPreflop, heroBet: hero.bet, heroTotal:hero.total, heroOrder:position(heroSeat),
    deadChips:game.players.filter(p=>p.folded && p.total).map(p=>p.total), dealer: game.dealer === heroSeat,
    cutoff: game.dealer === (heroSeat + 1) % game.players.length && game.players.length >= 4,
    effectiveStack: Math.min(hero.stack, Math.max(...rivals.map(player => player.stack))),
    canBetLater: legal.call < hero.stack && rivals.some(player => player.stack > 0)
  };
}
