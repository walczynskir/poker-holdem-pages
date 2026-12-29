export const inHand = player => !player.folded;
export const canAct = player => inHand(player) && player.stack > 0;

export function canRaise(game, seat) {
  const player = game.players[seat];
  return canAct(player) && player.bet + player.stack > game.target &&
    (player.actedAt === null || game.target - player.actedAt >= game.minRaise) &&
    game.players.some(other => other !== player && canAct(other));
}

export function preflopPosition(game, seat) {
  return (seat - game.big - 1 + game.players.length) % game.players.length;
}

export function preflopContext(game) {
  const history = game.preflopActions ?? [];
  const raises = history.filter(action => action.type === 'raise');
  const fullRaises = raises.filter(action => action.fullRaise).length;
  const legacyRaises = game.preflopActions ? 0 : game.players.filter(player => player.raisedPreflop).length;
  const level = Math.max(fullRaises, legacyRaises);
  const aggressor = raises.at(-1);
  const stage = aggressor && !aggressor.fullRaise ? 'short-all-in'
    : level >= 2 ? 'reraise' : level === 1 ? 'open'
    : game.players.some(player => player.enteredPot) ? 'limp' : 'unopened';
  return { stage, aggressor, fullRaises: level };
}

export function actions(game) {
  if (game.turn === null || game.street === 'done') return null;
  const player = game.players[game.turn];
  const call = Math.max(0, game.target - player.bet);
  const max = player.bet + player.stack;
  const minimum = game.target + game.minRaise;
  return {
    call: Math.min(call, player.stack), check: call === 0,
    raise: canRaise(game, game.turn),
    min: Math.min(max, minimum), max
  };
}
