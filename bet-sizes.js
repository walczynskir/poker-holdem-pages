import { actions, bigBlind, pot, tableBlind } from './engine.js?v=0.68.0';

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
    const opening = game.target === tableBlind(game);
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

// Give each interval the same track length, even when the stack is very deep.
// Using at least one slider step per chip keeps exact typed amounts reversible.
export function betScale(min, max, capacity, blind = bigBlind) {
  const marks = [4, 10, 20, 50, 100, 200, 500]
    .map(bb => bb * blind)
    .filter(total => total > min && total < max)
    .slice(0, capacity);
  const stops = [min, ...marks, max];
  const stride = max - min;
  const limit = (stops.length - 1) * stride;
  function position(total) {
    const end = stops.findIndex(value => value >= total);
    if (end <= 0) return total > max ? limit : 0;
    const start = stops[end - 1];
    return Math.round((end - 1 + (total - start) / (stops[end] - start)) * stride);
  }
  function chips(value) {
    if (value >= limit) return max;
    const segment = value / stride;
    const i = Math.floor(segment);
    return stops[i] + Math.round((segment - i) * (stops[i + 1] - stops[i]));
  }
  function drag(value, width, previous) {
    if (!marks.length || !width) return chips(value);
    const segment = value / stride;
    const nearest = Math.round(segment);
    if (nearest <= 0 || nearest > marks.length) return chips(value);
    // Let a finger wobble farther after capture. Keep room between adjacent
    // marks even when the slider is narrow, and never attract the endpoints.
    const spacing = width / (marks.length + 1);
    const mark = stops[nearest];
    const radius = previous === mark ? Math.min(22, spacing * .37) : Math.min(15, spacing * .27);
    return Math.abs(segment - nearest) * spacing <= radius ? mark : chips(value);
  }
  return { marks, limit, position, chips, drag };
}
