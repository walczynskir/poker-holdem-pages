// One common runout for all legal choices. Opponents can match the new
// price or fold. Later bets and re-raises are outside this comparison.
import { responseModel, strength } from './range-model.js?v=0.68.0';
import { sevenScore } from './seven-score.js?v=0.62.0';
import { handShape } from './opening-ranges.js?v=0.68.0';
import { readOpener, readThreeBet } from './preflop-reads.js?v=0.60.0';

import { tableBlind } from './engine.js?v=0.68.0';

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
  return ranges.map(r=>{
    const read=mode==='exploit' && r===opened && !r.limpers?.length ? readOpener(r.reads,r.behindAtOpen) : null;
    const threeRead=mode==='exploit' && firstBehind!=null && firstOpen<=5*view.bigBlind && r.raiseLevel===2
      ? readThreeBet(r.reads,firstBehind) : null;
    return {...r,modelBehind:read?.wide ? Math.min(2,r.behindAtOpen) : read?.tight ? 5 : r.behindAtOpen,
      wider:!!read?.wide, threeRead,
      smallThree:!view.board.length && target<=2*firstOpen && target<=6*view.bigBlind,
      largeThree:!view.board.length && (target>12*view.bigBlind || target>=4*firstOpen),
      lateThree:firstBehind<=3 && !r.early,
      calledOpen:r.calledOpen || !view.board.length && !!opened && r.preflop==='call' && r.wager===target,
      earlyOpen:opened?.behindAtOpen>=5};
  });
}

function line(view,model,mode,amount,attack) {
  const {legal,ranges,heroBet=0,heroTotal=heroBet}=view;
  const cost=attack ? amount-heroBet : legal.call;
  const cap=heroTotal+cost;
  const responses=ranges.map((r,i)=>response(view,mode,r,model[i],amount,cost,attack));
  const totals=ranges.map((r,i)=>Math.min(cap,(r.contributed ?? r.wager ?? 0)+(responses[i]?.due ?? 0)));
  const extra=ranges.map((r,i)=>totals[i]-Math.min(cap,r.contributed ?? r.wager ?? 0));
  const side=totals.some(n=>n<cap);
  const levels=side ? [...new Set([...totals,cap])].sort((a,b)=>a-b) : null;
  return {move:attack ? view.target ? 'raise':'bet' : legal.check ? 'check':'call',
    amount,cost,responses,totals,extra,levels,cap,ev:0,second:0,fold:0,contested:0,equity:0};
}

// Each live short stack can win only its layers. Folded chips remain,
// unmatched excess comes back, and ties share only the relevant layer.
function layeredReturn(view,line,live,scores,hero) {
  let paid=0,previous=0;
  for (const level of line.levels) {
    let chips=level-previous, tied=1, beaten=false;
    for (const n of view.deadChips ?? []) chips+=Math.max(0,Math.min(n,level)-previous);
    for(let i=0;i<live.length;i++) {
      const n=live[i] ? line.totals[i] : (view.ranges[i].contributed ?? view.ranges[i].wager ?? 0);
      chips+=Math.max(0,Math.min(n,level)-previous);
      if (!live[i] || n<level) continue;
      if(scores[i]>hero) beaten=true;
      if(scores[i]===hero) tied++;
    }
    if(!beaten) paid+=chips/tied;
    previous=level;
  }
  return paid;
}

export function actionValues(view,mode,raiseTo=comparisonSize(view,mode),samples=3072) {
  const {board,legal,pot}=view;
  // Canonical suits keep the chart, tutor and bots identical before
  // any board cards have made suit identity relevant.
  const {high,low,suited}=handShape(view.cards);
  const cards=board.length ? view.cards : [high-2,low-2+(suited ? 0 : 13)];
  const rivals=opponents(view,mode);
  const {model,info}=responseModel({...view,ranges:rivals});
  const passive=line(view,model,mode,view.target,false);
  const lines=[passive];
  if(legal.raise) lines.push(line(view,model,mode,Math.min(legal.max,Math.max(legal.min,raiseTo)),true));
  const used=new Uint8Array(52);
  let seed=2166136261;
  for (const c of [...board,...cards].sort((a,b)=>a-b)) {
    used[c]=1;
    seed=Math.imul(seed^c,16777619);
  }
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const hands=[],groups=[],rolls=[],scores=[],live=[],table=board.slice();
  let mass=0,squares=0;
  for(let trial=0;trial<samples;trial++) {
    let w=1;
    for(let i=0;i<model.length;i++) {
      let pair;
      do { pair=model[i].draw(random); } while(used[pair[0]] || used[pair[1]]);
      used[pair[0]]=used[pair[1]]=1;
      hands[i]=pair;
      groups[i]=board.length ? strength(pair,board,info) : preflopGroup(pair);
      if(board.length) w*=model[i].weight[groups[i]];
      rolls[i]=random();
    }
    for(let i=board.length;i<5;i++) {
      let c;
      do { c=Math.floor(random()*52); } while(used[c]);
      table[i]=c;
      used[c]=1;
    }
    const hero=sevenScore(cards,table);
    for(let i=0;i<hands.length;i++) {
      scores[i]=sevenScore(hands[i],table);
      used[hands[i][0]]=used[hands[i][1]]=0;
    }
    for(let i=board.length;i<5;i++) used[table[i]]=0;
    mass+=w;
    squares+=w*w;
    for(const row of lines) {
      let opponents=0,ties=1,beaten=false,finalPot=pot+row.cost;
      for(let i=0;i<hands.length;i++) {
        const response=row.responses[i];
        live[i]=!response || rolls[i]<response.chances[groups[i]];
        if(!live[i]) continue;
        opponents++;
        finalPot+=row.extra[i];
        if(scores[i]>hero) beaten=true;
        if(scores[i]===hero) ties++;
      }
      const share=beaten ? 0 : 1/ties;
      if(!opponents) row.fold+=w;
      else {
        row.contested+=w;
        row.equity+=w*share;
      }
      const value=(row.levels ? layeredReturn(view,row,live,scores,hero) : share*finalPot)-row.cost;
      row.ev+=w*value;
      row.second+=w*value*value;
    }
  }
  const effective=mass*mass/squares;
  const rows=lines.map(r=>{
    const ev=Math.max(-r.cost,r.ev/mass);
    const error=Math.sqrt(Math.max(0,r.second/mass-ev*ev)/effective);
    return {move:r.move,cost:r.cost,amount:r.amount,ev,error,
      fold:r.fold/mass,equity:r.contested ? r.equity/r.contested : null,
      layered:!!r.levels};
  });
  if(legal.call) rows.unshift({move:'fold',cost:0,ev:0,error:0});
  const reads=lines[1]?.responses.flatMap((r,i)=>r?.n ? [{name:rivals[i].name,
    folds:r.folds,total:r.n,used:!!r.blend}] : []) ?? [];
  return {rows,reads,samples,effective};
}

// A chart or a plan can value future streets. Veto a costly attack only
// when it loses to both folding and the passive line by a clear margin.
export function losesToPassive(view,comparison) {
  const [passive,attack]=comparison.rows.slice(-2);
  const buffer=2*(passive.error+attack.error)+.05*view.pot;
  return attack.ev+buffer<Math.min(0,passive.ev);
}
