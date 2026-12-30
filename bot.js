import { actionValues, losesToPassive, comparisonSize } from './action-values.js?v=0.68.0';
import { evaluateRaise } from './preflop.js?v=0.68.0';
import { showdownEquity } from './equity.js?v=0.68.0';
import { openingHand, chartCode, handShape, speculativeSuited } from './opening-ranges.js?v=0.68.0';
import { blindPlan } from './blind-defence.js?v=0.55.0';
import { readOpener } from './preflop-reads.js?v=0.57.0';
import { responseRead } from './tendencies.js?v=0.19.0';
import { tableBlind } from './engine.js?v=0.68.0';

import { analysePostflop, postflopPlan } from './postflop.js?v=0.68.0';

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

function postflop(view, aggression, random) {
  const state = view.response ? {...view.response,cards:view.cards} : view;
  const analysis = analysePostflop(state,128);
  const plan = postflopPlan(analysis,'exploit',{aggression,random});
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

function defendBlind(view, aggression, random) {
  const { defence, target, cards, legal } = view;
  const read = readOpener(defence.reads, defence.position, defence.isolation);
  // Mix the baseline with adjacent bands instead of adding random noise to
  // every hand. A neutral seat without reads follows the chart exactly.
  const roll = random();
  const shiftBy = aggression > 0 && !read.tight && roll < .6 ? 2 : roll < .8 ? aggression : 0;
  const hand = handShape(cards);
  const plan = blindPlan({...defence, blind:tableBlind(view), target, read, shiftBy,
    semiBluff:aggression > 0 && roll < .5},
    hand, chartCode(cards));
  if (plan.move !== 'raise') return [plan.move];
  const total = plan.multiple * target;
  const {high,low} = hand;
  const premium = high === low && high >= 12 || high === 14 && low === 13;
  return raiseTo(view, premium && total >= legal.max / 2 ? legal.max : total, random);
}

function openPot(view, aggression, premium, random) {
  const {cards, opponents, legal} = view;
  const behind = opponents.length;
  const depth = legal.max / tableBlind(view);
  if (depth <= 8) return openingHand(cards,behind,'short') ? ['raise',legal.max] : ['fold'];
  const read = responseRead(opponents,'vsOpen');
  const roll = random();
  // With five or more opponents still to act, an aggressive personality
  // alone cannot justify a speculative steal. Widen only on observed folds.
  const speculative = behind >= 5 && speculativeSuited(handShape(cards));
  const steal = !speculative && aggression > 0 && behind > 1 && depth >= 20 && roll < .9 && read.style !== 'tight';
  // Keep the risk-taker distinct as the baseline widens at shorter tables.
  // With 3–5 opponents it more often borrows the chart two seats later.
  const shift = behind >= 3 && behind <= 5 && roll < .70 ? 2 : 1;
  const position = steal ? behind - shift : behind;
  const adjust = roll < (behind === 1 ? .45 : .85);
  const style = read.style !== 'base' ? read.style
    : adjust && aggression < 0 ? 'tight'
    : adjust && aggression > 0 && !speculative ? 'wide' : 'base';
  if (!openingHand(cards,position,style,view.headsUpButton)) return legal.check ? ['call'] : ['fold'];
  // Keep the existing rare traps, even with a chart-approved opening hand.
  if (premium && roll >= .98 + .02 * aggression) return ['call'];
  return openingRaise(view,aggression,random);
}

export function chooseMove(view, random = Math.random) {
  const { cards, board, legal, pot, preflopStage, committed = false, botStyle = 'neutral' } = view;
  const aggressive = botStyle === 'aggressive';
  const aggression = aggressive ? 1 : botStyle === 'defensive' ? -1 : 0;
  if (board.length) return postflop(view, aggression, random);

  const move=preflopMove(view,random,aggressive,aggression);
  if (!view.response || move[0]==='fold') return move;
  const state={...view.response,cards};
  if (move[0]==='raise' && losesToPassive(state,actionValues(state,'exploit',move[1],128)))
    return [legal.check ? 'call':'fold'];
  if (move[0]==='call' && legal.call && (committed || preflopStage==='limp')) {
    const call=actionValues(state,'exploit',undefined,256).rows[1];
    if(call.ev+3*call.error<-.10*pot) return ['fold'];
  }
  return move;
}

function preflopMove(view,random,aggressive,aggression) {
  const {cards,target,legal,pot,preflopStage,opponents=[],committed=false,early=false}=view;

  if (view.defence && preflopStage === 'open' && legal.raise && !committed)
    return defendBlind(view, aggression, random);

  if (view.response && (preflopStage==='open' || preflopStage==='short-all-in' || preflopStage==='reraise')) {
    const state={...view.response,cards};
    const {choice,hand,spot}=evaluateRaise(state,'exploit',showdownEquity);
    if(choice.move==='raise') return ['raise',choice.amount];
    // Opportunistic 3-bets with blockers or playable suited hands. A
    // risk-taker can accept a small model loss, never a large one.
    if(aggressive && spot.level===1 && legal.raise && !committed && !spot.short && !spot.read?.tight &&
        !spot.callers && spot.effective>=10*target && target<=3*spot.blind &&
        (hand.high===14 || hand.low>=10 || hand.suited && hand.high>=10) && random()<.7) {
      const amount=comparisonSize(state,'exploit');
      const [,call,raise]=actionValues(state,'exploit',amount,384).rows;
      if(raise.ev>=Math.max(0,call.ev)-.2*state.pot) return ['raise',amount];
    }
    return [choice.move==='check' ? 'call' : choice.move];
  }

  const { high, low, suited } = handShape(cards);
  const premium = (high === low && high >= 11) || (high === 14 && (low === 13 || suited && low === 12));
  const opening = preflopStage === 'unopened' && !committed && opponents.length && legal.raise;
  if (opening) return openPot(view, aggression, premium, random);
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
  const strength = high === low ? .43 + high / 32 : (high + low) / 39 + (suited ? .08 : 0);
  const pressure = { open: .07, reraise: .12, limp: .025 }[preflopStage] ?? 0;
  const estimate = strength + (random() - .5) * .23 - pressure - (early ? .035 : 0);
  const behind = opponents.length;
  const room = behind > 0 && !committed && legal.max >= 10 * target;
  const isolate = aggressive && room && preflopStage === 'limp';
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
