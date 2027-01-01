import { bestFive, bestHand, compare } from './hand-rank.js?v=0.65.0';
import { recordStyle, validStudy } from './playing-style.js?v=0.81.0';

// One series per persistent player. Only the current hand needs seat numbers.
// Keep totals exact and cap the number of evenly spaced graph samples.
export const moves = ['fold','check','call','bet','raise'];
export const bettingRounds = ['preflop','flop','turn','river'];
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
  // An older mid-hand save lacks this marker. Finish its original counters
  // normally, then start observing complete hands on the next deal.
  game.tracking[0].decisions=[];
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

function emptyRounds() {
  return {hands:0,played:[0,0,0,0],folds:[0,0,0,0]};
}

// Count each hand once per round, even when a check or raise precedes a fold.
// Forced posts and a board dealt after an all-in are not decisions.
function countRounds(stats, seat, actions) {
  if (!actions) return;
  stats.hands++;
  const seen = new Set();
  for (const move of actions) {
    if (move.seat!==seat || !moves.includes(move.type)) continue;
    const round = bettingRounds.indexOf(move.street ?? 'preflop');
    if (round<0) continue;
    if (!seen.has(round)) stats.played[round]++;
    seen.add(round);
    if (move.type==='fold') stats.folds[round]++;
  }
}

function handActions(game) {
  if (game.partialHistory || !game.preflopActions || (game.board.length && !game.postflopActions)) return null;
  return game.preflopActions.concat(game.postflopActions ?? []);
}

// Older backups have cumulative profit only. Never count the combined
// gain of several hands as one win after the graph has been downsampled.
export function recordsFor(series) {
  if (series.records) return series.records;
  const records = {win:0, hand:null, partial:series.hands>0};
  const data = points(series);
  for (let i=1;i<data.length;i++) {
    if (data[i][0]-data[i-1][0] === 1)
      records.win = Math.max(records.win, data[i][1]-data[i-1][1]);
  }
  return records;
}

function rememberHand(records, cards, board) {
  if (!Array.isArray(cards) || cards.length!==2 || !Array.isArray(board) || board.length<3 || board.length>5) return;
  const pool = [...cards,...board];
  if (!pool.every(card=>natural(card) && card<52) || new Set(pool).size!==pool.length) return;
  const five = bestFive(pool);
  if (!records.hand || compare(bestHand(five),bestHand(records.hand))>0) records.hand = five;
}

function boardAtFold(board, street) {
  return board.slice(0,({flop:3,turn:4,river:5})[street] ?? 0);
}

function rememberVisible(game, seat, records) {
  const player = game.players[seat];
  if (seat && (!game.showdown || player.folded)) return;
  const fold = player.folded && game.postflopActions?.find(m=>m.seat===seat && m.type==='fold');
  rememberHand(records,player.cards,player.folded ? boardAtFold(game.board,fold?.street) : game.board);
}

// Old hand logs contain names, not IDs. Skip ambiguous matches when a
// retired opponent's name has since been reused by a different player.
export function restoreRecords(game) {
  const series = game.results?.players;
  if (!series) return;
  const old = new Set(Object.keys(series).filter(id=>!series[id].records));
  const missingRounds = new Set(Object.keys(series).filter(id=>!series[id].rounds));
  if (!old.size && !missingRounds.size) return;
  for (const id of old) series[id].records = recordsFor(series[id]);
  for (const id of missingRounds) series[id].rounds = emptyRounds();
  if (game.street==='done') game.players.forEach((p,seat)=>{
    if (missingRounds.has(String(p.id))) countRounds(series[p.id].rounds,seat,handActions(game));
    if (!old.has(String(p.id))) return;
    const records = series[p.id].records;
    const paid = game.payouts.reduce((sum,a)=>sum+(a.seat===seat?a.amount:0),0);
    records.win = Math.max(records.win,paid-p.total);
    rememberVisible(game,seat,records);
  });
  const bots = [...(game.room?.members??[]),...(game.room?.retired??[])];
  for (const hand of game.recentHands??[]) {
    if (hand.partial || !Array.isArray(hand.moves) || !Array.isArray(hand.awards) || !Array.isArray(hand.players)) continue;
    const net = hand.players.map(()=>0);
    let pot = 0;
    for (const m of hand.moves) {
      net[m.seat] -= m.pot-pot;
      pot = m.pot;
    }
    for (const a of hand.awards) net[a.seat] += a.amount;
    hand.players.forEach(({name,cards},seat)=>{
      const matches = seat ? bots.filter(m=>m.name===name) : [{id:0}];
      if (matches.length!==1) return;
      const id = String(matches[0].id);
      if (missingRounds.has(id) && series[id].rounds.hands < series[id].hands)
        countRounds(series[id].rounds,seat,hand.moves);
      if (!old.has(id)) return;
      const {records,gains} = series[id];
      if (natural(net[seat]) && net[seat]<=gains) records.win = Math.max(records.win,net[seat]);
      const fold = hand.moves.find(m=>m.seat===seat && m.type==='fold');
      if (!fold || !seat) rememberHand(records,cards,fold ? boardAtFold(hand.board,fold.street) : hand.board);
    });
  }
}

export function finishResults(game, stacks) {
  if (!game.tracking) return;
  const actions = handActions(game);
  for (const [seat,p] of game.players.entries()) {
    const {start,counts,allIn} = game.tracking[seat];
    const net = (stacks?.[seat] ?? p.stack) - start;
    const series = game.results.players[p.id] ??= emptySeries(
      seat ? game.room.members.find(m=>m.id===p.id).name : '');
    const records = series.records ??= recordsFor(series);
    records.win = Math.max(records.win,net);
    rememberVisible(game,seat,records);
    countRounds(series.rounds ??= emptyRounds(),seat,actions);
    series.hands++;
    if (!seat && actions && !stacks) recordStyle(game,series,net);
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

// Only the five-card result is portable, never a deck, seat assignment
// or concealed opponent cards. Player IDs are local to an installation.
const natural = n=>Number.isSafeInteger(n) && n>=0;
const exact = (obj,keys)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
function validSeries(s,human) {
  const keys = Object.keys(emptySeries(''));
  if (s && Object.hasOwn(s,'study')) {
    if (!human || !validStudy(s.study,s.hands)) return false;
    keys.push('study');
  }
  if (s && Object.hasOwn(s,'rounds')) {
    keys.push('rounds');
    const r = s.rounds;
    const vector = a=>Array.isArray(a) && a.length===bettingRounds.length && a.every(natural);
    if (!exact(r,['hands','played','folds']) || !natural(r.hands) || r.hands>s.hands ||
        !vector(r.played) || !vector(r.folds) || !Array.isArray(s.counts)) return false;
    let remaining = r.hands;
    for (const [i,n] of r.played.entries()) {
      if (n>remaining || r.folds[i]>n) return false;
      remaining -= r.folds[i];
    }
    if (r.hands-remaining>s.counts[0]) return false;
  }
  if (s && Object.hasOwn(s,'records')) {
    keys.push('records');
    const r = s.records;
    if (!exact(r,['win','hand','partial']) || typeof r.partial!=='boolean' ||
        !natural(r.win) || r.win>s.gains) return false;
    if (r.hand!==null && !(Array.isArray(r.hand) && r.hand.length===5 &&
        r.hand.every(n=>natural(n) && n<52) && new Set(r.hand).size===5)) return false;
  }
  return exact(s,keys) && typeof s.name==='string' && Array.from(s.name).length<=16 &&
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
      validSeries(s,id==='0') && s.hands<=r.players[0].hands));
}
export function mergeResults(...lists) {
  const latest = new Map();
  for (const item of lists.flat()) {
    if (item?.players[0] && (latest.get(item.id)?.players[0].hands ?? 0)<item.players[0].hands)
      latest.set(item.id,item);
  }
  return [...latest.values()];
}
