import { chartCode } from './preflop-lesson.js?v=0.71.0';
export { chartCode, compareOpening } from './preflop-lesson.js?v=0.71.0';
import { decision } from './advisor.js?v=0.72.0';

// Row and column are rank indices counted down from ace. Upper right is suited.
export const hands = Array.from({ length:169 }, (_, index) => {
  const row = 12 - Math.floor(index / 13);
  const col = 12 - index % 13;
  const cards = [row, row > col ? col : col + 13];
  return { cards, code:chartCode(cards) };
});

export function chartDecision({ legal, heroBet }, { move, action, amount, borderline, alternative }) {
  const allIn = move === 'raise' ? amount === legal.max
    : move === 'call' && heroBet + legal.call === legal.max;
  return { move, action, allIn, ...(borderline && { borderline, alternative }) };
}

export function* chartRows({ view, strategy, language }) {
  for (let row = 0; row < 13; row++) {
    yield hands.slice(row * 13, row * 13 + 13).map(({ cards, code }) => ({
      code, ...chartDecision(view, decision({ ...view, cards }, strategy, language))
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
    worker = new Worker(new URL('./chart-worker.js?v=0.72.0', import.meta.url), { type:'module' });
    worker.onmessage = event => receive(event.data);
    worker.onerror = event => { event.preventDefault(); fallback(); };
    worker.postMessage(request);
  } catch {
    fallback();
  }
  return () => { worker?.terminate(); clearTimeout(timer); };
}
