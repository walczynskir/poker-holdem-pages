// Inputs are engine facts for one stable game / deal / puzzle ID.
// A game records the returned events in its own save before submitting them.
const matchRates = {
  domino:[200,100], 'piec-w-rzedzie':[50,50], garibaldka:[150,100], pan:[75,75],
  kierki:[200,100], tysiac:[200,100], '358':[200,100], 'dice-poker':[75,50], farkle:[150,100]
};
const solitaireRates = {
  'eight-aces':[52,100,200], 'grand-solitaire':[52,100,200], bisley:[26,75,125],
  demon:[26,75,125], 'flower-garden':[26,75,125], klondike:[26,75,125],
  'king-albert':[26,75,125], 'wieczny-tulacz':[26,75,125], trojlistki:[26,75,125],
  metternich:[24,75,125], 'joker-solitaire':[26,75,125], fundament:[26,75,125],
  'sir-tommy':[26,75,125], 'monte-carlo':[13,50,100], trojaczki:[9,50,100]
};
const games = new Set([...Object.keys(matchRates), ...Object.keys(solitaireRates),
  'ninety-one','fifteen-puzzle','sudoku','peg-solitaire','poker']);
const prices = Object.freeze({sky:1000, emerald:500, midnight:1500});
export const coinPrices = prices;
export function coinRules(game) {
  return matchRates[game]?.slice() ?? solitaireRates[game]?.slice();
}

export function coinAwards(game, id, facts) {
  if (!games.has(game) || typeof id !== 'string' || !id) throw Error('Invalid game or run');
  const awards = [];
  if (facts.imported || facts.practice || facts.setup) return awards;
  function add(event, amount, bonus = 0) {
    if (amount) awards.push({game, id, event, amount, bonus, version:1});
  }
  if (Object.hasOwn(matchRates, game)) {
    if (facts.result !== 'natural') return awards;
    const full = game === 'dice-poker' && facts.full;
    if (full && !facts.cycleComplete) return awards;
    const [base, bonus] = full ? [300,200] : matchRates[game];
    add('match', base, facts.won ? bonus : 0);
  } else if (Object.hasOwn(solitaireRates, game)) {
    // progress is a count of cards on foundations, removed pairs or collected triples.
    const [threshold, first, last] = game === 'monte-carlo' && facts.fives
      ? [26,75,175] : solitaireRates[game];
    if (facts.progress >= threshold || facts.won) add('milestone', first);
    if (facts.won) add('win', last);
  } else if (game === 'peg-solitaire') {
    if (facts.mode === 'classic') {
      if (facts.pegs > 0 && facts.pegs <= 10) add('milestone', 50);
      if (facts.pegs === 1 && facts.won) add('win', 150);
    } else if (facts.mode === 'puzzle' && facts.won) add('solve', 150);
  } else if (game === 'sudoku') {
    if (facts.builtIn && facts.won && !facts.revealed && Number.isInteger(facts.level))
      add('solve', [75,100,150,200,250,300][facts.level]);
  } else if (game === 'poker') {
    if (facts.settled && facts.decided && !facts.abandoned) add('hand', 25);
  } else if (facts.won) add('solve', game === 'ninety-one' ? 50 : 150);
  return awards;
}

function open(game) {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open('games-chest.coins.' + game, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('wallet');
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Wallet busy'));
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
  });
}

// Receipts are kept separately from the five visible entries. A write transaction
// serializes both tabs, including the final ownership and funds checks.
export function createCoinWallet(game, poker) {
  if (!games.has(game)) throw Error('Invalid game');
  async function commit({awards = [], hands = [], buy, frame, freeSky = () => false, expected, exchange, canExchange, revision} = {}) {
    const db = await open(game);
    try {
      return await new Promise((resolve,reject) => {
        let failure, account, outcome = 'unchanged';
        const credited = [];
        let updated = false;
        const tx = db.transaction('wallet','readwrite');
        tx.oncomplete = () => resolve({account, credited, outcome});
        tx.onabort = () => reject(failure || tx.error || Error('Aborted'));
        const store = tx.objectStore('wallet');
        function get(key, handle) {
          const req = store.get(key);
          req.onsuccess = () => {
            try { handle(req.result); }
            catch (err) { failure = err; tx.abort(); }
          };
        }
        function change(event, amount, bonus = 0) {
          account.balance += amount + bonus;
          if (!Number.isSafeInteger(account.balance) || account.balance < 0) throw Error('Invalid balance');
          account.recent.unshift({event, amount, bonus});
          account.recent.length = Math.min(5, account.recent.length);
        }
        function settle() {
          // Issued chips and the GC debit share one transaction. The room
          // applies the difference from its saved watermark, including after a crash.
          if (exchange) {
            if (game !== 'poker' || buy || frame !== undefined || awards.length) throw Error('Invalid conversion');
            const cost = poker ? exchange.gc : 200;
            const chips = poker ? cost * poker.rate : 200;
            if (!Number.isSafeInteger(cost) || cost <= 0 || !Number.isSafeInteger(chips) || chips <= 0)
              throw Error('Invalid conversion amount');
            if (account.revision !== revision || account.balance !== expected ||
                account.balance < cost || !canExchange?.()) outcome = 'stale';
            else {
              account.issued = (account.issued ?? 0) + chips;
              if (!Number.isSafeInteger(account.issued)) throw Error('Invalid reserve');
              change('chips', -cost);
              outcome = 'exchanged';
            }
          }
          if (buy) {
            if (!Object.hasOwn(prices,buy) || (buy === 'sky' && game === 'sudoku')) throw Error('Invalid purchase');
            if (account.owned.includes(buy) || (buy === 'sky' && freeSky())) outcome = 'owned';
            else if (account.balance !== expected || account.balance < prices[buy]) outcome = 'stale';
            else {
              change(buy, -prices[buy]);
              account.owned.push(buy);
              outcome = 'purchased';
            }
          }
          if (frame !== undefined) {
            if (frame !== 'plain' && (!['emerald','midnight'].includes(frame) || !account.owned.includes(frame)))
              throw Error('Frame unavailable');
            account.frame = frame;
            outcome = 'equipped';
          }
          if (updated || credited.length || outcome === 'exchanged' || outcome === 'purchased' || outcome === 'equipped') {
            account.revision++;
            store.put(account, 'account');
          }
        }
        // Keep hand receipts, counters, trophies and the resulting GC credits
        // in one serialized write, even for a hand with no new achievements.
        function record(index) {
          if (!poker || game !== 'poker' || exchange || buy || frame !== undefined) return next(0);
          if (index === hands.length) {
            if (poker.closeWeek?.(account.poker, awards)) updated = true;
            return next(0);
          }
          const {id,facts} = hands[index];
          if (typeof id !== 'string' || !id || !facts?.settled || facts.imported || facts.practice || facts.abandoned)
            throw Error('Invalid hand');
          const key = [id,'hand'];
          get(key, seen => {
            if (!seen) {
              account.poker = poker.record(account.poker, facts, awards);
              updated = true;
              store.add(true,key);
            }
            record(index+1);
          });
        }
        function next(index) {
          if (index === awards.length) return settle();
          const item = awards[index];
          const {event, id, amount, bonus} = item;
          if (item.game !== game || item.version !== 1 || typeof id !== 'string' || !id ||
              !['match','win','solve','hand','milestone'].includes(event) ||
              !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(bonus) || bonus < 0)
            throw Error('Invalid award');
          const key = [id,event];
          get(key, seen => {
            if (!seen) {
              store.add(true, key);
              change(event, amount, bonus);
              credited.push(item);
            }
            next(index + 1);
          });
        }
        get('account', value => {
          account = value ?? {balance:0, revision:0, owned:[], frame:'plain', recent:[]};
          if (!Number.isSafeInteger(account.balance) || account.balance < 0 || !Array.isArray(account.owned) ||
              !Array.isArray(account.recent) || !Number.isSafeInteger(account.revision)) throw Error('Invalid wallet');
          record(0);
        });
      });
    } finally { db.close(); }
  }
  return {commit};
}
