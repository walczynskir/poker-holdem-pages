import { commitment, preflopSize } from './commitment.js?v=0.76.0';
import { analysePostflop } from './postflop.js?v=0.76.0';
import { explainPostflop } from './postflop-lesson.js?v=0.76.0';
import { openingHand, handShape } from './opening-ranges.js?v=0.76.0';
export { openingHand };
import { rank, chartCode, cardsOf, borderlineTraits, offsuitExample, broadwayOpening, speculativeOpening, compareOpening, explainPrice, callStrength, handStrength, handRisk, behindText, contrast, handLesson, priceLesson } from './preflop-lesson.js?v=0.76.0';
import { explainPlan } from './preflop-plan.js?v=0.76.0';
import { showdownEquity } from './equity.js?v=0.76.0';
export { showdownEquity };
import { suggestedTotal, againstRaise } from './preflop.js?v=0.76.0';
import { responseRead } from './tendencies.js?v=0.73.0';
import { lesson } from './lessons.js?v=0.76.0';
import { copy } from './strings.js?v=0.70.1';
import { ranks, stakes, tableBlind } from './engine.js?v=0.76.0';

// A full buy-in is 100 BB. Keep the lower stakes on a tie.
export function recommendBlind(chips) {
  const distance = bb => Math.abs(chips / bb - 100);
  return stakes.reduce((best, bb) => distance(bb) < distance(best) ? bb : best);
}

const percent = value => Math.round(value * 100) + '%';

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
  let size = suggestedTotal(view, (base + count) * target);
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
  if (raise) size = preflopSize(view,strategy,size);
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
  const why = raise ? [handStrength(hand, l), l('isolate', size, pot),
      legal.check ? l('freeRaise') : l('limpAlternative', legal.call)]
    : legal.check ? [l('freeFlop')]
    : call ? [callStrength(hand, l), l('cheapLook', legal.call, pot),
      pressure && singleLate && l('pressureBehind')]
    : [handRisk(hand, l), l('limpCost', legal.call), l('weakEntry')];
  return { why:why.filter(Boolean).join(' '), move, action, amount: raise ? size : undefined, reason: [reason.join(' '), ...tips].join('\n'),
    limp: { context, position }, metrics: details.join(' '),
    metricsTitle: l(raise ? 'isoMath' : 'callQ') };
}

// Each choice uses exactly the recommendation that would appear on the bulb.
// Reuse the postflop sample unless observed shoves change the range.
export function compareAdvice(view, language = 'pl') {
  const analysis = view.board.length ? analysePostflop(view) : null;
  const evaluate = mode => {
    if (!analysis) return advise(view,mode,language);
    const adjust=mode==='exploit' && view.ranges?.some(r=>r.shoveSpot);
    return explainPostflop(adjust ? analysePostflop(view,1024,mode) : analysis,mode,language);
  };
  const gto = evaluate('gto');
  const exploit = evaluate('exploit');
  const small = evaluate('small');
  const same = other => other.move === gto.move && other.amount === gto.amount;
  const l = key => lesson(language, key);
  const differences = [];
  if (!same(small)) {
    if (small.move === gto.move) {
      differences.push(small.amount < gto.amount ? l('smallSize') : 'Small Ball · '+small.action);
    } else if (['raise','bet'].includes(gto.move)) differences.push(l('smallControl'));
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
  return { ...view, heroBlind:blind, heroBet:blind, heroTotal:blind, heroOrder:1,
    deadChips:[...(view.deadChips ?? []),blind/2], dealer:false, cutoff:false, inPosition:false,
    legal:{ ...view.legal, call:view.target - blind }, pendingRaise:false, playersBehind:0,
    bothBlindsBehind:false, opponents:active.length,
    effectiveStack:Math.min(view.legal.max - blind, Math.max(...active.map(r => r.stack))),
    ranges:active.map(r => ({ ...r, actsBeforeHero:false, canReraise:false })) };
}

// Replay a different full 3-bet only when no one matched it and the
// alternate price fits both stacks. Preserve the chips already committed.
function resizedThree(view, move) {
  const { threeBet, target, legal, heroBet, pot, ranges } = view;
  if (!threeBet || !legal.raise || !view.canBetLater || move === 'raise') return;
  const size = threeBet.amount * (move === 'call' ? 4 : 2);
  const bettor = ranges.find(r => r.aggressor);
  const change = size - target;
  if (!bettor || change >= bettor.stack || size >= legal.max ||
      (move === 'call' ? change <= 0 : change >= 0)) return;
  const min = size + (size - threeBet.amount);
  const pending = r => r.wager < size && r.wager + r.stack > size;
  // A different price could change the opener's right to raise. Skip
  // examples that would need a new side pot or a change to that right.
  if (ranges.some(r => r !== bettor && (r.wager+r.stack <= size || pending(r) !== r.canReraise))) return;
  return {...view, target:size, pot:pot+change, fullRaiseMin:min,
    legal:{...legal,call:size-heroBet,min:Math.min(min,legal.max)},
    ranges:ranges.map(r=>r===bettor ? {...r,wager:size,contributed:size,actedAt:size,stack:r.stack-change} : r)};
}

export function advise(view, strategy, language = 'pl') {
  const decide = state => decision(state, strategy, language);
  const result = decide(view);
  if (view.board.length) return result;
  const l = (key, ...args) => lesson(language, key, ...args);
  if (result.comparison?.shove) return result;
  explainPlan(view, result, l);
  if (result.move==='raise' && result.amount===view.legal.max && view.fullRaises) {
    const c=commitment(view);
    if (c?.total===result.amount) result.why+=' '+l('sprRaise',c.afterCall,c.behind,
      c.spr.toLocaleString(language,{maximumFractionDigits:2}));
  }
  const three = view.threeBet;
  const resized = resizedThree(view, result.move);
  if (resized) {
    const other = decide(resized);
    if (other.move !== result.move) {
      result.why += ' ' + l('resizeThree', three.second, resized.target, resized.legal.call, other.action);
    }
  }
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
  const hand = handShape(view.cards);
  const closeUnpaired = result.borderline && hand.high !== hand.low;
  if (result.move === 'fold' && (result.speculativeOpen || closeUnpaired)) {
    // Re-evaluate the exact cards on the button without taking reads from
    // seats that would no longer be involved. A blind is not a later seat.
    if (view.playersBehind > 2) {
      const button = decide(compareOpening(view, 2));
      if (button.move === 'raise') {
        const change = l('buttonChoice', button.action);
        if (result.speculativeOpen) result.why += ' ' + change;
        else result.plan = change;
      }
    }
    if (!result.plan && !result.speculativeOpen && !hand.suited) {
      const cards = cardsOf(hand.high,hand.low,true);
      const suited = decide({...view,cards});
      if (suited.move === 'raise') result.plan = l('sameSpot',chartCode(cards),suited.action);
    }
    return result;
  }
  if (closeUnpaired) return result;
  const comparison = contrast(view, hand, result, l, decide, openingHand);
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
  if (board.length) return explainPostflop(analysePostflop(view,1024,strategy),strategy,language);
  const l = (key, ...args) => lesson(language, key, ...args);
  const t = copy[language];
  // The hero has already covered the blind on entry. A check here
  // passes action to the seats behind, including the actual big blind.
  if (view.entryBlind && legal.check) {
    const hand = handShape(cards);
    const raise = legal.raise && openingHand(cards, playersBehind, 'tight');
    const amount = raise ? suggestedTotal(view, target * (strategy==='small' ? 2.5 : 3)) : undefined;
    const move = raise ? 'raise' : 'check';
    const why = [raise ? handStrength(hand,l) : l('free'), raise && l('isolate',amount,pot),
      pendingRaise && l('risk')].filter(Boolean).join(' ');
    return {move,amount,action:raise ? l('raiseTo',amount) : t.check,why,reason:handLesson(hand,move,l)};
  }
  const calledBlind = preflopStage === 'limp' || ranges.some(range => range.preflop === 'call');
  if (target === tableBlind(view) && calledBlind && !ranges.some(range => range.preflop === 'raise')) {
    const advice = afterLimp(view, strategy, l, t, language);
    if (advice) return advice;
  }
  if ((ranges.some(r => r.preflop === 'raise') || target > tableBlind(view) ||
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
  const headsUp = !!view.headsUpButton && playersBehind === 1;
  const useOpeningChart = unopened && (legal.call >= target || headsUp) && legal.raise && !legal.check;
  const live = ranges.filter(r => r.preflop !== 'wide' || r.stack === 0);
  const count = !ranges.length ? opponents : Math.max(1, live.length);
  const equity = useOpeningChart ? null : simulate(cards, board, count, 1024, live);
  const odds = legal.call ? legal.call / (pot + legal.call) : 0;
  const raiseRisk = pendingRaise && canBetLater;
  const futureStreets = canBetLater;
  const realization = futureStreets ? (inPosition ? .94 : .85) - Math.min(.09, (count - 1) * .025) : 1;
  const risk = raiseRisk ? .025 : 0;
  const stackRisk = futureStreets && !inPosition && effectiveStack > 5 * pot ? .015 : 0;
  const explanation = [];
  const opening = unopened && legal.raise && !legal.check;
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
  }
  const threshold = odds + risk + stackRisk;
  const depth = legal.max / tableBlind(view);
  if (opening && depth <= 8) openingStyle = 'short';
  const modeled = ranges.some(range => range.preflop !== 'wide' || range.current !== 'wide');
  const metrics = useOpeningChart ? l('chartUse') : [
    legal.call ? l('price', legal.call, pot, pot + legal.call) + ' '
      + l('formula', legal.call, pot + legal.call, percent(odds)) + ' ' + l('breakEven') : l('free'),
    l('practice'),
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
    const opens = style => openingHand(cards, playersBehind, style, headsUp);
    const raise = opens(openingStyle);
    const passive = complete && !headsUp && equity * realization >= threshold ? 'call' : 'fold';
    const move = raise ? 'raise' : passive;
    const standard = suggestedTotal(view, target * (depth <= 20 || strategy === 'small' ? 2 : 2.5));
    const amount = openingStyle==='short' ? legal.max : raise ? preflopSize(view,strategy,standard) : standard;
    const short = openingStyle==='short' || raise && amount===legal.max;
    // A close decision means a change in observed resistance can change the
    // action. The SB can complete instead of folding. Never offer an illegal raise.
    const borderline = !short && adjustable && opens('wide') && !opens('tight');
    const kingQueen = hand.high === 13 && hand.low === 12 && !hand.suited;
    const ordinary = !short && !complete && !ranges.some(r => r.stack === 0);
    const speculative = ordinary && speculativeOpening(hand, playersBehind, l);
    const broadway = ordinary && broadwayOpening(hand,playersBehind,openingStyle,l,language);
    const offsuit = ordinary && playersBehind<=5 && offsuitExample(hand,language,l);
    const example = speculative || broadway;
    const reason = [borderline && hand.high === 14 ? l('aceCaution',rank(hand.low))
      : offsuit && hand.low>=10 && (raise || borderline) ? l('whyHigh')
      : example ? example.draw : kingQueen ? l('kingQueen') : handLesson(hand, borderline ? 'raise' : move, l)];
    if (headsUp) reason.push(l('blindPrice',target-legal.call,legal.call));
    else if (dealer) reason.push(l('dealer'), l('last'));
    else if (complete) reason.push(l('blindPrice', target - legal.call, legal.call));
    else {
      if (!example && !offsuit && (!borderline || hand.high === hand.low)) reason.push(behindText(playersBehind, language, l));
      if (move === 'fold' && (hand.high === hand.low || borderline)) reason.push(l('fieldRisk'));
    }
    if (openingEvidence && !borderline && !speculative && !headsUp) {
      reason.push('\n' + openingEvidence);
      if (openingStyle !== 'base') reason.push(l(openingStyle === 'wide' ? 'openWide' : 'openTight'));
    }
    if (short) reason.push(l(raise ? 'shortOpen' : 'shortFold', depth.toLocaleString(language)));
    else if (raise) {
      if (!borderline && broadway?.offsuit) reason.push(broadway.offsuit);
      if (depth <= 20) explanation.push(l('compactOpen', depth.toLocaleString(language)));
    } else if (complete) {
      if (move === 'call') reason.push(l('seeFlop', legal.call));
      if (raiseRisk && !borderline) reason.push(l('risk'));
    }

    const why = [];
    if (borderline) {
      if (openingEvidence) why.push(openingEvidence);
      if (openingStyle !== 'base') why.push(l(openingStyle === 'wide' ? 'openWide' : 'openTight'));
      if (complete) {
        why.push(dealer ? l('duelButton') : l('firstAfterFlop'));
        why.push(raise ? l('edgeBlind', legal.call, amount, pot) : headsUp ? l('weakEntry') : explainCall(move));
      } else if (raise) why.push(l('edgeOpen', amount, pot, legal.call));

      const position = complete ? '' : behindText(playersBehind,language,l);
      const foldRisk = move === 'fold' && !complete && openingStyle === 'base' && !speculative && hand.high !== hand.low;
      const fullFold = raise && !complete && playersBehind < 8 && openingStyle === 'base' && !openingHand(cards,8);
      const traits = borderlineTraits(cards, hand, example, offsuit, raise, l);
      const context = [position, fullFold && !hand.suited && l('fullTableFold'), dealer && !complete && l('last'),
        foldRisk && l(playersBehind > 2 ? 'fieldRisk' : 'weakEntry')];
      why.push([...context, traits].filter(Boolean).join(' '));
      if (raise) {
        if (fullFold && hand.suited) why.push(l('fullTableFold'));
        if (broadway?.offsuit) reason.push(broadway.offsuit);
        if (!complete && hand.suited && !broadway && !openingHand(cardsOf(hand.high,hand.low),playersBehind,openingStyle)) {
          why.push(l('offSuitFold',rank(hand.high)+'–'+rank(hand.low)));
        }
        if (!complete && (!fullFold || hand.high===hand.low) && openingStyle !== 'wide' &&
            pendingRaise && ranges.some(r => r.stack + r.wager > amount)) why.push(l('edgePressure',amount));
      } else if (!complete && pendingRaise) {
        why.push(l(speculative ? 'speculativeEntry' : 'edgeCallRisk', legal.call));
      }
    } else if (headsUp) {
      if (openingEvidence) why.push(openingEvidence);
      why.push(l('duelButton'), raise ? l('edgeBlind',legal.call,amount,pot) : l('weakEntry'));
      if (!raise && openingStyle==='tight') why.push(l('openTight'));
    } else if (offsuit && raise) {
      if (openingEvidence) why.push(openingEvidence);
      why.push(l('edgeOpen',amount,pot,legal.call));
      const compareFull = !openingHand(cards,8,openingStyle);
      why.push(behindText(playersBehind,language,l) + (compareFull ? ' ' + l('fullTableFold') : ''), offsuit);
    } else if (speculative) {
      why.push(behindText(playersBehind, language, l), speculative.strength, speculative.risk);
      if (openingEvidence) why.push(openingEvidence);
      if (!raise && pendingRaise) why.push(l('speculativeEntry', legal.call));
      if (raise) why.push(l('edgeOpen', amount, pot, legal.call));
    } else if (broadway) {
      why.push(behindText(playersBehind, language, l), handStrength(hand, l));
      if (raise) why.push(l('edgeOpen', amount, pot, legal.call));
      else why.push(broadway.risk, l('weakEntry'));
    } else if (complete && !raise) why.push(explainCall(move));
    else if (short) why.push(raise ? handStrength(hand, l) : handRisk(hand, l),
      l(raise ? 'shortOpen' : 'shortFold', depth.toLocaleString(language)));
    else if (raise) {
      const strength = hand.high === hand.low && hand.high >= 10 ? l('bigPair') : handStrength(hand, l);
      why.push(strength || l('whyLate'), ranges.some(r => r.stack === 0) ? l('sideValue', amount)
        : complete ? l('edgeBlind', legal.call, amount, pot) : l('edgeOpen', amount, pot, legal.call));
    } else {
      why.push(handRisk(hand, l), playersBehind > 2 ? behindText(playersBehind, language, l) : l('weakEntry'));
      if (playersBehind > 2) why.push(l('fieldRisk'), l('weakEntry'));
    }
    const hint = result(move, reason.join(' '), why.filter(Boolean).join(borderline ? '\n' : ' '), raise ? amount : undefined);
    if (broadway && raise && !borderline) hint.plan = broadway.risk;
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
  {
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
}
