import { ranks } from './engine.js?v=0.63.0';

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

export function openingHand(cards, playersBehind, style = 'base', headsUp = false) {
  if (headsUp && playersBehind === 1 && style !== 'short') {
    return !buttonFolds[style].has(chartCode(cards));
  }
  if (style !== 'short') return opens(chartCode(cards), playersBehind, style);
  const { high, low, suited } = handShape(cards);
  if (playersBehind === 0) return false;
  // With very few blinds left, avoid opening speculative hands for a large
  // fraction of the stack. The chart and the tutor share this simple range.
  if (high === low) return low >= (playersBehind <= 2 ? 2 : playersBehind <= 4 ? 5 : 7);
  if (high === 14) return low >= (playersBehind <= 2 ? (suited ? 2 : 7) : playersBehind <= 4 ? 9 : 11);
  return high === 13 && low >= (playersBehind <= 2 ? 10 : 12);
}

// On a two-player table the small blind is also the button. It acts
// last after the flop. Keep the deeper raise-or-fold chart separate from
// ordinary blind completions and the existing short-stack policy.
const worst = '32o 42o 52o 62o 72o 82o 92o 43o 53o 63o 73o 83o 84o'.split(' ');
const fringe = 'T2o J2o 93o T3o J3o 74o 94o T4o 85o'.split(' ');
const cautious = 'Q2o Q3o J4o 64o 75o 95o T5o J5o 96o 86o 32s 42s 72s 82s'.split(' ');
const buttonFolds = {
  wide:new Set(worst),
  base:new Set([...worst,...fringe]),
  tight:new Set([...worst,...fringe,...cautious])
};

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
  [5, 'A7s A6s A3s A2s K9s K8s Q9s 98s AJo ATo KJo QJo',
      '55 A7s A6s A3s A2s K9s K8s Q9s 98s AJo ATo KJo QJo',
      '44 33 K7s Q8s J9s T8s 97s 87s 76s 65s A9o KTo QTo'],
  [4, 'Q8s J9s T8s 97s 87s 76s 65s 54s KTo QTo',
      'A6s A2s K9s K8s Q9s Q8s J9s T8s 97s 87s 76s 65s 54s ATo KTo QTo QJo',
      '44 33 22 K7s K6s J8s 86s 75s A9o A8o K9o JTo'],
  [3, '44 33 22 K7s K6s K5s J8s 86s 75s A9o A8o K9o JTo',
      '33 22 K6s K5s Q8s J8s 86s 75s KTo QTo JTo A9o A8o K9o',
      'K4s Q7s Q6s J7s T7s 96s 85s 64s A7o K8o Q9o J9o'],
  [2, 'K4s K3s K2s Q7s Q6s Q5s Q4s Q3s J7s T7s T6s 96s 85s 64s 53s 43s A7o A6o A5o A4o A3o K8o Q9o J9o J8o T9o 98o',
      'Q5s Q4s Q3s J7s T7s T6s 96s 85s 53s 43s A6o A4o A3o K8o Q9o J9o J8o T9o 98o',
      'J6s J5s T5s 95s 84s 74s 63s A2o K7o Q8o T8o'],
  [1, 'Q2s J6s 95s 84s 74s 63s A2o K7o K6o Q8o T8o',
      'Q3s Q2s J6s 95s 84s 74s 63s A3o A2o K7o K6o Q8o J8o T8o',
      'J5s T5s 97o 87o 94s 83s 62s 32s K5o Q7o J7o T7o 96o 86o 76o']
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
