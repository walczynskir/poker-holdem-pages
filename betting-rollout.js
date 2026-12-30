// Sample complete betting lines without calling the real bot recursively.
// Only the player's own hand and the board so far inform a simulated choice.
import { canRaise } from './betting-state.js?v=0.57.0';
import { publicBoard, strength } from './range-model.js?v=0.74.0';
import { sevenScore } from './seven-score.js?v=0.62.0';

// Frequencies conditional on continuing. Preflop groups progress from
// weak hands to premiums. Postflop uses the range model's five groups.
const preRaise=[.01,.035,.075,.11,.26,.68];
const postRaise=[.035,.035,.14,.12,.52];
const lead=[.12,.22,.38,.63,.83];
const callBet=[.025,.43,.69,.91,1], callRaise=[.003,.09,.41,.58,1];
const callThree=[.003,.025,.07,.29,.72,1], callFour=[0,.002,.01,.055,.34,.97];

function follow(group,pre,raised,price) {
  const base=(pre ? raised ? callFour : callThree : raised ? callRaise : callBet)[group];
  const odds=Math.exp(8*((pre ? .32 : .26)-price));
  // A short shove at a big discount warrants a wider defence.
  const floor=pre && group>=4 && price<=.18 ? 1 : Math.max(0,1-price*5);
  return Math.max(floor,base*odds/(1-base+base*odds));
}

function style(profile) {
  if(!(profile?.decisions>=8)) return 1;
  return Math.min(1.45,Math.max(.65,1+((profile.raises??0)-.2*profile.decisions)*2/(profile.decisions+16)));
}

// Reuse the same decision draws for both lines. Changing one raise size
// must not change the deal, the other line, or any later sample.
function draw(seed,street,seat,step) {
  let x=seed^Math.imul(1+street*128+seat*8+step,0x9e3779b9);
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296;
}

export function createRollout(view,mode,cards) {
  const {ranges,heroBet=0,heroTotal=heroBet,legal,deadChips=[],board}=view;
  const blind=view.bigBlind || 20;
  const hero=ranges.length;
  const firstStreet=board.length;
  const players=[...ranges.map((r,i)=>({
    order:r.order ?? i, initial:r.contributed ?? r.wager ?? 0,
    wager:r.wager ?? 0, behind:r.stack, acted:r.actedAt,
    bias:mode==='exploit' ? style(r.profile) : 1
  })),{order:view.heroOrder ?? hero,initial:heroTotal,wager:heroBet,
    behind:legal.max-heroBet,bias:mode==='small' ? .74 : 1}];
  const order=players.map((_,i)=>i).sort((a,b)=>players[a].order-players[b].order);
  const next=(order.indexOf(hero)+1)%order.length;
  const game={players,target:0,minRaise:blind};
  const streets=[3,4,5].filter(n=>n>firstStreet);
  const boards=[],info=[],groups=[];
  const scores=new Array(players.length);
  const opening=view.fullRaises ?? 0;
  let seed,runout;
  const initialPot=players.reduce((sum,p)=>sum+p.initial,deadChips.reduce((a,b)=>a+b,0));

  function prepare(hands,current,table,trial) {
    seed=trial;
    runout=table;
    groups[firstStreet]=current;
    for(const n of streets) {
      info[n]=null;
      (groups[n]??=[]).fill(-1);
    }
    for(let i=0;i<players.length;i++) {
      const pair=i===hero ? cards : hands[i];
      players[i].cards=pair;
      scores[i]=sevenScore(pair,table);
    }
  }

  function groupAt(i,n) {
    const cache=groups[n];
    if(cache[i]>=0) return cache[i];
    if(!info[n]) {
      boards[n]=runout.slice(0,n);
      info[n]=publicBoard(boards[n]);
    }
    return cache[i]=strength(players[i].cards,boards[n],info[n]);
  }

  // Settle each layer reachable by the hero. Contributions of folded
  // players stay in the pot. An unmatched excess belongs to its owner.
  function payout(row,w) {
    const cap=players[hero].total;
    let previous=0,paid=0,contested=0,won=0;
    while(previous<cap) {
      let level=cap;
      for(const p of players) if(p.total>previous && p.total<level) level=p.total;
      for(const n of deadChips) if(n>previous && n<level) level=n;
      let count=0,ties=0,before=0,beaten=false;
      for(let i=0;i<players.length;i++) {
        const p=players[i];
        if(p.total<level) continue;
        count++;
        if(p.folded) continue;
        if(scores[i]>scores[hero]) beaten=true;
        if(scores[i]===scores[hero]) {
          ties++;
          if(p.order<players[hero].order) before++;
        }
      }
      for(const n of deadChips) if(n>=level) count++;
      const chips=count*(level-previous);
      const award=beaten ? 0 : view.heroOrder==null ? chips/ties :
        Math.floor(chips/ties)+Number(before<chips%ties);
      paid+=award;
      if(count>1) {
        contested+=chips;
        won+=award;
      }
      previous=level;
    }
    if(contested) {
      row.contested+=w;
      row.equity+=w*won/contested;
    }
    return paid;
  }

  function play(row,rolls,w) {
    const us=players[hero];
    let pot=initialPot,active=players.length,able=0;
    let pressure=false,later=false;
    for(const p of players) {
      p.folded=false;
      p.total=p.initial;
      p.stack=p.behind;
      p.bet=p.wager;
      p.actedAt=p.acted ?? null;
      if(p.stack>0) able++;
    }
    function pay(p,amount) {
      p.stack-=amount;
      p.total+=amount;
      p.bet+=amount;
      pot+=amount;
      if(!p.stack) able--;
    }
    pay(us,row.cost);
    game.target=row.attack ? row.amount : view.target;
    game.minRaise=Math.max((view.fullRaiseMin ?? legal.min)-view.target,game.target-view.target);
    us.actedAt=game.target;

    function round(n,initial) {
      // The first pass follows the actual turn, subsequent rounds start
      // left of the button. A price change brings earlier actors back.
      let cursor=initial ? next : 0;
      let pending=players.length;
      let increased=false;
      let raised=initial && (n===0 ? opening>0 || row.attack : row.attack && view.target>0);
      while(pending-- && active>1) {
        const i=order[cursor];
        cursor=(cursor+1)%players.length;
        const p=players[i];
        if(p.folded || !p.stack) continue;
        const due=Math.min(p.stack,game.target-p.bet);
        if(!due && (p.actedAt!==null || able<2)) continue;
        const group=groupAt(i,n);
        const first=initial && game.target===row.amount;
        if(due) {
          if(initial && i===hero) pressure=true;
          const chance=first && row.responses[i] ? row.responses[i].chances[group]
            : follow(group,!n,raised,due/(pot+due));
          if((first ? rolls[i] : draw(seed,n,i,raised?3:2))>=chance) {
            p.folded=true;
            active--;
            able--;
            if(i===hero) break;
            continue;
          }
        }
        // At most an opening bet and one raise per simulated round.
        // A short all-in may increase the price without reopening action.
        if(!increased && able>1 && canRaise(game,i)) {
          const raise=game.target>0;
          const rate=raise ? (n ? postRaise : preRaise)[group]*(raised ? .7 : 1)
            : lead[group]/(1+.22*(active-2));
          if(draw(seed,n,i,raise?1:0)<rate*p.bias) {
            const minimum=game.target+game.minRaise;
            const size=raise ? (n ? game.target+.65*(pot+due) : game.target*3)
              : pot*(draw(seed,n,i,4)<.5 ? .4 : .67);
            const limit=p.bet+p.stack;
            const target=Math.min(limit,Math.max(minimum,Math.round(size/(blind/2))*(blind/2)));
            const increase=target-game.target;
            game.minRaise=Math.max(game.minRaise,increase);
            game.target=target;
            increased=raise;
            raised=raise;
            if(!initial) later=true;
            pending=players.length-1;
          }
        }
        pay(p,Math.min(p.stack,game.target-p.bet));
        p.actedAt=game.target;
      }
    }

    round(firstStreet,true);
    if(pressure) row.pressure+=w;
    if(active===1 && !us.folded && row.attack) row.fold+=w;
    for(const n of streets) {
      if(us.folded || able<2) break;
      for(const p of players) {p.bet=0;p.actedAt=null;}
      game.target=0;
      game.minRaise=blind;
      round(n,false);
    }
    if(later) row.later+=w;
    const cost=us.total-heroTotal;
    if(us.folded) return -cost;
    if(active===1) return pot-cost;
    return payout(row,w)-cost;
  }
  return {prepare,play};
}
