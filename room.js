import { assignPersonality, assignSkill, learner, reactToResult, updateSkill } from './personality.js?v=0.75.0';
import { beginResults, finishResults } from './results.js?v=0.81.0';
import { deal, handStarted, stakes, bigBlind, buyIn, abandonedStacks } from './engine.js?v=0.81.0';

export const initialBank = 10000;
export const minBuyIn = blind => 20 * blind;
export const fullBuyIn = blind => 100 * blind;
export const speeds = ['slow', 'natural', 'fast'];
// Prior releases stored the continuous rotation speed in room.rotation.
export function tableOptions(room) {
  const legacy = speeds.includes(room?.rotation);
  return {
    entryMode:['wait','post'].includes(room?.entryMode) ? room.entryMode : 'start',
    autoTopUp:room?.autoTopUp === true,
    rotation:legacy ? 'continuous' : room?.rotation ?? 'dynamic',
    speed:legacy ? room.rotation : room?.speed ?? 'natural'
  };
}

export const capacity = game => game.capacity ?? game.players.length;
export const place = (game,seat) => game.players[seat].place ?? seat;

const pace = {off:0, slow:.45, natural:1, fast:2.4};
const names = ('Marco Lina Erik Anna Leon Rina Hugo Mei Nico Rose Jun Eva Oscar Mia Ali Vera ' +
  'Ken Leila Leo Ines Wei Hana Max Zola Raul Ada Jin Asha Jack Liv Luis Yuki ' +
  'Paul Aya Sam Nora Min Ida Enzo Iris Ravi Sara Alex Miki Ivan Grace Tom Rita ' +
  'Kai Mila Omar Ella Bo Amira Hans Jia Finn Nia Tao Lucy Paco Zoey Jan Rosa').split(' ');
const temperaments = ['patient','cautious','impulsive','competitive'];
const budgets = [[3000,8000],[8000,20000],[20000,50000],[50000,100000],
  [100000,200000],[250000,500000],[500000,1000000],[5000000,10000000]];
const pick = (items,rng) => items[Math.floor(rng()*items.length)];
const indices = Array.from({length:64},(_,i)=>i);
const homeFor = i => i < 12 ? 0 : i < 28 ? 1 : i < 40 ? 2 : 3;

function member(id, face, home, rng) {
  const [min,max] = budgets[home];
  return { id, face, name:names[face], home, temper:pick(temperaments,rng),
    reserve:min + Math.floor(rng() * ((max-min)/50+1))*50, hands:0, visits:0, memory:{} };
}

function pool(rng) {
  const faces = indices.slice();
  const members = Array.from({length:48},(_,i)=>{
    const face = faces.splice(Math.floor(rng()*faces.length),1)[0];
    const player = member(9+i, face, homeFor(i),rng);
    // Keep a mix of playing styles at each limit, independent of portraits.
    assignPersonality(player,i);
    return player;
  });
  return {members,serial:56,retired:[],reserve:initialBank};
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

// A new table cashes out the previous one. Between deals at the same
// table the player keeps the whole stack, even outside the buy-in limits.
export function entry(game, blind, choice, autoTopUp = false, practice=game?.practice) {
  const {stack,total} = bankroll(game);
  const minimum = minBuyIn(blind);
  const restart = !total || (game?.street==='done' && !stack && total<minBuyIn(stakes[0]));
  const available = practice ? fullBuyIn(blind)*10 : restart ? initialBank : total;
  const maximum = Math.min(available,fullBuyIn(blind));
  const requested = Number.isSafeInteger(choice) ? choice : choice==='fixed' ? buyIn
    : choice || !stack ? maximum : stack;
  const chips = autoTopUp && !Number.isSafeInteger(choice) ? maximum : Math.min(maximum,Math.max(minimum,requested));
  return {chips, left:available-chips, restart, minimum, maximum, allowed:maximum>=minimum};
}

export function nextBuyIn(game) {
  const {stack,reserve} = bankroll(game);
  if (!stack && reserve<minBuyIn(game.bigBlind)) return null;
  const refill = !stack || tableOptions(game.room).autoTopUp
    ? Math.min(reserve,Math.max(0,fullBuyIn(game.bigBlind)-stack)) : 0;
  return {chips:stack+refill,left:reserve-refill,refill};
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
  const index = room.members.indexOf(player);
  const replacement = member(++room.serial, pick(free,rng), player.home,rng);
  assignPersonality(replacement,index);
  room.members[index] = replacement;
  for (const m of room.members) delete m.memory[player.id];
}

const fullBuyInBias = {patient:.05,competitive:.1,cautious:-.05,impulsive:-.1};
const postChance = {patient:.1,cautious:.15,competitive:.4,impulsive:.7};

// Assign once per player, also when continuing a pre-0.60 save.
function refillHabit(m,rng) {
  return m.refills ??= rng() < .4 + (fullBuyInBias[m.temper] ?? 0);
}

// Across equally common temperaments the four bands average 75/10/10/5.
// Round down to a funded step if the selected amount exceeds the budget.
function buyInFor(m, blind, rng) {
  const bias = fullBuyInBias[m.temper] ?? 0;
  refillHabit(m,rng);
  const roll = rng();
  const depth = roll < .75+bias ? 100 : roll < .85+bias/2 ? pick([70,80,90],rng)
    : roll < .95+bias/4 ? pick([40,50,60],rng) : pick([20,30],rng);
  const step = 10*blind;
  return Math.min(depth*blind,Math.floor(m.reserve/step)*step);
}

function sit(m, stack, blind, rng) {
  m.reserve -= stack;
  m.visits++;
  m.session = {start:stack,age:0,limit:20+Math.floor(61*rng()),
    autoTopUp:m.refills && stack===fullBuyIn(blind)};
  return {m,stack};
}

// Reassess after cashing out. Moving up requires both a profit and
// enough buy-ins. Falling below the comfort level moves a regular down.
export function preferredLevel(m) {
  const factor = m.temper==='cautious' ? 5 : m.temper==='impulsive' ? 2 : 3;
  const affordable = stakes.findLastIndex(bb=>m.reserve>=fullBuyIn(bb)*factor);
  let level=m.home;
  while (level<stakes.length-1 && m.reserve>budgets[level][1]*1.3) level++;
  return Math.max(0,Math.min(level,affordable));
}

function arrival(room, excluded, blind, needRisk, rng) {
  let guests = room.members.filter(m=>m.reserve>=minBuyIn(blind) && !excluded.has(m.id));
  if (!guests.length) {
    // Never retire a short regular with chips left. Fund a returning
    // opponent from outside the room only if the whole queue is short.
    const available=room.members.filter(m=>!excluded.has(m.id));
    if (!available.length) return null;
    const visitor=pick(available,rng);
    visitor.reserve+=fullBuyIn(blind);
    guests=[visitor];
  }
  if (blind>100) {
    const funded=guests.filter(m=>m.reserve>=fullBuyIn(blind));
    if (funded.length) guests=funded;
  }
  const bold = guests.filter(m=>m.style==='aggressive');
  if (needRisk && bold.length) guests = bold;
  const level = stakes.indexOf(blind);
  // Weight arrivals, never replace a seated regular to hit a quota.
  // Allow visitors at every limit, favour players near their current level.
  const novice = rng() < [.66,.45,.26,.11,.08,.06,.04,.02][level];
  const preferred = guests.filter(m=>learner(m.skill)===novice);
  if (preferred.length) guests=preferred;
  const weights=guests.map(m=>[12,4,1,.5][Math.abs(preferredLevel(m)-level)] ?? .1);
  let roll=rng()*weights.reduce((a,b)=>a+b);
  const m=guests[weights.findIndex(w=>(roll-=w)<0)] ?? guests.at(-1);
  return {m,stack:buyInFor(m,blind,rng)};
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

// Only previously vacant seats can fill this hand. At sparse tables
// arrival chances increase. Never leave the human playing alone.
function arrivals(gaps, vacated, seats, rng) {
  const open = gaps.filter(i=>!vacated.has(i));
  const chance = .155 + .135 * (gaps.length / seats) ** 2;
  const joining = open.filter(()=>rng() < chance);
  if (!joining.length && gaps.length===seats) joining.push(pick(open.length ? open : gaps,rng));
  return joining;
}

function seatEntrants(old,line,queue,joining,blind,rng) {
  const count = line.length+1;
  // Advance the BB around physical seats, including waiters. Derive the
  // button from the two preceding active seats so no waiter can be skipped
  // or pay twice when the intervening seats change.
  const active = () => [0,...line.flatMap((slot,i)=>slot ? [i+1] : [])];
  const waiting = [];
  if (!old) {
    for (const [i,{m,stack}] of queue) line[i] = sit(m,stack,blind,rng);
    return {waiting,button:0,places:active()};
  }
  const previousBB = place(old,old.big);
  const candidates = line.flatMap((slot,i)=>slot || queue.has(i) ? [i+1] : []);
  if (!candidates.length) throw new RangeError('No funded opponent');
  // When the last opponent leaves, the replacement opens heads-up as BB.
  const bigPlace = candidates.find(i=>i>previousBB) ?? (line.some(Boolean) ? 0 : candidates[0]);
  if (queue.has(bigPlace-1)) {
    const {m,stack} = queue.get(bigPlace-1);
    line[bigPlace-1] = sit(m,stack,blind,rng);
    queue.delete(bigPlace-1);
  }
  const seated = active();
  const beforeBig = offset => seated[(seated.indexOf(bigPlace)+seated.length-offset)%seated.length];
  const button = beforeBig(seated.length===2 ? 1 : 2);
  const distance = pos => (pos-bigPlace+count)%count;
  for (const [i,{m,stack}] of queue) {
    // Don't post in the gap between the button and BB. A waiting player
    // never rerolls the choice on the following hand.
    const eligible = seated.length>2 && distance(i+1)<distance(button);
    const chance = postChance[m.temper] ?? .3;
    if (!joining.includes(i) || !eligible || rng()>=chance) {
      waiting.push({id:m.id,place:i+1,buy:stack});
      continue;
    }
    line[i] = {...sit(m,stack,blind,rng),entryBlind:true};
  }
  return {waiting,button,places:active()};
}

// A single transaction between hands. All chips on the felt belong to
// game.players. Only uncommitted reserves are stored in the room.
function seatPlayers(previous, count, blind, {rotation,speed,autoTopUp,entryMode}, standard, continuing, rng, practice=previous?.practice) {
  const old = previous && structuredClone(previous);
  const room = old?.room ?? pool(rng);
  if (old && !old.room) migrate(old,room);
  // Finish a saved hand under its original rules, migrate on the next deal.
  room.members.forEach((m,i)=>{
    if (!m.personality) assignPersonality(m,i);
    else assignSkill(m,i);
  });
  room.rotation = rotation;
  room.speed = speed;
  room.autoTopUp = autoTopUp;
  room.entryMode = entryMode;
  const dynamic = rotation==='dynamic' && continuing;
  const rate = rotation==='off' ? 'off' : speed;
  const funding = continuing ? nextBuyIn(old) : entry(old,blind,standard,autoTopUp,practice);
  if (!funding || funding.allowed===false) throw new RangeError('Choose a lower stake or a new table');
  const {chips,left} = funding;
  // Repeating a table with refills should respect a smaller initial
  // buy-in even after the second hand has topped up the stack.
  if (!continuing) {
    delete room.firstBuyIn;
    if (autoTopUp && Number.isSafeInteger(standard) && chips<funding.maximum) room.firstBuyIn = chips;
  }
  room.reserve = left;
  const line = Array(count-1).fill(null);
  const excluded = new Set();
  // Waiting seats are bookings. Their buy-in stays in the reserve until
  // the first actual deal, so switching tables needs no second refund.
  const queue = new Map();
  if (continuing) for (const w of old.waiting ?? []) {
    const m = room.members.find(m=>m.id===w.id);
    queue.set(w.place-1,{m,stack:w.buy});
    excluded.add(m.id);
  }
  const changes = [];
  const vacated = new Set();
  // Sometimes several people take a break together.
  const breaks = new Set();
  if (dynamic && old.players.length>3 && rng()<.045*pace[rate]) {
    const seats = old.players.slice(1).map((_,i)=>i+1);
    const n = Math.min(seats.length-1, 2+Math.floor(rng()*3));
    while (breaks.size<n) breaks.add(seats.splice(Math.floor(rng()*seats.length),1)[0]);
  }
  if (old) {
    const stacks = abandonedStacks(old);
    if (handStarted(old)) finishResults(old,stacks);
    for (const [i,p] of old.players.entries()) {
      if (!i) continue;
      const m = regular(old,i);
      const stack = stacks[i];
      if (continuing && m.session.autoTopUp===undefined) {
        m.session.autoTopUp = refillHabit(m,rng) && m.session.start>=fullBuyIn(blind);
      }
      m.profile = p.profile;
      m.reads = p.reads;
      if (old.street==='done') {
        m.hands++;
        updateSkill(m);
        m.session.age++;
      }
      const payout = old.payouts.filter(a=>a.seat===i).reduce((sum,a)=>sum+a.amount,0);
      if (continuing && old.street==='done') reactToResult(m,payout-p.total,blind);
      const slot = place(old,i)-1;
      const why = continuing ? departure(m,stack,p.total-payout,rate,rng) ||
        (breaks.has(i) ? 'break' : null) : 'table';
      if (continuing && !stack && rotation==='off' && m.reserve>=minBuyIn(blind)) {
        const rebuy = Math.min(m.reserve,fullBuyIn(blind));
        m.reserve -= rebuy;
        m.session = {...m.session,age:0,start:rebuy,autoTopUp:m.refills && rebuy===fullBuyIn(blind)};
        line[slot] = {m,stack:rebuy};
      } else if (!why) {
        const refill = m.session.autoTopUp ? Math.min(m.reserve,Math.max(0,fullBuyIn(blind)-stack)) : 0;
        m.reserve -= refill;
        line[slot] = {m,stack:stack+refill};
      } else {
        m.reserve += stack;
        delete m.session;
        if (continuing) {
          changes.push({place:slot+1,id:m.id,name:m.name,stack,why});
          vacated.add(slot);
        }
        if (!m.reserve) retire(room,m,rng);
      }
      excluded.add(m.id);
    }
  }
  // The original 48 keep their identities, records and chips. On the first
  // premium visit sponsor the upper half of the roster once, after cash-out.
  if (!room.premium && blind>100) {
    room.members.forEach((m,i)=>{
      if (i<24) return;
      m.home=i<28 ? 4 : i<32 ? 5 : i<36 ? 6 : 7;
      m.reserve+=member(m.id,m.face,m.home,rng).reserve;
    });
    room.premium=true;
  }
  const risk = line.some(slot=>slot?.m.style==='aggressive');
  const gaps = line.flatMap((s,i)=>s || queue.has(i) ? [] : [i]);
  const joining = dynamic ? arrivals(gaps,vacated,line.length,rng) : gaps;
  const boldSeat = joining.length && !risk ? pick(joining,rng) : -1;
  for (const i of joining) {
    const slot = arrival(room,excluded,blind,i===boldSeat,rng);
    if (!slot) continue;
    queue.set(i,slot);
    excluded.add(slot.m.id);
  }

  const {waiting,button,places} = seatEntrants(continuing ? old : null,line,queue,joining,blind,rng);
  const occupied = line.filter(Boolean);
  const players = [{stack:chips,profile:old?.players[0].profile,reads:old?.players[0].reads},
    ...occupied.map(({m,stack})=>({stack,profile:m.profile,reads:m.reads}))];
  // The first playable hand is the next natural BB when waiting. No
  // skipped hands are dealt, charged to the player or added to history.
  const posts = occupied.flatMap((slot,i)=>slot.entryBlind ? [i+1] : []);
  let firstDealer = places.indexOf(button);
  if (!continuing && entryMode==='wait') firstDealer = players.length===2 ? 1 : players.length-2;
  if (!continuing && entryMode==='post') {
    // Every eligible position from UTG through cutoff, excluding D/SB/BB.
    if (players.length<4) throw new RangeError('Posting requires at least four players');
    firstDealer = 1+Math.floor(rng()*(players.length-3));
    posts.push(0);
  }
  const dealer = firstDealer-1;
  const game = deal(players.length,{players,bigBlind:blind,botStyles:occupied.map(({m})=>m.style),
    entrySeats:posts,
    hand:continuing?old.hand:0,dealer},rng);
  if (practice) game.practice=true;
  game.room = room;
  game.capacity = count;
  game.players.forEach((p,i)=>{
    p.id = i ? occupied[i-1].m.id : 0;
    p.place = places[i];
  });
  beginResults(game,old?.results);
  game.waiting = waiting;
  if (continuing) for (const i of [...joining,...(old.waiting??[]).map(w=>w.place-1)]) {
    const slot = line[i];
    if (!slot && (!joining.includes(i) || !queue.has(i))) continue;
    const change = changes.find(c=>c.place===i+1);
    const joined = slot ? {place:i+1,seat:places.indexOf(i+1),buy:slot.stack}
      : {place:i+1,waitingId:queue.get(i).m.id};
    if (change) Object.assign(change,joined);
    else changes.push(joined);
  }
  game.changes = changes;
  return game;
}

export function openRoom(previous=null, count=6, blind=bigBlind,
    selection=tableOptions(previous?.room), standard=false, rng=Math.random) {
  const options = tableOptions(typeof selection==='string' ? {rotation:selection} : selection);
  if (!stakes.includes(blind) || !['off','continuous','dynamic'].includes(options.rotation) ||
      !speeds.includes(options.speed) || !Number.isInteger(count) || count<2 || count>9) {
    throw new RangeError('Table options');
  }
  return seatPlayers(previous,count,blind,options,standard,false,rng);
}

export function nextRoomHand(game,rng=Math.random) {
  if (game.street!=='done' || !nextBuyIn(game)) throw new Error('Choose a new table');
  return seatPlayers(game,capacity(game),game.bigBlind,tableOptions(game.room),false,true,rng);
}

// A training session never borrows a competitive room, roster or results.
export function practiceTable(count,blind,options,choice,rng=Math.random) {
  if (!stakes.includes(blind)) throw new RangeError('Table stakes');
  return seatPlayers(null,count,blind,tableOptions(options),choice,false,rng,true);
}
