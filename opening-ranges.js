import { ranks } from './engine.js?v=0.57.0';

export function chartCode([first, second]) {
  const high = Math.max(first % 13, second % 13);
  const low = Math.min(first % 13, second % 13);
  const suited = Math.floor(first / 13) === Math.floor(second / 13);
  return ranks[high] + ranks[low] + (high === low ? '' : suited ? 's' : 'o');
}

export function handShape(cards) {
  const [a, b] = cards.map(card => card % 13 + 2);
  return { high: Math.max(a, b), low: Math.min(a, b),
    suited: Math.floor(cards[0] / 13) === Math.floor(cards[1] / 13) };
}

// Suited hands below two broadways without an ace rely on improving
// beyond one pair. Use the actual seat for these speculative opens.
export function speculativeSuited({ high, low, suited }) {
  return suited && high < 14 && low < 10 && high > low;
}

export function openingHand(cards, playersBehind, style = 'base') {
  if (style !== 'short') return opens(chartCode(cards), playersBehind, style);
  const { high, low, suited } = handShape(cards);
  if (playersBehind === 0) return false;
  // With very few blinds left, avoid opening speculative hands for a large
  // fraction of the stack. The chart and the tutor share this simple range.
  if (high === low) return low >= (playersBehind <= 2 ? 2 : playersBehind <= 4 ? 5 : 7);
  if (high === 14) return low >= (playersBehind <= 2 ? (suited ? 2 : 7) : playersBehind <= 4 ? 9 : 11);
  return high === 13 && low >= (playersBehind <= 2 ? 10 : 12);
}

// Teaching ranges for an unopened pot. Positions count opponents still to act,
// so a six-handed UTG uses the same range as a nine-handed LJ. See README
// for benchmarks. The edges describe possible adjustments, not solver mixes.
// Each row adds to the baseline above. Tight removes and wide adds hands
// only for that particular seat.
const seats = [
  // behind, additions to baseline, remove against resistance, add against frequent folds
  [8, 'AA KK QQ JJ TT 99 88 77 AKs AQs AJs ATs A5s A4s KQs KJs KTs QJs QTs JTs T9s AKo AQo',
      '77 ATs A5s A4s KTs QTs T9s', '66 55 A9s A8s J9s 98s AJo KQo'],
  [7, '66 A9s',
      '66 ATs A9s A4s KTs QTs', '55 A8s A7s K9s Q9s J9s 98s AJo KQo'],
  [6, '55 A8s KQo',
      '55 A9s A8s QTs KQo', '44 A7s A6s A3s A2s K9s Q9s J9s T8s 98s 87s AJo'],
  [5, 'A7s A6s A3s A2s 98s AJo',
      '55 A7s A6s A3s A2s 98s AJo', '44 33 K9s K8s Q9s J9s T8s 97s 87s 76s 65s ATo KJo'],
  [4, 'K9s K8s Q9s J9s T8s 97s 87s 76s 65s 54s ATo KJo QJo',
      'A6s A2s K9s K8s Q9s J9s T8s 97s 87s 76s 65s 54s ATo KJo QJo', '44 33 22 K7s Q8s J8s 86s 75s A9o KTo'],
  [3, '44 33 22 K7s K6s K5s Q8s J8s 86s 75s KTo QTo JTo',
      '33 22 K6s K5s Q8s J8s 86s 75s KTo QTo JTo', 'K4s Q7s J7s T7s 96s 85s 64s A9o A8o K9o Q9o'],
  [2, 'K4s K3s K2s Q7s Q6s Q5s J7s T7s T6s 96s 85s 64s 53s 43s A9o A8o A7o A6o A5o A4o K9o K8o Q9o J9o T9o 98o',
      'Q5s J7s T6s 96s 85s 53s 43s A6o A4o K8o Q9o J9o T9o 98o', 'Q4s J6s 95s 84s 74s 63s A3o A2o K7o Q8o J8o T8o'],
  [1, 'Q4s Q3s Q2s J6s 95s 84s 74s 63s A3o A2o K7o K6o Q8o J8o T8o',
      'Q3s Q2s J6s 95s 84s 74s 63s A3o A2o K7o K6o Q8o J8o T8o', 'J5s T5s 97o 87o 94s 83s 62s 32s K5o Q7o J7o T7o 96o 86o 76o']
];

const ranges = [];
let base = new Set();
for (const [behind, add, remove, extra] of seats) {
  base = new Set([...base, ...add.split(' ')]);
  const tight = new Set(base);
  for (const code of remove.split(' ')) tight.delete(code);
  const wide = new Set([...base, ...extra.split(' ')]);
  ranges[behind] = { base, tight, wide };
}

export function opens(code, behind, style) {
  return ranges[behind]?.[style].has(code) ?? false;
}
