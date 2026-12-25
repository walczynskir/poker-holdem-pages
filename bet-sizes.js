import { actions, bigBlind, pot } from './engine.js';

// Every amount is a street total, just like the engine's raise action.
export function betSizes(game, suggested, format = String) {
  const legal = actions(game);
  if (!legal?.raise) return [];
  const { min, max, call } = legal;
  const sizes = new Map();
  function add(value, label) {
    const total = Math.round(value);
    if (total >= min && total <= max && !sizes.has(total)) sizes.set(total, label);
  }
  add(max, 'All-in');
  add(min, 'Min');
  if (game.street === 'preflop') {
    const opening = game.target === bigBlind;
    const limpers = opening ? game.players.filter(p => p.enteredPot && !p.folded).length : 0;
    for (const factor of [2.5, 3, 4]) {
      const multiple = factor + limpers;
      add(game.target * multiple, format(multiple) + (opening ? ' BB' : '×'));
    }
  } else {
    // When facing a bet, calculate the raise on the pot after calling.
    const afterCall = pot(game) + call;
    for (const [fraction, label] of [[1/3, '⅓'], [1/2, '½'], [3/4, '¾'], [1, 'pot']]) {
      add(game.target + fraction * afterCall, label);
    }
  }
  if (Number.isInteger(suggested)) add(suggested, 'coach');
  return [...sizes].sort(([a],[b]) => a - b).map(([total, label]) => ({
    total, label, recommended: total === suggested
  }));
}
