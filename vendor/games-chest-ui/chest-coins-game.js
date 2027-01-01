// Optional bridge for classic and module-based games. Only live engine
// transitions submit facts. Loading a game or importing stats never submits.
(() => {
  const script = document.currentScript;
  const game = script.dataset.coinGame;
  const prefix = 'games-chest.pending.' + game + '.';
  let config, host, controller, rules, award, loading;
  const queued = new Map();
  const copy = {
    en:['Full cycle','Pairs','Triples','Cards','Largest pile','Classic','Puzzle','Fives'],
    pl:['Pełny cykl','Pary','Trójki','Karty','Największy stos','Klasyczny','Zadanie','Piątki'],
    de:['Voller Zyklus','Paare','Drillinge','Karten','Größter Stapel','Klassisch','Aufgabe','Fünfer'],
    es:['Ciclo completo','Parejas','Tríos','Cartas','Pila mayor','Clásico','Problema','Cincos'],
    fr:['Cycle complet','Paires','Trios','Cartes','Plus grande pile','Classique','Problème','Cinq'],
    it:['Ciclo completo','Coppie','Tris','Carte','Pila maggiore','Classico','Problema','Cinque'],
    uk:['Повний цикл','Пари','Трійки','Карти','Найбільша стопка','Класичний','Завдання','П’ятірки'],
    ar:['دورة كاملة','أزواج','ثلاثيات','بطاقات','أكبر كومة','كلاسيكي','لغز','خمسات'],
    hi:['पूरा चक्र','जोड़े','तिकड़ी','पत्ते','सबसे बड़ा ढेर','क्लासिक','पहेली','पाँच'],
    'zh-Hans':['完整一轮','对子','三张','牌','最大牌堆','经典','谜题','五点']
  };
  function payouts(language, labels) {
    const t = copy[language] || copy.en;
    const n = v => new Intl.NumberFormat(language).format(v);
    const win = labels[3];
    if (config.rules) return config.rules();
    if (game === 'poker') return [[labels[19],25]];
    if (game === 'ninety-one') return [[win,50]];
    if (game === 'fifteen-puzzle') return [[labels[18],150]];
    if (game === 'peg-solitaire') return [[t[5]+' ≤ '+n(10),50],[t[5]+' · '+win,150],[t[6]+' · '+labels[18],150]];
    if (rules.length === 2) {
      const rows = [[labels[2],rules[0]],[win,rules[1]]];
      if (game === 'dice-poker') rows.push([t[0],300],[t[0]+' · '+win,200]);
      return rows;
    }
    const units = game === 'monte-carlo' ? t[1] : game === 'trojaczki' ? t[2] :
      game === 'wieczny-tulacz' ? t[4] : config.units?.() || t[3];
    const rows = [[units+' · '+n(rules[0]),rules[1]],[win,rules[2]]];
    if (game === 'monte-carlo') rows.push([t[7]+' · '+units+' · '+n(26),75],[t[7]+' · '+win,175]);
    return rows;
  }
  function read() {
    const language = document.documentElement.lang || 'en';
    const entry = config.sky?.();
    const reward = entry?.reward;
    const n = v => new Intl.NumberFormat(language).format(v);
    const goal = [reward?.description, reward?.goal != null &&
      n(Math.min(reward.count ?? 0,reward.goal))+'/'+n(reward.goal)].filter(Boolean).join(' ');
    return {
      language, gameName:document.title.split(' · ')[0], rules:payouts(language,award.labels(language)),
      chips:config.chips?.(),
      sky:entry && {name:entry.label || GamesChestThemeGallery.catalogue.name('starry-sky',language),
        goal,owned:entry.available,active:document.documentElement.dataset.scenicReward==='starry-sky'}
    };
  }
  function announce(credited) {
    const sum = credited.reduce((total,x)=>total+x.amount+x.bonus,0);
    if (!sum) return;
    const badge = document.createElement('bdi');
    badge.className = 'gc-coins-earned';
    badge.setAttribute('role','status');
    badge.textContent = '+'+new Intl.NumberFormat(document.documentElement.lang||'en').format(sum)+' GC';
    host.trigger.querySelector('.gc-coins-earned')?.remove();
    host.trigger.append(badge);
    setTimeout(()=>badge.remove(),4000);
  }
  function submit(id, facts) {
    if (!id) return;
    const key = prefix + JSON.stringify([id,facts.progress ?? facts.pegs ?? null,!!facts.won]);
    const record = {id,facts};
    if (!config?.poker && award && !award.events(game,id,facts).length) return;
    queued.set(key,record);
    try { localStorage.setItem(key, JSON.stringify(record)); } catch {}
    controller?.sync();
  }
  async function start() {
    if (loading || !host || !config) return;
    loading = true;
    try {
      const load = name => import(new URL(name,script.src).href);
      const [core,view] = await Promise.all([load('chest-coins.js'),load('chest-coins-view.js')]);
      rules = core.coinRules(game);
      award = {events:core.coinAwards,labels:view.coinLabels};
      try {
        for (const key of Object.keys(localStorage)) {
          if (!key.startsWith(prefix)) continue;
          try {
            const item = JSON.parse(localStorage.getItem(key));
            if (typeof item?.id==='string' && item.facts) queued.set(key,item);
          } catch {}
        }
      } catch {}
      const {trigger,dialog,repaint} = host;
      const settings = document.querySelector('dialog.shared-settings');
      let batch;
      controller = view.connectCoins({
        game, poker:config.poker, progress:dialog, trigger, read, repaint,
        settingsAnchor:settings?.querySelector('[data-gc-settings-undo],.setting-item,.settings-summary'),
        storageOK:()=>true,
        pending() {
          batch = [...queued];
          if (config.poker) {
            batch.sort((a,b)=>(a[1].facts.time ?? 0)-(b[1].facts.time ?? 0));
            return batch.filter(([,item])=>!item.facts.time)
              .flatMap(([,item])=>core.coinAwards(game,item.id,item.facts));
          }
          return batch.flatMap(([,item])=>core.coinAwards(game,item.id,item.facts));
        },
        hands:()=>batch.map(([,item])=>item).filter(item=>item.facts.time),
        acknowledge(_,credited) {
          for (const [key,item] of batch) {
            if (queued.get(key)!==item) continue;
            queued.delete(key);
            try {localStorage.removeItem(key);} catch {}
          }
          announce(credited);
        },
        freeSky:()=>config.sky?.()?.available || config.saved?.(),
        grantSky:()=>config.grant?.(),applySky:()=>config.use?.(),
        reconcile:config.reconcile
      });
      controller.sync();
    } catch { loading=false; }
  }
  window.GamesChestCoins = {
    attach(trigger,dialog,repaint) { host={trigger,dialog,repaint}; start(); },
    configure(options) { config=options; start(); },
    sync:()=>controller?.sync(), render:()=>controller?.render(), offer:()=>controller?.offer(), submit
  };
  window.addEventListener('online',start);
})();
