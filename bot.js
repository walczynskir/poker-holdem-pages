import { responseRead } from './tendencies.js?v=0.19.0';
import { bestHand } from './engine.js?v=0.20.0';

export function chooseMove({ cards, board, target, legal, pot, preflopStage, opponents = [], committed = false, early = false }, random = Math.random) {
  const values = cards.map(card => card % 13 + 2).sort((a, b) => b - a);
  const suited = Math.floor(cards[0] / 13) === Math.floor(cards[1] / 13);
  const [high, low] = values;
  const strength = board.length
    ? [0.22, 0.52, 0.68, 0.78, 0.83, 0.88, 0.94, 0.98, 1][bestHand([...cards, ...board])[0]]
    : high === low ? .43 + high / 32 : (high + low) / 39 + (suited ? .08 : 0);
  const preflopPressure = { open: .07, reraise: .12, limp: .025 }[preflopStage] ?? 0;
  const adjustment = board.length ? 0 : preflopPressure + (early ? .035 : 0);
  const estimate = strength + (random() - .5) * .23 - adjustment;
  // A steal against one blind needs less strength than opening into a full table.
  // Never apply that discount to re-raises, short stacks or a committed opponent.
  const behind = opponents.length;
  const opening = !board.length && preflopStage === 'unopened' && behind > 0 &&
    !committed && legal.max >= 10 * target;
  let threshold = .68;
  if (opening) threshold = behind === 1 ? .46 : behind === 2 ? .51 : behind <= 4 ? .56 : .61;
  let bias = 0;
  const firstBet = board.length ? legal.check && !committed : opening;
  if (firstBet && legal.raise && legal.max > legal.min && strength < (opening ? .66 : .78)) {
    const { style } = responseRead(opponents, board.length ? 'vsBet' : 'vsOpen');
    bias = style === 'wide' ? .04 : style === 'tight' ? -.03 : 0;
    if (board.length) bias *= 2;
  }
  if (legal.raise && estimate > threshold - bias && random() < .58 + 2 * bias) {
    return ['raise', Math.min(legal.max, Math.max(legal.min, target + Math.round(pot * .45)))];
  }
  if (legal.check || estimate > .32 + .7 * (legal.call / (pot + legal.call))) return ['call'];
  return ['fold'];
}
