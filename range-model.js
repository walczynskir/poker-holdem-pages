import { openingHand, handShape } from './opening-ranges.js?v=0.73.0';
import { sevenScore, scoreCategory } from './seven-score.js?v=0.62.0';

export function rangeWeight(hand, range) {
  const { high, low, suited } = handShape(hand);
  const premium = high === low ? high >= 9 : high === 14 && low >= (suited ? 10 : 11) || high === 13 && low === 12;
  const playable = high === low || high === 14 || (high >= 11 && low >= 9) || (suited && high - low <= 2);
  let preflop = range.preflop === 'call' && !playable ? .30 : 1;
  // A player who matched a raise has paid more than a limper. Against
  // an early open weight pairs, suited hands and high cards more heavily.
  if (range.calledOpen) {
    const core = high === low || (suited && high === 14) || (high >= 11 && low >= 10);
    preflop = core ? 1 : playable ? (range.earlyOpen ? .32 : .62) : (range.earlyOpen ? .035 : .10);
  }
  if (range.preflop === 'raise') {
    // Use public position, never a bot's private style or a sizing tell.
    // Even a small weight on every off-chart combination adds up quickly.
    const behind = range.modelBehind ?? range.behindAtOpen ?? (range.early ? 5 : 3);
    if (range.jamRange) {
      // A sizeable all-in is a narrower signal than an ordinary opening.
      // A repeated pattern allows medium pairs and weaker high cards.
      const value=high===low ? high>=11 : high===14 && low===13;
      const loose=range.jamRange==='wide';
      if (value) return 1;
      if (premium) return loose ? .98 : .33;
      if (high===low || low>=10 || high===14 && suited) return loose ? .60 : .025;
      return loose && playable ? .10 : .002;
    } else if (range.raiseLevel >= 3) {
      const top = high === low ? high >= 12 : high === 14 && low === 13;
      preflop = top ? 1 : premium ? .09 : .001;
    } else if (range.raiseLevel === 2 && range.threeRead?.wide) {
      // More suited aces, broadways and medium pairs, never a known bluff.
      preflop = premium ? 1 : high === low || (suited && high === 14) ||
        (high >= 11 && low >= 10) ? .65 : playable ? .16 : .012;
    } else if (range.raiseLevel === 2 && range.threeRead?.tight) {
      preflop = (high === low && high >= 12) || (high === 14 && low === 13) ? 1 : premium ? .15 : .002;
    } else if (range.raiseLevel === 2) {
      // A late confrontation or a small price permits more medium pairs
      // and suited hands. Never infer the bettor's actual cards or style.
      const core = high === low ? high >= 11 : high === 14 && low === 13;
      const fringe = high === low ? high >= 9 : high === 14 && low >= (suited ? 11 : 12)
        || suited && high === 13 && low === 12;
      const width = range.largeThree ? .25 : range.lateThree ? 1 : range.smallThree ? .75 : .45;
      preflop = core ? 1 : fringe ? width : playable ? .035 * width : .001;
    } else if (!openingHand(hand, behind, range.wider ? 'wide' : 'base', range.headsUpButton)) {
      preflop = openingHand(hand, behind, 'wide', range.headsUpButton) ? .25 : playable ? .035 : .003;
    }
  }
  return preflop;
}

// Cache only the public preflop prior. Blockers, subsequent actions and
// willingness to continue are different for every decision.
const priors = new Map();
function prior(r) {
  const key = [r.jamRange,r.preflop,r.headsUpButton,r.behindAtOpen,r.early,r.raiseLevel,r.calledOpen,r.earlyOpen,r.modelBehind,r.wider,
    r.threeRead?.wide,r.threeRead?.tight,r.largeThree,r.lateThree,r.smallThree].join('/');
  if (priors.has(key)) return priors.get(key);
  const pairs = [], cumulative = [];
  let total = 0;
  for (let a=0;a<52;a++) for (let b=a+1;b<52;b++) {
    const pair = [a,b];
    pairs.push(pair);
    total += rangeWeight(pair,r);
    cumulative.push(total);
  }
  function draw(random) {
    const value = random()*total;
    let lo=0, hi=pairs.length-1;
    while (lo<hi) {
      const mid = (lo+hi)>>1;
      if (value<cumulative[mid]) hi=mid;
      else lo=mid+1;
    }
    return pairs[lo];
  }
  if (priors.size >= 64) priors.delete(priors.keys().next().value);
  priors.set(key,draw);
  return draw;
}

const bit = card => 1 << (card%13);
const suit = card => Math.floor(card/13);
const paths = [0x100f,...Array.from({length:9},(_,i)=>31<<i)];
export function publicBoard(board) {
  let mask=0, pair=0;
  const counts=[0,0,0,0];
  for (const card of board) {
    pair |= mask & bit(card);
    mask |= bit(card);
    counts[suit(card)]++;
  }
  return {mask,pair,counts,highest:1<<(31-Math.clz32(mask))};
}

// Read strength from the current street only, never from a sampled runout.
// A pair everyone shares must not turn every possible holding into value.
export function strength(pair, board, info) {
  const [a,b]=pair;
  const {mask,counts,highest}=info;
  const privateMask=bit(a)|bit(b);
  const matches=privateMask & mask;
  const pocket=bit(a)===bit(b);
  const category=scoreCategory(sevenScore(pair,board));
  if (category>=4 || matches & info.pair || pocket && matches ||
      matches & (matches-1)) return 4;
  if (matches & highest || pocket && privateMask>highest) return 3;
  if (board.length<5) {
    const suited=suit(a)===suit(b);
    if (counts[suit(a)]+(suited?2:1)===4 || counts[suit(b)]+(suited?2:1)===4) return 2;
    for (const path of paths) {
      const need=path & ~mask;
      const miss=need & ~privateMask;
      if (need!==miss && miss && !(miss & (miss-1))) return 2;
    }
  }
  return pocket || matches ? 1 : 0;
}

// Heuristic likelihoods, not solver frequencies. Index by missed hand,
// lower pair, draw, top pair/overpair, or stronger made hand.
const bet=[.16,.33,.62,.78,1], raise=[.04,.09,.38,.43,1], call=[.05,.55,.88,1,.75];
const versusBet=[.035,.52,.76,.9,1], versusRaise=[.01,.14,.52,.57,1];
export function responseModel({board,legal,pot,ranges}) {
  const info=publicBoard(board);
  const price=legal.call/(pot+legal.call);
  // Smooth transition from a two-thirds pot bet to a double-pot bet.
  const pressure=Math.min(1,Math.max(0,(price-.285)/.115));
  const model=ranges.map(r=>{
    const action = r.current==='raise' ? (r.raised ? raise : bet) : r.current==='call' ? call : null;
    const weight=[0,1,2,3,4].map(k=>{
      let w=action ? action[k] : r.checked && k===4 ? .68 : 1;
      if (action && k<3) {
        // Large bets and pressure on multiple streets skew the range
        // towards made hands. Preserve a chance of a bluff.
        w /= 1+.38*(r.barrels||0);
        w *= 1-pressure*(k===2 ? .28 : .62);
      }
      if (r.frequentShove && action && k<3) w*=k===2 ? 1.65 : 3;
      return w;
    });
    return {draw:prior(r),weight,match:versusBet,stay:r.stack===0 ? [1,1,1,1,1] : legal.check ? versusBet : versusRaise};
  });
  return {model,info};
}

export function estimate(view, samples) {
  const {cards,board}=view;
  const {model,info}=responseModel(view);
  const used=new Uint8Array(52);
  let seed=2166136261;
  for (const card of [...board,...cards].sort((a,b)=>a-b)) {
    used[card]=1;
    seed=Math.imul(seed^card,16777619);
  }
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const hands=[], stays=[], table=board.slice();
  let total=0, share=0, continuing=0, paidShare=0;
  for(let trial=0;trial<samples;trial++) {
    let mass=1;
    for (let i=0;i<model.length;i++) {
      const m=model[i];
      let pair;
      do { pair=m.draw(random); } while(used[pair[0]] || used[pair[1]]);
      used[pair[0]]=used[pair[1]]=1;
      hands[i]=pair;
      const k=strength(pair,board,info);
      mass*=m.weight[k];
      stays[i]=m.stay[k];
    }
    for(let i=board.length;i<5;i++) {
      let card;
      do { card=Math.floor(random()*52); } while(used[card]);
      used[card]=1;
      table[i]=card;
    }
    const hero=sevenScore(cards,table);
    let tied=1, beaten=false, active=0, paidTies=1, paidLoss=false;
    for(let i=0;i<hands.length;i++) {
      const pair=hands[i];
      const other=sevenScore(pair,table);
      if(other>hero) beaten=true;
      if(other===hero) tied++;
      // Heads up integrate the response weight exactly. Multiway, sample
      // who stays, removing folders before comparing the remaining hands.
      if(hands.length===1 || random()<stays[i]) {
        active++;
        if(other>hero) paidLoss=true;
        if(other===hero) paidTies++;
      }
      used[pair[0]]=used[pair[1]]=0;
    }
    for(let i=board.length;i<5;i++) used[table[i]]=0;
    total+=mass;
    if(!beaten) share+=mass/tied;
    if(active) {
      const w=hands.length===1 ? mass*stays[0] : mass;
      continuing+=w;
      if(!paidLoss) paidShare+=w/paidTies;
    }
  }
  return {equity:share/total, called:continuing ? paidShare/continuing : 0};
}
