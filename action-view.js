import { actionValues, shortReply } from './action-values.js?v=0.71.0';

export function renderValues(host,view,mode,hint,{make,l,t,language}) {
  const {rows,reads,samples}=hint.comparison ?? actionValues(view,mode,hint.amount);
  const number=n=>n.toLocaleString(language);
  const decimal=n=>n.toLocaleString(language,{maximumFractionDigits:1});
  const percent=n=>n.toLocaleString(language,{style:'percent',maximumFractionDigits:1});
  const net=n=>Math.abs(n)<.05 ? '0' : (n>0 ? '+' : '')+decimal(n);
  const label=r=>r.move==='raise' ? l('raiseTo',number(r.amount)) :
    t(r.move)+(r.cost ? ' '+number(r.cost) : '');
  const table=make('table','action-values');
  const ranked=rows.slice().sort((a,b)=>b.ev-a.ev);
  const [best,second]=ranked;
  const close=best.ev-second.ev<=2*(best.error+second.error)+.02*view.pot;
  const caption=make('caption','',l('avCompare'));
  table.append(caption);
  const head=table.createTHead().insertRow();
  for(const key of ['avMove','avCost','avFold','avShare','avNet']) {
    const th=make('th','',l(key));
    th.scope='col';
    head.append(th);
  }
  const body=table.createTBody();
  for(const r of rows) {
    const row=body.insertRow();
    const chosen=r.move===hint.move;
    if(chosen) row.setAttribute('aria-current','true');
    const name=make('th','',(chosen ? '✓ ' : '')+label(r));
    name.scope='row';
    row.append(name);
    for(const value of [number(r.cost),r.move==='raise'||r.move==='bet' ? percent(r.fold) : '—',
        r.layered || r.equity==null ? '—' : percent(r.equity),net(r.ev)]) {
      const cell=row.insertCell();
      cell.append(make('bdi','',value));
    }
  }
  host.replaceChildren(table);
  const note=text=>host.append(make('p','',text));
  const passive=rows.find(r=>r.move==='call'||r.move==='check');
  const attack=rows.find(r=>r.move==='bet'||r.move==='raise');
  if(close) note(l('avClose'));
  else {
    note(l('avLead',label(best),decimal(best.ev-second.ev),label(second)));
    if(best.move!==hint.move) note(l('avCaution'));
  }
  if(rows.some(r=>r.pressure || r.later)) {
    for(const r of rows) {
      if(r.move==='fold') continue;
      const now=l('avPressure',label(r),percent(r.pressure));
      note(view.board.length===5 ? now : now+' '+l('avLater',percent(r.later)));
    }
  }
  if(passive.cost && !passive.layered) {
    const final=view.pot+passive.cost;
    note(l('avPrice',number(passive.cost),number(final),percent(passive.cost/final)));
  }
  const shove=shortReply(view,attack?.amount);
  if(shove) note(l('avShove',shove.name,number(shove.remaining),number(attack.amount),
    number(shove.total),number(shove.extra),number(shove.final),percent(shove.price)));
  if(rows.some(r=>r.layered)) note(l('avSide'));
  const detail=make('details','');
  detail.append(make('summary','',l('avHow',number(samples))),make('p','',l('avMeaning')));
  if(mode==='exploit') {
    const used=reads.filter(r=>r.used);
    const history=used.map(r=>r.name+' '+number(r.folds)+'/'+number(r.total)).join(' · ');
    detail.append(make('p','',used.length ? l('avReads',history) : l('avBase')));
  }
  host.append(make('small','',l('avLimit')),detail);
}
