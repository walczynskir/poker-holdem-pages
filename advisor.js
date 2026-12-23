import { bestHand, compare } from './engine.js';

const deck = Array.from({length:52}, (_, index) => index);
const percent = value => Math.round(value * 100) + '%';

function handShape(cards) {
  const [a, b] = cards.map(card => card % 13 + 2);
  return { high: Math.max(a, b), low: Math.min(a, b),
    suited: Math.floor(cards[0] / 13) === Math.floor(cards[1] / 13) };
}

function rangeWeight(hand, board, range) {
  const { high, low, suited } = handShape(hand);
  const premium = high === low ? high >= 9 : high === 14 && low >= (suited ? 10 : 11) || high === 13 && low === 12;
  const playable = high === low || high === 14 || (high >= 11 && low >= 9) || (suited && high - low <= 2);
  const narrowRaise = range.raiseLevel >= 2 || range.early;
  const preflop = range.preflop === 'raise' ? premium ? 1 : playable ? (narrowRaise ? .20 : .35) : (narrowRaise ? .05 : .10)
    : range.preflop === 'call' ? playable ? 1 : .30 : 1;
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
    const hero = bestHand([...cards, ...table]);
    let tied = 1;
    for (const hand of hands) {
      const result = compare(hero, bestHand([...hand, ...table]));
      if (result < 0) { tied = 0; break; }
      if (result === 0) tied++;
    }
    if (tied) share += 1 / tied;
  }
  return share / samples;
}

export function openingHand(cards, playersBehind) {
  const { high, low, suited } = handShape(cards);
  if (playersBehind === 0) return false;
  if (high === low) return low >= (playersBehind <= 2 ? 2 : playersBehind <= 4 ? 5 : 7);
  if (high === 14) {
    const minimum = playersBehind <= 2 ? (suited ? 2 : 8)
      : playersBehind <= 4 ? (suited ? 7 : 10) : (suited ? 11 : 12);
    return low >= minimum;
  }
  if (playersBehind <= 2) return (high >= 11 && low >= 10) ||
    (suited && (high >= 13 || (high >= 8 && high - low <= 2)));
  return suited && high >= 12 && low >= (playersBehind <= 4 ? 9 : 11);
}

export function advise({
  cards, board, opponents, playersBehind, legal, pot, target, profiles = [], ranges = [],
  unopened, dealer, inPosition = dealer || playersBehind === 0, effectiveStack = Infinity, canBetLater = true,
  pendingRaise = playersBehind > 0, preflopStage
}, strategy) {
  const equity = showdownEquity(cards, board, opponents, 1024, ranges);
  const odds = legal.call ? legal.call / (pot + legal.call) : 0;
  const raiseRisk = pendingRaise && canBetLater;
  const futureStreets = board.length < 5 && canBetLater;
  const realization = futureStreets ? (inPosition ? .94 : .85) - Math.min(.09, (opponents - 1) * .025) : 1;
  const risk = raiseRisk ? .025 : 0;
  const stackRisk = futureStreets && !inPosition && effectiveStack > 5 * pot ? .015 : 0;
  let threshold = odds + risk + stackRisk;
  const explanation = [];
  if (futureStreets) explanation.push(inPosition
    ? 'W kolejnych rundach zagrasz po rywalach, co ułatwia wykorzystanie siły ręki.'
    : 'W kolejnych rundach co najmniej jeden rywal zagra po Tobie. Jeśli zaczekasz, może postawić i zmusić Cię do wyboru: dopłacić albo spasować przed odkryciem następnej karty.');
  if (raiseRisk) explanation.push('Po Twoim ruchu możliwe jest jeszcze podbicie.');
  if (!board.length) {
    const situation = {
      limp: 'Przed Tobą ktoś wyrównał zakład w ciemno. Możesz ocenić dopłatę albo rozważyć podbicie, które ograniczy liczbę rywali.',
      open: 'Odpowiadasz na pierwsze podbicie. Cena i pozycja podbijającego wpływają na decyzję.',
      reraise: 'Ktoś przebił pierwsze podbicie. Tutor przypisuje mocniejszym rękom większą wagę.',
      'short-all-in': 'Ostatnie podbicie to krótki all-in. Prawo do ponownego podbicia zależy od tego, o ile wzrosła stawka od poprzedniego ruchu danego gracza.'
    }[preflopStage];
    if (situation) explanation.unshift(situation);
  }
  if (strategy === 'exploit') {
    const observed = (ranges.length ? ranges.map(range => range.profile) : profiles)
      .filter(profile => profile && profile.decisions >= 8);
    if (observed.length) {
      const aggression = observed.reduce((sum, profile) => sum + profile.raises / profile.decisions, 0) / observed.length;
      const facingRaise = ranges.some(range => range.current === 'raise' || (!board.length && range.preflop === 'raise'));
      if (legal.call && facingRaise) threshold += aggression < .12 ? .025 : aggression > .25 ? -.015 : 0;
      explanation.push('Obserwowane boty podbijały w ' + percent(aggression) + ' decyzji z możliwością agresji.');
    } else explanation.push('Korzystam z bazowych zakresów. Dostosowanie do botów zacznie się po zebraniu obserwacji.');
  }
  const modeled = ranges.some(range => range.preflop !== 'wide' || range.current !== 'wide');
  const price = legal.call
    ? 'Najpierw policz cenę. Sprawdzenie kosztuje ' + legal.call + '. W puli, o którą grasz, jest ' + pot
      + ', a po Twojej dopłacie będzie ' + (pot + legal.call) + '. Podziel ' + legal.call + ' przez '
      + (pot + legal.call) + '. Wychodzi około ' + percent(odds)
      + '. Jeśli na tej dopłacie kończy się licytacja i gracie o tę samą pulę, taki udział musisz średnio odzyskać, żeby wyjść na zero.'
    : 'Możesz czekać bez dopłaty.';
  const practice = board.length === 5
      ? ' Na riverze pomyśl, jakie ręce rywal mógł tak zagrać i które z nich pokonujesz.'
      : board.length
        ? ' Jeśli do wygranej potrzebujesz poprawy, policz karty, które prawdopodobnie dadzą Ci najlepszy układ. Pomnóż ich liczbę przez 2, żeby w przybliżeniu oszacować szansę trafienia na następnej karcie.'
        : ' Przed flopem rozważ, z jakimi rękami rywale mogli wcześniej sprawdzić lub podbić.';
  const estimate = ' Tutor sprawdza 1024 możliwe scenariusze, losując karty rywali i brakujące karty wspólne'
    + (modeled ? ' oraz dając większą wagę rękom pasującym do wcześniejszych zagrań.' : '.')
    + ' W tych próbach Twój średni udział w puli to około ' + percent(equity)
    + (opponents === 1 ? ' przeciw jednemu rywalowi.' : ' przeciw ' + opponents + ' rywalom.');
  const useOpeningChart = unopened && legal.call >= target && legal.raise;
  const laterCost = legal.call && stackRisk && Number.isFinite(effectiveStack)
    ? ' W puli jest ' + pot + ', a Tobie i co najmniej jednemu rywalowi zostało po co najmniej '
      + effectiveStack + ' żetonów. W kolejnej rundzie może więc paść zakład większy niż dzisiejsza dopłata.'
    : '';
  const metrics = useOpeningChart
    ? 'Odszukaj swoją rękę w tabeli otwarć i ustaw liczbę graczy za Tobą. Znacznik ✓ oznacza, że tutor zaleca podbicie. Przy pozostałych rękach zwykle spasuj.'
    : price + practice + estimate + laterCost;
  const metricsTitle = useOpeningChart ? 'Jak zdecydować, czy otworzyć podbiciem?'
    : legal.call ? 'Jak policzyć, czy warto sprawdzić?' : 'Jak tutor ocenia szanse Twojej ręki?';
  const result = (action, reason, amount) => ({ action, metrics, metricsTitle, reason: [reason, ...explanation].join(' '), amount });
  const clamp = amount => Math.max(legal.min, Math.min(legal.max, amount));

  if (unopened && legal.raise && !legal.check) {
    const position = dealer ? 'Jesteś na pozycji rozdającego.'
      : playersBehind === 1 ? 'Po Tobie decyzję podejmie jeszcze jeden gracz.'
      : playersBehind >= 2 && playersBehind <= 4 ? 'Po Tobie decyzję podejmą jeszcze ' + ['dwaj', 'trzej', 'czterej'][playersBehind - 2] + ' gracze.'
      : 'Po Tobie decyzję podejmie jeszcze ' + playersBehind + ' graczy.';
    const { high, low, suited } = handShape(cards);
    const strength = high === low ? 'Zaczynasz już z parą.'
      : high === 14 && suited ? 'Masz asa i szansę na najwyższy kolor.'
      : high === 14 ? 'As może dać najwyższą parę.'
      : suited ? 'Karty w tym samym kolorze mogą ułożyć kolor.'
      : 'Dwie wysokie karty mogą dać mocną parę.';
    if (openingHand(cards, playersBehind)) {
      const amount = clamp(Math.round(target * (strategy === 'small' ? 2 : 2.5)));
      return result('Podbij do ' + amount, position + ' ' + strength + ' Przy tej liczbie rywali ręka mieści się w zakresie otwarcia. '
        + 'Podbicie do ' + amount + ' może wygrać zakłady w ciemno od razu lub ograniczyć liczbę rywali.', amount);
    }
    if (legal.call >= target || equity * realization < threshold) {
      return result('Pas', position + ' ' + (high !== low && !suited && low <= 8
        ? 'Niska druga karta osłabia rękę. Gdy trafisz parę z wyższą kartą, rywal z tą samą parą może wygrać dzięki lepszej drugiej karcie.'
        : 'Przy tylu graczach z decyzją za Tobą tutor otwiera podbiciem z mocniejszymi rękami.'));
    }
    return result('Sprawdź ' + legal.call, position + ' Wpłacony zakład w ciemno obniża dopłatę, a szacunek pokrywa jej koszt.');
  }

  const raiseThreshold = Math.max(1 / (opponents + 1) + (strategy === 'small' ? .23 : .17), threshold + .20,
    legal.call ? .50 : 0);
  if (legal.raise && equity >= raiseThreshold) {
    const size = strategy === 'small' ? .30 : strategy === 'exploit' ? .55 : .50;
    const amount = clamp(target + Math.round(pot * size));
    return result(legal.check ? 'Obstaw ' + amount : 'Podbij do ' + amount,
      'Zakład ma sens, jeśli sprawdzą go słabsze ręce. Według szacunku Twoja ręka ma tu dość przewagi.' + (strategy === 'small' ? ' Mniejszy rozmiar ogranicza wzrost puli.' : ''), amount);
  }
  if (legal.check) return result('Czekaj', 'Możesz zachować żetony i kontynuować rozdanie za darmo.');
  const adjusted = equity * realization;
  const comparison = adjusted >= threshold
    ? 'Przy tej cenie szacowany udział w puli wystarcza do sprawdzenia.'
    : 'Przy tej cenie potrzeba większego udziału w puli, żeby sprawdzenie się opłaciło.';
  const adjustment = realization < 1 || threshold !== odds
    ? ' Po uwzględnieniu dalszej gry porównuję ' + percent(adjusted) + ' z progiem ' + percent(threshold) + '.'
    : '';
  return result(adjusted >= threshold ? 'Sprawdź ' + legal.call : 'Pas', comparison + adjustment);
}
