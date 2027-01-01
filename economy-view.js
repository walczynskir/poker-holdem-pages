import {calendar,rate,milestones,trophies,complete,daily,weekly,profitable,emptyEconomy} from './economy.js?v=0.81.0';

const labels={
  practice:'Trening|Practice|Übung|Práctica|Entraînement|Allenamento|Тренування|تدريب|अभ्यास|练习',
  free:'Bezpłatnie, bez wpływu na budżet, wyniki i nagrody.|Free play. Your bankroll, records and rewards stay unchanged.|Kostenlos, ohne Einfluss auf Guthaben, Statistik und Prämien.|Gratis, sin cambios en el saldo, las estadísticas ni los premios.|Gratuit, sans effet sur le solde, les statistiques ou les récompenses.|Gratis, senza effetti su saldo, statistiche o premi.|Безкоштовно, без змін балансу, статистики й нагород.|لعب مجاني لا يؤثر في الرصيد أو الإحصاءات أو المكافآت.|मुफ़्त खेल। शेष राशि, आँकड़े और पुरस्कार नहीं बदलेंगे।|免费练习，不影响余额、统计或奖励。',
  resume:'Wróć do stołu|Resume table|Zurück zum Tisch|Volver a la mesa|Reprendre la partie|Torna al tavolo|Повернутися за стіл|العودة إلى الطاولة|मेज़ पर वापस जाएँ|返回牌桌',
  chips:'żetony|chips|Chips|fichas|jetons|fiches|фішки|رقائق|चिप्स|筹码',
  exchange:'Wymień GC na żetony|Exchange GC for chips|GC in Chips tauschen|Cambiar GC por fichas|Échanger des GC contre des jetons|Scambia GC con fiches|Обміняти GC на фішки|استبدال GC برقائق|GC को चिप्स में बदलें|将 GC 兑换为筹码',
  between:'Wymiana między rozdaniami|Exchange between hands|Tausch zwischen Händen|Cambio entre manos|Échange entre les mains|Cambio tra le mani|Обмін між роздачами|التبديل بين الجولات|हाथों के बीच बदलें|每手牌结束后可兑换',
  trophies:'Zwycięskie układy|Winning hands|Gewinnblätter|Manos ganadoras|Mains gagnantes|Mani vincenti|Переможні комбінації|الأيدي الفائزة|विजयी हाथ|获胜牌型',
  complete:'Komplet|Full collection|Vollständige Sammlung|Colección completa|Collection complète|Collezione completa|Повна колекція|المجموعة الكاملة|पूरा संग्रह|集齐奖励',
  awards:'Osiągnięcia|Achievements|Erfolge|Logros|Succès|Obiettivi|Досягнення|الإنجازات|उपलब्धियाँ|成就',
  wins:'Wygrane pule|Pots won|Gewonnene Pots|Botes ganados|Pots gagnés|Piatti vinti|Виграні банки|مرات الفوز بالوعاء|जीते हुए पॉट|赢得底池',
  streak:'Wygrane z rzędu|Consecutive wins|Siege in Folge|Victorias seguidas|Victoires consécutives|Vittorie consecutive|Перемоги поспіль|انتصارات متتالية|लगातार जीत|连胜',
  uncontested:'Wygrana bez odkrycia kart|Win without showdown|Sieg ohne Showdown|Ganar sin mostrar cartas|Victoire sans abattage|Vittoria senza showdown|Перемога без розкриття|فوز دون كشف الأوراق|बिना पत्ते दिखाए जीत|未摊牌获胜',
  block:'Zysk w bloku 100 rozdań|Profitable 100-hand block|Gewinn über 100 Hände|Beneficio en un bloque de 100 manos|Bloc de 100 mains bénéficiaire|Profitto su 100 mani consecutive del blocco|Прибуток за блок зі 100 роздач|ربح في مجموعة من 100 يد|100 हाथों के समूह में लाभ|每组100手盈利',
  day:'Dzisiaj|Today|Heute|Hoy|Aujourd’hui|Oggi|Сьогодні|اليوم|आज|今天',
  week:'Ten tydzień|This week|Diese Woche|Esta semana|Cette semaine|Questa settimana|Цей тиждень|هذا الأسبوع|इस सप्ताह|本周',
  positive:'Zysk na koniec tygodnia|Profit at week end|Gewinn am Wochenende|Beneficio al cierre semanal|Bénéfice en fin de semaine|Utile a fine settimana|Прибуток наприкінці тижня|ربح عند نهاية الأسبوع|सप्ताह के अंत में लाभ|周末结算盈利'
};
export function economyText(language,id) {
  return labels[id].split('|')[['pl','en','de','es','fr','it','uk','ar','hi','zh-Hans'].indexOf(language)];
}

export function renderEconomy(host,account,request,options) {
  const {language,make,number,t,l,cardData,bank,enabled}=options;
  const text=id=>economyText(language,id);
  const state=account.poker ?? emptyEconomy();
  const line=(left,right,earned=false)=>{
    const row=make('div','gc-coins-line');
    row.append(make('span','',(earned?'✓ ':'')+left),make('bdi','',right));
    return row;
  };
  host.append(line(t('bankroll'),number(bank)+' = '+number(bank/rate)+' GC'),
    line('1 GC',number(rate)+' '+text('chips')));
  const form=make('div','poker-conversion');
  const input=make('input','');
  input.type='number';
  input.min=1;
  input.max=account.balance;
  input.value=Math.min(200,account.balance);
  input.inputMode='numeric';
  input.id='exchange-gc';
  const label=make('label','','GC');
  label.htmlFor=input.id;
  const button=make('button','gc-dialog-button primary',text('exchange'));
  button.type='button';
  button.dataset.item='chips';
  button.onclick=()=>request(button,input.valueAsNumber);
  input.disabled=!enabled || !account.balance;
  const update=()=>{
    const cost=input.valueAsNumber;
    button.disabled=input.disabled || !Number.isSafeInteger(cost) || cost<1 || cost>account.balance;
    button.textContent=text('exchange')+(button.disabled?'':' · +'+number(cost*rate));
  };
  input.oninput=update;
  update();
  form.append(label,input,button);
  host.append(form);
  if (!enabled) host.append(make('small','',text('between')));
  const group=(id,title)=>{
    const panel=make('details','');
    panel.id=id;
    panel.append(make('summary','',title));
    host.append(panel);
    return panel;
  };
  const n=Object.keys(state.collection).length;
  const collection=group('poker-trophies',text('trophies')+' · '+number(n)+' / '+number(9));
  collection.append(line(text('complete'),'+'+number(complete)+' GC',n===9));
  const grid=make('div','trophy-grid');
  collection.append(grid);
  for (let i=1;i<=9;i++) {
    const item=state.collection[i];
    const tile=make('div','trophy');
    const name=i===9?t('royalFlush'):l('hands').split(',')[i];
    tile.append(line(name,'+'+number(item?.gc??trophies[i])+' GC',!!item));
    if (item) {
      const cards=make('span','record-cards');
      cards.dir='ltr';
      cards.append(...item.cards.map(v=>GamesChestPlayingCard.face(cardData(v),'full')));
      tile.append(cards,make('small','',new Date(item.time).toLocaleDateString(language)+' · '+t('pot')+' '+number(item.pot)));
    }
    grid.append(tile);
  }
  const rewards=group('poker-achievements',text('awards')+' · '+number(state.hands)+' '+t('tracked'));
  const {day,week}=calendar(Date.now());
  const today=state.day===day?state.days:0, thisWeek=state.week===week?state.weeks:0;
  rewards.append(line(text('day')+' · '+number(today)+' / '+number(daily[0]),'+'+number(daily[1])+' GC',today>=daily[0]),
    line(text('week')+' · '+number(thisWeek)+' / '+number(weekly[0]),'+'+number(weekly[1])+' GC',thisWeek>=weekly[0]),
    line(text('positive')+' · ≥ '+number(weekly[0])+' '+t('tracked'),'+'+number(profitable)+' GC'),
    line(t('net'),number(state.profit/10000)+' BB'));
  for (const [kind,levels] of Object.entries(milestones)) {
    const label=kind==='hands'?t('completed'):kind==='profit'?t('net'):text(kind);
    for(const [threshold,gc] of levels) {
      const goal=['block','uncontested'].includes(kind)?'':' · '+number(threshold)+(kind==='profit'?' BB':'');
      rewards.append(line(label+goal,'+'+number(gc)+' GC',!!state.earned[kind+'/'+threshold]));
    }
  }
}
