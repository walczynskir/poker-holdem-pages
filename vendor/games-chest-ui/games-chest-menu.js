(() => {
  const current = document.currentScript.dataset.game;
  const picker = document.querySelector('#game-picker');
  const button = document.querySelector('#game-picker-button');
  const headingId = picker.getAttribute('aria-labelledby') || 'game-picker-title';
  const list = picker.querySelector('#game-picker-list') ?? document.createElement('ul');
  const allGamesLink = picker.querySelector('.all-games') ?? document.createElement('a');
  const footer = document.createElement('div');
  footer.setAttribute('data-gc-dialog-footer', '');
  list.id = 'game-picker-list';
  list.setAttribute('aria-labelledby', headingId);
  allGamesLink.classList.add('all-games', 'game-picker-link');
  allGamesLink.href = 'https://games-chest.com/';
  footer.append(allGamesLink);
  picker.querySelector(':scope > .game-picker-header')?.remove();
  if (!list.parentElement) picker.append(list);
  picker.append(footer);
  picker.classList.add('gc-game-picker');
  const { body, close, open, render: renderDialog } = GamesChestDialogWindow.mount(picker, {
    accentHeader: true,
    headingId,
    restoreFocus: () => {
      if (globalThis.GamesChestToolbar) GamesChestToolbar.focus(button);
      else button.focus({ preventScroll: true });
    },
  });
  close.id = 'game-picker-close';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', picker.id);
  const labels = {
    pl: ['Inne gry', 'Zamknij', 'Wszystkie gry', 'Osiem Asów', 'Garibaldka'],
    en: ['Other games', 'Close', 'All games', 'Eight Aces', 'Russian Bank'],
    de: ['Andere Spiele', 'Schließen', 'Alle Spiele', 'Acht Asse', 'Streitpatience'],
    es: ['Otros juegos', 'Cerrar', 'Todos los juegos', 'Ocho ases', 'Crapé'],
    fr: ['Autres jeux', 'Fermer', 'Tous les jeux', 'Huit as', 'Crapette'],
    it: ['Altri giochi', 'Chiudi', 'Tutti i giochi', 'Otto assi', 'Crapette'],
    ar: ['ألعاب أخرى', 'إغلاق', 'كل الألعاب', 'ثمانية آسات', 'طنج'],
    hi: ['अन्य खेल', 'बंद करें', 'सभी खेल', 'आठ इक्के', 'दो खिलाड़ियों का सॉलिटेयर'],
    uk: ['Інші ігри', 'Закрити', 'Усі ігри', 'Вісім тузів', 'Гарібальдка'],
    zh: ['其他游戏', '关闭', '所有游戏', '八张王牌', '双人接龙']
  };
  const filterLanguages = ['pl', 'en', 'es', 'de', 'zh', 'hi', 'fr', 'ar', 'it', 'uk'];
  const filterLabels = {
    all: ['Wszystkie', 'All', 'Todos', 'Alle', '全部', 'सभी', 'Tous', 'الكل', 'Tutti', 'Усі'],
    cards: ['Karciane', 'Card games', 'Cartas', 'Kartenspiele', '纸牌游戏', 'ताश के खेल', 'Jeux de cartes', 'ألعاب الورق', 'Giochi di carte', 'Карткові ігри'],
    solitaire: ['Pasjanse', 'Solitaire', 'Solitarios', 'Patiencen', '单人纸牌', 'सॉलिटेयर', 'Solitaire', 'سوليتير', 'Solitari', 'Пасьянси'],
    board: ['Planszowe i logiczne', 'Board & puzzle', 'Tablero y lógica', 'Brett & Logik', '棋盘和益智', 'बोर्ड और पहेलियाँ', 'Plateau et réflexion', 'ألعاب اللوح والألغاز', 'Da tavolo e logica', 'Настільні й логічні'],
    dice: ['Kości', 'Dice games', 'Dados', 'Würfelspiele', '骰子游戏', 'पासे के खेल', 'Jeux de dés', 'ألعاب النرد', 'Giochi di dadi', 'Ігри в кості']
  };
  const filterNames = ['Kategorie gier', 'Game categories', 'Categorías de juegos', 'Spielkategorien', '游戏类别', 'खेल की श्रेणियाँ', 'Catégories de jeux', 'فئات الألعاب', 'Categorie dei giochi', 'Категорії ігор'];
  const filters = document.createElement('div');
  filters.className = 'gc-game-picker__filters';
  filters.setAttribute('role', 'group');
  body.before(filters);
  const status = document.createElement('span');
  status.className = 'gc-game-picker__status';
  status.setAttribute('role', 'status');
  list.before(status);
  let selectedCategory = 'all';
  const categoryButtons = Object.keys(filterLabels).map(category => {
    const control = document.createElement('button');
    control.type = 'button';
    control.dataset.category = category;
    control.setAttribute('aria-controls', list.id);
    control.addEventListener('click', () => {
      if (selectedCategory === category) return;
      selectedCategory = category;
      render();
      body.scrollTop = 0;
    });
    filters.append(control);
    return control;
  });

  function matches(game, category) {
    return category === 'all' || (Array.isArray(game.categories) && game.categories.includes(category));
  }

  function renderFilters(games, language) {
    const index = filterLanguages.indexOf(language);
    const column = index < 0 ? 1 : index;
    filters.setAttribute('aria-label', filterNames[column]);
    const focused = document.activeElement;
    const available = categoryButtons.filter(control => {
      const category = control.dataset.category;
      control.textContent = filterLabels[category][column];
      control.hidden = !games.some(game => matches(game, category));
      return !control.hidden;
    });
    filters.hidden = available.length < 2;
    if (!available.some(control => control.dataset.category === selectedCategory)) selectedCategory = 'all';
    if (filters.contains(focused) && (filters.hidden || focused.hidden)) {
      (filters.hidden ? close : available[0]).focus({ preventScroll: true });
    }
    for (const control of categoryButtons) {
      control.setAttribute('aria-pressed', String(control.dataset.category === selectedCategory));
    }
  }

  const key = 'games-chest-recent';
  const scriptUrl = new URL(document.currentScript.src);
  const bundledUrl = new URL('games-chest/games.json', scriptUrl);
  bundledUrl.search = scriptUrl.search;
  const catalogUrl = new URL('https://games-chest.com/games.json');
  const snapshotStore = 'catalog';
  const shortTitles = new Map([['sudoku', 'Sudoku'], ['piec-w-rzedzie', 'Gomoku']]);
  const incoming = (new URLSearchParams(location.search).get('gc-recent') ?? '').split(',');
  const returning = performance.getEntriesByType('navigation')[0]?.type;
  let catalog = [];
  let saved = [];
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(stored)) saved = stored;
  } catch {}
  const order = returning === 'reload' || returning === 'back_forward'
    ? [current, ...saved, ...incoming]
    : [current, ...incoming, ...saved];
  let lastCheck = 0;
  let refreshing = false;
  let snapshotText;

  function history(order) {
    return [...new Set(order)]
      .filter(id => catalog.some(game => game.id === id))
      .slice(0, 4);
  }

  function remember(ids) {
    try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* The URL also carries the history. */ }
  }

  function gameLink(game, name) {
    const link = document.createElement('a');
    const url = new URL(game.url);
    const next = history([game.id, current, ...order]);
    url.searchParams.set('gc-recent', next.join(','));
    link.href = url.href;
    const icon = document.createElement('img');
    icon.src = game.iconData ?? new URL(game.icon, bundledUrl).href;
    icon.alt = '';
    icon.width = icon.height = 32;
    link.append(icon);
    link.className = 'game-picker-link';
    link.dataset.game = game.id;
    const title = document.createElement('span');
    title.textContent = name;
    link.append(title);
    link.addEventListener('click', () => {
      order.splice(0, order.length, ...next);
      remember(next);
      if (picker.open) picker.close();
    });
    return link;
  }

  function render() {
    const locale = document.documentElement.lang;
    const language = locale.split('-')[0];
    const [title, dismiss, allGames, aces, bank] = labels[language] ?? labels.en;
    button.setAttribute('aria-label', title);
    button.title = title;
    const buttonLabel = button.querySelector('[data-gc-toolbar-label], .toolbar-label');
    if (buttonLabel && buttonLabel.textContent !== title) {
      buttonLabel.textContent = title;
      button.dispatchEvent(new Event('game-picker-label-change'));
    }
    renderDialog({ heading: title, closeLabel: dismiss });
    allGamesLink.textContent = allGames;

    const otherGames = catalog.filter(game => game.id !== current);
    renderFilters(otherGames, language);
    const ids = history(order);
    if (catalog.length) remember(ids);
    const recentGames = ids.map(id => otherGames.find(game => game.id === id)).filter(Boolean);
    const name = game => shortTitles.get(game.id) ?? game[locale] ?? game[language] ??
      ({ 'eight-aces': aces, garibaldka: bank })[game.id] ?? game.en;
    const orderedGames = [...recentGames, ...otherGames.filter(game => !recentGames.includes(game))];
    const focusedGame = list.contains(document.activeElement) && document.activeElement.dataset.game;
    const visible = orderedGames.filter(game => matches(game, selectedCategory));
    const selected = filters.querySelector('[aria-pressed="true"]');
    const summary = selected.textContent + ' · ' + visible.length;
    if (status.textContent !== summary) status.textContent = summary;
    list.replaceChildren(...visible.map(game => {
      const item = document.createElement('li');
      const link = gameLink(game, name(game));
      link.toggleAttribute('data-gc-recent-game', recentGames.includes(game));
      item.append(link);
      return item;
    }));
    if (focusedGame) (list.querySelector(`[data-game="${focusedGame}"]`) ?? close).focus({ preventScroll: true });
  }

  function readCatalog(games) {
    if (!Array.isArray(games) || !games.length) throw new Error('Empty game catalog');
    const ids = new Set();
    for (const game of games) {
      if (!game || typeof game.id !== 'string' || !/^[a-z0-9-]+$/.test(game.id) || ids.has(game.id) ||
        typeof game.icon !== 'string' || !/^[a-z0-9][a-z0-9.-]*\.(?:png|svg|webp|jpe?g|avif)$/i.test(game.icon) ||
        typeof game.en !== 'string' || !game.en.trim() || typeof game.url !== 'string') {
        throw new Error('Invalid game catalog entry');
      }
      const url = new URL(game.url);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid game URL');
      ids.add(game.id);
    }
    return games;
  }

  async function fetchCatalog(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error('Game catalog unavailable');
    return readCatalog(await response.json());
  }

  async function downloadIcon(game, signal) {
    const response = await fetch(new URL(game.icon, catalogUrl), { credentials: 'omit', signal });
    if (!response.ok) throw new Error('Game icon unavailable');
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) throw new Error('Invalid game icon');
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    return dataUrl;
  }

  function openCatalogStorage() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('games-chest-menu', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(snapshotStore);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function restoreSnapshot() {
    try {
      const storage = await catalogStorage;
      const request = storage.transaction(snapshotStore).objectStore(snapshotStore).get('current');
      const text = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (!text) return;
      const games = readCatalog(JSON.parse(text));
      if (!games.every(game => typeof game.iconData === 'string' && game.iconData.startsWith('data:image/'))) return;
      snapshotText = text;
      return games;
    } catch { /* The bundled catalog is available without storage access. */ }
  }

  async function storeSnapshot(text) {
    const storage = await catalogStorage;
    const transaction = storage.transaction(snapshotStore, 'readwrite');
    await new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore(snapshotStore).put(text, 'current');
    });
  }

  async function refresh(force = false) {
    if (refreshing || !navigator.onLine || (!force && Date.now() - lastCheck < 60_000)) return;
    refreshing = true;
    lastCheck = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const games = await fetchCatalog(catalogUrl, {
        cache: 'no-cache', credentials: 'omit', signal: controller.signal
      });
      const updated = await Promise.all(games.map(async game => ({
        ...game, iconData: await downloadIcon(game, controller.signal)
      })));
      const text = JSON.stringify(updated);
      if (text === snapshotText) return;
      // Commit the list and its icons together only after all assets are ready.
      catalog = updated;
      snapshotText = text;
      render();
      await storeSnapshot(text);
    } catch { /* Keep the last complete catalog. */ }
    finally {
      clearTimeout(timeout);
      refreshing = false;
    }
  }

  button.addEventListener('click', () => {
    selectedCategory = 'all';
    render();
    open();
    ready.then(() => refresh());
  });
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang']
  });
  render();
  const catalogStorage = openCatalogStorage();
  const ready = (async () => {
    const stored = await restoreSnapshot();
    // Older snapshots predate categories. Keep their links and icons if the bundle is unavailable.
    catalog = stored?.some(game => Array.isArray(game.categories)) ? stored :
      await fetchCatalog(bundledUrl).catch(() => stored ?? []);
    render();
  })();
  ready.then(() => refresh());
  window.addEventListener('online', () => ready.then(() => refresh(true)));
})();
