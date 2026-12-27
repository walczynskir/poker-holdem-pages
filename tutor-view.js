import { actions, canRaise, preflopContext, preflopPosition } from './engine.js?v=0.40.0';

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
  const firstIn = history.find(action => action.type !== 'fold');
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
      name: name(seat), reads: player.reads, wager: player.bet,
      aggressor: preflop.aggressor?.seat === seat,
      actsBeforeHero: position(seat) < position(0),
      ...(lastRaise && lastRaise === firstIn && lastRaise.fullRaise ? {
        behindAtOpen: game.players.length - 1 - preflopPosition(game, seat)
      } : {}),
      early: preflopPosition(game, seat) < game.players.length - 4,
      profile: player.profile ?? null
    };
  });
  return {
    cards: hero.cards.slice(), board: game.board.slice(), opponents: rivals.length, playersBehind, bothBlindsBehind,
    bigBlind: game.bigBlind, legal, pot: eligiblePot, target: game.target, ranges, unopened, inPosition, pendingRaise,
    preflopStage: preflop.stage, fullRaises: preflop.fullRaises,
    fullRaiseMin: game.target + game.minRaise,
    heroRaised: !!hero.raisedPreflop, heroBet: hero.bet, dealer: game.dealer === 0,
    cutoff: game.dealer === 1 && game.players.length >= 4,
    effectiveStack: Math.min(hero.stack, Math.max(...rivals.map(player => player.stack))),
    canBetLater: legal.call < hero.stack && rivals.some(player => player.stack > 0)
  };
}
