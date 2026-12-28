import { beginResults, finishResults } from './results.js?v=0.45.0';
import { deal, handStarted, stakes, bigBlind, buyIn, abandonedStacks } from './engine.js?v=0.49.0';

export const initialBank = 10000;
export const rotations = ['off', 'slow', 'natural', 'fast'];
const pace = {off:0, slow:.45, natural:1, fast:2.4};
const names = ('Marco Lina Erik Anna Leon Rina Hugo Mei Nico Rose Jun Eva Oscar Mia Ali Vera ' +
  'Ken Leila Leo Ines Wei Hana Max Zola Raul Ada Jin Asha Jack Liv Luis Yuki ' +
  'Paul Aya Sam Nora Min Ida Enzo Iris Ravi Sara Alex Miki Ivan Grace Tom Rita ' +
  'Kai Mila Omar Ella Bo Amira Hans Jia Finn Nia Tao Lucy Paco Zoey Jan Rosa').split(' ');
const styles = ['aggressive','defensive','neutral'];
const temperaments = ['patient','cautious','impulsive','competitive'];
const budgets = [[3000,8000],[8000,20000],[20000,50000],[50000,100000]];
const pick = (items,rng) => items[Math.floor(rng()*items.length)];
const indices = Array.from({length:64},(_,i)=>i);
const homeFor = i => i < 12 ? 0 : i < 28 ? 1 : i < 40 ? 2 : 3;

function member(id, face, home, rng) {
  const [min,max] = budgets[home];
  return { id, face, name:names[face], home, style:pick(styles,rng), temper:pick(temperaments,rng),
    reserve:min + Math.floor(rng() * ((max-min)/50+1))*50, hands:0, visits:0, memory:{} };
}

function pool(rng) {
  const faces = indices.slice();
  const members = Array.from({length:48},(_,i)=>{
    const face = faces.splice(Math.floor(rng()*faces.length),1)[0];
    const player = member(9+i, face, homeFor(i),rng);
    // Keep a mix of playing styles at each limit, independent of portraits.
    player.style = styles[i%3];
    return player;
  });
  return {members,serial:56,retired:[],rotation:'natural',reserve:initialBank};
}

export function bankroll(game) {
  if (!game) return {stack:buyIn,reserve:initialBank-buyIn,total:initialBank};
  const hero = game.players[0];
  const refund = game.street === 'preflop' && !handStarted(game);
  const stack = hero.stack + (refund ? hero.total : 0);
  const previous = hero.stack + (game.street === 'done' ? 0 : hero.total);
  const reserve = game.room?.reserve ?? Math.max(0,initialBank-previous);
  return {stack,reserve,total:reserve+stack};
}

export function entry(game, blind, standard) {
  const {stack,total} = bankroll(game);
  const available = total || initialBank;
  const requested = standard === 'fixed' ? buyIn : standard || !stack ? blind*100 : stack;
  const chips = Math.min(requested,available);
  return {chips, left:available-chips, restart:!total};
}

export function regular(game,seat) {
  return game.room?.members.find(p=>p.id === game.players[seat].id);
}

// Attach old seats only when moving on from the saved hand. Keep editor IDs
// 1–8 and the observations already made in this company.
function migrate(game,room) {
  room.reserve = bankroll(game).reserve;
  game.players[0].id = 0;
  game.players.slice(1).forEach((p,i)=>{
    const m = room.members[i];
    m.id = p.id = i+1;
    m.style = game.botStyles[i];
    m.visits = 1;
    m.reserve = Math.max(0,m.reserve-p.stack-(game.street==='done'?0:p.total));
    m.session = {start:Math.max(p.stack+p.total,100*game.bigBlind), age:0, limit:45};
  });
  game.room = room;
  for (const [i,p] of game.players.entries()) {
    if (!i) continue;
    const m = regular(game,i);
    for (const other of game.players) {
      if (other !== p && other.profile) m.memory[other.id] = {...other.profile};
    }
  }
}

function retire(room, player, rng) {
  const free = indices.filter(i=>!room.members.some(m=>m.face===i) &&
    !room.retired.slice(-8).some(m=>m.name===names[i]));
  room.retired.push({id:player.id,name:player.name,hands:player.hands,visits:player.visits});
  room.members[room.members.indexOf(player)] = member(++room.serial, pick(free,rng), player.home,rng);
  for (const m of room.members) delete m.memory[player.id];
}

// Choose a group first so a crowded lower limit doesn't dominate a VIP game.
function arrival(room, excluded, blind, needRisk, rng) {
  let guests = room.members.filter(m=>m.reserve>0 && !excluded.has(m.id));
  const price = 100*blind;
  // Short stacks can return at the cheapest table rather than disappear
  // forever just because they have less than one full buy-in left.
  const funded = guests.filter(m=>m.reserve>=price || blind===stakes[0]);
  if (funded.length) guests = funded;
  else guests = guests.filter(m=>m.reserve === Math.max(...guests.map(g=>g.reserve)));
  const bold = guests.filter(m=>m.style==='aggressive');
  if (needRisk && bold.length) guests = bold;
  const level = stakes.indexOf(blind);
  const groups = [[],[],[]];
  for (const m of guests) {
    // Regulars can move up after big wins or down as their reserves dwindle.
    const factor = m.temper==='cautious' ? 5 : m.temper==='impulsive' ? 2 : 3;
    const comfortable = stakes.findLastIndex(bb=>m.reserve >= bb*100*factor);
    const home = Math.max(0, Math.min(m.home + Number(m.reserve>budgets[m.home][1]*1.3), comfortable));
    groups[Math.min(2,Math.abs(home-level))].push(m);
  }
  const weights = groups.map((g,i)=>g.length ? [6,3,1][i] : 0);
  let roll = rng()*weights.reduce((a,b)=>a+b);
  const index = weights.findIndex(w=>(roll-=w)<0);
  const m = pick(groups[index],rng);
  const stack = Math.min(price,m.reserve);
  m.reserve -= stack;
  m.visits++;
  m.session = {start:stack,age:0,limit:20+Math.floor(61*rng())};
  return {m, stack};
}

function departure(m, stack, loss, rotation, rng) {
  const rate = pace[rotation];
  if (!stack) return 'bust';
  if (!rate) return null;
  const {start,age,limit} = m.session;
  if (age >= limit/rate) return 'time';
  const cautious = m.temper==='cautious';
  const chasing = m.temper==='competitive' || m.temper==='impulsive';
  if (stack<=start*.4 && rng()<rate*(cautious ? .45 : chasing ? .03 : .13)) return 'loss';
  if (stack>=start*2 && rng()<rate*(cautious ? .25 : chasing ? .018 : .06)) return 'win';
  if (loss>=start*.35 && rng()<rate*(m.temper==='impulsive' ? .3 : .06)) return 'loss';
  if (age>=5 && rng()<rate*(m.temper==='patient' ? .002 : .006)) return 'break';
  return null;
}

// A single transaction between hands. All chips on the felt belong to
// game.players. Only uncommitted reserves are stored in the room.
function seatPlayers(previous, count, blind, rotation, standard, continuing, rng) {
  const old = previous && structuredClone(previous);
  const room = old?.room ?? pool(rng);
  if (old && !old.room) migrate(old,room);
  room.rotation = rotation;
  const {chips,left} = entry(old,blind,standard);
  room.reserve = left;
  const line = Array(count-1).fill(null);
  const excluded = new Set();
  const changes = [];
  if (old) {
    const stacks = abandonedStacks(old);
    if (handStarted(old)) finishResults(old,stacks);
    for (const [i,p] of old.players.entries()) {
      if (!i) continue;
      const m = regular(old,i);
      const stack = stacks[i];
      m.profile = p.profile;
      m.reads = p.reads;
      if (old.street==='done') {
        m.hands++;
        m.session.age++;
      }
      const payout = old.payouts.filter(a=>a.seat===i).reduce((sum,a)=>sum+a.amount,0);
      const why = continuing ? departure(m,stack,p.total-payout,rotation,rng) : 'table';
      if (continuing && !stack && rotation==='off' && m.reserve) {
        const rebuy = Math.min(m.reserve,100*blind);
        m.reserve -= rebuy;
        m.session = {...m.session,age:0,start:rebuy};
        line[i-1] = {m,stack:rebuy};
      } else if (!why) line[i-1] = {m,stack};
      else {
        m.reserve += stack;
        delete m.session;
        if (continuing) changes.push({seat:i,id:m.id,name:m.name,stack,why});
        if (!m.reserve) retire(room,m,rng);
      }
      excluded.add(m.id);
    }
  }
  const risk = line.some(slot=>slot?.m.style==='aggressive');
  const gaps = line.flatMap((s,i)=>s ? [] : [i]);
  const boldSeat = gaps.length && !risk ? pick(gaps,rng) : -1;
  for (const i of gaps) {
    line[i] = arrival(room,excluded,blind,i===boldSeat,rng);
    excluded.add(line[i].m.id);
  }
  const players = [{stack:chips,profile:old?.players[0].profile,reads:old?.players[0].reads},
    ...line.map(({m,stack})=>({stack,profile:m.profile,reads:m.reads}))];
  const game = deal(count,{players,bigBlind:blind,botStyles:line.map(({m})=>m.style),
    hand:continuing?old.hand:0,dealer:continuing?old.dealer:-1},rng);
  game.room = room;
  game.players.forEach((p,i)=>{ p.id = i ? line[i-1].m.id : 0; });
  beginResults(game,old?.results);
  game.changes = changes.map(change=>({...change,buy:line[change.seat-1].stack}));
  return game;
}

export function openRoom(previous=null, count=6, blind=bigBlind,
    rotation=previous?.room?.rotation ?? 'natural', standard=false, rng=Math.random) {
  if (!stakes.includes(blind) || !rotations.includes(rotation)) throw new RangeError('Table options');
  return seatPlayers(previous,count,blind,rotation,standard,false,rng);
}

export function nextRoomHand(game,rng=Math.random) {
  if (game.street!=='done' || !bankroll(game).total) throw new Error('Choose a new table');
  return seatPlayers(game,game.players.length,game.bigBlind,game.room?.rotation ?? 'natural',false,true,rng);
}
