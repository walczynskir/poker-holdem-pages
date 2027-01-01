import { isShove } from './shove-range.js?v=0.76.0';
import { recreationalMove } from './recreational.js?v=0.81.0';
import { preflopSize, callsOff } from './commitment.js?v=0.81.0';
import { approach, attraction } from './personality.js?v=0.75.0';
import { actionValues, losesToPassive, comparisonSize } from './action-values.js?v=0.81.0';
import { evaluateRaise } from './preflop.js?v=0.81.0';
import { showdownEquity } from './equity.js?v=0.81.0';
import { openingHand, chartCode, handShape, speculativeSuited } from './opening-ranges.js?v=0.81.0';
import { blindPlan } from './blind-defence.js?v=0.73.0';
import { readOpener } from './preflop-reads.js?v=0.57.0';
import { responseRead } from './tendencies.js?v=0.73.0';
import { tableBlind } from './engine.js?v=0.81.0';

import { analysePostflop, postflopPlan } from './postflop.js?v=0.81.0';

// Round the street total only after the bot has decided to bet or raise.
// Keep deliberate minimums, all-ins and already clean blind multiples exact.
function raiseTo(view, amount, random) {
  const { min, max } = view.legal;
  const total = Math.min(max, Math.max(min, Math.round(amount)));
  const smallBlind = tableBlind(view) / 2;
  if (total === min || total === max || total % smallBlind === 0) return ['raise', total];

  const roll = random();
  if (roll >= .95) return ['raise', total];
  const decimalStep = total >= 1000 ? 100 : 10;
  const step = roll < .80 ? smallBlind : decimalStep;
  const rounded = Math.round(total / step) * step;
  // Rounding up must never commit the last chip by accident.
  return ['raise', rounded >= max ? total : Math.max(min, rounded)];
}

function postflop(view, aggression, random, profile) {
  const state = view.response ? {...view.response,cards:view.cards} : view;
  const analysis = analysePostflop(state,profile?.samples ?? 128,'exploit');
  const plan = postflopPlan(analysis,'exploit',{...profile,aggression,random});
  const exception=recreationalMove(state,profile,random,[plan.move],analysis);
  if (exception) return exception;
  if (plan.move==='fold' && callsOff(state,profile,random,analysis)) return ['call'];
  if (plan.commitment) return ['raise',plan.amount];
  return plan.amount ? raiseTo(view,plan.amount,random) : [plan.move==='fold' ? 'fold' : 'call'];
}

// Draw a size only after deciding to raise. A given style uses the same
// mix for its whole opening range, including premiums and isolation raises.
function openingRaise(view, aggression, random) {
  const roll = random();
  const blinds = roll < .20 - .10 * aggression ? 2 : roll < .70 - .25 * aggression ? 2.5 : 3;
  const limpers = view.preflopStage === 'limp' ? view.limpers || 1 : 0;
  return raiseTo(view, (blinds + limpers) * tableBlind(view), random);
}

function defendBlind(view, aggression, random, profile) {
  const { defence, target, cards, legal } = view;
  const read = readOpener(defence.reads, defence.position, defence.isolation);
  // Mix the baseline with adjacent bands instead of adding random noise to
  // every hand. A neutral seat without reads follows the chart exactly.
  const roll = random();
  const range = Math.sign(profile?.range ?? aggression);
  const shiftBy = range > 0 && !read.tight && roll < .6 ? 2 : roll < .8 ? range : 0;
  const hand = handShape(cards);
  const plan = blindPlan({...defence, blind:tableBlind(view), target, read, shiftBy,
    smallBall:profile?.aggression < 0, semiBluff:aggression > 0 && roll < .5},
    hand, chartCode(cards));
  if (plan.move !== 'raise') return [plan.move];
  const total = plan.multiple * target;
  const {high,low} = hand;
  const premium = high === low && high >= 12 || high === 14 && low === 13;
  return raiseTo(view, premium && total >= legal.max / 2 ? legal.max : total, random);
}

function openPot(view, aggression, premium, random, profile) {
  const {cards, opponents, legal} = view;
  const behind = opponents.length;
  const depth = legal.max / tableBlind(view);
  if (depth <= 8) return openingHand(cards,behind,'short') ? ['raise',legal.max] : ['fold'];
  const read = responseRead(opponents,'vsOpen');
  const roll = random();
  // Keep speculative hands out of the automatic steal adjustment.
  // Recreational players may still make an occasional exception below.
  const speculative = behind >= 5 && speculativeSuited(handShape(cards));
  const range = profile?.range ?? aggression;
  const steal = !speculative && range > 0 && behind > 1 && depth >= 20 && roll < .9 && read.style !== 'tight';
  // Keep the risk-taker distinct as the baseline widens at shorter tables.
  // With 3–5 opponents it more often borrows the chart two seats later.
  const shift = behind >= 3 && behind <= 5 && roll < .70 ? 2 : 1;
  const position = steal ? behind - shift : behind;
  const adjust = roll < (behind === 1 ? .45 : .85);
  const style = read.style !== 'base' ? read.style
    : adjust && range < 0 ? 'tight'
    : adjust && range > 0 && !speculative ? 'wide' : 'base';
  const opens = openingHand(cards,position,style,view.headsUpButton);
  if (profile && !premium && depth >= 16 && legal.call && !view.headsUpButton) {
    const appeal = attraction(handShape(cards),view.preference);
    const pressure = (behind >= 5 ? .65 : 1) * (read.style === 'tight' ? .5 : 1);
    if (opens && profile.limp && random() < profile.limp) return ['call'];
    if (!opens && range > 0 && appeal && random() < pressure * appeal * (.38 + .24*range)) {
      if (random() < profile.limp || profile.aggression < 0) return ['call'];
      return openingRaise(view,aggression,random);
    }
  }
  if (!opens) return legal.check ? ['call'] : ['fold'];
  // Keep the existing rare traps, even with a chart-approved opening hand.
  if (premium && roll >= .98 + .02 * aggression) return ['call'];
  return openingRaise(view,aggression,random);
}

export function chooseMove(view, random = Math.random) {
  const { cards, board, legal, pot, botStyle = 'neutral' } = view;
  const profile = approach(view);
  const aggression = profile?.aggression ?? (botStyle === 'aggressive' ? 1 : botStyle === 'defensive' ? -1 : 0);
  const aggressive = aggression > 0;
  if (board.length) return postflop(view, aggression, random, profile);

  // Resolve a shove before the ordinary blind defence and 3-bet mixes.
  // Keep the seat's own memory and recreational exceptions.
  if (legal.call && view.response?.ranges.some(r=>isShove(r) && r.wager===view.target)) {
    const state={...view.response,cards};
    const {choice}=evaluateRaise(state,'exploit',showdownEquity);
    const move=choice.move==='raise' ? ['raise',choice.amount] : [choice.move];
    return recreationalMove(state,profile,random,move) ??
      (move[0]==='fold' && callsOff(state,profile,random) ? ['call'] : move);
  }
  const move=preflopMove(view,random,aggressive,aggression,profile);
  if (!view.response) return move;
  const state={...view.response,cards};
  const exception=recreationalMove(state,profile,random,move);
  if (exception) return exception;
  if (move[0]==='fold') return callsOff(state,profile,random) ? ['call'] : move;
  if (move[0]==='raise' || view.preflopStage==='open' && legal.raise) {
    const total = preflopSize(state,'exploit',move[1],profile && {...profile,random});
    if (total!==move[1]) return ['raise',total];
  }
  if (move[0]==='raise') {
    const comparison=actionValues(state,'exploit',move[1],128);
    if (losesToPassive(state,comparison)) {
      const passive=comparison.rows.at(-2);
      return [legal.check || profile && passive.ev > 2*passive.error ? 'call':'fold'];
    }
  }
  if (move[0]==='call' && legal.call && (view.committed || view.preflopStage==='limp')) {
    const call=actionValues(state,'exploit',undefined,256).rows[1];
    if(call.ev+3*call.error<-.10*pot) return ['fold'];
  }
  return move;
}

// Mix near the edge of the shared ranges. Only the original opener gets
// a second look at a 3-bet. Never pay two raises cold on a whim.
function mixResponse(view,profile,move,random,result) {
  const {target,legal,committed,cards,preflopStage,defence} = view;
  if (!profile || !view.response || committed || !legal.call || !legal.raise || result?.choice.futureLoss) return move;
  const blind = tableBlind(view);
  const hand = handShape(cards);
  const appeal = attraction(hand,view.preference);
  const {high,low} = hand;
  const spot = result?.spot;
  const depth = defence ? defence.effective : spot.effective;
  if (preflopStage==='open' && target<=3.5*blind && depth>=7*target) {
    if (move[0]==='raise' && profile.aggression<0 && low<12 && random()<.65) return ['call'];
    // Selective aggressors play fewer marginal hands, but put pressure on
    // a lone opener with the strong end of the chart's calling range.
    if (move[0]==='call' && profile.aggression>0 && spot && !spot.callers && !spot.read?.tight &&
        (high===low && high>=10 || high>=13 && low>=12) && random()<.6)
      return ['raise',comparisonSize({...view.response,cards},'exploit')];
    if (move[0]!=='fold' || !appeal || !profile.call) return move;
    const read = defence ? readOpener(defence.reads,defence.position,defence.isolation) : spot.read;
    const discount = read?.tight ? .45 : read?.wide ? 1.25 : 1;
    const price = Math.min(1,2.5*blind/target);
    if (random()<profile.call*appeal*discount*price) {
      const state = {...view.response,cards};
      const call = actionValues(state,'exploit',undefined,128).rows[1];
      if (call.ev+2*call.error>=-.12*view.pot) return ['call'];
    }
  }
  if (move[0]!=='fold' || spot?.level!==2 || !view.response.heroRaised || spot.callers ||
      spot.allIn || spot.short || spot.reRead?.tight || target>12*blind || depth<3*target) return move;
  const wide = spot.reRead?.wide;
  const playable = high===low || low>=10 || hand.suited && (high===14 || high-low<=2);
  if (!playable || !appeal || random()>=profile.defend+(wide ? .25 : 0)) return move;
  const price = legal.call/(view.pot+legal.call);
  const margin = (view.response.inPosition ? 0 : .025) + (spot.pending ? .035 : 0);
  const threshold = price+margin-(wide ? .03 : 0);
  if (result.equity(threshold) < threshold) return move;
  // Do not pay a clearly losing price just because the cards look good.
  const call = actionValues({...view.response,cards},'exploit',undefined,256).rows[1];
  return call.ev+2*call.error >= -.08*view.pot ? ['call'] : move;
}

function preflopMove(view,random,aggressive,aggression,profile) {
  const {cards,target,legal,pot,preflopStage,opponents=[],committed=false,early=false}=view;

  if (view.defence && preflopStage === 'open' && legal.raise && !committed) {
    const move = defendBlind(view, aggression, random, profile);
    return mixResponse(view,profile,move,random);
  }

  if (view.response && (preflopStage==='open' || preflopStage==='short-all-in' || preflopStage==='reraise')) {
    const state={...view.response,cards};
    const result=evaluateRaise(state,'exploit',showdownEquity);
    const {choice,hand,spot}=result;
    if(choice.move==='raise') return mixResponse(view,profile,['raise',choice.amount],random,result);
    // Opportunistic 3-bets with blockers or playable suited hands. A
    // risk-taker can accept a small model loss, never a large one.
    if(aggressive && (!profile || profile.range>0) && spot.level===1 && legal.raise && !committed && !spot.short && !spot.read?.tight &&
        !spot.callers && spot.effective>=10*target && target<=3*spot.blind &&
        (hand.high===14 || hand.low>=10 || hand.suited && hand.high>=10) && random()<.7) {
      const amount=comparisonSize(state,'exploit');
      const [,call,raise]=actionValues(state,'exploit',amount,384).rows;
      if(raise.ev>=Math.max(0,call.ev)-.2*state.pot) return ['raise',amount];
    }
    return mixResponse(view,profile,[choice.move==='check' ? 'call' : choice.move],random,result);
  }

  const { high, low, suited } = handShape(cards);
  const premium = (high === low && high >= 11) || (high === 14 && (low === 13 || suited && low === 12));
  const opening = preflopStage === 'unopened' && !committed && opponents.length && legal.raise;
  if (opening) return openPot(view, aggression, premium, random, profile);
  if (premium && (preflopStage === 'unopened' || preflopStage === 'limp')) {
    if (!legal.raise) return ['call'];
    // Raise first in, or isolate limpers. Rare traps always call, never fold.
    if (random() >= .98 + .02 * aggression) return ['call'];
    return openingRaise(view, aggression, random);
  }
  // Continue with premiums against an ordinary first raise.
  // Leave short all-ins and reraises to the separate price/pressure rules.
  if (premium && preflopStage === 'open' && !committed && target <= 4 * tableBlind(view)) {
    if (!legal.raise || random() >= .80 + .15 * aggression) return ['call'];
    return raiseTo(view, 3 * target, random);
  }
  // The best starting hand can never be priced out before the flop.
  if (high === 14 && low === 14) {
    if (!legal.raise || random() >= .85 + .1 * aggression) return ['call'];
    return raiseTo(view, 3 * target, random);
  }
  if (profile && preflopStage==='limp' && !committed && legal.call && legal.max>=16*target &&
      random()<profile.call*attraction({high,low,suited},view.preference)) return ['call'];
  const strength = high === low ? .43 + high / 32 : (high + low) / 39 + (suited ? .08 : 0);
  const pressure = { open: .07, reraise: .12, limp: .025 }[preflopStage] ?? 0;
  const estimate = strength + (random() - .5) * .23 - pressure - (early ? .035 : 0);
  const behind = opponents.length;
  const room = behind > 0 && !committed && legal.max >= 10 * target;
  const isolate = aggressive && room && preflopStage === 'limp' &&
    (!profile || profile.range>0 || low>=10 || high===low && high>=8 || suited && high===14);
  const threeBet = aggressive && room && preflopStage === 'open' && target <= 4 * tableBlind(view);
  const threshold = isolate ? .54 : threeBet ? .63 : .68;
  const speculative = suited && (high === 14 || high - low <= 2);
  const widen = isolate || threeBet;
  const bonus = widen && speculative ? .07 : 0;
  const raiseChance = .58 + .15 * aggression;
  if (legal.raise && estimate + bonus > threshold - .025 * aggression && random() < raiseChance) {
    if (preflopStage === 'limp') return openingRaise(view, aggression, random);
    let size = target + Math.round(pot * (.45 + .15 * aggression));
    if (threeBet) size = Math.max(3 * target, size);
    return raiseTo(view, size, random);
  }
  const discount = widen ? (speculative ? .13 : .05) : 0;
  if (legal.check || estimate + discount > .32 + .7 * (legal.call / (pot + legal.call)) - .04 * aggression) return ['call'];
  return ['fold'];
}
