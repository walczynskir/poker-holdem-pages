import { chartCode, openingHand, speculativeSuited } from './opening-ranges.js?v=0.65.0';
export { chartCode };
import { ranks, suits, tableBlind } from './engine.js?v=0.65.0';

// The live chart always receives the entire public snapshot. The optional
// opening comparison uses an unraised pot and unknown opponents at other seats.
export function compareOpening(view, behind) {
  const sb = behind === 1;
  const blind = tableBlind(view);
  const heroBet = sb ? blind / 2 : 0;
  const ranges = Array.from({ length:behind }, () => ({ preflop:'wide', current:'wide' }));
  return { ...view, headsUpButton:false, playersBehind:behind, opponents:behind, ranges, dealer:behind === 2,
    inPosition:behind === 2, cutoff:false, heroBet, pot:1.5 * blind,
    legal:{ ...view.legal, call:blind - heroBet } };
}

export const rank = value => ranks[value - 2].replace('T', '10');
export const cardsOf = (high, low, suited = false) => [high - 2, low - 2 + (suited && high !== low ? 0 : 13)];

function straightExample(high, low, l) {
  const first = Math.max(2, Math.min(10, high - 3, low));
  const straight = Array.from({length:5}, (_,i) => first+i);
  const flop = straight.filter(r => r !== high && r !== low);
  return l('straightPath', flop.map(rank).join('–'), straight.map(rank).join('–'));
}

// Use both hole cards in worked examples. A hypothetical high-card flop
// must not pair the kicker, make a straight, or give the opponent a set.
export function handLesson({ high, low, suited }, move, l, kind) {
  if (move === 'call' && (kind === 'gap' || kind === 'connected' || kind === 'blindConnector')) {
    // Two missing ranks on the flop create four in a row with two open ends.
    const start = kind === 'blindConnector' ? high - 3 : high - 2;
    const middle = [start, start+1, start+2, start+3].filter(r => r !== high && r !== low);
    const blank = start > 3 && kind === 'blindConnector' ? 2 : 14;
    return l('openEnds', [...middle, blank].map(rank).join('–'), rank(start-1), rank(start+4));
  }
  if (high === low) {
    if (high < 10) {
      const pair = rank(high) + '–' + rank(high);
      if (high === 2) return l('bottomPair') + ' ' + l('deuces');
      return l('setOdds', pair);
    }
    return l('pairValue', rank(high) + '–' + rank(high), rank(high-1) + '–' + rank(high-1));
  }
  if (high === 14) {
    if (low === 13) return l('aceKing');
    const board = low === 7 || low === 2 ? 'A–8–3' : 'A–7–2';
    const risk = l('kicker', board, rank(low), low === 12 ? 'K' : 'Q');
    if (suited && (kind === 'ace' || move !== 'fold')) return l('aceFlush') + ' ' + risk;
    return risk;
  }
  if (high - low > 4 && high <= 10) return l(suited ? 'lowGap' : 'offGap');
  if (move === 'fold' && high >= 5) {
    const lower = [high - 2, 2, 3, 4].filter((r, i, all) =>
      r < high && r !== low && all.indexOf(r) === i).slice(0, 2);
    return l('overpair', [high, ...lower].map(rank).join('–'), rank(high+1)+'–'+rank(high+1))
      + (kind ? ' ' + l('lowerFlush') : '');
  }
  if (high - low <= 4 && (high < 11 || low < 10)) {
    return straightExample(high, low, l)
      + (suited ? ' ' + l('suited') : '');
  }
  if (low >= 10) {
    const board = [high, 7, 2].map(rank).join('–');
    return l('highExample', board, rank(high)+'–'+rank(low), rank(high)+'–9', 'A–'+rank(high));
  }
  return l('weak');
}

// Check candidate examples through the same decision function as the matrix.
// Never guess a boundary from a hand's ranks or reuse the hero's equity for
// another hand. Limit probes when each alternative needs a simulation.
export function contrast(view, hand, result, l, decide, openingHand) {
  const { high, low, suited } = hand;
  const { move, openingStyle } = result;
  const { legal, playersBehind } = view;
  const opening = view.unopened && legal.raise && !legal.check &&
    !view.ranges?.some(r => r.stack === 0);
  const pair = high === low;
  const lines = [];
  if (opening && pair) {
    const first = Array.from({length:13}, (_,i) => i+2)
      .find(r => openingHand(cardsOf(r,r), playersBehind, openingStyle));
    if (first && first > 2) lines.push(l('pairFloor', chartCode(cardsOf(first,first))));
  }
  if (opening && playersBehind > 2 && move === 'fold') {
    const button = decide(compareOpening(view, 2));
    if (button.move === 'raise') lines.push(l('buttonChoice', button.action));
  }
  if (lines.length || result.compared) return lines.join(' ');
  // Facing a raise over a limp, teach the cost of the missing suit and
  // kicker independently. Verify both suggestions at the current price.
  if (move === 'fold' && high === 14 && low < 13 && !suited &&
      view.ranges?.some(r => r.aggressor && r.limpers?.length)) {
    const [ace, kicker] = view.cards.slice().sort((a,b) => b % 13 - a % 13);
    const suitedAce = [ace, ace - high + low];
    const betterKicker = [ace, kicker + 1];
    const label = cards => cards.map(c => rank(c % 13 + 2) + suits[Math.floor(c / 13)]).join(' ')
      + ' (' + chartCode(cards) + ')';
    const sameSuit = decide({ ...view, cards:suitedAce });
    const higher = decide({ ...view, cards:betterKicker });
    if (sameSuit.move !== move) lines.push(l('suitedAceChoice', label(suitedAce), sameSuit.action));
    if (higher.move !== move) lines.push(l('higherChoice', label(betterKicker), higher.action));
    if (lines.length) return lines.join(' ');
  }
  const up = move === 'fold' || move === 'check';
  const alternatives = [];
  if (pair) {
    const step = up ? 1 : -1;
    for (const delta of [1, 3, 5]) {
      const r = high + step * delta;
      if (r >= 2 && r <= 14) alternatives.push(cardsOf(r,r));
    }
  } else {
    alternatives.push(cardsOf(high, low, !suited));
    const second = up ? Math.min(high - 1, low + 2) : Math.max(2, low - 2);
    if (second !== low) alternatives.push(cardsOf(high, second, suited));
    if (up && high < 14) alternatives.push(cardsOf(14, low, suited));
    if (up && low < high - 1) alternatives.push(cardsOf(high, high - 1, suited));
    if (!up && low > 5) alternatives.push(cardsOf(high, 5, suited));
  }
  for (const cards of alternatives) {
    const other = decide({ ...view, cards });
    if (other.move !== move) {
      const comparison = l('sameSpot', chartCode(cards), other.action);
      return result.defence && move === 'fold' && !suited && chartCode(cards).endsWith('s')
        ? comparison + ' ' + l('blindSuited', rank(high) + '–' + rank(low)) : comparison;
    }
  }
  return '';
}

export function behindText(count, language, l) {
  if (language === 'en' && count > 0) return count === 1 ? 'One player can still act.' : count + ' players can still act.';
  if (language === 'pl' && count >= 1 && count <= 8) {
    const people = ['', 'jedna osoba', 'dwie osoby', 'trzy osoby', 'cztery osoby',
      'pięć osób', 'sześć osób', 'siedem osób', 'osiem osób'];
    const verb = count >= 2 && count <= 4 ? 'podejmą' : 'podejmie';
    return 'Po Tobie decyzję ' + verb + ' jeszcze ' + people[count] + '.';
  }
  return l('behind') + ' · ' + count + '.';
}

// Describe the threshold used by the policy, in units of raw showdown share.
// Never infer a probability for a chart-only decision or round a tie into a clear edge.
export function explainPrice(view, move, share, threshold, l) {
  const { pot, legal } = view;
  const call = move === 'call';
  const near = Math.abs(share - threshold) < .01;
  const pct = n => (n * 100).toFixed(near ? 1 : 0) + '%';
  if (pct(share) === pct(threshold)) {
    return [l('showPrice', legal.call, pot + legal.call, pct(share)), l('whyLimit'),
      l(call ? 'callEdge' : 'foldEdge')].join(' ');
  }
  return l(call ? 'goodPrice' : 'badPrice', legal.call, call ? pot + legal.call : pot,
    pct(share), pct(threshold)) + (near ? ' ' + l('whyLimit') : '');
}

export function handRisk({ high, low, suited }, l) {
  if (high === low) return high < 10 ? l('setOdds', rank(high) + '–' + rank(low)) : l('strongerPrice');
  if (high <= 10 && high - low > 4) return l(suited ? 'lowGap' : 'offGap');
  if (high >= 11 && low < 13) return l('whyKicker', rank(high), rank(low));
  return l('strongerPrice');
}

// Compare the same top pair with a better kicker. Keep both side cards
// below our kicker, including on the lowest suited connectors in the chart.
export function speculativeOpening(hand, behind, l) {
  const { high, low } = hand;
  if (behind < 4 || !speculativeSuited(hand) || high - low > 4 ||
      !openingHand(cardsOf(high,low,true), 4)) return;
  const flop = [high, low > 7 ? 7 : 3, 2].map(rank).join('–');
  const kicker = low + 1 === high ? high + 1 : low + 1;
  const better = [high, kicker].sort((a,b) => b-a).map(rank).join('–');
  return {
    draw:straightExample(high, low, l),
    strength:l('suitedHigh',rank(high)+'–'+rank(low)),
    risk:l('topPairRisk',flop,better)
  };
}

// Pick a benefit and a risk specific to the cards, independently of whether
// this seat opens them. A king and an eight cannot both go into one straight.
export function borderlineTraits(cards, hand, example, offsuit, raise, l) {
  const { high, low, suited } = hand;
  const name = rank(high)+'–'+rank(low);
  if (high === low) return l('pairLead', name)+' '+l('edgePair');
  if (example) return (example.strength || handStrength(hand, l))+' '+example.risk;
  if (offsuit) return offsuit;
  const traits = [];
  if (high >= 13) {
    const card = cards.find(c => c % 13 + 2 === high);
    traits.push(l('blockHigh', rank(high)+suits[Math.floor(card/13)], rank(high)+'–'+rank(high)));
  }
  if (suited) {
    if (high === 14) traits.push(l('aceFlush'));
    else if (high - low <= 4) traits.push(l('suitedHigh', name));
    else traits.push(l('suited'));
  } else if (high < 13) {
    if (high - low <= 4) traits.push(l('blindConnected',name));
    else if (raise) traits.push(l('thinSteal',name));
  }
  if (high >= 10 && low < 13) {
    // Don't pair either kicker. Two low blanks also leave top pair
    // vulnerable to the stronger hand on the same board.
    const better = [12,14,13].find(r=>r!==high && r>low);
    const blanks = [7,2,4,3].filter(r=>r!==low).slice(0,2);
    const rival = [high,better].sort((a,b)=>b-a).map(rank).join('–');
    traits.push(l('topPairRisk',[high,...blanks].map(rank).join('–'),rival));
  } else if (suited) traits.push(l('lowerFlush'));
  else if (!raise || high - low <= 4) traits.push(l('weak'));
  return traits.join(' ');
}

// Show both sides of top pair. Use the same board and a lower kicker
// that does not make two pair. The higher examples are possible holdings.
export function offsuitExample({high,low,suited}, language, l) {
  if (suited || high===low || low<8 || low>12 || high<11) return;
  const name = (a,b) => [Math.max(a,b),Math.min(a,b)].map(rank).join('–');
  const better = [14,13,12,11,10].filter(n => n!==high && n>low).slice(0,2);
  const flop = rank(high) + (low===8 ? '–6–2' : '–7–2');
  return l('highExample',flop,name(high,low),name(high,low-1),
    new Intl.ListFormat(language,{type:'disjunction'}).format(better.map(n=>name(high,n))));
}

// KQs already has a separate comparison against both weaker and stronger kings.
const suitedBroadway = ({high,low,suited}) => suited && high < 14 && high > low && (low === 10 || low === 11);

// Compare e.g. KTs with KTo only when the same opening chart actually
// folds KTo. All four ranks T–J–Q–K can make a straight at either end.
export function broadwayOpening(hand, behind, style, l, language) {
  if (!suitedBroadway(hand)) return;
  const {high,low} = hand;
  const higher = [14,13,12,11].filter(n => n !== high && n > low)
    .map(n => [Math.max(n, high), Math.min(n, high)].map(rank).join('–'));
  const examples = new Intl.ListFormat(language, {type:'disjunction'}).format(higher);
  const flop = [10,11,12,13].filter(n => n !== high && n !== low).reverse();
  return {
    risk:l('topPairRisk',rank(high)+'–7–2',examples),
    draw:l('openEnds',[...flop,2].map(rank).join('–'),'9','A'),
    offsuit:!openingHand(cardsOf(high,low),behind,style) && l('offSuitFold',rank(high)+'–'+rank(low))
  };
}

// Describe what the cards can beat without implying a raise is available.
export function callStrength(hand, l) {
  const { high, low, suited } = hand;
  if (high === low) return high === 14 ? l('aces') : handLesson(hand, 'call', l);
  if (high === 14 && low === 13) return l('aceKing');
  if (high === 14 && suited) return l('aceFlush');
  if (suited && high - low <= 4) return l('suitedHigh', rank(high)+'–'+rank(low));
  return handStrength(hand, l) || handRisk(hand, l);
}

export function handStrength(hand, l) {
  const { high, low, suited } = hand;
  if (high === low) return l(high < 6 ? 'setOdds' : 'whyPair', rank(high) + '–' + rank(low));
  if (suitedBroadway(hand)) return l('suitedHigh',rank(high)+'–'+rank(low));
  if (low >= 10) return l('whyHigh');
  if (suited) return l(high === 14 ? 'aceFlush' : 'suited');
  return '';
}

export function priceLesson(view, move, equity, l) {
  const { pot, legal, pendingRaise } = view;
  const total = pot + legal.call;
  const price = legal.call / total;
  const precision = Math.abs(equity - price) < .01 ? 1 : 0;
  const percent = value => (value * 100).toFixed(precision) + '%';
  const lines = [l('showPrice', legal.call, total, percent(equity)), l('showThreshold', percent(price))];
  if (move === 'fold') lines.push(l(equity < price ? 'foldEdge' : 'thinEdge'));
  else if (!pendingRaise && !view.canBetLater) lines.push(l('callEdge'));
  if (pendingRaise) lines.push(l('risk'));
  return lines.join(' ');
}
