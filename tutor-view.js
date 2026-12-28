import { actions, canRaise, preflopContext, preflopPosition } from './engine.js?v=0.55.0';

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
function directThreeBet(game, name, history) {
  const bets = history.filter(a => a.type !== 'fold');
  if (bets.length !== 2 || !bets.every(a => a.type === 'raise' && a.fullRaise)) return;
  const [first, second] = bets;
  const original = game.players[first.seat];
  const raiser = game.players[second.seat];
  if (!original.stack || !raiser.stack || original.folded || raiser.folded || second.seat === 0) return;
  const info = {
    first:name(first.seat), amount:first.amount, position:positionCode(game,first.seat),
    behind:game.players.length-1-preflopPosition(game,first.seat),
    second:name(second.seat), secondPosition:positionCode(game,second.seat),
    canReopen:canRaise(game,first.seat)
  };
  if (first.seat === 0) return info; // Without the 3-bet, no decision returns to us.
  // Leave the folded player's blind in the pot. Recompute legal actions,
  // position and ranges from the alternate public state, without dealing.
  const posted = second.seat===game.small ? game.bigBlind/2 : second.seat===game.big ? game.bigBlind : 0;
  const players = game.players.slice();
  players[second.seat] = {folded:true, total:posted, bet:posted};
  info.without = tutorView({...game, players, target:first.amount, minRaise:first.amount-game.bigBlind,
    preflopActions:history.map(a => a===second ? {seat:a.seat,type:'fold'} : a)},name);
  return info;
}

// Pass only information visible at seat zero. In particular, never pass
// player objects, private styles, folded cards or the remaining deck.
export function tutorView(game, name = seat => 'Bot ' + seat) {
  const hero = game.players[0];
  const rivals = game.players.slice(1).filter(player => !player.folded);
  const hasAction = player => !player.folded && player.stack > 0 &&
    (player.actedAt === null || player.bet < game.target);
  const playersBehind = rivals.filter(hasAction).length;
  const bothBlindsBehind = playersBehind === 2 && game.small !== 0 && game.big !== 0 &&
    hasAction(game.players[game.small]) && hasAction(game.players[game.big]);
  const position = seat => (seat - game.dealer - 1 + game.players.length) % game.players.length;
  const inPosition = game.players.every((player, seat) =>
    seat === 0 || player.folded || !player.stack || position(seat) < position(0));
  const legal = actions(game);
  const unopened = game.street === 'preflop' && game.target === game.bigBlind &&
    game.players.every(player => !player.enteredPot && !player.lastRaiseStreet &&
      player.action?.type !== 'call' && player.action?.type !== 'raise');
  const potCap = hero.total + hero.stack;
  const eligiblePot = game.players.reduce((sum, player) => sum + Math.min(player.total, potCap), 0);
  const preflop = preflopContext(game);
  const pendingRaise = game.players.some((player, seat) => seat !== 0 &&
    hasAction(player) && canRaise(game, seat));
  const history = game.preflopActions ?? [];
  const firstRaise = history.findIndex(action => action.type === 'raise');
  const limpers = firstRaise < 0 ? [] : history.slice(0, firstRaise)
    .filter(action => action.type === 'call')
    .map(({ seat, amount }) => {
      const player = game.players[seat];
      const remaining = seat !== 0 && hasAction(player) ? Math.min(player.stack, game.target - player.bet) : 0;
      return { name:name(seat), amount, remaining };
    });
  const ranges = rivals.map(player => {
    const seat = game.players.indexOf(player);
    const lastRaise = history.findLast(action => action.seat === seat && action.type === 'raise');
    const raiseLevel = lastRaise ? history.slice(0, history.indexOf(lastRaise) + 1)
      .filter(action => action.fullRaise).length : 0;
    const aggression = player.lastRaiseStreet ?? (player.action?.type === 'raise' ? game.street : null);
    const called = player.action?.type === 'call';
    return {
      preflop: player.raisedPreflop || aggression === 'preflop' ? 'raise' : player.enteredPot || (called && !game.board.length) ? 'call' : 'wide',
      current: game.board.length && aggression === game.street ? 'raise' : game.board.length && called ? 'call' : 'wide',
      raiseLevel, stack: player.stack,
      canReraise: game.street === 'preflop' && hasAction(player) && canRaise(game, seat),
      name: name(seat), reads: player.reads, wager: player.bet,
      aggressor: preflop.aggressor?.seat === seat,
      actsBeforeHero: position(seat) < position(0),
      ...(lastRaise?.fullRaise && lastRaise === history[firstRaise] ? {
        position:positionCode(game,seat),
        behindAtOpen: game.players.length - 1 - preflopPosition(game, seat),
        ...(limpers.length ? { limpers } : {})
      } : {}),
      early: preflopPosition(game, seat) < game.players.length - 4,
      profile: player.profile ?? null
    };
  });
  const threeBet = game.street==='preflop' && preflop.stage==='reraise' && preflop.fullRaises===2
    ? directThreeBet(game,name,history) : null;
  return {
    ...(threeBet ? {threeBet} : {}),
    cards: hero.cards.slice(), board: game.board.slice(), opponents: rivals.length, playersBehind, bothBlindsBehind,
    bigBlind: game.bigBlind, legal, pot: eligiblePot, target: game.target, ranges, unopened, inPosition, pendingRaise,
    preflopStage: preflop.stage, fullRaises: preflop.fullRaises,
    fullRaiseMin: game.target + game.minRaise,
    heroBlind: game.big === 0 ? game.bigBlind : game.small === 0 ? game.bigBlind / 2 : 0,
    heroRaised: !!hero.raisedPreflop, heroBet: hero.bet, dealer: game.dealer === 0,
    cutoff: game.dealer === 1 && game.players.length >= 4,
    effectiveStack: Math.min(hero.stack, Math.max(...rivals.map(player => player.stack))),
    canBetLater: legal.call < hero.stack && rivals.some(player => player.stack > 0)
  };
}
