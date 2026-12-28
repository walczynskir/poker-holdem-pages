// One series per persistent player. Only the current hand needs seat numbers.
// Keep totals exact and cap the number of evenly spaced graph samples.
export const moves = ['fold','check','call','bet','raise'];
export const sampleLimit = 256;
export function beginResults(game, previous) {
  game.results = previous ?? {
    id:Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join(''),
    players:{}
  };
  game.tracking = game.players.map((p,seat)=>({
    start:p.stack + p.total - game.payouts.reduce((sum,a)=>sum+(a.seat===seat?a.amount:0),0),
    counts:[0,0,0,0,0], allIn:0
  }));
  // Two very short stacks can run out the board during the deal.
  if (game.street==='done') finishResults(game);
}

export function recordMove(game, seat) {
  if (!game.tracking) return;
  const p = game.players[seat];
  const type = p.action.type==='raise' && game.street!=='preflop' && !p.action.increase
    ? 'bet' : p.action.type;
  game.tracking[seat].counts[moves.indexOf(type)]++;
  if (!p.stack) game.tracking[seat].allIn++;
}

function emptySeries(name) {
  return {name,hands:0,profit:0,gains:0,losses:0,counts:[0,0,0,0,0],allIn:0,step:1,samples:[]};
}

export function finishResults(game, stacks) {
  if (!game.tracking) return;
  for (const [seat,p] of game.players.entries()) {
    const {start,counts,allIn} = game.tracking[seat];
    const net = (stacks?.[seat] ?? p.stack) - start;
    const series = game.results.players[p.id] ??= emptySeries(
      seat ? game.room.members.find(m=>m.id===p.id).name : '');
    series.hands++;
    series.gains += Math.max(0,net);
    series.losses += Math.max(0,-net);
    series.profit += net;
    counts.forEach((value,i)=>series.counts[i]+=value);
    series.allIn += allIn;
    if (series.hands % series.step === 0) series.samples.push(series.profit);
    if (series.samples.length>sampleLimit) {
      series.step *= 2;
      series.samples = series.samples.filter((_,i)=>i%2===1);
    }
  }
  delete game.tracking;
}

export function points(series) {
  const values = [[0,0], ...series.samples.map((profit,i)=>[(i+1)*series.step,profit])];
  if (series.hands % series.step) values.push([series.hands,series.profit]);
  return values;
}

// Portable results contain no accounts, current wagers, hole cards or private
// bot profiles. A different installation can have the same seat and player IDs.
const natural = n=>Number.isSafeInteger(n) && n>=0;
const exact = (obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
function validSeries(s) {
  return exact(s,Object.keys(emptySeries(''))) && typeof s.name==='string' && Array.from(s.name).length<=16 &&
    natural(s.hands) && s.hands>0 && natural(s.gains) && natural(s.losses) && s.profit===s.gains-s.losses &&
    Array.isArray(s.counts) && s.counts.length===moves.length && s.counts.every(natural) &&
    natural(s.allIn) && s.allIn<=s.hands && natural(s.step) && Number.isInteger(Math.log2(s.step)) &&
    Array.isArray(s.samples) && s.samples.length<=sampleLimit && s.samples.length===Math.floor(s.hands/s.step) &&
    s.samples.every(n=>Number.isSafeInteger(n) && n>=-s.losses && n<=s.gains) &&
    (s.hands%s.step!==0 || s.samples.at(-1)===s.profit);
}
export function validResults(list) {
  return Array.isArray(list) && list.every(r=>exact(r,['id','players']) && typeof r.id==='string' &&
    /^[a-f0-9]{32}$/.test(r.id) && r.players && !Array.isArray(r.players) && r.players[0] &&
    Object.entries(r.players).every(([id,s])=>natural(Number(id)) && String(Number(id))===id &&
      validSeries(s) && s.hands<=r.players[0].hands));
}
export function mergeResults(...lists) {
  const latest = new Map();
  for (const item of lists.flat()) {
    if (item?.players[0] && (latest.get(item.id)?.players[0].hands ?? 0)<item.players[0].hands)
      latest.set(item.id,item);
  }
  return [...latest.values()];
}
