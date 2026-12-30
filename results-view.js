import { bankroll } from './room.js?v=0.69.0';
import { bettingRounds, moves, points, recordsFor } from './results.js?v=0.66.0';
import { bestHand } from './hand-rank.js?v=0.65.0';

function svgNode(tag, attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  return node;
}

function plot(host, series, {make,t,number,signed}) {
  const data=points(series);
  const values=data.map(p=>p[1]);
  const top=Math.max(...values), bottom=Math.min(...values);
  const x=i=>data[i][0]*1000/series.hands;
  const y=v=>top===bottom ? 100 : 8+(top-v)*184/(top-bottom);
  const svg=svgNode('svg',{viewBox:'0 0 1000 200',preserveAspectRatio:'none','aria-hidden':true});
  const line=data.map(([_,value],i)=>x(i)+','+y(value)).join(' ');
  const cursor=svgNode('line',{class:'result-cursor',y1:0,y2:200});
  svg.append(svgNode('polygon',{points:'0,'+y(0)+' '+line+' 1000,'+y(0)}),
    svgNode('line',{x1:0,x2:1000,y1:y(0),y2:y(0),'stroke-dasharray':'5 4'}),
    svgNode('polyline',{points:line}),cursor);
  const graph=make('div','result-plot');
  graph.tabIndex=0;
  graph.dir='ltr';
  graph.setAttribute('role','slider');
  graph.setAttribute('aria-label',t('net'));
  graph.setAttribute('aria-valuemin','0');
  graph.setAttribute('aria-valuemax',series.hands);
  graph.append(svg);
  const scale=make('div','result-scale');
  scale.dir='ltr';
  scale.append(make('bdi','',signed(top)),make('bdi','',top===bottom?'':signed(bottom)));
  const area=make('div','result-area');
  area.append(scale,graph);
  const axis=make('div','result-axis');
  axis.dir='ltr';
  axis.append(make('span','',number(0)),make('span','',number(series.hands)));
  const readout=make('div','result-readout');
  readout.dir='auto';
  let current;
  function show(i) {
    current=i;
    const [hand,profit]=data[i];
    cursor.setAttribute('x1',x(i));
    cursor.setAttribute('x2',x(i));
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
  axis.firstChild.after(readout);
  host.append(area,axis);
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

function personalRecords(series, id, ui) {
  const {make,t,l,cardData,signed}=ui;
  const {win,hand,partial}=series ? recordsFor(series) : {};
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
  const gain=make('dd','record-win');
  gain.append(make('bdi','',win ? signed(win) : '—'));
  records.append(make('dt','',t(id===0?'bestHand':'bestShown')),best,
    make('dt','',t('biggestWin')),gain);
  const block=make('div','result-highlights');
  block.append(records);
  if (partial) block.append(make('small','',t('partialRecords')));
  return block;
}

function foldRates(series, {make,t,number}) {
  const {rounds} = series;
  const table = make('table','result-folds');
  table.append(make('caption','',t('foldRates')));
  const body = table.createTBody();
  for (const [i,street] of bettingRounds.entries()) {
    const played = rounds?.played[i] ?? 0;
    const folds = rounds?.folds[i] ?? 0;
    const row = body.insertRow();
    const label = make('th','',t(street));
    label.scope = 'row';
    row.append(label);
    const counts = make('bdi','',number(folds)+' / '+number(played));
    counts.dir = 'ltr';
    row.insertCell().append(counts);
    const rate = played ? number(Math.round(1000*folds/played)/10)+'%' : '—';
    row.insertCell().append(make('bdi','',rate));
  }
  const note = make('small','',t('foldRatesNote'));
  if (!rounds || rounds.hands < series.hands) {
    const coverage = make('bdi','',number(rounds?.hands ?? 0)+' / '+number(series.hands));
    coverage.dir = 'ltr';
    note.append(' ',t('foldCoverage')+' ',coverage);
  }
  return [table,note];
}

export function mountResults(dialog, ui) {
  const {make,t,number,signed}=ui;
  let opener;
  const view=GamesChestDialogWindow.mount(dialog,{accentHeader:true,
    restoreFocus:()=>opener?.focus({preventScroll:true})});
  const root=dialog.querySelector('.result-content');
  return function open(source,game,initialId,playerName,imports) {
    opener=source;
    view.render({heading:t('resultsLabel'),closeLabel:t('close')});
    const picker=make('details','result-picker');
    const toggle=make('summary','');
    picker.append(toggle);
    const panel=make('div','result-panel');
    root.replaceChildren(picker,panel);
    const current=game.players.map((p,i)=>p.id??i);
    const members=new Map(game.room?.members.map(m=>[m.id,m]));
    const entries=[];
    // Return to the same part of the list after inspecting a player.
    let listScroll=0;
    picker.ontoggle=()=>{
      if (picker.open) view.body.scrollTop=listScroll;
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
        const entry={button,id,name,source,seat,member,wallet,series};
        entries.push(entry);
        button.onclick=()=>{
          listScroll=view.body.scrollTop;
          select(entry);
          toggle.focus({preventScroll:true});
        };
        list.append(button);
      }
    }
    function select(entry) {
      const {name,source,seat,member,wallet,series}=entry;
      const selected=make('span','result-selection',t('choosePlayer')+' · ');
      selected.append(make('bdi','',name));
      if (source) selected.append(' · '+t('fromBackup'));
      toggle.replaceChildren(selected);
      if (members.size) toggle.append(make('span','roster-title',t('allOpponents')+' ('+number(members.size)+')'));
      picker.open=false;
      for (const item of entries) item.button.setAttribute('aria-pressed',String(item===entry));
      panel.replaceChildren();
      view.body.scrollTop=0;
      const chart=make('section','result-chart');
      panel.append(chart);
      if (wallet) chart.append(make('div','result-wallet',ui.walletText(wallet)));
      const observations=(member || seat>0) ? ui.statsText(seat,member) : '';
      if (observations) chart.append(make('div','player-observations',observations));
      if (series) {
        const net=make('h3','result-net',t('net'));
        net.append(make('bdi','',signed(series.profit)));
        const split=make('div','result-split');
        split.append(make('span','',t('gains')+' '+number(series.gains)),make('span','',t('losses')+' '+number(series.losses)));
        chart.append(net,split);
      }
      // The engine settles before the last cards are turned face up.
      if (source || seat<0 || !ui.revealing()) chart.append(personalRecords(series,entry.id,ui));
      if (!series) {
        chart.append(make('p','',t('emptyResults')));
        return;
      }
      plot(chart,series,ui);
      const actions=make('section','result-counts');
      const decisions=series.counts.reduce((sum,n)=>sum+n,0);
      const row=(label,n,share=false)=>{
        const el=make('div','result-count');
        el.append(make('span','',label),make('strong','',number(n)));
        if (share) el.append(make('bdi','',decisions?number(Math.round(100*n/decisions))+'%':'—'));
        actions.append(el);
      };
      row(t('tracked'),series.hands);
      row(t('decisions'),decisions);
      moves.forEach((move,i)=>row(t(move),series.counts[i],true));
      row('All-in',series.allIn);
      actions.append(make('small','',t('allInNote')),...foldRates(series,ui));
      panel.append(actions,make('div','result-note',t('resultsNote')));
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
    if (initialId===null) picker.open=true;
    view.open();
  };
}
