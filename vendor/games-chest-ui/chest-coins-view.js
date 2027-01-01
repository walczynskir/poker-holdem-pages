import { createCoinWallet, coinPrices } from './chest-coins.js';

const labels = {
  en:['Only in this game on this device. GC are excluded from backups.','Balance unavailable','Completed match','Win','Free','Unlock','Cancel','Close','Use','Active','Recent changes','Coin frames','Plain','Emerald','Midnight','Earn {n} more','Balance changed. Check the price again.','Milestone','Solution','Hand'],
  pl:['Tylko w tej grze na tym urządzeniu. Kopia nie zawiera salda GC.','Saldo niedostępne','Ukończona partia','Wygrana','Bezpłatnie','Odblokuj','Anuluj','Zamknij','Użyj','Aktywna','Ostatnie zmiany','Ramki monety','Bez ramki','Szmaragd','Północ','Brakuje {n}','Saldo się zmieniło. Sprawdź cenę ponownie.','Etap','Rozwiązanie','Rozdanie'],
  de:['Nur in diesem Spiel auf diesem Gerät. GC sind nicht in der Sicherung enthalten.','Guthaben nicht verfügbar','Beendete Partie','Sieg','Kostenlos','Freischalten','Abbrechen','Schließen','Verwenden','Aktiv','Letzte Änderungen','Münzrahmen','Ohne Rahmen','Smaragd','Mitternacht','Noch {n} verdienen','Guthaben geändert. Bitte Preis erneut prüfen.','Etappenziel','Lösung','Hand'],
  es:['Solo en este juego y dispositivo. La copia no incluye los GC.','Saldo no disponible','Partida completada','Victoria','Gratis','Desbloquear','Cancelar','Cerrar','Usar','Activo','Últimos cambios','Marcos de moneda','Sin marco','Esmeralda','Medianoche','Faltan {n}','El saldo cambió. Comprueba el precio de nuevo.','Hito','Solución','Mano'],
  fr:['Dans ce jeu sur cet appareil uniquement. La sauvegarde exclut les GC.','Solde indisponible','Partie terminée','Victoire','Gratuit','Débloquer','Annuler','Fermer','Utiliser','Actif','Derniers changements','Cadres de la pièce','Sans cadre','Émeraude','Minuit','Il vous manque {n}','Le solde a changé. Vérifiez à nouveau le prix.','Étape','Solution','Main'],
  it:['Solo in questo gioco su questo dispositivo. Il backup esclude i GC.','Saldo non disponibile','Partita completata','Vittoria','Gratis','Sblocca','Annulla','Chiudi','Usa','Attiva','Ultime modifiche','Cornici della moneta','Senza cornice','Smeraldo','Mezzanotte','Mancano {n}','Il saldo è cambiato. Controlla di nuovo il prezzo.','Traguardo','Soluzione','Mano'],
  uk:['Лише в цій грі на цьому пристрої. Копія не містить балансу GC.','Баланс недоступний','Завершена партія','Перемога','Безкоштовно','Відкрити','Скасувати','Закрити','Застосувати','Активна','Останні зміни','Рамки монети','Без рамки','Смарагд','Північ','Бракує {n}','Баланс змінився. Перевірте ціну ще раз.','Етап','Розв’язання','Роздача'],
  ar:['في هذه اللعبة وعلى هذا الجهاز فقط. النسخة الاحتياطية لا تشمل رصيد GC.','الرصيد غير متاح','مباراة مكتملة','فوز','مجانًا','فتح','إلغاء','إغلاق','استخدام','نشط','آخر التغييرات','إطارات العملة','بلا إطار','زمرد','منتصف الليل','ينقصك {n}','تغير الرصيد. تحقق من السعر مجددًا.','مرحلة','حلّ','توزيعة'],
  hi:['केवल इस डिवाइस पर इस खेल में। बैकअप में GC शामिल नहीं हैं।','शेष राशि उपलब्ध नहीं है','पूरा खेल','जीत','मुफ़्त','अनलॉक करें','रद्द करें','बंद करें','इस्तेमाल करें','सक्रिय','हाल के बदलाव','सिक्के के फ़्रेम','बिना फ़्रेम','पन्ना','आधी रात','अभी {n} और कमाएँ','राशि बदल गई है। कीमत फिर जाँचें।','पड़ाव','हल','हाथ'],
  'zh-Hans':['仅限本设备上的此游戏。备份不包含 GC 余额。','余额不可用','完成对局','获胜','免费','解锁','取消','关闭','使用','使用中','最近变动','硬币边框','无边框','翡翠','午夜','还需 {n}','余额已变动，请重新确认价格。','里程碑','解题','牌局']
};
export const coinLabels = language => labels[language] || labels.en;
function element(tag, name, text) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text) node.textContent = text;
  return node;
}
function icon(side = '', frame = 'plain') {
  const img = element('img','gc-coin-icon');
  img.src = new URL('chest-coin' + (side ? '-' + side + '.png' : '.svg'), import.meta.url);
  img.alt = '';
  img.dataset.frame = frame;
  return img;
}
function button(text, fn) {
  const node = element('button','gc-dialog-button',text);
  node.type = 'button';
  node.onclick = () => fn(node);
  return node;
}
export function mountCoinView({progress, wallet, read, refresh, freeSky, applySky}) {
  const card = element('section','gc-coins');
  card.translate = false;
  const title = element('div','gc-coins-title');
  const reverse = icon('reverse');
  const amount = element('bdi');
  const heading = element('strong','','Chest Coins');
  const local = element('small');
  const earnings = element('div','gc-coins-rules');
  const store = element('div','gc-coins-store');
  const conversion = element('div','gc-coins-store');
  const notice = element('p');
  notice.setAttribute('role','status');
  const frames = element('details'), history = element('details');
  const frameTitle = element('summary'), historyTitle = element('summary');
  const recent = element('div');
  history.append(historyTitle, recent);
  const items = element('div');
  frames.append(frameTitle,items);
  const content = element('div');
  content.append(heading,amount,local);
  title.append(reverse,content);
  card.append(title,earnings,store,conversion,frames,history,notice);
  progress.querySelector('.gc-progress-overview__reward-status').after(card);
  const counter = element('span','gc-coins-counter');
  const value = element('bdi');
  counter.append(icon(),value);

  let busy = false, pending;
  const confirm = element('dialog','gc-coins-confirm');
  confirm.id = progress.id+'-coins';
  confirm.translate = false;
  const description = element('p');
  description.id = confirm.id + '-description';
  description.dataset.gcConfirmationDescription = '';
  const footer = element('div');
  footer.dataset.gcDialogFooter = '';
  const cancel = element('button','gc-dialog-button'), accept = element('button','gc-dialog-button');
  cancel.type = accept.type = 'button';
  cancel.dataset.gcConfirmationCancel = accept.dataset.gcConfirmationAccept = '';
  accept.classList.add('primary');
  footer.append(cancel,accept);
  confirm.append(description,footer);
  progress.after(confirm);
  const ask = GamesChestDialogWindow.mountConfirmation(confirm, {
    beforeConfirm() {
      if (!busy && pending && read().account) transact(pending);
      else if (!busy) confirm.close();
      return false;
    },
    restoreFocus(source) {
      if (source?.isConnected) source.focus();
      else card.querySelector('[data-item="'+source?.dataset.item+'"]')?.focus();
    }
  });
  async function transact(change) {
    if (busy) return;
    busy = true;
    accept.disabled = true;
    try {
      const result = await wallet.commit({...change,freeSky,canExchange:()=>{
        const live=read().chips;
        return live?.enabled && (!change.exchange?.gc ||
          (change.exchange.token===live.token && change.exchange.before===live.bankroll));
      }});
      refresh(result.account);
      notice.textContent = result.outcome === 'stale' ? copy()[16] :
        change.exchange ? names().chips + ' ✓' : change.buy ? names()[change.buy] + ' ✓' : '';
    } catch {
      refresh(null);
      notice.textContent = copy()[1];
    } finally {
      if (confirm.open) confirm.close();
      busy = false;
      accept.disabled = false;
    }
  }
  function copy() { return labels[read().language] || labels.en; }
  function names() {
    const t = copy();
    return {chips:read().chips?.label,match:t[2],win:t[3],milestone:t[17],solve:t[18],hand:t[19],
      plain:t[12],emerald:t[13],midnight:t[14],sky:read().sky?.name};
  }
  const number = n => new Intl.NumberFormat(read().language).format(n);
  const gc = n => '\u2066'+number(n)+' GC\u2069';
  function purchase(item, opener) {
    const {account, gameName} = read();
    if (busy || !account || confirm.open) return;
    const t = copy(), cost = coinPrices[item];
    pending = {buy:item, expected:account.balance};
    const preview = item === 'sky' ? element('div','gc-coins-sky',t[4]+' · '+read().sky.goal) : icon('obverse',item);
    description.replaceChildren(preview,element('strong','',names()[item]+' · '+gc(cost)),
      element('bdi','',gc(account.balance)+' → '+gc(account.balance-cost)),element('small','',t[0]));
    cancel.textContent = t[6];
    accept.textContent = t[5];
    ask({opener, heading:'Chest Coins · '+gameName, closeLabel:t[7]});
  }
  function action(item) {
    const {account,sky} = read(), t = copy();
    if (!account) return null;
    const owned = item === 'plain' || account.owned.includes(item) || (item === 'sky' && sky.owned);
    const active = item === 'sky' ? sky.active : account.frame === item;
    const short = coinPrices[item] - account.balance;
    const label = owned ? (active ? t[9] : t[8]) :
      short > 0 ? t[15].replace('{n}',gc(short)) : t[5]+' · '+gc(coinPrices[item]);
    const node = button(label, opener => {
      if (!owned) purchase(item, opener);
      else if (item === 'sky') { progress.close(); applySky(); }
      else transact({frame:item});
    });
    node.disabled = owned ? active : short > 0;
    node.dataset.item = item;
    node.setAttribute('aria-label',names()[item]+' · '+label);
    if (!owned && short <= 0) node.classList.add('primary');
    return node;
  }
  let previous;
  function render() {
    const {account,sky,rules} = read();
    const key = JSON.stringify([read().language, account?.revision, sky, rules, read().chips]);
    if (previous === key) return {node:counter, label:'Chest Coins · '+amount.textContent};
    previous = key;
    const t = copy(), labels = names();
    const balance = account ? gc(account.balance) : '—';
    amount.textContent = account ? balance : t[1];
    value.textContent = balance;
    local.textContent = t[0];
    earnings.replaceChildren(...rules.map(([label, amount]) => {
      const row = element('div','gc-coins-line');
      row.append(element('span','',label), element('bdi','','+'+gc(amount)));
      return row;
    }));
    reverse.dataset.frame = account?.frame || 'plain';
    notice.textContent = '';
    store.hidden = !sky || !account;
    history.hidden = !account?.recent.length;
    frames.hidden = !account;
    conversion.replaceChildren();
    const chips = read().chips;
    conversion.hidden = !account || !chips;
    if (chips?.render && account) {
      chips.render(conversion,account,(opener,cost)=>{
        if (busy || confirm.open || !chips.enabled || !Number.isSafeInteger(cost) ||
            cost<1 || cost>account.balance) return;
        const issued=cost*chips.rate;
        pending={exchange:{gc:cost,token:chips.token,before:chips.bankroll},
          expected:account.balance,revision:account.revision};
        description.replaceChildren(element('bdi','',gc(account.balance)+' → '+gc(account.balance-cost)),
          element('bdi','',chips.title+' · '+number(chips.bankroll)+' → '+number(chips.bankroll+issued)),
          element('bdi','',chips.label+' · '+number(chips.reserve)+' → '+number(chips.reserve+issued)));
        cancel.textContent=t[6];
        accept.textContent=chips.label+' +'+number(issued);
        ask({opener, heading:'Chest Coins · '+read().gameName, closeLabel:t[7]});
      });
    } else if (chips && account) {
      const offer = button(gc(200)+' → '+number(200)+' '+chips.label, opener=>{
        if (busy || confirm.open) return;
        pending = {exchange:true, expected:account.balance, revision:account.revision};
        description.replaceChildren(element('bdi','',gc(account.balance)+' → '+gc(account.balance-200)),
          element('bdi','',chips.label+' · '+number(chips.reserve)+' → '+number(chips.reserve+200)));
        cancel.textContent=t[6];
        accept.textContent=chips.label+' +'+number(200);
        ask({opener, heading:'Chest Coins · '+read().gameName, closeLabel:t[7]});
      });
      offer.dataset.item = 'chips';
      offer.disabled = !chips.enabled || account.balance < 200;
      conversion.append(offer);
    }
    if (account) {
      const focused = card.contains(document.activeElement) && document.activeElement.dataset.item;
      if (sky) {
        const panel = element('div','gc-coins-sky');
        panel.append(element('strong','',sky.name),element('small','',t[4]+' · '+sky.goal));
        if (!sky.owned) panel.append(element('bdi','',gc(coinPrices.sky)));
        store.replaceChildren(panel, action('sky'));
      }
      frameTitle.textContent = t[11];
      items.replaceChildren(...['plain','emerald','midnight'].map(item => {
        const row = element('div','gc-coins-line');
        const name = element('span','',labels[item]);
        if (item !== 'plain' && !account.owned.includes(item)) name.append(element('small','',gc(coinPrices[item])));
        row.append(icon('obverse',item),name,action(item));
        return row;
      }));
      historyTitle.textContent = t[10];
      recent.replaceChildren(...account.recent.map(({event,amount,bonus}) => {
        const row = element('div','gc-coins-line');
        row.append(element('span','',labels[event]+(bonus?' + '+t[3]:'')),
          element('bdi','',(amount>0?'+':'')+gc(amount+bonus)));
        return row;
      }));
      if (focused) card.querySelector('[data-item="'+focused+'"]')?.focus({preventScroll:true});
    }
    return {node:counter, label:'Chest Coins · '+amount.textContent};
  }
  return {render, card, scope:()=>copy()[0]};
}

// The game owns a durable pending queue. Acknowledgements remove only the
// submitted events. A page closed before its next save safely retries the batch.
export function connectCoins({game, poker, hands, progress, trigger, read, pending, acknowledge,
  repaint, freeSky, grantSky, applySky, settingsAnchor, storageOK, reconcile}) {
  const wallet = createCoinWallet(game,poker);
  let account = null, running = false, rerun = false, channel;
  try { channel = new BroadcastChannel('games-chest.coins.' + game); } catch {}
  function update(next, notify = false) {
    if (next && account && next.revision < account.revision) return;
    account = next;
    if (next?.issued) reconcile?.(next.issued);
    if (next?.owned.includes('sky')) grantSky();
    repaint();
    if (notify && next) channel?.postMessage(next.revision);
  }
  const view = mountCoinView({
    progress, wallet, freeSky, applySky,
    refresh:next=>update(next,true),
    read:()=>({...read(), account:storageOK() ? account : null})
  });
  async function sync() {
    if (running) { rerun=true; return; }
    running=true;
    try {
      if (!storageOK()) return update(null);
      const awards = [...pending()];
      const deals = poker ? hands() : [];
      const result = await wallet.commit({awards,hands:deals});
      if (awards.length || deals.length) acknowledge(awards,result.credited);
      update(result.account, result.credited.length > 0 || deals.length > 0);
    } catch { update(null); }
    finally {
      running=false;
      if (rerun) { rerun=false; sync(); }
    }
  }
  function open() {
    trigger.click();
    view.card.scrollIntoView({block:'nearest'});
  }
  if (settingsAnchor) {
    const fallback = button('Chest Coins',open);
    fallback.translate = false;
    settingsAnchor.after(fallback);
    progress.addEventListener('close',()=>{
      if (fallback.closest('dialog')?.open) fallback.focus();
    });
  }
  trigger.addEventListener('click',sync);
  if (channel) channel.onmessage=sync;
  window.addEventListener('pageshow',sync);
  window.addEventListener('online',sync);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) sync(); });
  return {
    sync, render:view.render, scope:view.scope,
    offer() {
      const price = new Intl.NumberFormat(read().language).format(coinPrices.sky);
      return {label:'Chest Coins · '+price+' GC',open};
    }
  };
}
