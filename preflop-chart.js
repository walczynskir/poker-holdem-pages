import { ranks } from './engine.js?v=0.40.0';
import { advise } from './advisor.js?v=0.41.0';

export function chartCode([first, second]) {
  const high = Math.max(first % 13, second % 13);
  const low = Math.min(first % 13, second % 13);
  const suited = Math.floor(first / 13) === Math.floor(second / 13);
  return ranks[high] + ranks[low] + (high === low ? '' : suited ? 's' : 'o');
}

// Row and column are rank indices counted down from ace. Upper right is suited.
export const hands = Array.from({ length:169 }, (_, index) => {
  const row = 12 - Math.floor(index / 13);
  const col = 12 - index % 13;
  const cards = [row, row > col ? col : col + 13];
  return { cards, code:chartCode(cards) };
});

export function chartDecision({ legal, heroBet }, { move, action, amount }) {
  const allIn = move === 'raise' ? amount === legal.max
    : move === 'call' && heroBet + legal.call === legal.max;
  return { move, action, allIn };
}

// The live chart always receives the entire public snapshot. The optional
// opening comparison uses an unraised pot and unknown opponents at other seats.
export function compareOpening(view, behind) {
  const sb = behind === 1;
  const heroBet = sb ? view.bigBlind / 2 : 0;
  const ranges = Array.from({ length:behind }, () => ({ preflop:'wide', current:'wide' }));
  return { ...view, playersBehind:behind, opponents:behind, ranges, dealer:behind === 2,
    inPosition:behind === 2, cutoff:false, heroBet, pot:1.5 * view.bigBlind,
    legal:{ ...view.legal, call:view.bigBlind - heroBet } };
}

export function* chartRows({ view, strategy, language }) {
  for (let row = 0; row < 13; row++) {
    yield hands.slice(row * 13, row * 13 + 13).map(({ cards, code }) => ({
      code, ...chartDecision(view, advise({ ...view, cards }, strategy, language))
    }));
  }
}

// A large multiway all-in can require 169 separate showdown simulations.
// Compute off the UI thread, with an incremental fallback for restricted browsers.
export function calculateChart(request, receive) {
  let worker, timer;
  function fallback() {
    worker?.terminate();
    const rows = chartRows(request);
    function next() {
      const row = rows.next();
      if (row.done) return;
      receive(row.value);
      timer = setTimeout(next, 0);
    }
    timer = setTimeout(next, 0);
  }
  try {
    worker = new Worker(new URL('./chart-worker.js?v=0.41.0', import.meta.url), { type:'module' });
    worker.onmessage = event => receive(event.data);
    worker.onerror = event => { event.preventDefault(); fallback(); };
    worker.postMessage(request);
  } catch {
    fallback();
  }
  return () => { worker?.terminate(); clearTimeout(timer); };
}
