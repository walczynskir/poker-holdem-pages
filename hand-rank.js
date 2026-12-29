const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);

export function compare(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function evaluateFive(cards) {
  const values = cards.map(rank).sort((a, b) => b - a);
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const groups = [...counts].sort(([a, ac], [b, bc]) => bc - ac || b - a);
  const [first, second] = groups;
  const flush = cards.every(card => suit(card) === suit(cards[0]));
  const straight = counts.size === 5
    ? values[0] - values[4] === 4 ? values[0] : values.join() === '14,5,4,3,2' ? 5 : 0
    : 0;
  if (flush && straight) return [8, straight];
  if (first[1] === 4) return [7, first[0], second[0]];
  if (first[1] === 3 && second[1] === 2) return [6, first[0], second[0]];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (first[1] === 3) return [3, ...groups.map(([value]) => value)];
  if (first[1] === 2) return [second[1] === 2 ? 2 : 1, ...groups.map(([value]) => value)];
  return [0, ...values];
}

function evaluate(cards, keepCards) {
  let best, five;
  function visit(start, hand) {
    if (hand.length === 5) {
      const score = evaluateFive(hand);
      if (!best || compare(score, best) > 0) {
        best = score;
        if (keepCards) five = hand;
      }
      return;
    }
    for (let i = start; i <= cards.length - (5 - hand.length); i++) visit(i + 1, [...hand, cards[i]]);
  }
  visit(0, []);
  if (!keepCards || !five) return best;
  // Group made ranks before kickers. An ace plays low in a five-high straight.
  if (best[0] === 4 || best[0] === 8) {
    const value = card => best[1] === 5 && rank(card) === 14 ? 1 : rank(card);
    return five.sort((a,b) => value(b) - value(a));
  }
  const order = best.slice(1);
  return five.sort((a,b) => order.indexOf(rank(a)) - order.indexOf(rank(b)));
}

export const bestHand = cards => evaluate(cards, false);
export const bestFive = cards => evaluate(cards, true);
