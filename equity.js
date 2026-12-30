import { estimate, rangeWeight } from './range-model.js?v=0.68.0';
import { handShape } from './opening-ranges.js?v=0.68.0';
import { sevenScore } from './seven-score.js?v=0.62.0';

const deck = Array.from({length:52}, (_, index) => index);

export function showdownEquity(cards, board, opponents, samples = 1024, ranges = []) {
  if (board.length) {
    const active = Array.from({length:opponents}, (_,i)=>ranges[i] ?? {preflop:'wide'});
    return estimate({cards, board, ranges:active, pot:1, legal:{call:0, check:true}}, samples).equity;
  }
  // Equivalent preflop hands must give the same estimate regardless of card order or suit.
  const { high, low, suited } = handShape(cards);
  cards = [high - 2, low - 2 + (suited ? 0 : 13)];
  const known = new Set([...cards, ...board]);
  const available = deck.filter(card => !known.has(card));
  let seed = [...cards, ...board].reduce((hash, card) => Math.imul(hash ^ card, 16777619), 2166136261);
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const combos = ranges.map(range => {
    if (!range || (range.preflop === 'wide' && range.current === 'wide')) return null;
    return available.flatMap((first, index) => available.slice(index + 1).map(second => ({
      first, second, weight: rangeWeight([first, second], range)
    })));
  });
  let share = 0;
  for (let iteration = 0; iteration < samples; iteration++) {
    const pool = available.slice();
    const draw = () => pool.splice(Math.floor(random() * pool.length), 1)[0];
    const hands = Array.from({ length: opponents }, (_, index) => {
      const candidates = combos[index];
      if (!candidates) return [draw(), draw()];
      // Rejection sampling keeps each available combination proportional to its weight.
      for (;;) {
        const { first, second, weight } = candidates[Math.floor(random() * candidates.length)];
        if (random() >= weight || !pool.includes(first) || !pool.includes(second)) continue;
        pool.splice(pool.indexOf(first), 1);
        pool.splice(pool.indexOf(second), 1);
        return [first, second];
      }
    });
    const table = board.slice();
    while (table.length < 5) table.push(draw());
    const hero = sevenScore(cards, table);
    let tied = 1;
    for (const hand of hands) {
      const result = hero - sevenScore(hand, table);
      if (result < 0) { tied = 0; break; }
      if (result === 0) tied++;
    }
    if (tied) share += 1 / tied;
  }
  return share / samples;
}
