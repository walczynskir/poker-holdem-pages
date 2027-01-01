import { positionCode } from './tutor-view.js?v=0.76.0';
import { bestHand } from './hand-rank.js?v=0.65.0';

const streets = ['preflop','flop','turn','river'];
const actions = ['fold','check','call','bet','raise'];
const modes = ['off','gto','exploit','small'];
import { stakes as limits } from './limits.js?v=0.81.0';
const positions = ['D / SB','D','SB','BB','UTG','UTG+1','UTG+2','LJ','HJ','CO'];
const opportunities = ['threeBet','vsThreeBet','defend','steal','cbet','vsCbet','barrel'];
export const studyLimit = 500;
const rates = ['vpip','pfr','threeBet','vsThreeBet','defend','steal','cbet','headsUp','multi',
  'vsCbet','barrel','showdown','won','match','sizing','flopBet','turnBet','riverBet',
  'flopFold','turnFold','riverFold'];

// Snapshot the legal choice BEFORE committing chips. No bot cards, memory,
// future board, or tutor computation is needed to classify an opportunity.
function spot(game,legal) {
  const pre = game.preflopActions ?? [];
  const raises = pre.filter(m=>m.type==='raise');
  const first = raises[0], last = raises.at(-1);
  if (game.street==='preflop') {
    const tags=[];
    if (!first && legal.raise && !pre.some(m=>m.type==='call') &&
        ['CO','D','D / SB','SB'].includes(position(game))) tags.push('steal');
    if (raises.length===1 && first.fullRaise && first.seat!==0 && legal.call) {
      if (legal.raise) tags.push('threeBet');
      if (game.big===0 || game.small===0) tags.push('defend');
    }
    if (raises.length===2 && first.seat===0 && last.fullRaise && legal.call) tags.push('vsThreeBet');
    return tags;
  }
  if (!last) return [];
  const flop = game.postflopActions?.filter(m=>m.street==='flop' && m.type==='raise') ?? [];
  if (game.street==='flop') {
    if (!last.seat && legal.check && legal.raise) return ['cbet'];
    if (last.seat && flop.length===1 && flop[0].seat===last.seat && legal.call) return ['vsCbet'];
  }
  if (game.street==='turn' && !last.seat && flop.length===1 && !flop[0].seat &&
      legal.check && legal.raise) return ['barrel'];
  return [];
}

const position = game => positionCode(game,0).split(' · ')[0];
export function decisionSample(game,legal,type,amount,coach) {
  const hero=game.players[0];
  const rivals=game.players.slice(1).filter(p=>!p.folded);
  const order=seat=>(seat-game.dealer-1+game.players.length)%game.players.length;
  const inPosition=game.players.every((p,i)=>!i || p.folded || !p.stack || order(i)<order(0));
  const move=type==='call' && legal.check ? 'check' :
    type==='raise' && !game.target ? 'bet' : type;
  const call=legal.call;
  const paid=type==='raise' ? amount-hero.bet : type==='call' ? call : 0;
  const hint=coach?.result;
  return {
    street:game.street, move, paid, call, pot:game.players.reduce((n,p)=>n+p.total,0),
    stack:hero.stack, effective:Math.min(hero.stack,Math.max(0,...rivals.map(p=>p.stack))),
    opponents:rivals.length, inPosition, canRaise:legal.raise, tags:spot(game,legal),
    strength:game.board.length ? bestHand([...hero.cards,...game.board])[0] : null,
    mode:coach?.strategy ?? 'off', suggested:hint?.move ?? null,
    size:type==='raise' ? amount : null,
    suggestedSize:hint?.move==='raise'||hint?.move==='bet' ? hint.amount : null
  };
}

function totals() {
  return {hands:0,net100:0,decisions:0,riverCalls:0,riverCost100:0,riverReturn100:0,rates:{}};
}

// Keep the v1 hundredths-of-BB fields, doing arithmetic in integer
// 1/10000 BB units so odd chips at 5000/10000 survive backup validation.
const units=value=>Math.round(value*100);
const validAmount=value=>Number.isSafeInteger(units(value)) && units(value)/100===value;
// A river call is valued from the decision onwards. Only include heads-up
// calls closing the action with equal contributions and no side pot.
function accumulate(group,hand) {
  const {decisions,blind,net,showdown,sawFlop,won,riverReturn}=hand;
  group.hands++;
  const add=(old,chips)=>(units(old)+chips*(10000/blind))/100;
  group.net100=add(group.net100,net);
  group.decisions+=decisions.length;
  function count(key,yes) {
    const pair=group.rates[key] ??= [0,0];
    if (yes) pair[0]++;
    pair[1]++;
  }
  const pre=decisions.filter(d=>d.street==='preflop');
  if (pre.length) {
    count('vpip',pre.some(d=>d.paid>0));
    count('pfr',pre.some(d=>d.move==='raise'));
  }
  if (sawFlop) count('showdown',showdown);
  if (showdown) count('won',won);
  if (riverReturn!==null) {
    group.riverCalls++;
    group.riverCost100=add(group.riverCost100,decisions.at(-1).paid);
    group.riverReturn100=add(group.riverReturn100,riverReturn);
  }
  for (const d of decisions) {
    const bet=d.move==='bet', fold=d.move==='fold';
    if (d.suggested) {
      count('match',d.move===d.suggested);
      if (d.move===d.suggested && d.size!==null && d.suggestedSize!==null)
        count('sizing',d.size===d.suggestedSize);
    }
    if (d.street!=='preflop') {
      if (d.call) count(d.street+'Fold',fold);
      else if (d.canRaise) count(d.street+'Bet',bet);
    }
    for (const tag of d.tags) {
      switch (tag) {
        case 'threeBet': case 'steal': count(tag,d.move==='raise'); break;
        case 'defend': count(tag,!fold); break;
        case 'vsCbet': case 'vsThreeBet': count(tag,fold); break;
        case 'cbet': count(d.opponents===1?'headsUp':'multi',bet); count(tag,bet); break;
        case 'barrel': count(tag,bet); break;
      }
    }
  }
}

function startingHand(cards) {
  const [a,b]=cards.slice().sort((x,y)=>y%13-x%13);
  const ranks='23456789TJQKA';
  return ranks[a%13]+ranks[b%13]+(a%13===b%13?'':Math.floor(a/13)===Math.floor(b/13)?'s':'o');
}

export function recordStyle(game,series,net) {
  const decisions=game.tracking[0].decisions;
  if (!decisions || game.street!=='done' || game.partialHistory) return;
  const hero=game.players[0];
  const showdown=game.showdown && !hero.folded;
  const returns=game.payouts.filter(a=>a.seat===0&&!a.returned).reduce((n,a)=>n+a.amount,0);
  const last=decisions.at(-1);
  const closed=showdown && last?.street==='river' && last.move==='call' && last.opponents===1 &&
    game.players.every(p=>p.folded ? p.total<=hero.total : p.total===hero.total);
  const hand={number:series.hands,blind:game.bigBlind,seats:game.players.length,
    position:position(game),starting:startingHand(hero.cards),net,decisions,
    sawFlop:game.board.length>=3 && !(last?.street==='preflop' && last.move==='fold'),
    showdown,won:showdown && returns>0,riverReturn:closed ? returns : null};
  const study=series.study ??= {version:1,first:hand.number,total:totals(),byPosition:{},byBlind:{},bySeats:{},recent:[]};
  accumulate(study.total,hand);
  for (const [groups,key] of [[study.byPosition,hand.position],[study.byBlind,hand.blind],[study.bySeats,hand.seats]])
    accumulate(groups[key] ??= totals(),hand);
  study.recent.push(hand);
  if (study.recent.length>studyLimit) study.recent.shift();
}

const natural=n=>Number.isSafeInteger(n)&&n>=0;
const object=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const exact=(o,keys)=>object(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const bool=v=>typeof v==='boolean';
const optional=n=>n===null||natural(n);
function validGroup(g) {
  return exact(g,Object.keys(totals())) && natural(g.hands) && g.hands>0 && validAmount(g.net100) &&
    natural(g.decisions) && natural(g.riverCalls) && [g.riverCost100,g.riverReturn100].every(v=>validAmount(v)&&v>=0) &&
    g.riverCalls<=g.hands && object(g.rates) && Object.entries(g.rates).every(([key,pair])=>
      rates.includes(key) && Array.isArray(pair) && pair.length===2 && pair.every(natural) &&
      pair[0]<=pair[1] && pair[1]<= (['showdown','won','vpip','pfr'].includes(key)?g.hands:g.decisions));
}
function validDecision(d,seats) {
  return exact(d,['street','move','paid','call','pot','stack','effective','opponents','inPosition','canRaise','tags',
    'strength','mode','suggested','size','suggestedSize']) && streets.includes(d.street) && actions.includes(d.move) &&
    [d.paid,d.call,d.pot,d.stack,d.effective,d.opponents].every(natural) && d.paid<=d.stack && d.call<=d.stack &&
    d.effective<=d.stack && d.opponents>0 && d.opponents<seats && bool(d.canRaise) && bool(d.inPosition) &&
    Array.isArray(d.tags) && d.tags.length<=2 && new Set(d.tags).size===d.tags.length &&
    d.tags.every(t=>opportunities.includes(t)) && (d.street==='preflop'?d.strength===null:natural(d.strength)&&d.strength<=8) &&
    modes.includes(d.mode) && (d.mode==='off'?d.suggested===null:actions.includes(d.suggested)) &&
    optional(d.size) && optional(d.suggestedSize);
}
function validHand(h) {
  return exact(h,['number','blind','seats','position','starting','net','decisions','sawFlop','showdown','won','riverReturn']) &&
    natural(h.number) && limits.includes(h.blind) && natural(h.seats) && h.seats>=2 && h.seats<=9 &&
    positions.includes(h.position) && typeof h.starting==='string' && /^[2-9TJQKA]{2}[so]?$/.test(h.starting) &&
    Number.isSafeInteger(h.net) && [h.sawFlop,h.showdown,h.won].every(bool) && (!h.won||h.showdown) &&
    (!h.showdown||h.sawFlop) && optional(h.riverReturn) && Array.isArray(h.decisions) &&
    h.decisions.every(d=>validDecision(d,h.seats));
}
export function validStudy(s,hands) {
  if (!exact(s,['version','first','total','byPosition','byBlind','bySeats','recent']) || s.version!==1 ||
      !natural(s.first) || !s.first || !validGroup(s.total) || s.total.hands>hands-s.first+1 ||
      !Array.isArray(s.recent) || s.recent.length>Math.min(s.total.hands,studyLimit) ||
      !s.recent.every((h,i)=>validHand(h) && h.number<=hands && (i?h.number>s.recent[i-1].number:h.number>=s.first))) return false;
  return [[s.byPosition,positions],[s.byBlind,limits.map(String)],[s.bySeats,['2','3','4','5','6','7','8','9']]].every(([groups,keys])=>{
    if (!object(groups) || !Object.entries(groups).every(([k,g])=>keys.includes(k)&&validGroup(g))) return false;
    const values=Object.values(groups);
    return Object.keys(totals()).every(k=>k==='rates'||(k.endsWith('100') ?
      values.reduce((n,g)=>n+units(g[k]),0)===units(s.total[k]) : values.reduce((n,g)=>n+g[k],0)===s.total[k])) &&
      rates.every(key=>[0,1].every(i=>values.reduce((n,g)=>n+(g.rates[key]?.[i]??0),0)===(s.total.rates[key]?.[i]??0)));
  });
}
