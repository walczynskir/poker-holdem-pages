import { bestFive, bestHand } from './hand-rank.js?v=0.65.0';

export const rate = 100;
export const milestones = {
  hands:[[10,25],[50,50],[100,100],[500,200],[1000,300],[5000,500],[10000,1000]],
  wins:[[1,10],[10,25],[100,100],[1000,500]],
  streak:[[3,50],[5,150]],
  uncontested:[[1,25]],
  block:[[1,100]],
  profit:[[100,150],[500,300],[1000,500]]
};
export const trophies = [0,5,10,15,25,30,50,200,500,1000];
export const complete = 1000;
export const daily = [20,20], weekly = [100,50], profitable = 100;

// Use civil days rather than elapsed 24-hour periods across clock changes.
export function calendar(time) {
  const d = new Date(time);
  const day = Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  return {day,week:day-(d.getDay()+6)%7};
}
export function settlement(game,time=Date.now()) {
  if (game.practice || game.street!=='done') return;
  const hero=game.players[0];
  const payouts=game.payouts.filter(p=>p.seat===0);
  const pot=payouts.reduce((sum,p)=>sum+(p.returned?0:p.amount),0);
  const net=payouts.reduce((sum,p)=>sum+p.amount,0)-hero.total;
  const cards=pot && game.showdown ? bestFive([...hero.cards,...game.board]) : undefined;
  return {settled:true,time,...calendar(time),pot,net,blind:game.bigBlind,cards,showdown:game.showdown};
}
// Leaving a live pot forfeits committed chips. Carry the loss into BB
// totals without treating the abandoned deal as participation.
export function forfeit(game,time=Date.now()) {
  return {settled:true,forfeit:true,time,...calendar(time),net:-game.players[0].total,blind:game.bigBlind,pot:0};
}
export function emptyEconomy() {
  return {hands:0,wins:0,streak:0,uncontested:0,block:0,blockNet:0,profit:0,
    days:0,weeks:0,weekNet:0,earned:{},collection:{}};
}
function grant(awards,id,amount) {
  awards.push({game:'poker',version:1,event:'milestone',id:'poker-v2/'+id,amount,bonus:0});
}
function once(state,awards,id,amount) {
  if (state.earned[id]) return;
  state.earned[id]=amount;
  grant(awards,id,amount);
}
export function closeWeek(state,awards,week=calendar(Date.now()).week) {
  if (!state || !(week>state.week)) return false;
  if (state.weeks>=weekly[0] && state.weekNet>0) grant(awards,'profit-week/'+state.week,profitable);
  state.week=week;
  state.weekNet=state.weeks=0;
  return true;
}

// BB are accumulated as integer ten-thousandths. All table blinds divide 10,000.
export function record(state=emptyEconomy(),facts,awards) {
  if (!facts?.settled || facts.practice || facts.imported || facts.abandoned) return state;
  const {day,week,pot,net,blind,cards,showdown}=facts;
  const units=net*(10000/blind);
  if (![day,week,pot,units].every(Number.isSafeInteger) || pot<0) throw Error('Invalid settlement');
  closeWeek(state,awards,week);
  state.week??=week;
  state.profit+=units;
  state.blockNet+=units;
  if (week===state.week) state.weekNet+=units;
  if (facts.forfeit) {
    state.streak=0;
    return state;
  }
  state.hands++;
  state.wins+=Number(pot>0);
  state.streak=pot ? state.streak+1 : 0;
  state.uncontested+=Number(pot>0 && !showdown);
  if (state.hands%100===0) {
    if (state.blockNet>0) state.block++;
    state.blockNet=0;
  }
  for (const [kind,levels] of Object.entries(milestones)) {
    const value=kind==='profit' ? state.profit/10000 : state[kind];
    for (const [threshold,gc] of levels) if (value>=threshold) once(state,awards,kind+'/'+threshold,gc);
  }
  if (pot && showdown && cards?.length===5) {
    const [rank,high]=bestHand(cards);
    const category=rank===8 && high===14 ? 9 : rank;
    if (category && !state.collection[category]) {
      const gc=trophies[category];
      state.collection[category]={cards,time:facts.time,pot,gc};
      once(state,awards,'trophy/'+category,gc);
      if (Object.keys(state.collection).length===9) once(state,awards,'complete',complete);
    }
  }
  if (week===state.week) {
    if (++state.weeks===weekly[0]) grant(awards,'week/'+week,weekly[1]);
  }
  if (state.day==null || day>state.day) { state.days=0; state.day=day; }
  if (day===state.day && ++state.days===daily[0]) grant(awards,'day/'+day,daily[1]);
  return state;
}
export const poker={rate,record,closeWeek};
