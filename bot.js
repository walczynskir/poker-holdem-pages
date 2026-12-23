import { bestHand } from './engine.js';

export function chooseMove({ cards, board, target, legal, pot, preflopStage, early = false }, random = Math.random) {
  const values = cards.map(card => card % 13 + 2).sort((a, b) => b - a);
  const suited = Math.floor(cards[0] / 13) === Math.floor(cards[1] / 13);
  const [high, low] = values;
  const strength = board.length
    ? [0.22, 0.52, 0.68, 0.78, 0.83, 0.88, 0.94, 0.98, 1][bestHand([...cards, ...board])[0]]
    : high === low ? .43 + high / 32 : (high + low) / 39 + (suited ? .08 : 0);
  const preflopPressure = { open: .07, reraise: .12, limp: .025 }[preflopStage] ?? 0;
  const adjustment = board.length ? 0 : preflopPressure + (early ? .035 : 0);
  const estimate = strength + (random() - .5) * .23 - adjustment;
  if (legal.raise && estimate > .68 && random() < .58) {
    return ['raise', Math.min(legal.max, Math.max(legal.min, target + Math.round(pot * .45)))];
  }
  if (legal.check || estimate > .32 + .7 * (legal.call / (pot + legal.call))) return ['call'];
  return ['fold'];
}
