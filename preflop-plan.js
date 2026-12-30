import { suits } from './engine.js?v=0.73.0';
import { handShape } from './opening-ranges.js?v=0.73.0';
import { rank, handLesson } from './preflop-lesson.js?v=0.73.0';

// Build a hypothetical flop only from the two visible cards. The four ranks
// must have two open ends and the blank must not complete either draw.
export function drawExample(cards, l) {
  const { high, low, suited } = handShape(cards);
  const start = Math.min(10, low);
  if (!suited || start < 3 || high > start + 3 || high === low) return;
  const suit = suits[Math.floor(cards[0] / 13)];
  const run = [start + 3, start + 2, start + 1, start];
  const missing = run.filter(n => n !== high && n !== low);
  const blank = start > 3 ? 2 : 9;
  const flop = [...missing.map(n => rank(n) + suit), rank(blank) + (suit === '♦' ? '♣' : '♦')];
  return l('drawBoth', flop.join(' '), rank(start - 1), rank(start + 4), suit);
}

// A flush draw also illustrates a suited hand too far apart for a straight.
// Neither the two matching cards nor the blank pair either hole card.
function flushExample(cards, {high,low}, l) {
  const suit = suits[Math.floor(cards[0] / 13)];
  const [a,b,c] = [12,6,2,9,4].filter(r=>r!==high && r!==low);
  const flop = [rank(a)+suit,rank(b)+suit,rank(c)+(suit==='♦'?'♣':'♦')];
  return l('flushPath',flop.join(' '),suit);
}

// Keep the lesson out of chart generation and counterfactual decisions.
// Reuse the selected strategy's result, including reads and legal limits.
export function explainPlan(view, hint, l) {
  const { legal, pot, target, playersBehind, ranges = [], heroBet = 0 } = view;
  const { move, amount, defence, borderline, limp } = hint;
  const hand = handShape(view.cards);
  const { high, low } = hand;
  const cost = legal.call;
  const pending = view.pendingRaise ?? playersBehind > 0;
  const raised = hint.raised || hint.facingOpen;
  const allIn = ranges.some(r => r.stack === 0);
  const short = view.preflopStage === 'short-all-in';
  const finalCall = view.canBetLater === false || cost + heroBet >= legal.max;
  const committed = move === 'raise' && amount === legal.max;
  const ace = high === 14 && low < 14;
  const pressure = hint.bluff || defence?.light;

  if (committed) {
    hint.plan = l('lastChips', amount - heroBet);
    return;
  }
  if (move !== 'raise' && cost && finalCall) {
    // No further investment by the hero. An opponent may still act, or
    // have fewer chips. In that case the current pot is not a fixed payout.
    if (!playersBehind && ranges.every(r => r.stack !== 0 || r.wager >= Math.min(target, heroBet + cost))) {
      hint.plan = l('finalCall', cost, pot + cost, Math.round(100 * cost / (pot + cost)) + '%');
    } else if (allIn) hint.plan = l('noMore');
    else if (move === 'call') hint.plan = l('lastChips', cost);
    return;
  }

  if (move !== 'fold' && !hint.threeBetLesson && !pressure && !allIn && !short && view.canBetLater !== false) {
    hint.example = drawExample(view.cards, l);
    if (borderline && hand.suited && !hint.example) hint.example = flushExample(view.cards,hand,l);
  }
  if (move === 'check') {
    if (!hint.example) hint.example = handLesson(hand, move, l);
    hint.plan = legal.raise ? l('noChase') : undefined;
    return;
  }
  // The position line already explains how much the short all-in fell short.
  if (short && !legal.raise) return;
  if (allIn) {
    hint.plan = l('noMore');
    return;
  }
  if (move === 'raise') {
    if (pressure && ace) hint.plan = l('aceBlock');
    else if (borderline) {
      if (pending && ranges.some(r => r.stack + r.wager > amount)) hint.plan = l('strongReraise');
    } else {
      const caution = ace && low <= 11 ? l('aceCaution', rank(low)) : hint.plan;
      const canRaiseAgain = ranges.some(r => r.stack + r.wager > amount);
      hint.plan = [caution, canRaiseAgain && l('raiseAgain')].filter(Boolean).join(' ');
    }
    return;
  }
  if (!cost) return;
  if (move === 'call') {
    if (hint.threeBetLesson) return; // The price comparison already includes the next decision.
    if (pending) hint.plan = l('raiseRisk', cost);
    else if (legal.raise && defence) hint.plan = l('overplay');
    else if (high !== low) hint.plan = l('noChase');
    return;
  }
  if (view.unopened) {
    if (hint.openingStyle === 'short') return;
    if (!borderline && pending) hint.plan = l('edgeCallRisk', cost);
    return;
  }
  if (defence) {
    if (legal.raise) hint.plan = l('paidBlind', cost);
  } else if (raised && legal.raise && !hint.threeBetLesson) {
    hint.plan = l('riskMore', cost);
  } else if (limp && pending) hint.plan = l('edgeCallRisk', cost);
}
