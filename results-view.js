import { bankroll } from './room.js?v=0.76.0';
import { bettingRounds, moves, points, recordsFor } from './results.js?v=0.76.0';
import { bestHand } from './hand-rank.js?v=0.65.0';

function svgNode(tag, attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  return node;
}

// Static artwork from the statistics preview. Player data is always text.
const icons={
  left:'<path d="m15 5-7 7 7 7"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/>',
  chips:'<ellipse cx="9" cy="6" rx="7" ry="3"/><path d="M2 6v4c0 3 8 3.5 10 2.5M2 10v4c0 2.4 4.8 3.3 8 3M16 6v3.5"/><circle cx="16.5" cy="15.5" r="5.5"/><path d="M16.5 13.5v4"/>',
  net:'<path d="M2 19h20M3 15l6-6 4 4 8-9M15 4h6v6"/>',
  hands:'<path d="M8 19 5 20 1.5 6l12-3 1 4"/><rect x="8" y="7" width="13" height="15" rx="1.5"/><path fill="currentColor" stroke="none" d="m14.5 10.5-3 4 3 4 3-4z"/>',
  win:'<path d="M6 3h12v5c0 4-2.6 7-6 7s-6-3-6-7zM6 5H2c0 4 1 7 6 7m10-7h4c0 4-1 7-6 7m-4 3v5m-5 1h10"/>'
};
function symbol(name) {
  const icon=svgNode('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
    'stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true});
  icon.innerHTML=icons[name];
  return icon;
}

function plot(host, series, {make,t,number,signed}) {
  const data=points(series);
  const values=data.map(p=>p[1]);
  const top=Math.max(...values), bottom=Math.min(...values);
  const x=i=>data[i][0]*1000/series.hands;
  const y=v=>top===bottom ? 100 : 8+(top-v)*184/(top-bottom);
  const svg=svgNode('svg',{viewBox:'0 0 1000 200',preserveAspectRatio:'none','aria-hidden':true});
  const line=data.map(([_,value],i)=>x(i)+','+y(value)).join(' ');
  const zero=y(0);
  const defs=svgNode('defs',{});
  const gradient=svgNode('linearGradient',{id:'result-colors',gradientUnits:'userSpaceOnUse',x1:0,x2:0,y1:0,y2:200});
  for (const color of ['var(--gain)','var(--loss)']) {
    gradient.append(svgNode('stop',{offset:zero/200,'stop-color':color}));
  }
  defs.append(gradient);
  svg.append(defs);
  for (const pos of new Set([y(top),y(bottom),zero])) {
    svg.append(svgNode('line',{x1:0,x2:1000,y1:pos,y2:pos,'stroke-dasharray':pos===zero?'5 3':'1 4'}));
  }
  svg.append(svgNode('polygon',{points:'0,'+zero+' '+line+' 1000,'+zero,fill:'url(#result-colors)'}),
    svgNode('polyline',{points:line,stroke:top===bottom?'currentColor':'url(#result-colors)'}));
  const cursor=make('span','result-cursor');
  const graph=make('div','result-plot');
  graph.tabIndex=0;
  graph.dir='ltr';
  graph.setAttribute('role','slider');
  graph.setAttribute('aria-label',t('net'));
  graph.setAttribute('aria-valuemin','0');
  graph.setAttribute('aria-valuemax',series.hands);
  graph.append(svg,cursor);
  const area=make('div','result-area');
  const scale=make('div','result-scale');
  const ticks=new Set([top,bottom]);
  if (zero>45 && zero<155) ticks.add(0);
  for (const val of ticks) {
    const tick=make('bdi','',signed(val));
    tick.style.top=y(val)/2+'%';
    scale.append(tick);
  }
  const axis=make('div','result-axis');
  const intervals=series.hands<4 || series.hands>=100000?1:series.hands>=1000?2:4;
  for (let i=0;i<=intervals;i++) {
    const hand=Math.round(series.hands*i/intervals);
    const tick=make('span','',number(hand));
    tick.style.left=hand/series.hands*100+'%';
    axis.append(tick);
  }
  area.append(scale,graph,axis);
  const heading=make('div','result-heading');
  const readout=make('div','result-readout');
  heading.append(make('strong','',t('profitHistory')),readout);
  let current;
  function show(i) {
    current=i;
    const [hand,profit]=data[i];
    cursor.style.left=x(i)/10+'%';
    cursor.style.top=y(profit)/2+'%';
    cursor.dataset.sign=readout.dataset.sign=Math.sign(profit);
    readout.replaceChildren(t('resultHand')+' '+number(hand)+' · ',make('bdi','',signed(profit)));
    graph.setAttribute('aria-valuenow',hand);
    graph.setAttribute('aria-valuetext',readout.textContent);
  }
  function inspect(e) {
    const rect=graph.getBoundingClientRect();
    const hand=(e.clientX-rect.left)*series.hands/rect.width;
    const i=Math.max(0,Math.min(data.length-2,Math.floor(hand/series.step)));
    show(hand>(data[i][0]+data[i+1][0])/2?i+1:i);
  }
  graph.onpointerdown=e=>{graph.setPointerCapture(e.pointerId);inspect(e);};
  graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId)) inspect(e);};
  graph.onkeydown=e=>{
    const jump={ArrowLeft:current-1,ArrowRight:current+1,ArrowUp:current+1,
      ArrowDown:current-1,Home:0,End:data.length-1}[e.key];
    if (typeof jump!=='number') return;
    e.preventDefault();
    show(Math.min(data.length-1,Math.max(0,jump)));
  };
  show(data.length-1);
  host.append(heading,area);
}

// A seated player's buy-in has already left the reserve. Chips committed
// to the current pot are unavailable until the engine pays it out.
export function playerWallet(game,seat,member) {
  const reserve = seat===0 ? bankroll(game).reserve : member?.reserve;
  if (reserve==null) return null;
  const player=game.players[seat];
  const stack=player?.stack ?? 0;
  const atRisk=game.street==='done' ? 0 : player?.total ?? 0;
  return {stack,reserve,atRisk,balance:reserve+stack};
}

function summary(host,entry,records,{make,t,number,signed}) {
  const {wallet,series}=entry;
  const metrics=make('dl','result-metrics');
  function metric(kind,icon,label,value) {
    const field=make('div',kind);
    const title=make('dt','',t(label));
    const data=make('dd','');
    data.append(make('bdi','',value));
    field.append(symbol(icon),title,data);
    metrics.append(field);
    return field;
  }
  if (wallet) metric('result-wallet','chips','bankroll',number(wallet.balance));
  const net=metric('result-net','net','net',series?signed(series.profit):'—');
  if (series) net.dataset.sign=Math.sign(series.profit);
  metric('result-hands','hands','tracked',number(series?.hands??0));
  const win=metric('result-best','win','winSummary',records.win?signed(records.win):'—');
  win.lastChild.className='record-win';
  win.querySelector('dt').title=t('biggestWin');
  host.append(metrics);
}

function bestCards(hand,id,{make,t,l,cardData}) {
  const records=make('dl','result-records');
  const score=hand && bestHand(hand);
  const label=!score ? '—' : score[0]===8 && score[1]===14 ? t('royalFlush') : l('hands').split(',')[score[0]];
  const best=make('dd','record-hand',label);
  if (hand) {
    const cards=make('span','record-cards');
    cards.dir='ltr';
    cards.append(...hand.map(value=>GamesChestPlayingCard.face(cardData(value),'full')));
    best.append(cards);
  }
  records.append(make('dt','',t(id===0?'bestHand':'bestShown')),best);
  return records;
}

function distribution(series,byRound,{make,t,number}) {
  const total=byRound ? series.rounds?.hands??0 : series.counts.reduce((sum,n)=>sum+n,0);
  const table=make('table',byRound?'result-folds':'result-actions');
  const caption=make('caption','');
  const heading=make('div','result-heading');
  heading.append(make('strong','',t(byRound?'foldRates':'resultActions')),
    make('span','',t(byRound?'rosterHands':'decisions')+' '+number(total)));
  caption.append(heading);
  table.append(caption);
  const body=table.createTBody();
  for (const [i,key] of (byRound?bettingRounds:moves).entries()) {
    const n=byRound ? series.rounds?.folds[i]??0 : series.counts[i];
    const base=byRound ? series.rounds?.played[i]??0 : total;
    const percent=base?100*n/base:0;
    const row=body.insertRow();
    const label=make('th','',t(key));
    label.scope='row';
    row.append(label);
    const track=make('div','result-track');
    track.setAttribute('aria-hidden','true');
    track.style.setProperty('--share',percent+'%');
    row.insertCell().append(track);
    const count=make('bdi','',number(n)+(byRound?' / '+number(base):''));
    count.dir='ltr';
    row.insertCell().append(count);
    const rate=byRound && base ? Math.round(1000*n/base)/10 : Math.round(percent);
    row.insertCell().append(make('bdi','',base?number(rate)+'%':'—'));
  }
  return table;
}

function playingStyle(host,study,{make,l,t,number,signed}) {
  const section=make('section','playing-style');
  host.append(section);
  section.append(make('h3','',l('styleTitle')));
  if (!study) {
    section.append(make('p','',l('styleNext')));
    return;
  }
  const {total}=study;
  const record=make('p','style-coverage',l('styleStart',number(study.first))+' · '+number(total.hands)+' · ');
  record.append(make('bdi','',signed(total.net100/100)+' BB'));
  section.append(record);
  function group(label,open=false) {
    const block=make('details','');
    block.open=open;
    block.append(make('summary','',label));
    section.append(block);
    return block;
  }
  function row(block,label,values) {
    const item=make('div','style-rate');
    item.append(make('span','',label));
    const data=make('span','style-numbers');
    for (const value of values) {
      const field=make('bdi','',value);
      field.dir='ltr';
      data.append(field);
    }
    item.append(data);
    block.append(item);
  }
  function rate(block,key,label) {
    const [n,d]=total.rates[key]??[0,0];
    row(block,label,[number(n)+' / '+number(d),d?number(Math.round(1000*n/d)/10)+'%':'—']);
  }
  section.append(make('p','text-small',l('styleRatio')));
  const pre=group(t('preflop'),true);
  rate(pre,'vpip','VPIP · '+l('styleVpip'));
  rate(pre,'pfr','PFR · '+l('stylePfr'));
  rate(pre,'threeBet','3-bet');
  rate(pre,'vsThreeBet',t('fold')+' · 3-bet');
  rate(pre,'steal',l('styleSteal'));
  rate(pre,'defend',l('styleDefend'));
  const flop=group(l('styleCbet'));
  rate(flop,'cbet','C-bet');
  rate(flop,'headsUp','C-bet · 1 vs 1');
  rate(flop,'multi','C-bet · 1 vs 2+');
  rate(flop,'vsCbet',t('fold')+' · C-bet');
  rate(flop,'barrel',l('styleBarrel'));
  const post=group([t('flop'),t('turn'),t('river')].join(' · '));
  for (const [key,label] of [['Bet','styleFree'],['Fold','styleFaced']]) {
    post.append(make('h4','',l(label)));
    for (const street of bettingRounds.slice(1)) rate(post,street+key,t(street));
  }
  rate(post,'showdown',l('styleShow'));
  rate(post,'won',l('styleWon'));
  post.append(make('h4','',t('river')+' · '+l('styleRiver')));
  row(post,t('call'),[number(total.riverCalls),number(total.riverCost100/100)+' BB']);
  row(post,t('net'),[total.riverCalls?signed((total.riverReturn100-total.riverCost100)/100)+' BB':'—']);
  const tutor=group(l('styleMatch'));
  rate(tutor,'match',t('resultActions'));
  rate(tutor,'sizing',l('styleSizing'));
  for (const [label,groups] of [[l('position'),study.byPosition],[l('stakes'),study.byBlind],[t('players'),study.bySeats]]) {
    const block=group(label+' · '+t('net'));
    row(block,label,[t('rosterHands'),t('net')]);
    for (const [key,g] of Object.entries(groups)) {
      const title=groups===study.byBlind?number(key/2)+' / '+number(Number(key)):
        groups===study.bySeats?number(Number(key)):key;
      row(block,title,[number(g.hands),signed(g.net100/100)+' BB']);
    }
  }
  section.append(make('p','',l('styleStorage')));
}

function details(host,entry,records,ui) {
  const {make,t,number,signed}=ui;
  const {wallet,member,seat,series}=entry;
  host.replaceChildren();
  if (wallet) host.append(make('p','wallet-breakdown',ui.walletText(wallet)));
  if (entry.id===0) playingStyle(host,series?.study,ui);
  const observations=(member || seat>0) ? ui.statsText(seat,member) : '';
  if (observations) host.append(make('p','player-observations',observations));
  if (!series) {
    host.append(make('p','',t('emptyResults')));
    return;
  }
  host.append(make('h3','',t('profitHistory')),
    make('p','',t('gains')+' '+number(series.gains)+' · '+t('losses')+' '+number(series.losses)+' · '+t('net')+' '+signed(series.profit)),
    make('p','result-note',t('resultsNote')),
    make('p','',t('biggestWin')+' · '+(records.win?signed(records.win):'—')));
  if (records.partial) host.append(make('p','',t('partialRecords')));
  const coverage=make('bdi','',number(series.rounds?.hands??0)+' / '+number(series.hands));
  coverage.dir='ltr';
  const info=make('p','',t('foldCoverage')+' ');
  info.append(coverage);
  host.append(make('h3','',t('resultActions')),
    make('p','', 'All-in · '+number(series.allIn)+' · '+t('allInNote')),
    make('h3','',t('foldRates')),make('p','',t('foldRatesNote')),info);
}

export function mountResults(dialog, ui) {
  const {make,t,number,signed}=ui;
  let opener;
  const view=GamesChestDialogWindow.mount(dialog,{accentHeader:true,
    restoreFocus:()=>opener?.focus({preventScroll:true})});
  const roster=document.getElementById('result-players');
  const notes=document.getElementById('result-details');
  const picker=roster.querySelector('.result-roster');
  const panel=dialog.querySelector('.result-content');
  const title=dialog.querySelector('h2');
  const header=make('div','result-header');
  title.before(header);
  const nav=make('div','result-picker');
  function control(label,icon) {
    const button=make('button','result-'+label);
    button.type='button';
    button.append(symbol(icon));
    return button;
  }
  const prev=control('previous','left'), next=control('next','right');
  const toggle=control('selection','down'), info=control('info','info');
  const identity=make('span','result-identity');
  identity.setAttribute('aria-live','polite');
  identity.setAttribute('aria-atomic','true');
  toggle.prepend(identity);
  for (const [button,target] of [[toggle,roster],[info,notes]]) {
    button.setAttribute('aria-haspopup','dialog');
    button.setAttribute('aria-controls',target.id);
  }
  nav.append(prev,toggle,next);
  header.append(title,nav,info);
  const listView=GamesChestDialogWindow.mount(roster,{accentHeader:true,
    restoreFocus:()=>(dialog.open?toggle:opener)?.focus({preventScroll:true})});
  const detailView=GamesChestDialogWindow.mount(notes,{accentHeader:true,
    restoreFocus:()=>info.focus({preventScroll:true})});
  return function open(source,game,initialId,playerName,imports) {
    opener=source;
    view.render({heading:t('resultsLabel'),closeLabel:t('close')});
    prev.setAttribute('aria-label',t('previousPlayer'));
    next.setAttribute('aria-label',t('nextPlayer'));
    info.setAttribute('aria-label',t('resultDetails'));
    info.replaceChildren(symbol('info'),make('span','',t('resultDetails')));
    picker.replaceChildren();
    const current=game.players.map((p,i)=>p.id??i);
    const members=new Map(game.room?.members.map(m=>[m.id,m]));
    const entries=[];
    let index=0;
    function showRoster() {
      listView.render({heading:members.size?t('allOpponents')+' ('+number(members.size)+')':t('choosePlayer'),closeLabel:t('close')});
      listView.open();
      entries[index].button.scrollIntoView({block:'nearest'});
    }
    toggle.onclick=showRoster;
    function step(delta) {
      select(entries[(index+delta+entries.length)%entries.length]);
    }
    prev.onclick=()=>step(-1);
    next.onclick=()=>step(1);
    nav.onkeydown=e=>{
      if (e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
      e.preventDefault();
      step((e.key==='ArrowRight')===(getComputedStyle(nav).direction==='ltr')?1:-1);
    };
    function rosterRow(name,member,wallet,series) {
      const row=make('span','roster-row');
      const identity=make('span','roster-name');
      const face=make('span','roster-face');
      face.setAttribute('aria-hidden','true');
      ui.portraitContent(face,member.id,member);
      identity.append(face,make('bdi','',name));
      row.append(identity);
      const fields=[
        ['bankroll',number(wallet.balance)],
        ['rosterHands',number(series?.hands ?? 0)],
        ['net',series ? signed(series.profit) : '—']
      ];
      for (const [label,value] of fields) {
        const cell=make('span','roster-stat');
        cell.append(make('span','',t(label)),make('bdi','',value));
        row.append(cell);
      }
      return row;
    }
    function group(label,people,source) {
      if (!people.length) return;
      const live=!source && members.has(people[0].id);
      const list=make('div',live?'result-people roster':'result-people');
      if (label) picker.append(make('strong','',label+' ('+number(people.length)+')'));
      picker.append(list);
      for (const {id,name} of people) {
        const seat=source ? -1 : current.indexOf(id);
        const member=source ? undefined : members.get(id);
        const wallet=source ? null : playerWallet(game,seat,member);
        const series=(source??game.results)?.players[id];
        const button=make('button','gc-dialog-button');
        button.type='button';
        if (member) {
          button.dataset.member=id;
          button.append(rosterRow(name,member,wallet,series));
        } else button.append(make('bdi','',name));
        const entry={button,id,name,source,label,seat,member,wallet,series};
        entries.push(entry);
        button.setAttribute('aria-pressed','false');
        button.onclick=()=>{
          roster.close();
          select(entry);
          if (!dialog.open) view.open();
          toggle.focus({preventScroll:true});
        };
        list.append(button);
      }
    }
    function select(entry) {
      const {name,source,seat,member,series,id}=entry;
      entries[index].button.setAttribute('aria-pressed','false');
      index=entries.indexOf(entry);
      entry.button.setAttribute('aria-pressed','true');
      const display=name+(source?' · '+entry.label:'');
      const face=make('span','roster-face');
      face.setAttribute('aria-hidden','true');
      if (!source && (seat>=0 || member)) ui.portraitContent(face,id,member);
      else face.textContent=Array.from(name)[0]??'';
      identity.replaceChildren(face,make('bdi','',display));
      toggle.setAttribute('aria-label',t('choosePlayer')+' · '+display);
      toggle.title=display;
      panel.replaceChildren();
      view.body.scrollTop=0;
      // Do not announce a new record before showdown has finished.
      const visible=source || seat<0 || !ui.revealing();
      const records=visible && series ? recordsFor(series) : {};
      summary(panel,entry,records,ui);
      const chart=make('section','result-chart');
      panel.append(chart);
      if (series) {
        plot(chart,series,ui);
        const actions=make('section','result-counts');
        actions.append(distribution(series,false,ui),distribution(series,true,ui));
        panel.append(actions);
      } else chart.append(make('p','result-empty',t('emptyResults')));
      if (visible) chart.append(bestCards(records.hand,id,ui));
      info.onclick=()=>{
        detailView.render({heading:display+' · '+t('resultDetails'),closeLabel:t('close')});
        details(notes.querySelector('.result-notes'),entry,records,ui);
        detailView.open();
      };
    }
    const person=id=>({id,name:playerName(id)});
    group('',[person(0)]);
    group(t('onFelt'),current.slice(1).map(person));
    const waiting=(game.waiting??[]).map(w=>w.id);
    group(t('waitBB'),waiting.map(person));
    const away=(game.room?.members??[]).filter(m=>!current.includes(m.id) && !waiting.includes(m.id))
      .sort((a,b)=>a.name.localeCompare(b.name));
    group(t('otherPlayers'),away.map(m=>person(m.id)));
    group(t('oldPlayers'),(game.room?.retired??[]).map(m=>person(m.id)));
    imports.forEach((r,i)=>group(t('fromBackup')+' '+number(i+1),
      Object.entries(r.players).map(([id,s])=>({id:Number(id),name:s.name||t('you')})),r));
    select(entries.find(item=>item.id===initialId)??entries[0]);
    if (initialId===null) showRoster();
    else view.open();
  };
}
