// The chart may compare hundreds of thousands of complete preflop runouts.
// Rank seven distinct cards directly, without enumerating 21 five-card hands.
// Each 13-bit mask uses one bit per rank, deuce low. Scores sort by category,
// then made ranks, then kickers, matching compare(bestHand(a), bestHand(b)).
const base = 1 << 13;
const category = base * base;
export const scoreCategory = score => Math.floor(score / category);
const highest = mask => 1 << (31 - Math.clz32(mask));
function top(mask, count) {
  let result = 0;
  while (count--) {
    const bit = highest(mask);
    result |= bit;
    mask ^= bit;
  }
  return result;
}

function straight(mask) {
  const starts = mask & mask >> 1 & mask >> 2 & mask >> 3 & mask >> 4;
  if (starts) return highest(starts) << 4;
  return (mask & 0x100f) === 0x100f ? 8 : 0; // A-2-3-4-5
}

// Also valid before the river, as soon as five cards are known.
export function sevenScore(hole, board) {
  const suits = [0, 0, 0, 0];
  let ranks = 0, pairs = 0, trips = 0, quads = 0;
  for (let i = 0; i < board.length + 2; i++) {
    const card = i < 2 ? hole[i] : board[i - 2];
    const bit = 1 << (card % 13);
    suits[Math.floor(card / 13)] |= bit;
    quads |= trips & bit;
    trips |= pairs & bit;
    pairs |= ranks & bit;
    ranks |= bit;
  }
  // With five suited cards there are at most two repeated ranks.
  for (const suit of suits) {
    let mask = suit;
    for (let i = 0; i < 4 && mask; i++) mask &= mask - 1;
    if (mask) {
      const high = straight(suit);
      return high ? 8 * category + high : 5 * category + top(suit, 5);
    }
  }
  if (quads) return 7 * category + quads * base + highest(ranks ^ quads);
  if (trips) {
    const three = highest(trips);
    if (pairs ^ three) return 6 * category + three * base + highest(pairs ^ three);
  }
  const high = straight(ranks);
  if (high) return 4 * category + high;
  if (trips) return 3 * category + trips * base + top(ranks ^ trips, 2);
  if (pairs & (pairs - 1)) {
    const two = top(pairs, 2);
    return 2 * category + two * base + highest(ranks ^ two);
  }
  if (pairs) return category + pairs * base + top(ranks ^ pairs, 3);
  return top(ranks, 5);
}
