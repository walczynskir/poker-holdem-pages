import { evaluateRaise } from './preflop.js?v=0.58.0';
import { showdownEquity } from './equity.js?v=0.57.0';
import { openingHand, chartCode, handShape, speculativeSuited } from './opening-ranges.js?v=0.57.0';
import { blindPlan } from './blind-defence.js?v=0.55.0';
import { readOpener } from './preflop-reads.js?v=0.57.0';
import { responseRead } from './tendencies.js?v=0.19.0';
import { bestHand, compare, tableBlind } from './engine.js?v=0.57.0';

const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);
const runs = Array.from({length:10}, (_, i) =>
  Array.from({length:5}, (_, j) => i + j === 0 ? 14 : i + j + 1));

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

function texture(cards, board) {
  const shared = new Set(board.map(rank));
  const all = new Set([...shared, ...cards.map(rank)]);
  const river = board.length === 5;
  let fourStraight = false;
  const completions = new Set();
  for (const run of runs) {
    const absent = run.filter(r => !shared.has(r));
    if (absent.length === 1) fourStraight = true;
    // A private rank must be essential. Two different missing ranks
    // cover open-ended draws and double gutshots, including the wheel.
    if (river || absent.length < 2) continue;
    const missing = absent.filter(r => !all.has(r));
    if (missing.length === 1) completions.add(missing[0]);
  }
  const counts = [0,0,0,0];
  for (const card of board) counts[suit(card)]++;
  const suited = Math.max(...counts);
  // On a two-suit turn either suit may be the live draw.
  const color = counts.findIndex((count, s) => count >= 2 && count < 4 &&
    count + cards.filter(c => suit(c) === s).length === 4);
  const flush = !river && color >= 0;
  const holes = cards.filter(c => suit(c) === color);
  const nutDraw = flush && holes.some(c => {
    for (let higher = c + 1; higher < (color + 1) * 13; higher++) {
      if (!board.includes(higher)) return false;
    }
    return true;
  });
  // Each straight rank also has one card in the flush suit.
  const outs = (flush ? 9 : 0) + completions.size * (flush ? 3 : 4);
  const danger = (suited >= 4 ? .35 : suited === 3 ? .13 : 0) + (fourStraight ? .23 : 0);
  return { outs, nutDraw, danger };
}

// Frequencies and price limits are policy choices, not equity estimates.
// A pair on the board alone doesn't count as a private made hand.
function madeHand(cards, board) {
  const score = bestHand([...cards, ...board]);
  const [category, high, low] = score;
  if (board.length === 5 && compare(score, bestHand(board)) === 0) {
    return { shared:true, royal:category === 8 && high === 14 };
  }
  const community = board.map(rank);
  const privateRanks = cards.map(rank);
  const paired = privateRanks.filter(r => community.includes(r));
  const pocket = privateRanks[0] === privateRanks[1];
  if (category >= 4 || (category === 3 && community.filter(r => r === high).length < 3)) {
    return { bet:category === 3 ? .76 : .91, price:category >= 6 ? 1 : .60, strong:true };
  }
  if (category === 2 && !pocket && paired.includes(high) && paired.includes(low)) {
    const bottomTwo = Math.max(...community) > high;
    return { bet:bottomTwo ? .49 : .69, price:.45, strong:true };
  }
  // With a paired board, a single private pair can show as two pair.
  const pair = pocket ? privateRanks[0] : paired[0];
  if (!pair || (category === 2 && pair !== high && pair !== low)) return { bet:0, price:.07 };
  const above = new Set(community.filter(r => r > pair)).size;
  if (above === 0) {
    const kicker = privateRanks.find(r => r !== pair);
    const bestKicker = pair === 14 ? 13 : 14;
    if (pocket || kicker === bestKicker) return { bet:.64, price:.38, top:true };
    if (kicker >= 10) return { bet:.52, price:.33, top:true };
    return { bet:.39, price:.28, top:true };
  }
  return above === 1 ? { bet:.23, price:.23 } : { bet:.10, price:.16 };
}

function postflop(view, aggression, random) {
  const { cards, board, legal, pot, target, opponents = [], checkedAround, raisedLastPreflop } = view;
  const hand = madeHand(cards, board);
  const price = legal.check ? 0 : legal.call / (pot + legal.call);
  if (hand.shared) {
    // Don't bet the board for value. A royal flush is a guaranteed chop.
    return legal.check || hand.royal || price < .12 ? ['call'] : ['fold'];
  }
  const { outs, nutDraw, danger } = texture(cards, board);
  const draw = outs >= 8 && !hand.strong;
  const extra = Math.max(0, opponents.length - 1);
  const room = opponents.length > 0 && legal.raise && !view.committed &&
    legal.max >= 2 * Math.max(pot, legal.min) && (view.largestOpponentStack ?? Infinity) >= pot;
  const flop = board.length === 3;
  const river = board.length === 5;
  if (!legal.check) {
    // Limit semi-bluffs to a first, modest bet. Never reopen a closed raise.
    if (room && draw && extra <= 1 && legal.call === target && legal.min === 2 * target && 3 * target <= pot) {
      const chance = (.14 + .10 * aggression) * (extra ? .45 : 1);
      if (random() < chance) return raiseTo(view, 3 * target, random);
    }
    if (hand.strong && legal.raise && legal.call === target && price <= .33 &&
        random() < .32 + .15 * aggression - danger) return raiseTo(view, 3 * target, random);
    // Compare the cost of a call with one card to come. Discount dirty
    // outs on coordinated boards and allow a little implied value on the flop.
    const drawPrice = !outs ? 0 : outs / (52 - cards.length - board.length) + (flop ? .045 : 0)
      - (nutDraw ? 0 : danger * .25);
    const madePrice = hand.price - (hand.strong ? 0 : danger * .36 + .035 * extra)
      + (draw ? .06 : 0);
    const limit = Math.max(madePrice, drawPrice) + .025 * aggression + (random() - .5) * .06;
    return price <= limit ? ['call'] : ['fold'];
  }
  if (!legal.raise) return ['call'];
  const { style } = responseRead(opponents, 'vsBet');
  const bias = style === 'wide' ? .16 : style === 'tight' ? -.12 : 0;
  const initiative = flop && raisedLastPreflop;
  const bluff = !hand.bet && !draw;
  if (bluff && (aggression !== 1 || !room || extra >= 2)) return ['call'];
  if (draw && !hand.bet && !room) return ['call'];

  let chance;
  if (bluff) {
    chance = (river ? .09 : .16) + (initiative ? .22 : 0) + (checkedAround ? .12 : 0)
      - .15 * extra + bias - danger;
  } else {
    const value = hand.bet - (hand.strong ? 0 : danger) - (river && !hand.strong ? .05 : 0);
    const semiBluff = draw && room ? .47 + (nutDraw ? .08 : 0) : 0;
    chance = Math.max(value, semiBluff) + .16 * aggression + (checkedAround ? .09 : 0)
      + (initiative ? .09 : 0) - .12 * extra;
    if (draw && room && hand.bet) chance += nutDraw || outs >= 12 ? .20 : .11;
    if (hand.bet < .60) chance += bias;
    if (hand.strong && hand.bet >= .76) chance = Math.max(.45, chance);
  }
  if (random() >= Math.min(.95, chance)) return ['call'];
  const fraction = bluff || (draw && !hand.bet)
    ? (random() < .55 ? .4 : .65)
    : .45 + .15 * aggression + (hand.top && draw ? .10 : 0);
  return raiseTo(view, pot * fraction, random);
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
  const position = steal ? Math.max(1, behind - (roll < .55 && behind <= 5 ? 2 : 1)) : behind;
  const adjust = roll < (behind === 1 ? .45 : .85);
  const style = read.style !== 'base' ? read.style
    : adjust && aggression < 0 ? 'tight'
    : adjust && aggression > 0 && !speculative ? 'wide' : 'base';
  if (!openingHand(cards,position,style)) return legal.check ? ['call'] : ['fold'];
  // Keep the existing rare traps, even with a chart-approved opening hand.
  if (premium && roll >= .98 + .02 * aggression) return ['call'];
  return openingRaise(view,aggression,random);
}

export function chooseMove(view, random = Math.random) {
  const { cards, board, target, legal, pot, preflopStage, opponents = [], committed = false, early = false, botStyle = 'neutral' } = view;
  const aggressive = botStyle === 'aggressive';
  const aggression = aggressive ? 1 : botStyle === 'defensive' ? -1 : 0;
  if (board.length) return postflop(view, aggression, random);

  if (view.response && preflopStage === 'reraise') {
    const {choice} = evaluateRaise({...view.response, cards}, 'exploit', showdownEquity);
    return choice.move === 'raise' ? ['raise', choice.amount] : [choice.move];
  }

  if (view.defence && preflopStage === 'open' && legal.raise && !committed)
    return defendBlind(view, aggression, random);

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
