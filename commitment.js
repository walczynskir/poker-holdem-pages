import { handShape, openingHand } from './opening-ranges.js?v=0.74.0';
import { actionValues, suggestedTotal, comparisonSize } from './action-values.js?v=0.74.0';

// Express both stacks as street totals. Credit earlier bets exactly once.
// With several rivals use the largest live stack that can contest the bet.
// Never create a new side pot or reopen betting just to get chips in.
export function commitment(view) {
  const {legal,target,pot,ranges} = view;
  if (!legal.raise || !ranges?.length || ranges.some(r=>!r.stack) ||
      view.preflopStage==='short-all-in' || view.canBetLater===false) return;
  const cover = Math.max(...ranges.map(r=>r.stack + (r.wager ?? 0)));
  const total = Math.min(legal.max,cover);
  if (total<=target || total<legal.min || !Number.isFinite(total)) return;
  // SPR at the decision point after matching the outstanding bet.
  const behind = total-target;
  const afterCall = pot+legal.call;
  return {total,behind,afterCall,spr:behind/afterCall};
}

// Compare both sizes against the same sample of hidden hands and runouts.
// A recreational opponent can occasionally accept a small model loss.
// Reject clearly losing jams, including ones worse than a simple call.
function compareSizes(view,mode,ordinary,total,bot) {
  const trials = bot ? 192 : undefined;
  const full = actionValues(view,mode,total,trials);
  const shove = full.rows.at(-1);
  const passive = full.rows.at(-2);
  const slack = (bot?.risk ?? 0) * view.pot * .12;
  if (shove.ev+slack < Math.max(0,passive.ev)) return;
  if (ordinary && ordinary!==total) {
    const smaller = actionValues(view,mode,ordinary,trials).rows.at(-1);
    if (shove.ev+slack+Math.hypot(smaller.error,shove.error) < smaller.ev) return;
  }
  return full;
}

// Stay within the playable range. Consider committing rather than
// making a normal raise when the stack is short or the pot is already big.
export function preflopSize(view,mode,ordinary,bot) {
  if (view.heroTotal==null || ordinary>=view.legal.max) return ordinary;
  const c = commitment(view);
  if (!c || c.total!==view.legal.max) return ordinary;
  const {cards,bigBlind,playersBehind,preflopStage,fullRaises} = view;
  const {high,low,suited} = handShape(cards);
  const pair = high===low;
  const premium = pair ? high>=12 : high===14 && low===13;
  const strong = premium || (pair ? high>=9 : high===14 && (low>=12 || suited && low>=11));
  const depth = c.total/bigBlind;
  const risk = bot ? bot.risk ?? .60 : 0;
  let candidate = false;
  if (ordinary==null) {
    // When calling leaves very little behind, also price a re-shove.
    // Restrict it to a single open and compare with a normal 3-bet.
    if (preflopStage!=='open' || !view.legal.call || view.target>5*bigBlind ||
        depth>15+6*risk || c.spr>2.5+risk) return;
    candidate = strong || risk>=.65 && (pair && high>=7 || suited && high===14 && low>=10);
  } else if (preflopStage==='unopened') {
    // Deeper open shoves are an occasional recreational mistake, never
    // taught as a standard way to steal the blinds.
    if (!openingHand(cards,playersBehind,'short')) return ordinary;
    candidate = depth<=11 || (risk>=.65 && depth<=12+12*risk && (strong || playersBehind<=3));
  } else if (preflopStage==='limp') {
    candidate = strong && depth<=14+10*risk && c.spr<=4+2*risk;
  } else if (fullRaises===1 || fullRaises===2) {
    const committed = ordinary>=.4*c.total;
    candidate = strong && (committed || c.spr<=2.5+risk) ||
      premium && c.spr<=4+2*risk ||
      risk>=.65 && c.spr<=3.5 && (pair && high>=7 || suited && high===14);
  }
  if (!candidate || bot && bot.random()>=risk) return ordinary;
  const normal = ordinary ?? suggestedTotal(view,3*view.target);
  return compareSizes(view,mode,normal,c.total,bot) ? c.total : ordinary;
}

export function postflopCommit(a,plan,mode,bot) {
  const {view,hand,count,exposed,called,equity,outs,nutDraw,danger} = a;
  if (hand.shared || exposed || a.closing || a.committed || plan.move==='fold') return;
  const c = commitment(view);
  if (!c) return;
  // Even the normal bet may already cover the shorter stack. Respect
  // odd chip counts and keep the existing veto for unprofitable bets.
  const ordinary = plan.amount && suggestedTotal(view,plan.amount);
  if (ordinary>=c.total) return {...plan,amount:c.total,commitment:c};
  const risk = bot ? bot.risk ?? .60 : 0;
  const multi = count>1;
  const strong = hand.strong && called>=(multi ? .65 : .57);
  const top = !multi && hand.top && hand.bet>=.52 && danger<.25 && called>=.55;
  const draw = !multi && view.board.length<5 && !hand.strong && danger<.25 &&
    (outs>=12 || nutDraw && outs>=9) && equity>=.36;
  const thin = !multi && risk>=.65 && hand.top && equity>.48;
  // With a very strong made hand, a risk-taker can overbet for
  // value heads-up. Never expand this window for a draw or one pair.
  const overbet = strong && !multi && called>=.8 && risk>=.65;
  const limit = overbet ? 1.5+risk : strong ? (multi ? 1 : 1.25)+risk*.5 : top ? .75+risk*.4 :
    draw ? .8+risk*.55 : thin ? .8 : 0;
  if (c.spr>limit || bot && bot.random()>=risk) return;
  const comparison = compareSizes(view,mode,ordinary ?? Math.min(c.total,comparisonSize(view,mode)),c.total,bot);
  if (!comparison) return;
  return {move:view.target ? 'raise':'bet', amount:c.total, comparison,
    reason:draw && !top ? 'semi':'value', commitment:c};
}

// Facing a final price is different from initiating a shove. Only consider
// close calls and only with a real made hand, draw, or playable preflop hand.
export function callsOff(view,profile,random,post) {
  if (!profile || !view.legal.call || view.legal.call!==view.legal.max-view.heroBet) return false;
  if (post) {
    if (post.hand.shared || !post.hand.bet && post.outs<8) return false;
  } else {
    const {high,low,suited}=handShape(view.cards);
    if (high!==low && low<10 && !(suited && high===14)) return false;
  }
  if (random()>=profile.call) return false;
  const call = actionValues(view,'exploit',undefined,512).rows[1];
  return call.ev>=-profile.call*.1*view.legal.call;
}
