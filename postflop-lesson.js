import { postflopPlan } from './postflop.js?v=0.76.0';
import { suggestedTotal } from './preflop.js?v=0.76.0';
import { ranks, suits } from './engine.js?v=0.76.0';
import { sevenScore } from './seven-score.js?v=0.62.0';
import { copy } from './strings.js?v=0.70.1';
import { lesson } from './lessons.js?v=0.76.0';

const pct = n=>Math.round(100*n)+'%';
const rank = n=>ranks[n-2].replace('T','10');
const label = c=>rank(c%13+2)+suits[Math.floor(c/13)];

// Concrete, legal illustrations from the visible cards only. Prefer an
// underpair on a paired board and a weaker kicker on an unpaired board.
function examples({view,paired,score}) {
  const {cards,board}=view;
  const hero=sevenScore(cards,board);
  const known=new Set([...cards,...board]);
  const top=Math.max(...board.map(c=>c%13));
  let worse, better;
  const sameSuit=(a,b)=>Math.floor(a/13)===Math.floor(b/13);
  function tryPair(a,b) {
    if(a===b || known.has(a) || known.has(b)) return;
    const value=sevenScore([a,b],board);
    if(value<hero && !worse) worse=label(a)+' '+label(b);
    if(value>hero && !better) better=label(a)+' '+label(b);
  }
  for(const pocket of (paired && score[0]===2 ? [true,false] : [false,true])) {
    for(let i=12;i>=0 && (!worse || !better);i--) {
      if(!pocket && i===top) continue;
      for(let x=0;x<4;x++) for(let y=0;y<4;y++) {
        const a=(pocket ? i : top)+13*x, b=i+13*y;
        if(!sameSuit(a,b)) tryPair(a,b);
      }
    }
  }
  return {worse,better};
}

export function explainPostflop(a,mode,language) {
  const {view,score,hand,exposed,paired,price,equity,called,outs,suited,suit,read,count,closing}=a;
  const {legal,pot,board}=view;
  const {move,amount:raw,reason:purpose,comparison,commitment}=postflopPlan(a,mode);
  const amount=commitment?.total ?? (raw ? suggestedTotal(view,raw) : undefined);
  const t=copy[language];
  const l=(key,...args)=>lesson(language,key,...args);
  const action=move==='raise' ? l('raiseTo',amount) : move==='bet' ? t.bet+' '+amount
    : move==='call' ? t.call+' '+legal.call : t[move];
  const handLabel=l('hands').split(',')[score[0]];
  const future=board.length<5 && !closing;
  const facing=!!legal.call;
  const {worse,better}=examples(a);
  const why=[];
  if (commitment) {
    const {afterCall,behind,spr}=commitment;
    why.push(l(facing ? 'sprRaise' : 'sprBet',afterCall,behind,
      spr.toLocaleString(language,{maximumFractionDigits:2})));
    if (amount===legal.max) why.push(l('lastChips',amount-view.heroBet));
  }
  const draw=outs>0 && !hand.strong && (!hand.top || purpose==='semi');
  if (exposed) why.push(l('pfPair',rank(score[1]),rank(score[2]),rank(paired)));
  if (purpose==='board') why.push(l('pfBoard'));
  else if (move==='fold') why.push(l(purpose==='futureLoss' ? 'avLoss' : 'pfTooMuch',legal.call));
  else if (purpose==='bluff') why.push(l('pfBluff'));
  else if (purpose==='semi') why.push(l('pfSemi'));
  else if (amount) {
    why.push(worse ? l('pfPaid',amount,worse) : l('value'));
    if(purpose==='protect') why.push(l('pfProtect'));
  } else if (move==='check') why.push(hand.bet ? l('pfControl') : l('free'));
  else if(purpose==='closed') why.push(l('enough'));
  else if(purpose==='control') why.push(l('pfControl'));
  else if(purpose==='draw') why.push(l('pfDrawCall',legal.call));
  else why.push(l('pfCatch',legal.call));
  if(draw) why.push(l('pfOuts',outs,pct(outs/(50-board.length))));
  const example=[];
  if(!hand.shared && !amount && worse && hand.bet) example.push(l('pfBeat',worse));
  if(!hand.shared && !exposed && better && !amount && !draw) example.push(l('pfLose',better));
  const next=[];
  if(future && !commitment && move!=='fold' && amount!==legal.max) {
    next.push(l(view.inPosition ? 'pfPosition' : 'pfFirst'));
    if(suited===2 && !a.flush && score[0]<6) next.push(l('pfSuit',suits[suit]));
    else if(view.pendingRaise && !amount) next.push(l('risk'));
  }
  const context=facing ? l('pfCost',legal.call,pot+legal.call,pct(price))
    : t.pot+' '+pot+' · '+l('active')+' '+count;
  // These are current range estimates, before later folds select the showdown hands.
  const passive=comparison?.rows.find(r=>r.move==='call' || r.move==='check');
  const stay=comparison?.rows.at(-1);
  const reason=passive?.layered ? [l('avSide')] : [l('equity')+' · '+pct(equity)+'.'];
  if(legal.raise && !a.committed && !hand.shared && !stay?.layered)
    reason.push(l('pfStay',pct(commitment ? stay.equity ?? called : called)));
  const observed=a.profiles.filter(p=>p?.decisions>=8);
  let evidence;
  if(mode==='exploit') {
    if(a.jam) {
      evidence=l('shoveHistory',a.jam.name,a.jam.shoves,a.jam.total);
      why.unshift(evidence);
    } else if(read.enough && !facing) {
      evidence=l('pfReads',read.folds,read.total);
      reason.push(evidence);
    }
    if(!a.jam && facing && a.aggressionRate!==null && (a.aggressionRate>.30 || a.aggressionRate<.10)) {
      evidence=l('pfAggression',pct(a.aggressionRate));
      reason.push(evidence);
    } else if(observed.length) reason.push(l('observed',pct(observed.reduce((s,p)=>s+p.raises/p.decisions,0)/observed.length)));
    else if(!evidence) reason.push(l('base'));
  }
  if(a.committed) reason.push(l('noMore'));
  const metrics=[facing && l('formula',legal.call,pot+legal.call,pct(price)),
    facing && l('breakEven'),l('sample'),l('weighted'),l('active')+' · '+count+'.',
    board.length<5 && !hand.bet && !outs && l('outs')].filter(Boolean).join(' ');
  return {move,action,amount,handLabel,comparison,why:why.join(' '),example:example.join(' '),
    reason:reason.join(' '),context,next:next.join(' '),metrics,evidence,
    metricsTitle:l('estimate')};
}
