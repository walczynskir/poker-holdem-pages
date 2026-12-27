import { responseRead } from './tendencies.js?v=0.19.0';
import { bestHand, tableBlind } from './engine.js?v=0.29.0';

// Count only draws that use a hole card. Two distinct straight completions
// include open-ended and double-gutshot draws, with aces high or low.
function strongDraw(cards, board) {
  if (board.length >= 5) return false;
  const all = [...cards, ...board];
  const suit = card => Math.floor(card / 13);
  if (cards.some(hole => all.filter(c => suit(c) === suit(hole)).length === 4)) return true;
  const rank = card => card % 13 + 2;
  const ranks = new Set(all.map(rank));
  const shared = new Set(board.map(rank));
  const outs = new Set();
  for (let start = 1; start <= 10; start++) {
    const run = Array.from({length:5}, (_, i) => start + i === 1 ? 14 : start + i);
    const missing = run.filter(value => !ranks.has(value));
    if (missing.length === 1 && run.some(value => ranks.has(value) && !shared.has(value))) {
      outs.add(missing[0]);
    }
  }
  return outs.size >= 2;
}

// Keep chips behind for later streets. Never try to bluff someone already all-in.
function pressureBet(view, category, opponents, bias, random) {
  const { cards, board, legal, pot, target, checkedAround, raisedLastPreflop } = view;
  if (!opponents || !legal.raise || view.committed || legal.max < 2 * Math.max(pot, legal.min) ||
    view.largestOpponentStack < pot) return;
  const draw = strongDraw(cards, board);
  if (!legal.check) {
    // Occasionally raise a strong draw against a first bet of at most half the pot.
    if (!draw || opponents > 2 || legal.call !== target || legal.min !== 2 * target || 3 * target > pot) return;
    if (random() < (opponents === 1 ? .24 : .10)) return ['raise', 3 * target];
    if (4 * target <= pot || board.length === 3) return ['call'];
    return;
  }
  const pair = category === 1 && (cards[0] % 13 === cards[1] % 13 ||
    cards.some(c => board.some(b => c % 13 === b % 13)));
  if (!pair && !draw && opponents > 2) return ['call'];
  const continuation = board.length === 3 && raisedLastPreflop;
  const chance = (draw ? .63 : pair ? .46 : board.length === 5 ? .09 : .16)
    + (continuation ? .22 : 0) + (checkedAround ? .12 : 0)
    - .15 * (opponents - 1) + 2 * bias;
  if (random() >= Math.min(.9, chance)) return ['call'];
  const fraction = random() < .55 ? .4 : .65;
  return ['raise', Math.max(legal.min, Math.round(pot * fraction))];
}

export function chooseMove(view, random = Math.random) {
  const { cards, board, target, legal, pot, preflopStage, opponents = [], committed = false, early = false, botStyle = 'neutral' } = view;
  const aggressive = botStyle === 'aggressive';
  const aggression = aggressive ? 1 : botStyle === 'defensive' ? -1 : 0;
  const values = cards.map(card => card % 13 + 2).sort((a, b) => b - a);
  const suited = Math.floor(cards[0] / 13) === Math.floor(cards[1] / 13);
  const [high, low] = values;
  const category = board.length ? bestHand([...cards, ...board])[0] : null;
  const strength = board.length
    ? [0.22, 0.52, 0.68, 0.78, 0.83, 0.88, 0.94, 0.98, 1][category]
    : high === low ? .43 + high / 32 : (high + low) / 39 + (suited ? .08 : 0);
  const preflopPressure = { open: .07, reraise: .12, limp: .025 }[preflopStage] ?? 0;
  const adjustment = board.length ? 0 : preflopPressure + (early ? .035 : 0);
  const estimate = strength + (random() - .5) * .23 - adjustment;
  // A steal against one blind needs less strength than opening into a full table.
  const behind = opponents.length;
  const room = !board.length && behind > 0 && !committed && legal.max >= 10 * target;
  const opening = room && preflopStage === 'unopened';
  const isolate = aggressive && room && preflopStage === 'limp';
  const threeBet = aggressive && room && preflopStage === 'open' && target <= 4 * tableBlind(view);
  let threshold = .68;
  if (opening) threshold = behind === 1 ? .46 : behind === 2 ? .51 : behind <= 4 ? .56 : .61;
  if (isolate) threshold = .54;
  if (threeBet) threshold = .63;
  let bias = 0;
  const firstBet = board.length ? legal.check && !committed : opening;
  if (firstBet && legal.raise && legal.max > legal.min && strength < (opening ? .66 : .78)) {
    const { style } = responseRead(opponents, board.length ? 'vsBet' : 'vsOpen');
    bias = style === 'wide' ? .04 : style === 'tight' ? -.03 : 0;
    if (board.length) bias *= 2;
  }
  if (aggressive && board.length && category <= 1) {
    const move = pressureBet(view, category, behind, bias, random);
    if (move) return move;
  }
  // Prefer playable speculative hands over indiscriminately lowering the bar.
  const speculative = suited && (high === 14 || high - low <= 2);
  const widen = aggressive && (opening || isolate || threeBet);
  const bonus = widen && speculative ? .07 : 0;
  let margin = firstBet ? .085 : .025;
  if (opening) margin = aggressive ? .11 : .055;
  const raiseChance = .58 + .15 * aggression + 2 * bias + (aggressive && opening ? .10 : 0);
  if (legal.raise && estimate + bonus > threshold - bias - margin * aggression && random() < raiseChance) {
    let size = target + Math.round(pot * (.45 + .15 * aggression));
    if (opening && aggressive) size = 3 * target;
    if (isolate) size = (3 + (view.limpers || 1)) * target;
    if (threeBet) size = Math.max(3 * target, size);
    return ['raise', Math.min(legal.max, Math.max(legal.min, size))];
  }
  const discount = widen ? (speculative ? .13 : .05) : 0;
  if (legal.check || estimate + discount > .32 + .7 * (legal.call / (pot + legal.call)) - .04 * aggression) return ['call'];
  return ['fold'];
}
