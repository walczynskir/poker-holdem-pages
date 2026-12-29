import { bestHand, compare } from './engine.js?v=0.57.0';
import { openingHand, handShape } from './opening-ranges.js?v=0.57.0';
import { sevenScore } from './seven-score.js?v=0.41.0';

const deck = Array.from({length:52}, (_, index) => index);

function rangeWeight(hand, board, range) {
  const { high, low, suited } = handShape(hand);
  const premium = high === low ? high >= 9 : high === 14 && low >= (suited ? 10 : 11) || high === 13 && low === 12;
  const playable = high === low || high === 14 || (high >= 11 && low >= 9) || (suited && high - low <= 2);
  let preflop = range.preflop === 'call' && !playable ? .30 : 1;
  // A player who matched a raise has paid more than a limper. Against
  // an early open weight pairs, suited hands and high cards more heavily.
  if (!board.length && range.calledOpen) {
    const core = high === low || (suited && high === 14) || (high >= 11 && low >= 10);
    preflop = core ? 1 : playable ? (range.earlyOpen ? .32 : .62) : (range.earlyOpen ? .035 : .10);
  }
  if (range.preflop === 'raise') {
    // Use public position, never a bot's private style or a sizing tell.
    // Even a small weight on every off-chart combination adds up quickly.
    const behind = range.modelBehind ?? range.behindAtOpen ?? (range.early ? 5 : 3);
    if (!board.length && range.raiseLevel >= 3) {
      const top = high === low ? high >= 12 : high === 14 && low === 13;
      preflop = top ? 1 : premium ? .09 : .001;
    } else if (!board.length && range.raiseLevel === 2 && range.threeRead?.wide) {
      // More suited aces, broadways and medium pairs, never a known bluff.
      preflop = premium ? 1 : high === low || (suited && high === 14) ||
        (high >= 11 && low >= 10) ? .65 : playable ? .16 : .012;
    } else if (!board.length && range.raiseLevel === 2 && range.threeRead?.tight) {
      preflop = (high === low && high >= 12) || (high === 14 && low === 13) ? 1 : premium ? .15 : .002;
    } else if (!board.length && range.raiseLevel === 2) {
      // A late confrontation or a small price permits more medium pairs
      // and suited hands. Never infer the bettor's actual cards or style.
      const core = high === low ? high >= 11 : high === 14 && low === 13;
      const fringe = high === low ? high >= 9 : high === 14 && low >= (suited ? 11 : 12)
        || suited && high === 13 && low === 12;
      const width = range.largeThree ? .25 : range.lateThree ? 1 : range.smallThree ? .75 : .45;
      preflop = core ? 1 : fringe ? width : playable ? .035 * width : .001;
    } else if (range.raiseLevel >= 2) preflop = premium ? 1 : playable ? .06 : .005;
    else if (!openingHand(hand, behind, range.wider ? 'wide' : 'base')) {
      preflop = openingHand(hand, behind, 'wide') ? .25 : playable ? .035 : .003;
    }
  }
  if (range.current === 'wide' || !board.length) return preflop;
  const score = bestHand([...hand, ...board]);
  const [category, rank] = score;
  const boardHigh = Math.max(...board.map(card => card % 13 + 2));
  const strong = category >= 2 || (category === 1 && rank >= boardHigh);
  const suitedCount = Array(4).fill(0);
  for (const card of [...hand, ...board]) suitedCount[Math.floor(card / 13)]++;
  const draw = board.length < 5 && hand.some(card => suitedCount[Math.floor(card / 13)] === 4);
  const made = category >= 1 || draw;
  return preflop * (range.current === 'raise' ? strong ? 1 : made ? .58 : .23 : made ? 1 : .40);
}

export function showdownEquity(cards, board, opponents, samples = 1024, ranges = []) {
  // Equivalent preflop hands must give the same estimate regardless of
  // card order or suit. Keep actual suits once there are community cards.
  if (!board.length) {
    const { high, low, suited } = handShape(cards);
    cards = [high - 2, low - 2 + (suited ? 0 : 13)];
  }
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
      first, second, weight: rangeWeight([first, second], board, range)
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
    const hero = board.length ? bestHand([...cards, ...table]) : sevenScore(cards, table);
    let tied = 1;
    for (const hand of hands) {
      const result = board.length ? compare(hero, bestHand([...hand, ...table])) : hero - sevenScore(hand, table);
      if (result < 0) { tied = 0; break; }
      if (result === 0) tied++;
    }
    if (tied) share += 1 / tied;
  }
  return share / samples;
}
