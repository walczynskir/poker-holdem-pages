import { handShape } from './opening-ranges.js?v=0.56.2';
export { handShape };
import { blindDefence } from './blind-defence.js?v=0.55.0';
import { chartCode, explainPrice, handRisk, handStrength, behindText, handLesson, priceLesson, rank } from './preflop-lesson.js?v=0.56.2';
import { tableBlind } from './engine.js?v=0.55.0';
import { responseRead } from './tendencies.js?v=0.19.0';
import { readOpener, readThreeBet } from './preflop-reads.js?v=0.55.0';

// Round the entire street total once, before writing the hint or its math.
// Keep exact legal limits and never turn a smaller suggestion into an all-in.
export function suggestedTotal(view, total) {
  const { min, max } = view.legal;
  if (total <= min) return min;
  if (total >= max) return max;
  const step = tableBlind(view) / 2;
  const nearest = Math.round(total / step) * step;
  return Math.max(min, nearest >= max ? nearest - step : nearest);
}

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
  const first = reRead && raisers.find(r => r.raiseLevel === 1);
  const tightFirst = first && readOpener(first.reads, three.behind).tight;
  const active = ranges.filter(r => r === opener || r.stack === 0 ||
    (r.wager != null ? r.wager >= target : r.preflop === 'call'));
  const modelBehind = read?.wide ? Math.min(behind, 2) : read?.tight ? 5 : behind;
  // Put the opener first so rotating seats cannot change the simulated deal.
  const modeled = [{ ...opener, modelBehind, wider: !!read?.wide, threeRead:reRead }];
  for (const r of active) if (r !== opener) {
    modeled.push(level === 1 && !short && r.preflop === 'call' && r.wager === target
      ? { ...r, calledOpen:true, earlyOpen:modelBehind >= 5 } : r);
  }
  const afterOpener = opener.actsBeforeHero ?? (view.inPosition || legal.call === target);
  const pending = view.pendingRaise ?? playersBehind > 0;
  const blind = tableBlind(view);
  const invested = view.heroBet ?? Math.max(0, target - legal.call);
  const effective = Math.min(legal.max ?? Infinity, target + (opener.stack ?? Infinity));
  return { opener, short, level, behind, read, reRead, tightFirst, modeled, pending, blind, invested, effective,
    afterOpener, callers: active.length - 1, wide: modelBehind <= 2,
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
  if (level === 2) {
    // Cold 4-bets face both the original raiser and the re-raiser.
    if (kingsPlus || (target <= 15 * blind && (ak || pair && high === 12) &&
        (!heroRaised || suited || !afterOpener || effective <= 45 * blind))) {
      return raise(afterOpener ? 2.25 : 2.5);
    }
    // A wide direct 3-bet can make a positional call worthwhile. The
    // estimate is against the re-raiser, so also protect against a strong
    // original opener who could reopen, short stacks and large sizings.
    const extra = pair && high === 11 || suited && ace && low === 12;
    const defend = heroRaised ? (pair && high >= 8 || suited && high >= 12 && low >= 10)
      : extra && afterOpener && playersBehind <= 4 && !spot.tightFirst;
    if (spot.reRead?.wide && defend && !callers && target <= 10 * blind &&
        effective >= 8 * target && price <= .41 && equity() >= price + (pending ? .06 : .035)) {
      return { ...call, threshold:price + (pending ? .06 : .035) };
    }
    const continueHand = premium || (heroRaised && (pair && high >= 9 || ace && low >= 12 ||
      suited && high >= 12 && low >= 11)) || (price < .20 && (pair || suited && high >= 11));
    if (!continueHand) return fold;
    return premium && target <= 15 * blind ? call : priced(price + .035);
  }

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
    return handStrength(hand, l) + ' ' + goal;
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

// Keep worked examples separate from the reason for this particular move.
function explainResponse(view, spot, hand, choice, estimate, l) {
  const { legal, pot, target } = view;
  const { pending, level, callers, read, allIn, modeled, blind } = spot;
  const { move, amount, bluff, kind, defence, threshold, pressure, shallow, costly } = choice;
  if (defence) return explainBlind(view, spot, hand, choice, l);
  if (bluff) return l('vsThree', read.replies.folds, read.replies.total);
  if (move === 'raise') {
    const goal = allIn && modeled.some(r => r.stack === 0) ? l('sideValue', amount)
      : pending || callers ? l('isolate', amount, pot) : l('raiseValue', amount);
    return handStrength(hand, l) + ' ' + goal;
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
  if (move === 'call') return hand.high === hand.low ? l('protectCall')
    : handStrength(hand, l) + ' ' + l('seeFlop', legal.call);
  const cost = level > 1 ? l('reprice', legal.call, pot) : pending ? l('avoidCall', legal.call) : l('bigPrice', target);
  return handRisk(hand, l) + ' ' + cost;
}

export function againstRaise(view, strategy, l, t, simulate, language) {
  const { cards, legal, pot, target, playersBehind, opponents } = view;
  const spot = situation(view, strategy);
  const { opener, short, level, behind, read, modeled, pending, blind, invested, callers, allIn } = spot;
  const hand = handShape(cards);
  let estimate;
  const trials = level === 1 && !allIn && !short && speculativeKind(hand) && (callers || pending) ? 4096 : 1024;
  // A small change in the opener's range can move a marginal call by
  // less than the sampling error. Refine only close speculative calls.
  let refined = false;
  const equity = threshold => {
    estimate ??= simulate(cards, [], modeled.length, trials, modeled);
    if (!refined && threshold != null && Math.abs(estimate - threshold) < .01) {
      estimate = simulate(cards, [], modeled.length, 32768, modeled);
      refined = true;
    }
    return estimate;
  };
  const choice = plan(view, spot, hand, strategy, equity);
  let why = explainResponse(view, spot, hand, choice, estimate, l);
  const { move, amount, multiple, cheaper, bluff, kind, shallow, pressure, defence } = choice;
  const raising = move === 'raise';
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
    if (three.without && three.behind >= 5 && !spot.reRead?.wide) context.push(l('earlyThree', three.second));
  } else if (!short && level >= 2) context.push(l(level === 2 ? 'threeBet' : level === 3 ? 'fourBet' : 'reraise'));
  else if (isolation && !allIn) context.push(l('isolationGoal'));
  else if (!short && opener.behindAtOpen && !read?.wide) {
    const openerText = behind >= 5 ? l('earlyOpen', behind) : behind <= 2 ? l('lateOpen') : l('middleOpen', behind);
    if (behind > 1 || !defence) context.push(openerText);
  }
  if (read) {
    if (read.total >= 8) {
      notes.push(l(isolation ? 'ownIso' : 'ownOpens', opener.name, read.raises, read.total));
      if (read.weak && !isolation) details.push(l('weakShown', read.weak));
      if (read.wide) notes.push(l('looseOpen'));
      if (read.tight) notes.push(l('tightOpen'));
    } else notes.push(isolation ? l('isoSample', opener.name, read.total) : l('base'));
  }
  if (spot.reRead) {
    const {raises,total,wide,tight} = spot.reRead;
    notes.push(total ? l('threeSample', three.second, raises, total) : l('threeZero', three.second));
    if (total < 8) notes.push(l('threeWait'));
    else if (wide) notes.push(l('looseOpen'));
    else if (tight) notes.push(l('rareThree'));
    if (wide && spot.tightFirst) notes.push(l('tightFirst',three.first));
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
    if (!defence && pending && !short && !allIn && !three?.without && move === 'call') position.push(l('risk'));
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
      else if (level > 1) reasons.push(l('reprice', legal.call, pot));
      if (defence && move === 'call') {
        if (defence.multi) reasons.push(l('blindMulti'));
      } else if (kind && move === 'call') {
        reasons.push(l(pending ? 'speculate' : 'defend', legal.call, pot));
      } else if (kind && shallow) {
        reasons.push(l('noPayoff', legal.call));
      } else if (move === 'call') {
        if ((cold && spot.reRead?.wide) || (hand.high === hand.low && hand.high >= 10)) reasons.push(l('protectCall'));
        else reasons.push(l(pending ? 'seeFlop' : 'defend', legal.call, pot));
      } else {
        if (kind && callers) reasons.push(l('multiPrice', legal.call, pot));
        if (cold && suitedAQ) reasons.push(l('queenFour'));
        else if (level > 1) reasons.push(l('strongerPrice'));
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
  return { why, compared, ...(defence ? { defence } : {}), ...(kind ? {speculative:true} : {}), evidence:notes.join(' '), move: !raising && legal.check ? 'check' : move, action, amount, reason: reasons.join(' '), metrics: details.join(' '),
    metricsTitle: l(raising ? 'isoMath' : 'callPrice'),
    ...(closing ? { facingOpen: lesson } : { raised: lesson }) };
}
