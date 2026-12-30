import { postflopCommit } from './commitment.js?v=0.74.0';
import { actionValues, suggestedTotal, losesToPassive } from './action-values.js?v=0.74.0';
import { bestHand, compare } from './engine.js?v=0.74.0';
import { responseRead, shoveRead } from './tendencies.js?v=0.73.0';
import { estimate } from './range-model.js?v=0.74.0';

const rank = card => card % 13 + 2;
const suit = card => Math.floor(card / 13);
const runs = Array.from({length:10}, (_, i) =>
  Array.from({length:5}, (_, j) => i + j === 0 ? 14 : i + j + 1));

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
  return { outs, nutDraw, danger, suited, fourStraight, flush, suit:counts.indexOf(suited) };
}

// Frequencies and price limits are policy choices, not equity estimates.
// A pair on the board alone doesn't count as a private made hand.
function madeHand(cards, board, score) {
  const [category, high, low] = score;
  if (board.length === 5 && compare(score, bestHand(board)) === 0) {
    return { shared:true, bet:0 };
  }
  const community = board.map(rank);
  const privateRanks = cards.map(rank);
  const paired = privateRanks.filter(r => community.includes(r));
  const pocket = privateRanks[0] === privateRanks[1];
  if (category >= 4 || (category === 3 && community.filter(r => r === high).length < 3)) {
    return { bet:category === 3 ? .76 : .91, strong:true };
  }
  if (category === 2 && !pocket && paired.includes(high) && paired.includes(low)) {
    const bottomTwo = Math.max(...community) > high;
    return { bet:bottomTwo ? .49 : .69, strong:true };
  }
  // With a paired board, a single private pair can show as two pair.
  const pair = pocket ? privateRanks[0] : paired[0];
  if (!pair || (category === 2 && pair !== high && pair !== low)) return { bet:0 };
  const above = new Set(community.filter(r => r > pair)).size;
  if (above === 0) {
    const kicker = privateRanks.find(r => r !== pair);
    const bestKicker = pair === 14 ? 13 : 14;
    if (pocket || kicker === bestKicker) return { bet:.64, top:true };
    if (kicker >= 10) return { bet:.52, top:true };
    return { bet:.39, top:true };
  }
  return above === 1 ? { bet:.23 } : { bet:.10 };
}

export function analysePostflop(view, samples=1024, mode='gto') {
  const {cards,board,legal,pot}=view;
  const profiles=Array.isArray(view.opponents) ? view.opponents : view.profiles ?? [];
  const count=view.ranges?.length || (typeof view.opponents==='number' ? view.opponents : profiles.length) || 1;
  const ranges=view.ranges?.length ? view.ranges : Array.from({length:count},(_,i)=>({
    profile:profiles[i],preflop:'wide',current:i===0 && legal.call ? 'raise' : 'wide'
  }));
  const score=bestHand([...cards,...board]);
  const hand=madeHand(cards,board,score);
  const textureInfo=texture(cards,board);
  const community=board.map(rank);
  const paired=community.find(r=>community.filter(v=>v===r).length===2);
  // A pair in the hand plus the board pair is vulnerable to trips. It
  // is different from pairing two distinct cards on an unpaired flop.
  const exposed=!!paired && score[0]===2 && !hand.strong && !!hand.bet;
  const drawOuts=score[0]>=4 ? 0 : textureInfo.outs;
  const checked=view.checkedAround ?? ranges.every(r=>r.checked || r.stack===0);
  const committed=view.committed ?? ranges.some(r=>r.stack===0);
  const effective=view.effectiveStack ?? view.largestOpponentStack ?? Infinity;
  const price=legal.call ? legal.call/(pot+legal.call) : 0;
  const closing=view.canBetLater===false || legal.call>=legal.max;
  const room=legal.raise && !committed && !closing && legal.max>=2*Math.max(pot,legal.min) && effective>=pot;
  const read=responseRead(ranges.map(r=>r.profile),'vsBet');
  const bettor=ranges.find(r=>r.current==='raise' && r.wager===view.target)?.profile;
  const aggressionRate=bettor?.decisions>=8 ? bettor.raises/bettor.decisions : null;
  const jam=mode==='exploit' && ranges.map(r=>shoveRead(r,true)).find(Boolean);
  const modeled=jam ? ranges.map(r=>({...r,frequentShove:!!shoveRead(r,true)})) : ranges;
  const probabilities=estimate({...view,ranges:modeled},samples);
  return {view,jam,score,hand,paired,exposed,...textureInfo,outs:drawOuts,checked,committed,closing,room,
    count,price,read,aggressionRate,profiles:ranges.map(r=>r.profile),...probabilities};
}

// A common policy for a tutor's default line and a bot's mixed strategy.
// The simulation estimates showdown shares. Neither share alone decides
// whether growing the pot is better than continuing at the current price.
export function postflopPlan(a, mode='gto', bot) {
  let plan=streetPlan(a,mode,bot);
  const {view}=a;
  if(view.heroTotal==null) return plan;
  plan=postflopCommit(a,plan,mode,bot) ?? plan;
  if (plan.comparison) return plan;
  // Rank all legal actions against the same hidden hands. Keep strategic
  // judgements about later betting unless this is a final call.
  const amount=plan.commitment?.total ?? (plan.amount ? suggestedTotal(view,plan.amount) : undefined);
  const comparison=actionValues(view,mode,amount,bot ? 128 : 3072);
  const call=comparison.rows.find(r=>r.move==='call');
  if(amount && losesToPassive(view,comparison)) {
    if(call && call.ev+2*call.error<0) return {move:'fold',reason:'price'};
    return {move:call ? 'call':'check',reason:'control'};
  }
  if(plan.move==='call' && call && call.ev+2*call.error<-.05*view.pot && !a.hand.shared)
    return {move:'fold',reason:'futureLoss',comparison};
  if(!amount && call && !view.playersBehind && (a.closing || view.board.length===5)
     && Math.abs(call.ev)>2*call.error && !a.hand.shared) {
    if(plan.move==='fold' && call.ev>0) return {move:'call',reason:'closed',comparison};
    if(plan.move==='call' && call.ev<0) return {move:'fold',reason:'price',comparison};
  }
  return {...plan,comparison};
}

function streetPlan(a,mode,bot) {
  const {view,score,hand,checked,committed,closing,room,count,price,read,outs,nutDraw,
    danger,exposed,equity,called}=a;
  const {legal,board,pot,target,raisedLastPreflop}=view;
  const river=board.length===5, flop=board.length===3;
  const extra=count-1;
  const aggression=bot?.aggression ?? 0;
  const exploit=mode==='exploit', small=mode==='small';
  const bias=!exploit ? 0 : read.style==='wide' ? .16 : read.style==='tight' ? -.12 : 0;
  const draw=outs>=8 && !hand.strong;
  const facing=!legal.check;
  const take=(chance,preferred)=>bot ? bot.random()<Math.min(.95,chance) : preferred;
  const passive=reason=>({move:facing?'call':'check',reason});
  const attack=(reason,fraction)=>{
    const amount=bot ? (facing ? 3*target : pot*fraction)
      : target+pot*(small ? .30 : exploit ? .55 : .50);
    return {move:facing?'raise':'bet',reason,amount};
  };
  if (hand.shared) {
    // When the board plays, even a call for a split needs the right price.
    return !facing || equity+1e-9>=price ? passive('board') : {move:'fold',reason:'board'};
  }
  const value=hand.strong && called>=(small ? .61 : .54)+.025*Math.min(2,extra);
  if (facing) {
    const firstBet=legal.call===target && legal.min===2*target;
    if (room && draw && !hand.top && !exposed && extra<=1 && firstBet && 3*target<=pot) {
      const chance=(.14+.10*aggression)*(extra ? .45 : 1);
      if (take(chance,!small && !extra && outs>=12 && bias>=0 && equity>.4)) return attack('semi');
    }
    const strongRaise=value && (!extra || score[0]>=3 || called>.68);
    if (legal.raise && strongRaise && (score[0]>=6 || firstBet && (price<=1/3 || called>.70)) &&
        take(.62+.15*aggression-danger,true)) return attack('value');

    // With no further betting, compare shares directly. Otherwise allow
    // for future pressure, especially out of position and against a raise.
    const risk=closing || river ? 0 : (view.inPosition ? .025 : .055) +
      (view.pendingRaise ? .025 : 0) + (firstBet ? 0 : .04) + .018*extra;
    const callBuffer=risk+(hand.strong || river || closing ? 0 : .13*danger);
    const shortfall=price+callBuffer-equity;
    // With no pair, the equity of high cards is particularly hard to
    // realise if the next card misses and a large second bet follows.
    const drawRisk=!hand.bet && !river && !closing ? Math.min(.09,Math.max(0,price-.31)) : 0;
    const rate=a.aggressionRate;
    const adjustment=!exploit || rate===null ? 0 : rate>.30 ? .025 : rate<.10 ? -.025 : 0;
    const odds=outs/(52-2-board.length);
    const liveDraw=draw && !river && price<=odds+(flop ? .045 : 0)-(nutDraw ? 0 : danger*.18);
    // Loose callers chase more close draws, even without betting the lead.
    const tolerance = bot?.range == null ? aggression*.015 : bot.range*.035;
    const affordable=shortfall+drawRisk<=adjustment+tolerance;
    const defend=affordable || liveDraw && !closing && count<=2 && danger<.25 && equity>=price;
    if(!defend) return {move:'fold',reason:draw ? 'miss' : 'price'};
    return passive(closing || !legal.raise ? 'closed' : hand.strong ? 'control' :
      exposed ? 'paired' : draw && !hand.top ? 'draw' : 'catch');
  }
  if (!legal.raise) return passive('free');
  const initiative=flop && raisedLastPreflop;
  const bluff=!hand.bet && !draw;
  const multi=extra>0;
  const protect=!river && (a.suited===2 || a.fourStraight);
  if (bluff) {
    const possible=room && extra<2 && !committed && !exposed;
    const chance=(river ? .09 : .16)+(initiative ? .22 : 0)+(checked ? .12 : 0)-.15*extra+bias-danger;
    if (possible && (!bot || aggression===1) && take(chance,bias>0 && checked && !multi && danger===0 && equity<.33))
      return attack('bluff',bot && bot.random()>=.55 ? .65 : .4);
    return passive('free');
  }
  const semi=draw && room && !multi && !exposed;
  const thin=hand.top && called>=.49 && !exposed && danger<.24 && (!multi || called>.59);
  const catchOnly=exposed || (!thin && !value && !semi);
  // A cautious default line. Bots mix in occasional lighter bets, but
  // never turn a vulnerable two-pair holding into an automatic value bet.
  if (!bot) {
    if(value || (thin && (!small || protect || called>.59))) return attack(protect && !hand.strong ? 'protect' : 'value');
    if(semi && !small && bias>=0 && (outs>=12 || checked && (initiative || bias>0))) return attack('semi');
    return passive(draw ? 'free' : 'control');
  }
  if (catchOnly && (exposed || hand.strong || !hand.bet || danger>=.3)) return passive('control');
  const base=hand.bet-(hand.strong ? 0 : danger)-(river && !hand.strong ? .05 : 0);
  let chance=Math.max(base,semi ? .47+(nutDraw ? .08 : 0) : 0)+.16*aggression+
    (checked ? .09 : 0)+(initiative ? .09 : 0)-.12*extra;
  if(semi && hand.bet) chance+=nutDraw || outs>=12 ? .20 : .11;
  if(hand.bet<.60) chance+=bias;
  if(hand.strong && hand.bet>=.76) chance=Math.max(.45,chance);
  if(catchOnly) chance=Math.max(0,chance*.45);
  if(!take(chance)) return passive('control');
  const fraction=draw && !hand.bet ? (bot.random()<.55 ? .4 : .65)
    : .45+.15*aggression+(hand.top && draw ? .10 : 0);
  return attack(semi && !thin ? 'semi' : 'value',fraction);
}
