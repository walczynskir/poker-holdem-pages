import { openingHand, handShape } from './opening-ranges.js?v=0.56.2';
export { openingHand };
import { broadwayOpening, speculativeOpening, compareOpening, explainPrice, handStrength, handRisk, behindText, contrast, handLesson, priceLesson } from './preflop-lesson.js?v=0.56.2';
import { sevenScore } from './seven-score.js?v=0.41.0';
import { suggestedTotal, againstRaise } from './preflop.js?v=0.56.2';
import { responseRead } from './tendencies.js?v=0.19.0';
import { lesson } from './lessons.js?v=0.56.2';
import { copy } from './strings.js?v=0.51.0';
import { bestHand, compare, ranks, stakes, tableBlind } from './engine.js?v=0.55.0';

// New opponents sit down with 100 BB. Keep the lower stakes on a tie.
export function recommendBlind(chips) {
  const distance = bb => Math.abs(chips / bb - 100);
  return stakes.reduce((best, bb) => distance(bb) < distance(best) ? bb : best);
}

const deck = Array.from({length:52}, (_, index) => index);
const percent = value => Math.round(value * 100) + '%';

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

// A limp leaves the button and blinds free to fold, call or raise. Use separate
// isolation and overlimp ranges instead of pricing a showdown against every seat.
function afterLimp(view, strategy, l, t, language) {
  const { cards, legal, ranges = [], playersBehind, dealer, cutoff, pot, target,
    effectiveStack = Infinity, inPosition = dealer || playersBehind === 0 } = view;
  const callers = ranges.filter(range => range.preflop === 'call');
  const count = callers.length || view.opponents - playersBehind;
  // A committed opponent cannot be driven out. Keep the capped-pot calculation
  // for all-ins and short raises instead of describing a normal isolation raise.
  if (!(count > 0) || !legal.raise || view.canBetLater === false ||
      legal.max < 2 * target || ranges.some(range => range.stack === 0)) return null;

  const { high, low, suited } = handShape(cards);
  const pair = high === low;
  const ace = high === 14 && !pair;
  const broadway = !pair && low >= 10;
  const blind = legal.call < target;
  const late = !blind && (dealer || cutoff || inPosition || playersBehind <= 3);
  const base = strategy === 'small' ? 2.5 : 3;
  const size = suggestedTotal(view, (base + count) * target);
  const callerStack = callers.length === 1 ? (callers[0].stack ?? Infinity) + target : Infinity;
  const deep = Math.min(effectiveStack, legal.max, callerStack) >= 3 * size;
  const premium = pair ? high >= 10 : (ace && low >= 12) || (high === 13 && low === 12 && suited);
  const strong = pair ? high >= 8 : (ace && low >= 11) || (high === 13 && low === 12);
  const playable = pair || (ace && suited) || broadway || (suited && high >= 6 && high - low <= 2);
  const singleLate = count === 1 && late && deep;
  const pressure = strategy === 'exploit' && ranges.some(range =>
    range.preflop === 'wide' && range.profile?.decisions >= 8 &&
    range.profile.raises / range.profile.decisions > .25);
  const wider = singleLate && !pressure && strategy !== 'small' &&
    (pair ? high >= 6 : suited && ((ace && low >= (dealer ? 5 : 8)) || (high >= 12 && low >= 11)));
  const raise = premium || wider || (strong && deep && (count === 1 || late));
  const call = strong || (playable && deep && (late || blind || playersBehind === 4)) ||
    (blind && (ace || suited));
  const move = raise ? 'raise' : legal.check ? 'check' : call ? 'call' : 'fold';
  const action = raise ? l('raiseTo', size) : legal.check ? t.check
    : call ? t.call + ' ' + legal.call : t.fold;
  const position = cutoff ? l('cutoff') : dealer ? l('dealer') + ' ' + l('last')
    : legal.check ? l('bb') : blind ? l('sb') : behindText(playersBehind, language, l);
  const context = count === 1 ? l('oneLimp', target) : l('manyLimps', count, target);
  const reason = [];
  const tips = [];
  const caution = ace && suited && low <= 11 && (move === 'raise' || move === 'call');
  reason.push(caution ? l('aceFlush') : handLesson(handShape(cards), move, l));
  if (raise) {
    reason.push(l('isolate', size, pot));
    if (legal.call && playable && !strong && deep) tips.push(l('limpAlternative', legal.call));
  } else if (legal.check) {
    reason.push(l('freeFlop'));
  } else if (call) {
    reason.push(l('seeFlop', legal.call));
    if (pressure && singleLate) reason.push(l('pressureBehind'));
    else if (view.pendingRaise ?? playersBehind > 0) reason.push(l('risk'));
  } else {
    reason.push(l('limpCost', legal.call));
  }
  if (caution) tips.push(l('aceCaution', ranks[low - 2].replace('T', '10')));

  const details = [];
  if (raise && size === (base + count) * target) {
    details.push(l('isoSize', base.toLocaleString(language), target, count, size));
  }
  if (raise && count === 1 && (callers[0]?.stack ?? Infinity) >= size - target) {
    const extra = size - target;
    details.push(l('isoPot', extra, pot + size - (target - legal.call) + extra));
  } else if (!raise && legal.call) {
    details.push(l('price', legal.call, pot, pot + legal.call));
  }
  const hand = handShape(cards);
  const why = raise ? [handStrength(hand, l), l('isolate', size, pot)]
    : legal.check ? [l('freeFlop')]
    : call ? [pair && high < 10 ? l('speculate', legal.call, pot)
      : suited && low < 10 ? l('whyDraw') : l('seeFlop', legal.call),
      pressure && singleLate && l('pressureBehind')]
    : [handRisk(hand, l), l('limpCost', legal.call)];
  return { why:why.filter(Boolean).join(' '), move, action, amount: raise ? size : undefined, reason: [reason.join(' '), ...tips].join('\n'),
    limp: { context, position }, metrics: details.join(' '),
    metricsTitle: l(raise ? 'isoMath' : 'callQ') };
}

// Each choice uses exactly the recommendation that would appear on the bulb.
// Only the postflop simulation has identical inputs across all three modes.
export function compareAdvice(view, language = 'pl') {
  let equity;
  const sharedPostflop = (...args) => equity ??= showdownEquity(...args);
  const evaluate = mode => view.board.length
    ? decision(view, mode, language, sharedPostflop) : advise(view, mode, language);
  const gto = evaluate('gto');
  const exploit = evaluate('exploit');
  const small = evaluate('small');
  const same = other => other.move === gto.move && other.amount === gto.amount;
  const l = key => lesson(language, key);
  const differences = [];
  if (!same(small)) {
    if (small.move === gto.move) differences.push(l('smallSize'));
    else if (['raise','bet'].includes(gto.move)) differences.push(l('smallControl'));
    else differences.push(l('small'));
  }
  // The selected Exploitative explanation already includes its evidence.
  const general = differences.join(' ');
  if (!same(exploit)) {
    const sizing = view.board.length && exploit.move === gto.move;
    if (exploit.evidence) {
      differences.push('Exploitative · ' + exploit.evidence);
    } else differences.push(l(sizing ? 'exploitSize' : 'exploitRead'));
  }
  const difference = differences.join(' ');
  return { gto, exploit, small, difference, exploitSummary:exploit.evidence ? general : difference };
}

// Swap our seat with the BB. Everyone still waiting folds, including
// the small blind whose chips stay in the pot. Only use clean opens with
// both blinds intact, so no additional bets or refunds have to be assumed.
function closingBlind(view) {
  const blind = tableBlind(view);
  if (view.heroBet !== 0 || view.fullRaises !== 1 || view.legal.max <= view.target) return;
  const waiting = view.ranges.filter(r => r.preflop === 'wide');
  if (!waiting.some(r => r.wager === blind) || !waiting.some(r => r.wager === blind / 2)) return;
  const active = view.ranges.filter(r => r.preflop !== 'wide');
  if (!active.length || active.some(r => r.limpers || r.wager !== view.target || !r.stack)) return;
  return { ...view, heroBlind:blind, heroBet:blind, dealer:false, cutoff:false, inPosition:false,
    legal:{ ...view.legal, call:view.target - blind }, pendingRaise:false, playersBehind:0,
    bothBlindsBehind:false, opponents:active.length,
    effectiveStack:Math.min(view.legal.max - blind, Math.max(...active.map(r => r.stack))),
    ranges:active.map(r => ({ ...r, actsBeforeHero:false, canReraise:false })) };
}

export function advise(view, strategy, language = 'pl') {
  const decide = state => decision(state, strategy, language);
  const result = decide(view);
  if (view.board.length) return result;
  const l = (key, ...args) => lesson(language, key, ...args);
  const three = view.threeBet;
  if (three?.without && view.canBetLater && view.legal.raise) {
    const alternative = decide({...three.without, cards:view.cards});
    if (alternative.move !== result.move || alternative.amount !== result.amount ||
        (result.move === 'call' && view.legal.call !== three.without.legal.call)) {
      result.reason += '\n' + l('withoutThree', three.second, three.first, three.amount, alternative.action);
      if (alternative.move === 'raise' && alternative.amount === view.target && result.move !== 'raise') {
        result.reason += ' ' + l('sameChips', view.legal.call);
      } else if (alternative.move === 'call' && three.without.legal.call < view.legal.call) {
        result.reason += ' ' + l('cheaperThree');
      }
      return result;
    }
  }
  if (result.speculative && result.move === 'fold' && !result.compared) {
    const blind = closingBlind(view);
    if (blind && decide(blind).move === 'call') {
      result.reason += '\n' + l('closeFromBB', blind.legal.call, blind.pot);
      return result;
    }
  }
  if (result.speculativeOpen && result.move === 'fold') {
    // Re-evaluate the actual cards with only the blinds left, without
    // carrying over reads about players who would no longer be involved.
    const button = decide(compareOpening(view, 2));
    if (button.move === 'raise') result.why += ' ' + l('buttonChoice', button.action);
    return result;
  }
  if (result.borderline && view.cards[0] % 13 !== view.cards[1] % 13) return result;
  const comparison = contrast(view, handShape(view.cards), result, l, decide, openingHand);
  if (comparison) result.reason += '\n' + comparison;
  return result;
}

// Chart cells and hypothetical examples stop here. Only the live hand needs
// to search for a contrasting decision.
export function decision(view, strategy, language = 'pl', simulate = showdownEquity) {
  const {
    cards, board, opponents, playersBehind, legal, pot, target, profiles = [], ranges = [],
    unopened, dealer, inPosition = dealer || playersBehind === 0, effectiveStack = Infinity, canBetLater = true,
    pendingRaise = playersBehind > 0, preflopStage
  } = view;
  const l = (key, ...args) => lesson(language, key, ...args);
  const t = copy[language];
  const calledBlind = preflopStage === 'limp' || ranges.some(range => range.preflop === 'call');
  if (!board.length && target === tableBlind(view) && calledBlind && !ranges.some(range => range.preflop === 'raise')) {
    const advice = afterLimp(view, strategy, l, t, language);
    if (advice) return advice;
  }
  if (!board.length && (ranges.some(r => r.preflop === 'raise') || target > tableBlind(view) ||
      ['open','reraise','short-all-in'].includes(preflopStage))) {
    // Older snapshots can lack the action history. Keep a single unknown
    // aggressor rather than treating every waiting player as a caller.
    const facing = ranges.length ? view : { ...view, ranges: [
      { preflop:'raise', current:'wide', raiseLevel:preflopStage === 'reraise' ? 2 : 1 }
    ] };
    return againstRaise(facing, strategy, l, t, showdownEquity, language);
  }
  const call = t.call + ' ' + legal.call;
  // A full-price unopened decision uses only the opening chart. Don't hold
  // up the deal simulating a showdown whose result is never displayed or used.
  const useOpeningChart = unopened && legal.call >= target && legal.raise && !legal.check;
  const live = board.length ? ranges : ranges.filter(r => r.preflop !== 'wide' || r.stack === 0);
  const count = board.length || !ranges.length ? opponents : Math.max(1, live.length);
  const equity = useOpeningChart ? null : simulate(cards, board, count, 1024, live);
  const odds = legal.call ? legal.call / (pot + legal.call) : 0;
  const raiseRisk = pendingRaise && canBetLater;
  const futureStreets = board.length < 5 && canBetLater;
  const realization = futureStreets ? (inPosition ? .94 : .85) - Math.min(.09, (count - 1) * .025) : 1;
  const risk = raiseRisk ? .025 : 0;
  const stackRisk = futureStreets && !inPosition && effectiveStack > 5 * pot ? .015 : 0;
  let readRisk = 0;
  const explanation = [];
  if (board.length && futureStreets) explanation.push(l(inPosition ? 'last' : 'earlier'));
  if (board.length && raiseRisk) explanation.push(l('risk'));
  const opening = !board.length && unopened && legal.raise && !legal.check;
  let openingStyle = 'base';
  let openingEvidence;
  const adjustable = opening && canBetLater && Math.min(effectiveStack, legal.max) >= 10 * target &&
    ranges.every(r => (r.stack ?? Infinity) >= 3 * target);
  if (strategy === 'exploit' && opening) {
    const history = ranges.length ? ranges.map(r => r.profile) : profiles;
    const read = responseRead(history, 'vsOpen');
    if (history.length !== playersBehind || !read.enough) explanation.push(l('base'));
    else if (adjustable) {
      openingStyle = read.style;
      openingEvidence = l('responses', read.folds, read.total, read.raises);
    }
  } else if (board.length && strategy === 'exploit') {
    const observed = (ranges.length ? ranges.map(range => range.profile) : profiles)
      .filter(profile => profile && profile.decisions >= 8);
    if (observed.length) {
      const aggression = observed.reduce((sum, profile) => sum + profile.raises / profile.decisions, 0) / observed.length;
      const facingRaise = ranges.some(range => range.current === 'raise');
      if (legal.call && facingRaise) readRisk = aggression < .12 ? .025 : aggression > .25 ? -.015 : 0;
      explanation.push(l('observed', percent(aggression)));
    } else explanation.push(l('base'));
  }
  const threshold = odds + risk + stackRisk + readRisk;
  const depth = legal.max / tableBlind(view);
  if (opening && depth <= 8) openingStyle = 'short';
  const modeled = ranges.some(range => range.preflop !== 'wide' || range.current !== 'wide');
  const metrics = useOpeningChart ? l('chartUse') : [
    legal.call ? l('price', legal.call, pot, pot + legal.call) + ' '
      + l('formula', legal.call, pot + legal.call, percent(odds)) + ' ' + l('breakEven') : l('free'),
    l(board.length === 5 ? 'show' : board.length ? 'outs' : 'practice'),
    l('sample'), modeled && l('weighted'),
    l('active') + ' · ' + count + '.',
    l('equity') + ' · ' + percent(equity) + '.',
    legal.call && stackRisk && Number.isFinite(effectiveStack) && l('cost', effectiveStack),
  ].filter(Boolean).join(' ');
  const metricsTitle = l(useOpeningChart ? 'raiseQ' : legal.call ? 'callQ' : 'estimate');
  const explainCall = move => {
    const verdict = explainPrice(view, move, equity, threshold / realization, l);
    return futureStreets || raiseRisk ? verdict + ' ' + l('whyRisk') : verdict;
  };
  const result = (move, reason, why, amount) => ({
    why,
    move, action: move === 'call' ? call : move === 'raise' ? l('raiseTo', amount)
      : move === 'bet' ? t.bet + ' ' + amount : t[move], metrics, metricsTitle, openingStyle,
    reason: [reason, ...explanation].join(' '), amount });

  if (opening) {
    const hand = handShape(cards);
    const complete = legal.call < target;
    const raise = openingHand(cards, playersBehind, openingStyle);
    const passive = complete && equity * realization >= threshold ? 'call' : 'fold';
    const move = raise ? 'raise' : passive;
    const short = openingStyle === 'short';
    const amount = short ? legal.max : suggestedTotal(view, target * (depth <= 20 || strategy === 'small' ? 2 : 2.5));
    // A close decision means a change in observed resistance can change the
    // action. The SB can complete instead of folding. Never offer an illegal raise.
    const borderline = adjustable && openingHand(cards, playersBehind, 'wide') &&
      !openingHand(cards, playersBehind, 'tight');
    const kingQueen = hand.high === 13 && hand.low === 12 && !hand.suited;
    const ordinary = !short && !complete && !ranges.some(r => r.stack === 0);
    const speculative = ordinary && speculativeOpening(hand, playersBehind, l);
    const broadway = ordinary && broadwayOpening(hand,playersBehind,openingStyle,l,language);
    const example = speculative || broadway;
    const reason = [example ? example.draw : kingQueen ? l('kingQueen') : handLesson(hand, borderline ? 'raise' : move, l)];
    if (dealer) reason.push(l('dealer'), l('last'));
    else if (complete) reason.push(l('blindPrice', target - legal.call, legal.call));
    else {
      if (!example) reason.push(behindText(playersBehind, language, l));
      if (move === 'fold' && (hand.high === hand.low || borderline)) reason.push(l('fieldRisk'));
    }
    if (openingEvidence && !speculative && !(broadway && borderline && openingStyle === 'tight')) {
      reason.push('\n' + openingEvidence);
      if (openingStyle !== 'base' && !borderline) reason.push(l(openingStyle === 'wide' ? 'openWide' : 'openTight'));
    }
    if (short) reason.push(l(raise ? 'shortOpen' : 'shortFold', depth.toLocaleString(language)));
    else if (raise) {
      if ((!speculative || openingStyle === 'wide') && !ranges.some(r => r.stack === 0)) reason.push(l('openPrize', amount, pot));
      if (depth <= 20) explanation.push(l('compactOpen', depth.toLocaleString(language)));
    } else if (complete) {
      if (move === 'call') reason.push(l('seeFlop', legal.call));
      if (raiseRisk) reason.push(l('risk'));
    } else if (!speculative && !dealer && pendingRaise && hand.high !== hand.low) reason.push(l('avoidCall', legal.call));

    const why = [];
    if (speculative) {
      why.push(behindText(playersBehind, language, l), speculative.strength, speculative.risk);
      if (openingEvidence) why.push(openingEvidence);
      if (!raise && pendingRaise) why.push(l('speculativeEntry', legal.call));
      if (raise && openingStyle !== 'wide') {
        why.push(l('openPrize', amount, pot));
        if (borderline) why.push(l('edgePressure'));
      }
    } else if (broadway) {
      why.push(behindText(playersBehind, language, l), handStrength(hand, l));
      if (raise && broadway.offsuit) why.push(broadway.offsuit);
      why.push(broadway.risk);
      if (!raise && openingEvidence) why.push(openingEvidence);
      if (raise && borderline && openingStyle !== 'wide') why.push(l('edgePressure'));
    } else if (complete && !raise) why.push(explainCall(move));
    else if (short) why.push(raise ? handStrength(hand, l) : handRisk(hand, l),
      l(raise ? 'shortOpen' : 'shortFold', depth.toLocaleString(language)));
    else if (raise) {
      why.push(handStrength(hand, l) || (playersBehind <= 2 ? l('whyLate') : behindText(playersBehind, language, l)),
        ranges.some(r => r.stack === 0) ? l('sideValue', amount) : l('openPrize', amount, pot));
    } else {
      why.push(handRisk(hand, l), playersBehind > 2 ? behindText(playersBehind, language, l) : l('weakEntry'));
      if (playersBehind > 2) why.push(l('fieldRisk'));
    }
    if (borderline && openingEvidence && openingStyle !== 'base' && !(speculative && !raise)) {
      why.push(l(openingStyle === 'wide' ? 'openWide' : 'openTight'));
    }
    const hint = result(move, reason.join(' '), why.filter(Boolean).join(' '), raise ? amount : undefined);
    if (speculative) hint.speculativeOpen = true;
    if (broadway?.offsuit && raise) hint.compared = true;
    if (openingEvidence) hint.evidence = openingEvidence;
    if (borderline) {
      hint.borderline = true;
      hint.alternative = raise ? (passive === 'call' ? call : t.fold) : l('raiseTo', amount);
      hint.reason += '\n' + l(raise ? 'edgeRaise' : 'edgePass', hint.alternative);
    }
    return hint;
  }

  // Forced bets and incomplete limps with a committed player.
  if (!board.length) {
    const hand = handShape(cards);
    const { high, low } = hand;
    if (legal.raise && ((high === low && high >= 11) || (high === 14 && low === 13))) {
      const amount = suggestedTotal(view, 3 * target);
      return result('raise', handLesson(hand, 'raise', l) + ' ' + l('sideValue', amount),
        handStrength(hand, l) + ' ' + l('sideValue', amount), amount);
    }
    if (legal.check) return result('check', handLesson(hand, 'check', l) + ' ' + l('free'), l('free'));
    const move = equity * realization >= threshold ? 'call' : 'fold';
    const reason = [handLesson(hand, move, l), priceLesson({ ...view, pendingRaise, canBetLater }, move, equity, l)];
    return result(move, reason.join(' '), explainCall(move));
  }
  const raiseThreshold = Math.max(1 / (opponents + 1) + (strategy === 'small' ? .23 : .17), threshold + .20,
    legal.call ? .50 : 0);
  if (board.length && legal.raise && equity >= raiseThreshold) {
    const size = strategy === 'small' ? .30 : strategy === 'exploit' ? .55 : .50;
    const amount = suggestedTotal(view, target + pot * size);
    return result(legal.check ? 'bet' : 'raise',
      l('value') + (strategy === 'small' ? ' ' + l('small') : ''), l('whyBet', percent(equity)), amount);
  }
  if (legal.check) return result('check', l('free'), legal.raise ? l('whyCheck', percent(equity)) : l('free'));
  const adjusted = equity * realization;
  const comparison = l(adjusted >= threshold ? 'enough' : 'insufficient');
  const adjustment = realization < 1 || threshold !== odds
    ? ' ' + l('adjust', percent(adjusted), percent(threshold)) : '';
  const move = adjusted >= threshold ? 'call' : 'fold';
  return result(move, comparison + adjustment, explainCall(move));
}
