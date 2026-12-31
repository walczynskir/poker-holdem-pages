import { shoveRange } from './shove-range.js?v=0.76.0';
import { preflopSize } from './commitment.js?v=0.76.0';
import { handShape } from './opening-ranges.js?v=0.76.0';
export { handShape };
import { blindDefence } from './blind-defence.js?v=0.73.0';
import { chartCode, explainPrice, callStrength, handRisk, handStrength, behindText, handLesson, priceLesson, rank } from './preflop-lesson.js?v=0.76.0';
import { tableBlind } from './engine.js?v=0.76.0';
import { responseRead, shoveRead } from './tendencies.js?v=0.73.0';
import { readOpener, readThreeBet } from './preflop-reads.js?v=0.57.0';

import { suggestedTotal, shortReply, actionValues } from './action-values.js?v=0.76.0';
export { suggestedTotal };

// Players who can still fold are a reason to be selective, not opponents
// guaranteed to reach showdown. Count only matched wagers and all-ins here.
function situation(view, strategy) {
  const { ranges, playersBehind, target, preflopStage, legal } = view;
  const raisers = ranges.filter(r => r.preflop === 'raise');
  const opener = raisers.find(r => r.aggressor) || raisers.slice().sort((a,b) =>
    (b.raiseLevel || 0) - (a.raiseLevel || 0))[0] || ranges[0];
  const short = preflopStage === 'short-all-in';
  const level = view.fullRaises ?? Math.max(preflopStage === 'reraise' ? 2 : 1,
    ...raisers.map(r => r.raiseLevel || 0));
  const isolation = !!opener.limpers?.length;
  // Zero is a valid seat index for a big blind raising after limps. Keep
  // the existing baseline range for these pots until we have relevant reads.
  const behind = !isolation && opener.behindAtOpen != null ? opener.behindAtOpen : opener.early ? 5 : 3;
  const read = strategy === 'exploit' && level === 1 && !short && opener.behindAtOpen != null
    ? readOpener(opener.reads, opener.behindAtOpen, isolation) : null;
  const three = view.threeBet;
  const reRead = strategy === 'exploit' && three && three.amount <= 5 * tableBlind(view)
    ? readThreeBet(opener.reads, three.behind) : null;
  const first = raisers.find(r => r.raiseLevel === 1);
  const tightFirst = reRead && first && readOpener(first.reads, three.behind).tight;
  const initial = view.firstOpen ?? three?.amount ?? (view.heroRaised ? view.heroBet : 0);
  const firstBehind = view.firstBehind ?? three?.behind ?? first?.behindAtOpen;
  const smallThree = level === 2 && initial > 0 && target <= 2 * initial && target <= 6 * tableBlind(view);
  const lateThree = firstBehind <= 3 && !opener.early;
  const largeThree = level === 2 && (target > 12 * tableBlind(view) || initial > 0 && target >= 4 * initial);
  const active = ranges.filter(r => r === opener || r.stack === 0 ||
    (r.wager != null ? r.wager >= target : r.preflop === 'call'));
  const modelBehind = read?.wide ? Math.min(behind, 2) : read?.tight ? 5 : behind;
  // Put the opener first so rotating seats cannot change the simulated deal.
  const jam = strategy==='exploit' && shoveRead(opener,false);
  const jamRange = shoveRange(view,opener,strategy);
  const modeled = [{ ...opener, jamRange, modelBehind, wider: !!read?.wide, threeRead:reRead, smallThree, lateThree, largeThree }];
  for (const r of active) if (r !== opener) {
    modeled.push(level === 1 && !short && r.preflop === 'call' && r.wager === target
      ? { ...r, calledOpen:true, earlyOpen:modelBehind >= 5 } : r);
  }
  const afterOpener = opener.actsBeforeHero ?? (view.inPosition || legal.call === target);
  const pending = view.pendingRaise ?? playersBehind > 0;
  const blind = tableBlind(view);
  const invested = view.heroBet ?? Math.max(0, target - legal.call);
  const effective = Math.min(legal.max ?? Infinity, target + (opener.stack ?? Infinity));
  return { opener, jam, short, level, behind, read, reRead, tightFirst, modeled, pending, blind, invested, effective,
    initial, smallThree, lateThree, largeThree, firstBehind, afterOpener, callers: active.length - 1, wide: modelBehind <= 2,
    early: modelBehind >= 5, allIn: view.canBetLater === false || active.some(r => r.stack === 0) };
}

// A small pair can win a large pot with a set. Low suited cards make
// weaker flushes, and a gap removes some of the possible straights.
function speculativeKind({ high, low, suited }) {
  if (high === low) return high < 9 ? 'pair' : null;
  if (!suited || low >= 10) return null;
  if (high === 14) return 'ace';
  if (high >= 5 && high - low === 1) return 'connected';
  return high >= 6 && high - low === 2 ? 'gap' : null;
}

function speculativeCall(view, spot, kind, strategy, equity) {
  const { legal, pot, target, playersBehind, inPosition } = view;
  const { blind, pending, invested, callers, modeled, early, opener } = spot;
  const price = legal.call / (pot + legal.call);
  const close = !pending && invested >= blind;
  const fold = { move:'fold', kind };
  // Only money still available from a committed opponent can pay us
  // after the flop. Count the largest single match, never a sum of stacks.
  const behind = Math.min((legal.max ?? Infinity) - target, Math.max(...modeled.map(r => r.stack ?? 0)));
  const depth = behind / legal.call;
  const needed = kind === 'pair' ? 12 : kind === 'gap' ? 25 : 18;
  if (!close) {
    if (depth < needed) return { ...fold, shallow:true };
    if (target > 3 * blind) return { ...fold, costly:true };
    if (playersBehind > 3 || (!invested && !callers && playersBehind > 2)) return fold;
    if (kind === 'gap' && (early || !inPosition)) return fold;
  }
  // A bounded allowance for future winnings, not a free pass whenever
  // someone has called. A closing BB defence can stand on price alone.
  const allowance = { pair:.085, ace:.045, connected:.035, gap:.01 }[kind];
  const credit = Math.min(1, depth / (2 * needed)) * allowance * (close && !inPosition ? .5 : 1);
  const margin = pending ? .015 * Math.min(playersBehind, 4) + (invested ? .03 : 0) : inPosition ? .015 : .04;
  const threshold = price + margin - credit;
  if (equity(threshold) < threshold) return { ...fold, threshold };
  if (strategy === 'exploit' && pending && !opener.limpers?.length) {
    for (const r of view.ranges) {
      if (!r.canReraise) continue;
      const stats = responseRead([r.profile], 'vsOpen');
      if (stats.enough && stats.raises / stats.total >= .25 && equity(threshold + .06) < threshold + .06) {
        return { ...fold, threshold:threshold + .06, pressure:{ name:r.name, ...stats } };
      }
    }
  }
  return { move:'call', kind, threshold };
}

// A full, live 3-bet. Only model opponents who have matched the price.
// Reserve a margin for acting first, a potential 4-bet and shallow stacks.
// These are teaching heuristics, not solved frequencies or raw pot odds.
function respondToThree(view, spot, hand, strategy, equity, raise) {
  const { legal, target, pot, heroRaised, playersBehind, inPosition } = view;
  const { pending, effective, blind, reRead, tightFirst, smallThree, lateThree,
    largeThree, firstBehind, afterOpener, callers } = spot;
  const { high,low,suited } = hand;
  const pair = high === low;
  const ak = high === 14 && low === 13;
  const cold = !heroRaised;
  const wide = reRead?.wide && !tightFirst;
  const tight = tightFirst || reRead?.tight;
  const price = legal.call / (pot + legal.call);
  const room = (effective - target) / legal.call;
  const normal = target <= 15 * blind;
  // Keep the strongest pairs in the value range. Against a large or rare
  // re-raise avoid automatically committing queens and ace-king.
  const value = pair && high >= 13 || (normal && !tight && !largeThree &&
    (pair && high === 12 || ak && (cold || suited || !afterOpener || effective <= 45 * blind)));
  if (value) return raise((smallThree ? 3 : afterOpener ? 2.25 : 2.5) + .5 * callers);

  const strong = pair && high >= 12 || ak;
  const broadway = suited && high >= 11 && low >= 10;
  const aceQueen = high === 14 && low === 12;
  const deepPair = pair && room >= 15 && price <= .30;
  // Calling two raises cold is different from defending our own open.
  // Don't pay a full early 3-bet with a speculative hand simply because
  // we have a blind in the pot. Give a genuinely small raise its own price.
  const coldRange = (pair && high >= 10) || (aceQueen && suited) ||
    (smallThree && (deepPair || broadway || aceQueen)) ||
    ((wide || lateThree) && (pair && high >= 9 || suited && high >= 13 && low >= 11));
  const defendRange = pair && (high >= 8 || deepPair) || broadway ||
    aceQueen || (lateThree || wide || smallThree) && (suited && high === 14 ||
      high >= 13 && low >= 11 || suited && high - low <= 2 && low >= 7);
  const fold = {move:'fold'};
  if (!strong && !(cold ? coldRange : defendRange)) return fold;
  if (!strong && cold && !smallThree && (tightFirst || !normal)) return fold;
  if (!strong && cold && !smallThree && !lateThree && !wide && !pair && firstBehind >= 4) return fold;
  if (!strong && room < (cold ? 5 : 2) && (pair ? high < 11 : !aceQueen)) return {...fold,shallow:true};

  const risk = pending ? .035 + .01 * Math.min(playersBehind, 4) : 0;
  const position = inPosition ? .005 : afterOpener ? .015 : .04;
  const action = cold && firstBehind >= 5 && !wide ? .025 : 0;
  const setRisk = pair && high < 9 && cold ? .045 : 0;
  const caution = strategy === 'small' ? .015 : 0;
  const margin = risk + position + action + setRisk + caution + (tightFirst ? .055 : 0);
  const threshold = price + margin;
  const share = equity(threshold);
  return {move:share >= threshold ? 'call' : 'fold', threshold};
}

// Choose a value raise separately from calling. An ace and king can put
// pressure on a normal open without having to beat five hypothetical callers.
function plan(view, spot, hand, strategy, equity) {
  const { legal, target, pot, playersBehind, heroRaised, inPosition } = view;
  const { level, blind, callers, pending, invested, wide, early, afterOpener, read,
    effective, allIn, short, modeled } = spot;
  const { high, low, suited } = hand;
  const pair = high === low;
  const ace = high === 14 && !pair;
  const ak = ace && low === 13;
  const kingsPlus = pair && high >= 13;
  const premium = kingsPlus || ak || pair && high === 12;
  const normal = target <= 5 * blind;
  const late = playersBehind <= 2;
  const deep = effective >= target * 5;
  const cautious = strategy === 'small';
  const price = legal.call / (pot + legal.call);
  const raise = (multiple, bluff = false) => {
    const total = multiple * target;
    const commit = !bluff && premium && total >= legal.max * .50;
    const amount = suggestedTotal(view, commit ? legal.max : total);
    return { move:'raise', amount, multiple, bluff };
  };
  const call = { move:'call' };
  const fold = { move:'fold' };
  const priced = threshold => ({ ...(equity() >= threshold ? call : fold), threshold });
  if (legal.check && !legal.raise) return call;
  // Use actual pot odds when betting stops. A short increase can close
  // raising for some seats, so the engine's legal actions always win.
  if (allIn || short || !legal.raise) {
    if (legal.raise && (kingsPlus || premium && level <= 1 && normal) &&
        (pending || modeled.some(r => r.stack > 0))) return raise(3 + callers);
    if (legal.check || (high === 14 && pair)) return call;
    return priced(price + (pending ? .035 : 0));
  }
  if (level >= 3) {
    if (kingsPlus && (high === 14 || level === 3 && effective <= 150 * blind)) return raise(2.2);
    if (kingsPlus) return call;
    return (ak || pair && high >= 11) && (heroRaised || price < .22)
      ? priced(price + (pending ? .04 : 0)) : fold;
  }
  if (level === 2) return respondToThree(view, spot, hand, strategy, equity, raise);

  // The hero may have limped for exactly one BB. Only forced bets
  // qualify for the defence chart. Older snapshots have no heroBlind.
  const posted = view.heroBlind ?? invested;
  if (posted && posted === invested && (posted === blind || posted === blind / 2)) {
    return blindDefence(view, spot, hand, chartCode(view.cards), strategy, raise);
  }
  const strong = pair ? high >= (wide ? 10 : 11) : ace && low >= (wide && suited ? 11 : 12);
  const value = premium || strong && (!early || suited) && !cautious && (!callers || wide);
  const size = (afterOpener ? 3 : 4) + callers;
  if (kingsPlus || normal && value && (premium || deep)) return raise(size - (cautious ? .5 : 0));
  // A selective light 3-bet needs independent evidence of both a wide
  // opening range and folds to a re-raise. Never bluff into a side pot.
  if (normal && deep && late && afterOpener && !callers && read?.wide && read.foldsOften &&
      ace && (suited && low <= 5 || low >= 10) && legal.max > 2 * size * target) return raise(size, true);
  if (!normal) return premium || strong && !early ? priced(price + .04) : fold;
  // With action behind, require hands that can withstand another raise.
  const suitedBroadway = suited && high >= 11 && low >= 10;
  const kind = speculativeKind(hand);
  const madePair = pair && high >= (early ? 9 : 8);
  if (kind && !madePair) {
    return speculativeCall(view, spot, kind, strategy, equity);
  }
  const playable = strong || madePair ||
    suitedBroadway && (late || low >= 11) || ace && suited && low >= 10 ||
    wide && (late || invested > 0) && (ace && low >= 10 || high === 13 && low === 12);
  if (!playable) return fold;
  if (callers || invested || target > 3 * blind) return priced(price + (pending ? .045 : .015));
  return call;
}

const percent = value => Math.round(value * 100) + '%';

const disconnectedHigh = ({high,low,suited}) => !suited && high >= 10 && high < 14 && high-low > 4;

function explainBlind(view, spot, hand, choice, l) {
  const { legal, pot, target, inPosition } = view;
  const { move, amount, defence, shallow, pressure, costly } = choice;
  const { high, low, suited } = hand;
  const holding = rank(high) + '–' + rank(low);
  const call = legal.call;
  if (pressure) return l('behindRaises', pressure.name, pressure.raises, pressure.total) + ' ' + l('avoidCall', call);
  if (shallow) return l('noPayoff', call);
  if (move === 'raise') {
    if (defence.light) return l('blindPressure', holding) + ' ' + l('raiseCost', amount, amount - spot.invested);
    const goal = defence.sb || defence.multi ? l('isolate', amount, pot) : l('raiseValue', amount);
    return (hand.high === hand.low ? callStrength(hand, l) : handStrength(hand, l)) + ' ' + goal;
  }
  if (costly) return l('bigPrice', target) + ' ' + handRisk(hand, l);
  const behind = defence.sb && spot.pending;
  if (move === 'fold') {
    const flop = [high, low === 8 ? 7 : 8, low === 2 ? 3 : 2].map(rank).join('–');
    const risk = disconnectedHigh(hand) ? l('blindKicker', rank(high), rank(low), high === 11 ? 'Q' : 'J', flop)
      : high === 10 && low < high ? l('whyKicker', rank(high), rank(low)) : handRisk(hand, l);
    if (choice.cheaper && !behind) return risk + ' ' + l('price', call, pot, pot + call);
    const price = behind ? l('blindBehind', call) : defence.multi ? l('blindMulti')
      : inPosition ? l('price', call, pot, pot + call) : l('blindFirst', call);
    return risk + ' ' + price;
  }
  const price = behind ? l('blindBehind', call) : view.playersBehind ? l('risk')
    : inPosition ? l('blindLate', call) : defence.multi ? l('blindClose', call, pot + call)
    : l('blindCallPrice', spot.invested, call, pot + call);
  const strength = high === low ? l('setOdds', holding)
    : suited && high === 14 ? l('aceFlush')
    : suited && low < 10 ? l('blindSuited', holding)
    : high-low <= 4 ? l('blindConnected', holding)
    : high === 14 ? l('ace') + ' ' + l('aceCaution', rank(low)) : handRisk(hand,l);
  return price + ' ' + strength;
}

function explainThree(view, spot, hand, choice, l) {
  const {legal, target, pot, threeBet} = view;
  const {high,low,suited} = hand;
  const {move,amount} = choice;
  const pair = high === low;
  const lines = [];
  if (choice.shallow) lines.push(l('noPayoff',legal.call));
  else if (move !== 'raise' && spot.smallThree) lines.push(l('smallThree',spot.initial,target,pot,legal.call));
  else if (move !== 'raise') lines.push(l('price',legal.call,pot,pot+legal.call));

  if (move === 'raise') {
    lines.push(callStrength(hand,l), l('raiseValue',amount));
    return lines.join(' ');
  }
  if (pair && high >= 9 && high <= 13) {
    const pairLabel = n => rank(n)+'–'+rank(n);
    lines.push(l('pairThree',pairLabel(high),pairLabel(high+1)));
  } else if (high === 14 && low === 12 && suited) lines.push(l('suitedQueen'));
  else if (high === 14 && low === 13) lines.push(l('aceKing'));
  else if (pair) lines.push(handRisk(hand,l));
  else lines.push(move === 'fold' ? handRisk(hand,l) : handStrength(hand,l));

  if (!choice.shallow) lines.push(l(move === 'call' ? 'callThree' : 'foldThree'));
  if (!view.heroRaised && threeBet?.canReopen) lines.push(l('pendingThree',threeBet.first));
  else if (spot.pending) lines.push(l('risk'));
  if (view.playersBehind && view.ranges.every(r=>r.actsBeforeHero === false)) lines.push(l('firstAfterFlop'));
  return lines.filter(Boolean).join(' ');
}

// Keep worked examples separate from the reason for this particular move.
function explainResponse(view, spot, hand, choice, estimate, l) {
  const { legal, pot, target } = view;
  const { pending, level, callers, read, allIn, modeled, blind } = spot;
  const { move, amount, bluff, kind, defence, threshold, pressure, shallow, costly } = choice;
  if (level === 2 && !allIn && !spot.short && legal.raise) return explainThree(view, spot, hand, choice, l);
  if (defence) return explainBlind(view, spot, hand, choice, l);
  if (bluff) return l('vsThree', read.replies.folds, read.replies.total);
  if (move === 'raise') {
    const goal = allIn && modeled.some(r => r.stack === 0) ? l('sideValue', amount)
      : pending || callers ? l('isolate', amount, pot) : l('raiseValue', amount);
    return (hand.high === hand.low ? callStrength(hand, l) : handStrength(hand, l)) + ' ' + goal;
  }
  if (legal.check) return l('free');
  if (shallow) return l('noPayoff', legal.call);
  if (costly || (threshold == null && move === 'fold' && target > 5 * blind && level === 1)) {
    return l('bigPrice', target) + ' ' + handRisk(hand, l);
  }
  if (threshold != null) {
    const verdict = explainPrice(view, move, estimate, threshold, l);
    if (pressure) return verdict + ' ' + l('behindRaises', pressure.name, pressure.raises, pressure.total);
    if (kind && move === 'call' && pending) return verdict + ' ' + l('speculate', legal.call, pot);
    return pending ? verdict + ' ' + l('risk') : verdict;
  }
  if (move === 'call') {
    const strength = callStrength(hand, l);
    if (!legal.raise || allIn || spot.short) return strength;
    return strength + ' ' + (level > 1 ? l('protectCall') : l('cheapLook', legal.call, pot));
  }
  const cost = level > 1 ? l('reprice', legal.call, pot) : pending ? l('avoidCall', legal.call) : l('bigPrice', target);
  return handRisk(hand, l) + ' ' + cost;
}

export function evaluateRaise(view, strategy, simulate) {
  const { cards } = view;
  const spot = situation(view, strategy);
  const { short, level, modeled, pending, callers, allIn } = spot;
  const hand = handShape(cards);
  let estimate;
  const trials = !allIn && !short && (level === 2 || level === 1 && speculativeKind(hand) && (callers || pending))
    ? 4096 : 1024;
  // A small change in the opener's range can move a marginal call by
  // less than the sampling error. Refine close calls on demand.
  let refined = false;
  const equity = threshold => {
    estimate ??= simulate(cards, [], modeled.length, trials, modeled);
    if (!refined && threshold != null && Math.abs(estimate - threshold) < .01) {
      estimate = simulate(cards, [], modeled.length, 32768, modeled);
      refined = true;
    }
    return estimate;
  };
  // Price the entire hand once. Pending players, future betting and
  // side pots are in the rollout, so don't also add a fixed risk premium.
  if (modeled[0].jamRange && view.legal.call && view.heroTotal!=null) {
    const comparison=actionValues(view,strategy);
    const [,call,raise]=comparison.rows;
    const choice={move:call.ev>=0 ? 'call':'fold'};
    // Isolating cannot win the main pot without a showdown. Require
    // evidence of an advantage before putting more chips at risk.
    if (raise && raise.ev>Math.max(0,call.ev)+2*(call.error+raise.error))
      Object.assign(choice,{move:'raise',amount:raise.amount});
    return {choice,spot,hand,equity,comparison};
  }
  let choice = plan(view, spot, hand, strategy, equity);
  let comparison;
  // A short opener leaves little room for postflop play. With position
  // and a strong hand, compare calling to isolating before the blinds act.
  const strong = hand.high===hand.low ? hand.low>=10 : hand.high===14 && hand.low>=(hand.suited ? 11 : 12);
  if (choice.move==='call' && strong && strategy!=='small' && level===1 && !short && !allIn &&
      !callers && !spot.invested && !spot.read?.tight && !spot.opener.limpers?.length &&
      view.inPosition && view.legal.raise && view.target<=4*spot.blind) {
    const amount=suggestedTotal(view,3*view.target);
    if (shortReply(view,amount)) {
      comparison=actionValues(view,strategy,amount);
      const [,call,raise]=comparison.rows;
      if (raise.ev>Math.max(0,call.ev)+2*(call.error+raise.error))
        choice={move:'raise',amount,multiple:3};
    }
  }
  // Screen chart calls cheaply, then confirm any clear loss on the full
  // sample before changing a recommendation (also used by the chart).
  if(choice.move==='call' && view.heroTotal!=null && view.legal.call && !allIn && !short &&
      (pending || view.canBetLater)) {
    const losing=({rows:[,call]})=>call.ev+3*call.error<-.10*view.pot;
    if(!comparison && losing(actionValues(view,strategy,undefined,256)))
      comparison=actionValues(view,strategy);
    if(comparison && losing(comparison)) choice={move:'fold',futureLoss:true};
  }
  return { choice, spot, hand, estimate, equity, comparison };
}

export function againstRaise(view, strategy, l, t, simulate, language) {
  const { legal, pot, target, playersBehind, opponents } = view;
  const { choice, spot, hand, estimate, equity, comparison } = evaluateRaise(view, strategy, simulate);
  const { opener, short, level, behind, read, modeled, pending, blind, invested, callers, allIn } = spot;
  if (choice.move==='raise' && !choice.bluff && !choice.defence?.light) {
    choice.amount = preflopSize(view,strategy,choice.amount);
  } else if (choice.move==='call' && !read?.tight && preflopSize(view,strategy)) {
    Object.assign(choice,{move:'raise',amount:legal.max,multiple:3});
  }
  let why = explainResponse(view, spot, hand, choice, estimate, l);
  const { move, amount, multiple, cheaper, bluff, kind, shallow, pressure, defence } = choice;
  const raising = move === 'raise';
  const threeBetLesson = level === 2 && !allIn && !short && legal.raise;
  if (raising && !short && !allIn && !callers && !pending && opener.stack >= amount - target && !bluff && !defence?.light) {
    why += ' ' + l('priceJump', legal.call, amount, amount - target);
  } else if (raising && !allIn && !short && (pending || callers) && !bluff && !defence?.light) {
    why += ' ' + l('limpAlternative', legal.call);
  }
  if (!raising && !legal.check && !threeBetLesson && !defence && choice.threshold != null && !shallow && !choice.costly) {
    const strength = move === 'fold' ? handRisk(hand, l) : callStrength(hand, l);
    if (strength) why = strength + ' ' + why;
  }
  const action = raising ? l('raiseTo', amount) : legal.check ? t.check
    : move === 'call' ? t.call + ' ' + legal.call : t.fold;
  const explainCall = defence && move === 'call' && !legal.check && !pending && opponents === 1;
  const isolation = !!opener.limpers?.length;
  const context = [];
  if (isolation) {
    for (const limper of opener.limpers) context.push(l('limpedBy', limper.name, limper.amount));
  }
  const three = view.threeBet;
  if (three) {
    context.push(three.first+' ('+three.position+') · '+l('pastRaise',three.amount)+' → '+
      three.second+' ('+three.secondPosition+') · '+l('pastRaise',target)+' (3-bet).');
  }
  const size = isolation ? target + ' (' + (target / blind).toLocaleString(language) + ' BB)' : target;
  if (!three) {
    const who = defence && opener.position ? opener.name + ' (' + opener.position + ')' : opener.name;
    context.push(who ? l('firstRaise', who, size) : l('open'));
  }
  const notes = [];
  const details = [];
  if (explainCall && view.inPosition) context.push(l('blindCallPrice', invested, legal.call, pot + legal.call));
  if (!short && opener.stack === 0) context.push('All-in.');
  if (short && raising) context.push(l('short'));
  else if (three) {
    if (!spot.jam && !spot.smallThree && three.without && three.behind >= 5 && !spot.reRead?.wide) context.push(l('earlyThree', three.second));
  } else if (!short && level >= 2) context.push(l(level === 2 ? 'threeBet' : level === 3 ? 'fourBet' : 'reraise'));
  else if (isolation && !allIn) context.push(l('isolationGoal'));
  else if (!comparison?.shove && !spot.jam && !short && opener.behindAtOpen && !read?.wide) {
    const openerText = behind >= 5 ? l('earlyOpen', behind) : behind <= 2 ? l('lateOpen') : l('middleOpen', behind);
    if (behind > 1 || !defence) context.push(openerText);
  }
  if (read && !spot.jam && !comparison?.shove) {
    if (read.total >= 8) {
      notes.push(l(isolation ? 'ownIso' : 'ownOpens', opener.name, read.raises, read.total));
      if (read.weak && !isolation) details.push(l('weakShown', read.weak));
      if (read.wide) notes.push(l('looseOpen'));
      if (read.tight) notes.push(l('tightOpen'));
    } else notes.push(isolation ? l('isoSample', opener.name, read.total) : l('base'));
  }
  if (spot.reRead && !spot.jam) {
    const {raises,total,wide,tight} = spot.reRead;
    notes.push(total ? l('threeSample', three.second, raises, total) : l('threeZero', three.second));
    if (total < 8) notes.push(l('threeWait'));
    else if (wide) notes.push(l('looseOpen'));
    else if (tight) notes.push(l('rareThree'));
    if (spot.tightFirst) notes.push(l('tightFirst',three.first));
    if (wide || tight || spot.tightFirst) why = notes.join(' ') + ' ' + why;
  }
  if (defence && (read?.wide || read?.tight) && !pressure) why = notes.join(' ') + ' ' + why;
  if (pressure) notes.push(l('behindRaises', pressure.name, pressure.raises, pressure.total));
  if ((kind || defence) && callers === 1 && modeled[1].calledOpen && modeled[1].name && !isolation) {
    context.push(l('matchedOpen', modeled[1].name, target));
  } else if (callers) context.push(l('matched', callers));
  const position = [];
  if (playersBehind) {
    position.push(behindText(playersBehind, language, l));
    if (opener.limpers?.length === 1 && opener.limpers[0].remaining) {
      const { name, remaining } = opener.limpers[0];
      position.push(l('pendingLimp', name, remaining));
    }
    if (!defence && pending && !short && !allIn && level !== 2 && move === 'call') position.push(l('risk'));
  } else if (!allIn && !raising) {
    if (!explainCall) position.push(l('closeAction', legal.call));
    const positionInHint = defence && !cheaper && (move === 'call' ? view.inPosition : !view.inPosition);
    if (opponents === 1 && !positionInHint) position.push(l(view.inPosition ? 'last' : 'firstAfterFlop'));
  }
  const locked = short && !legal.raise && legal.max > target && view.ranges.some(r => r.stack > 0);
  if (locked) {
    if (view.fullRaiseMin > target) {
      position.push(l('lockedRaise'), l('lockSize', target - invested, view.fullRaiseMin - target));
    } else position.push(l('locked'));
  }
  if (comparison?.shove) {
    const {name,depth,tight,loose,shoves,total}=comparison.shove;
    const chips=n=>n.toLocaleString(language,{maximumFractionDigits:1,signDisplay:'exceptZero'});
    const bb=depth.toLocaleString(language,{maximumFractionDigits:1});
    const [,call,raise]=comparison.rows;
    const evidence=spot.jam ? l('shoveHistory',name,shoves,total) :
      total ? l('jamSample',name,shoves,total) : '';
    const price=legal.call/(pot+legal.call);
    const odds=price.toLocaleString(language,{style:'percent',maximumFractionDigits:1});
    const assumption=l(level>1 ? 'jamAgain' : depth<=24 ? 'jamShort' : 'jamDeep',name,bb);
    const final=!playersBehind && !view.canBetLater && !call.layered;
    const cost=call.layered ? l('avSide') : final ?
      l('pfCost',legal.call,pot+legal.call,percent(price))+' '+l(move==='call' ? 'callEdge':'foldEdge') :
      l('avPrice',legal.call,pot+legal.call,odds);
    const verdict=raising ? l('sideValue',amount) : l('jamReturn',legal.call,chips(call.ev));
    return {move,action,amount,comparison,evidence,
      plan:final ? l('finalCall',legal.call,pot+legal.call,percent(price)) :
        move==='call' && raise ? l('jamRaise',raise.amount) : undefined,
      why:[assumption,evidence,verdict,l('jamCompare',chips(tight),chips(loose)),pending && l('risk')].filter(Boolean).join(' '),
      raised:{context:context.join(' '),position:position.join(' ')},
      reason:cost,metricsTitle:l('callPrice'),metrics:call.layered ? '' : l('formula',legal.call,pot+legal.call,odds)};
  }
  const cold = three?.without && !allIn;
  const suitedAQ = hand.high === 14 && hand.low === 12 && hand.suited;
  const connector = explainCall && hand.high - hand.low === 1 && hand.high >= 6 && hand.high <= 12;
  const example = connector ? 'blindConnector' : defence && move === 'call' ? speculativeKind(hand) : kind;
  const handText = defence && move === 'fold' && disconnectedHigh(hand) ? l('whyKicker', rank(hand.high), rank(hand.low))
    : defence?.light ? l('suited') : cold && suitedAQ ? l('suitedQueen')
    : handLesson(hand, move, l, example);
  const showNotes = notes.length && (!defence || !pressure && !read?.wide && !read?.tight);
  const reasons = [showNotes ? notes.join(' ') + (three ? '\n' : ' ') + handText : handText];
  let compared = false;
  if (raising) {
    if (bluff || defence?.steal) reasons.push(l('vsThree', read.replies.folds, read.replies.total));
    if (!short && level <= 2 && amount >= (view.fullRaiseMin ?? legal.min)) reasons.push(l(level === 1 ? 'threeBet' : 'fourBet'));
    if (!defence && !allIn && (playersBehind || callers || bluff)) reasons.push(l('isolate', amount, pot));
    else if (!bluff && !defence) reasons.push(allIn && modeled.some(r => r.stack === 0)
      ? l('sideValue', amount) : l('raiseValue', amount));
    if (amount === legal.max) {
      if (amount < (view.fullRaiseMin ?? legal.min)) details.push(l('short'));
      else if (multiple * target < legal.max && multiple * target >= legal.max / 2) reasons.push(l('commitSize'));
    }
    if (level === 1 && !short && !allIn && amount < legal.max && strategy !== 'small') {
      details.push(l(spot.afterOpener ? 'afterRaise' : 'beforeRaise'));
    }
    if (amount === legal.max) details.push('All-in · ' + amount);
    else details.push('\u2066' + multiple.toLocaleString(language) + ' × ' + target +
      (amount === multiple * target ? ' = ' : ' ≈ ') + amount + '\u2069');
    if (invested) details.push(l('raiseCost', amount, amount - invested));
    if (callers && level === 1 && !allIn) details.push(l('extraCaller'));
  } else {
    if (allIn || short) {
      reasons.push(priceLesson({ ...view, pendingRaise:pending }, move, equity(), l));
    } else {
      if (cold && three.canReopen) reasons.push(l('reopenCost', legal.call, three.first));
      else if (level > 2 || (level === 2 && move === 'fold')) reasons.push(l('reprice', legal.call, pot));
      if (defence && move === 'call') {
        if (defence.multi) reasons.push(l('blindMulti'));
      } else if (kind && move === 'call') {
        reasons.push(l(pending ? 'speculate' : 'defend', legal.call, pot));
      } else if (kind && shallow) {
        reasons.push(l('noPayoff', legal.call));
      } else if (move === 'call') {
        if (level === 2 && hand.high === hand.low && hand.high < 10) reasons.push(l(pending ? 'speculate' : 'defend', legal.call, pot));
        else if ((cold && spot.reRead?.wide) || (hand.high === hand.low && hand.high >= 10)) reasons.push(l('protectCall'));
        else reasons.push(l(pending ? 'seeFlop' : 'defend', legal.call, pot));
      } else {
        if (kind && callers) reasons.push(l('multiPrice', legal.call, pot));
        if (cold && suitedAQ) reasons.push(l('queenFour'));
        else if (level > 1 && hand.high !== hand.low) reasons.push(l('strongerPrice'));
        else if (target > 5 * blind) reasons.push(l('bigPrice', target));
        else if (kind && callers && pending) reasons.push(l('squeezeRisk'));
        else if (!defence && (!kind || !callers)) reasons.push(l(pending ? 'avoidCall' : 'payAgain', legal.call));
        // Offer a different seat only if rerunning this policy there changes the move.
        if (!isolation && read?.wide && playersBehind > 2 && !callers && !invested && target <= 3 * blind) {
          const button = plan({ ...view, playersBehind:2, inPosition:true }, { ...spot, afterOpener:true },
            hand, strategy, equity);
          if (button.move !== 'fold') {
            reasons.push(l('laterSeat'));
            compared = true;
          }
        } else if (!defence && !isolation && hand.high === 14 && hand.low < 13 && level === 1 && playersBehind &&
            target <= 5 * blind && legal.raise && !callers) {
          const aceKing = [12, 24];
          const alt = plan(view, spot, handShape(aceKing), strategy,
            () => simulate(aceKing, [], modeled.length, 1024, modeled));
          if (alt.move === 'raise') {
            reasons.push(l('swapAce', alt.amount));
            compared = true;
          }
        }
        if (cheaper) {
          reasons.push(l('smallerOpen', 2 * blind, legal.call - target + 2 * blind));
          compared = true;
        }
      }
    }
    const total = pot + legal.call;
    details.push(l('price', legal.call, pot, total), l('formula', legal.call, total, percent(legal.call / total)), l('breakEven'));
    if (!allIn && !pending) details.push(l('futureBet'));
    if (pending) details.push(l('risk'));
    if (allIn || short) details.push(l('sample'), l('weighted'));
  }
  if (short && !raising) {
    if (locked) context.push(l('shortAllIn') + '.');
    else reasons.unshift(l('short'));
  }
  const closing = level === 1 && !short && !allIn && opponents === 1 && !pending;
  const lesson = { context: context.join(' '), position: position.join(' ') };
  if(choice.futureLoss) why=l('avLoss',legal.call);
  if (spot.jam) {
    const {name,shoves,total}=spot.jam;
    const evidence=l('shoveHistory',name,shoves,total);
    why=evidence+' '+why;
    notes.unshift(evidence);
  }
  return { why, compared, ...(comparison && (!raising || comparison.rows.at(-1).amount===amount) && {comparison}), threeBetLesson, bluff, ...(defence ? { defence } : {}), ...(kind ? {speculative:true} : {}), evidence:notes.join(' '), move: !raising && legal.check ? 'check' : move, action, amount, reason: reasons.join(' '), metrics: details.join(' '),
    metricsTitle: l(raising ? 'isoMath' : 'callPrice'),
    ...(closing ? { facingOpen: lesson } : { raised: lesson }) };
}
