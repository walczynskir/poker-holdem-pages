import { isShove, shoveRange, shoveWeight } from './shove-range.js?v=0.76.0';
import { shoveRead } from './tendencies.js?v=0.73.0';
// Compare all legal choices on the same deals and future decision draws.
import { createRollout } from './betting-rollout.js?v=0.76.0';
import { responseModel, strength } from './range-model.js?v=0.76.0';
import { handShape } from './opening-ranges.js?v=0.76.0';
import { readOpener, readThreeBet } from './preflop-reads.js?v=0.60.0';

import { tableBlind } from './engine.js?v=0.76.0';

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

// When the strategy prefers a passive action, price one typical legal
// alternative. Never imply that this is a search over all possible sizes.
export function comparisonSize(view,mode) {
  const {board,target,pot,fullRaises,legal}=view;
  const small=mode==='small';
  const bb=tableBlind(view);
  if(!legal.raise) return;
  if(board.length) return suggestedTotal(view,target+pot*(small ? .3 : mode==='exploit' ? .55 : .5));
  if(fullRaises>=2) return suggestedTotal(view,target*(view.inPosition ? 2.3 : 2.6));
  if(target>bb) return suggestedTotal(view,target*(view.inPosition ? 3 : 4));
  const limps=view.ranges.filter(r=>r.preflop==='call').length;
  if(limps) return suggestedTotal(view,(limps+(small ? 2.5 : 3))*bb);
  if(legal.max<=8*bb) return legal.max;
  return suggestedTotal(view,(small || legal.max<=20*bb ? 2 : 2.5)*bb);
}

// A separate price scenario, not a prediction of a shove. Only display
// it when the bettor can go over the top and hero covers the whole bet.
export function shortReply(view,amount) {
  if(!amount || !view.legal.raise || !view.target || view.ranges.some(r=>r.stack===0)) return;
  const bettor=view.ranges.find(r=>r.wager===view.target &&
    (view.board.length ? r.current==='raise' : r.aggressor));
  if(!bettor) return;
  const total=bettor.wager+bettor.stack;
  const extra=total-amount;
  if(extra<=0 || extra>amount-view.target || total>view.legal.max) return;
  const final=view.pot+total-view.heroBet+bettor.stack;
  return {name:bettor.name,remaining:bettor.stack,total,extra,final,price:extra/final};
}

function preflopGroup(cards) {
  const {high:h,low:l,suited:s}=handShape(cards);
  if (h===l) return h>=12 ? 5 : h>=9 ? 4 : 3;
  if (h===14 && l>=11) return l===13 ? 5 : l===12 || s ? 4 : 3;
  if (h===14 && s || h>=12 && l>=10) return 3;
  if (h===14 || s && (h>=11 || h-l<=2)) return 2;
  return s || h>=11 && l>=8 ? 1 : 0;
}

// Conditional response priors by strength, adjusted for the actual price.
// The raiser's hand distribution has already been conditioned on opening.
const limp=[.10,.35,.64,.84,.96,1], open=[.016,.057,.18,.48,.85,1];
// Facing a large shove after limping is costlier than defending a normal open.
const facingJam=[.002,.008,.035,.15,.65,1];
const cold=[.002,.007,.022,.09,.38,.97], defend=[.01,.04,.17,.48,.84,1];
const four=[.001,.005,.015,.045,.22,.93];
function response(view, mode, r, model, amount, added, attack) {
  const {wager=0,stack=Infinity}=r;
  const due=Math.min(stack,Math.max(0,amount-wager));
  if (!due) return null;
  const post=!!view.board.length;
  const opened=r.preflop==='raise';
  const level=view.fullRaises ?? 0;
  const base=post ? (attack ? model.stay : model.match) : amount<=view.bigBlind ? limp :
    r.limpedBeforeJam && amount>=8*view.bigBlind ? facingJam :
    !level || !attack && level===1 ? open : level+Number(attack)>=3 ? four : opened ? defend : cold;
  const price=due/(view.pot+added+due);
  const reference=post ? .25 : base===limp ? .30 : base===defend ? .32 : .39;
  const context=post ? !view.target && attack : view.unopened && attack && amount<=5*view.bigBlind;
  const history=context && r.profile?.[post?'vsBet':'vsOpen'];
  const sample=typeof history==='string' && /^[fcr]{1,16}$/.test(history) ? history : null;
  const replies=!post && opened && level===1 && attack && r.behindAtOpen!=null
    ? readOpener(r.reads,r.behindAtOpen,!!r.limpers?.length).replies : null;
  const n=replies?.total ?? sample?.length ?? 0;
  const folds=replies?.folds ?? (sample ? sample.split('f').length-1 : 0);
  // Shrink short histories towards the model. The observed value is
  // a response to a comparable action, never a lifetime fold percentage.
  const blend=mode==='exploit' && n>=6 ? n/(n+24) : 0;
  const odds=Math.exp(5*(reference-price));
  const chances=base.map(p=>{
    if(p===1) return 1;
    const adjusted=p*odds/(1-p+p*odds);
    return adjusted*(1-blend)+(blend ? blend*(1-folds/n) : 0);
  });
  return {chances,due,n,folds,blend};
}

function opponents(view,mode) {
  const {ranges,firstBehind,firstOpen}=view;
  const target=view.target;
  const opened=ranges.find(r=>r.behindAtOpen!=null && r.preflop==='raise');
  const facing=!view.board.length && ranges.some(r=>isShove(r) && r.wager===target);
  return ranges.map(r=>{
    const read=mode==='exploit' && r===opened && !r.limpers?.length ? readOpener(r.reads,r.behindAtOpen) : null;
    const threeRead=mode==='exploit' && firstBehind!=null && firstOpen<=5*view.bigBlind && r.raiseLevel===2
      ? readThreeBet(r.reads,firstBehind) : null;
    const post=!!view.board.length;
    const frequentShove=mode==='exploit' && !!shoveRead(r,post);
    const jamRange=shoveRange(view,r,mode);
    const limpedBeforeJam=facing && r.preflop==='call' && r.wager<=view.bigBlind && r.stack>0;
    return {...r,jamRange,limpedBeforeJam,frequentShove,modelBehind:read?.wide ? Math.min(2,r.behindAtOpen) : read?.tight ? 5 : r.behindAtOpen,
      wider:!!read?.wide, threeRead,
      smallThree:!view.board.length && target<=2*firstOpen && target<=6*view.bigBlind,
      largeThree:!view.board.length && (target>12*view.bigBlind || target>=4*firstOpen),
      lateThree:firstBehind<=3 && !r.early,
      calledOpen:r.calledOpen || !view.board.length && !!opened && r.preflop==='call' && r.wager===target,
      earlyOpen:opened?.behindAtOpen>=5};
  });
}

function line(view,model,mode,amount,attack) {
  const {legal,ranges,heroBet=0}=view;
  const cost=attack ? amount-heroBet : legal.call;

  const responses=ranges.map((r,i)=>response(view,mode,r,model[i],amount,cost,attack));
  const cap=(view.heroTotal ?? heroBet)+cost;
  const layered=ranges.some((r,i)=>(r.contributed ?? r.wager ?? 0)+(responses[i]?.due ?? 0)<cap);
  return {move:attack ? view.target ? 'raise':'bet' : legal.check ? 'check':'call',
    attack,amount,cost,responses,ev:0,second:0,fold:0,contested:0,equity:0,pressure:0,later:0,layered};
}

// Near a short opener's all-in threshold, rare continuations can swing
// the comparison. Use the same larger sample for every candidate size.
function sampleCount(view) {
  if(!view.board.length && view.fullRaises===1 && view.legal.raise &&
      view.ranges.some(r=>r.aggressor && r.stack>0 && r.stack<=4*view.target)) return 32768;
  return 3072;
}

export function actionValues(view,mode,raiseTo=comparisonSize(view,mode),samples=sampleCount(view)) {
  const {board,legal}=view;
  // Canonical suits keep the chart, tutor and bots identical before
  // any board cards have made suit identity relevant.
  const {high,low,suited}=handShape(view.cards);
  const cards=board.length ? view.cards : [high-2,low-2+(suited ? 0 : 13)];
  const rivals=opponents(view,mode);

  const jamIndex=rivals.findIndex(r=>r.jamRange && r.wager===view.target);
  const jam=rivals[jamIndex]?.jamRange;
  // Draw the shover first from a common proposal. Reweight the same
  // deals for each range so a small read never reshuffles the runouts.
  const proposal=.2;
  const ranges=jam ? rivals.map((r,i)=>i===jamIndex ? {...r,jamRange:{width:proposal}} : r) : rivals;
  const {model,info}=responseModel({...view,ranges});
  const order=model.map((_,i)=>i);
  if (jam) order.unshift(...order.splice(jamIndex,1));
  const scenarios=jam ? [0,1].map(width=>({width,mass:0,sum:0})) : [];
  const state={...view,ranges:rivals};
  const passive=line(state,model,mode,view.target,false);
  const lines=[passive];
  if(legal.raise) lines.push(line(state,model,mode,Math.min(legal.max,Math.max(legal.min,raiseTo)),true));
  const used=new Uint8Array(52);
  let seed=2166136261;
  for (const c of [...board,...cards].sort((a,b)=>a-b)) {
    used[c]=1;
    seed=Math.imul(seed^c,16777619);
  }
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rollout=createRollout(view,mode,cards);
  const hands=[],groups=[],rolls=[],table=board.slice();
  let mass=0,squares=0;
  for(let trial=0;trial<samples;trial++) {
    let w=1;
    for(const i of order) {
      let pair;
      do { pair=model[i].draw(random); } while(used[pair[0]] || used[pair[1]]);
      used[pair[0]]=used[pair[1]]=1;
      hands[i]=pair;
      groups[i]=board.length ? strength(pair,board,info) : preflopGroup(pair);
      if(board.length) w*=model[i].weight[groups[i]];
      rolls[i]=random();
    }
    if (jam) {
      const shape=handShape(hands[jamIndex]);
      const density=shoveWeight(shape,proposal);
      w=shoveWeight(shape,jam.width)/density;
      for (const scenario of scenarios) {
        scenario.weight=shoveWeight(shape,scenario.width)/density;
        scenario.mass+=scenario.weight;
      }
    }
    for(let i=board.length;i<5;i++) {
      let c;
      do { c=Math.floor(random()*52); } while(used[c]);
      table[i]=c;
      used[c]=1;
    }
    groups[hands.length]=board.length ? strength(cards,board,info) : preflopGroup(cards);
    rollout.prepare(hands,groups,table,Math.imul(trial+1,0x85ebca6b));
    for(let i=0;i<hands.length;i++) {
      used[hands[i][0]]=used[hands[i][1]]=0;
    }
    for(let i=board.length;i<5;i++) used[table[i]]=0;
    mass+=w;
    squares+=w*w;
    for(const row of lines) {
      const value=rollout.play(row,rolls,w);
      if (jam && row===passive) {
        for (const scenario of scenarios) scenario.sum+=value*scenario.weight;
      }
      row.ev+=w*value;
      row.second+=w*value*value;
    }
  }
  const effective=mass*mass/squares;
  const rows=lines.map(r=>{
    const ev=r.ev/mass;
    const error=Math.sqrt(Math.max(0,r.second/mass-ev*ev)/effective);
    return {move:r.move,cost:r.cost,amount:r.amount,ev,error,
      fold:r.fold/mass,equity:r.contested ? r.equity/r.contested : null,
      layered:r.layered,pressure:r.pressure/mass,later:r.later/mass};
  });
  if(legal.call) rows.unshift({move:'fold',cost:0,ev:0,error:0});
  const reads=lines[1]?.responses.flatMap((r,i)=>r?.n ? [{name:rivals[i].name,
    folds:r.folds,total:r.n,used:!!r.blend}] : []) ?? [];
  const result={rows,reads,samples,effective};
  if (jam) {
    const [tight,loose]=scenarios.map(s=>s.sum/s.mass);
    result.shove={...jam,tight,loose,name:rivals[jamIndex].name};
  }
  return result;
}

// A chart or a plan can value future streets. Veto a costly attack only
// when it loses to both folding and the passive line by a clear margin.
export function losesToPassive(view,comparison) {
  const [passive,attack]=comparison.rows.slice(-2);
  const buffer=2*(passive.error+attack.error)+.05*view.pot;
  return attack.ev+buffer<Math.min(0,passive.ev);
}
