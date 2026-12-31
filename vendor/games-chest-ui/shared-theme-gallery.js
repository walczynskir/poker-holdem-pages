/* Games supply their theme catalogue, eligibility and previews. */
(() => {
  const assetUrl = document.currentScript.src;
  const copy = {
    pl: ['Motywy', 'Więcej motywów…', 'Za osiągnięcia', 'Zamknij', 'Aktywny', 'Zablokowany', 'Odblokowany', 'Ukończone partie'],
    en: ['Themes', 'More themes…', 'Achievement rewards', 'Close', 'Active', 'Locked', 'Unlocked', 'Completed games'],
    de: ['Designs', 'Weitere Designs…', 'Belohnungen', 'Schließen', 'Aktiv', 'Gesperrt', 'Freigeschaltet', 'Abgeschlossene Partien'],
    es: ['Temas', 'Más temas…', 'Recompensas por logros', 'Cerrar', 'Activo', 'Bloqueado', 'Desbloqueado', 'Partidas completadas'],
    fr: ['Thèmes', 'Plus de thèmes…', 'Récompenses', 'Fermer', 'Actif', 'Verrouillé', 'Débloqué', 'Parties terminées'],
    it: ['Temi', 'Altri temi…', 'Premi per obiettivi', 'Chiudi', 'Attivo', 'Bloccato', 'Sbloccato', 'Partite completate'],
    uk: ['Теми', 'Більше тем…', 'Нагороди за досягнення', 'Закрити', 'Активна', 'Заблокована', 'Розблокована', 'Завершені партії'],
    ar: ['السمات', 'المزيد من السمات…', 'مكافآت الإنجازات', 'إغلاق', 'نشطة', 'مقفلة', 'مفتوحة', 'المباريات المكتملة'],
    hi: ['थीम', 'और थीम…', 'उपलब्धियों के इनाम', 'बंद करें', 'सक्रिय', 'बंद', 'खुली', 'पूरे हुए खेल'],
    zh: ['主题', '更多主题…', '成就奖励', '关闭', '使用中', '未解锁', '已解锁', '已完成的对局']
  };
  const standardIds = Object.freeze(["classic", "porcelain", "ink", "ukraine", "sage", "aurora", "forma", "energy", "tangerine", "navy"]);
  const selectableIds = Object.freeze([...standardIds, 'studio']);
  const pictures = Object.freeze({"garden": "garden.webp", "tropics": "tropics.webp", "beach": "beach.webp", "orange-grove": "orange-grove.webp", "copper": "copper-table.webp", "starry-sky": "starry-sky.webp"});
  const scenicIds = Object.freeze(Object.keys(pictures));
  const locales = ['pl', 'en', 'de', 'es', 'fr', 'it', 'uk', 'ar', 'hi', 'zh'];
  const standardTitles = ['Standardowe', 'Standard', 'Standard', 'Estándar', 'Standard', 'Standard', 'Стандартні', 'قياسية', 'मानक', '标准'];
  const legacyTitles = ['Wcześniejszy motyw', 'Previous theme', 'Früheres Design', 'Tema anterior', 'Ancien thème', 'Tema precedente', 'Попередня тема', 'السمة السابقة', 'पिछली थीम', '旧主题'];
  const themeNames = {
    "classic": "Klasyczny|Classic|Klassisch|Clásico|Classique|Classico|Класичний|كلاسيكي|क्लासिक|经典",
    "porcelain": "Porcelana|Porcelain|Porzellan|Porcelana|Porcelaine|Porcellana|Порцеляна|الخزف|चीनी मिट्टी|瓷器",
    "ink": "Atrament i papier|Ink & Paper|Tinte und Papier|Tinta y papel|Encre et papier|Inchiostro e carta|Чорнило й папір|حبر وورق|स्याही और कागज़|墨与纸",
    "ukraine": "Ukraina|Ukraine|Ukraine|Ucrania|Ukraine|Ucraina|Україна|أوكرانيا|यूक्रेन|乌克兰",
    "sage": "Szałwia|Sage|Salbei|Salvia|Sauge|Salvia|Шавлія|الميرمية|सेज|鼠尾草",
    "aurora": "Zorza|Aurora|Polarlicht|Aurora|Aurore|Aurora|Полярне сяйво|الشفق القطبي|ऑरोरा|极光",
    "studio": "Pracownia|Studio|Atelier|Taller|Atelier|Studio|Майстерня|المرسم|स्टूडियो|工作室",
    "forma": "Forma|Forma|Form|Forma|Forme|Forma|Форма|الشكل|आकार|形态",
    "energy": "Energia|Energy|Energie|Energía|Énergie|Energia|Енергія|الطاقة|ऊर्जा|活力",
    "tangerine": "Mandarynka|Tangerine|Mandarine|Mandarina|Mandarine|Mandarino|Мандарин|يوسفي|कीनू|橘色",
    "navy": "Granat|Navy|Dunkelblau|Azul marino|Bleu marine|Blu notte|Темно-синій|كحلي|गहरा नीला|海军蓝",
    "garden": "Ogród|Garden|Garten|Jardín|Jardin|Giardino|Сад|حديقة|बगीचा|花园",
    "tropics": "Tropiki|Tropics|Tropen|Trópico|Tropiques|Tropici|Тропіки|المناطق الاستوائية|उष्णकटिबंध|热带",
    "beach": "Plaża|Beach|Strand|Playa|Plage|Spiaggia|Пляж|شاطئ|समुद्र तट|海滩",
    "orange-grove": "Pomarańczowy gaj|Orange Grove|Orangenhain|Naranjal|Orangeraie|Aranceto|Апельсиновий гай|بستان البرتقال|संतरे का बाग|橙园",
    "copper": "Miedź i patyna|Copper & Patina|Kupfer und Patina|Cobre y pátina|Cuivre et patine|Rame e patina|Мідь і патина|النحاس والزنجار|तांबा और हरितिमा|铜与铜绿",
    "starry-sky": "Nocne niebo|Starry Sky|Nachthimmel|Cielo nocturno|Ciel nocturne|Cielo notturno|Нічне небо|سماء الليل|रात का आसमान|夜空",
  };
  const localeIndex = (language = document.documentElement.lang) => Math.max(0, locales.indexOf(language.split('-')[0] || 'en'));
  const catalogue = Object.freeze({
    standardIds, selectableIds, scenicIds, pictures,
    name: (id, language) => themeNames[id]?.split('|')[localeIndex(language)] ?? id,
    palette: id => ({ navy: 'night-sky', garden: 'sage', 'orange-grove': 'tangerine', 'starry-sky': 'night-sky' })[id] ?? id
  });

  function catalogueSlot(entry, entries) {
    if (entry.id === 'herbal') return 'sage';
    if (entry.id === 'sage' && !entries.some(theme => theme.id === 'classic')) return 'classic';
    if (entry.id === 'night-sky') return entry.reward ? 'starry-sky' : 'navy';
    return entry.id;
  }

  const labels = () => copy[document.documentElement.lang.split('-')[0]] ?? copy.en;
  const text = (tag, value, className) => {
    const element = document.createElement(tag);
    if (value) element.textContent = value;
    if (className) element.className = className;
    return element;
  };
  function mountTrigger(button, { dialog, open }) {
    const swatch = text('span', '', 'gc-theme-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    const name = text('span', '', 'gc-theme-trigger-name');
    button.classList.add('gc-theme-trigger');
    button.type = 'button';
    button.translate = false;
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);
    button.replaceChildren(swatch, name);
    button.addEventListener('click', open);
    return (label, description) => {
      if (name.textContent !== label) name.textContent = label;
      const accessible = description ? description + ' · ' + label : label;
      if (button.getAttribute('aria-label') !== accessible) button.setAttribute('aria-label', accessible);
    };
  }

  const mounted = new WeakMap();

  function hasSavedStudio(current) {
    // Scope the preference to the app directory on hosts that serve several games.
    const key = 'games-chest-theme-studio:' + new URL('.', location.href).pathname;
    try {
      if (current === 'studio') localStorage.setItem(key, 'true');
      return localStorage.getItem(key) === 'true';
    } catch {
      return current === 'studio';
    }
  }

  function mount(dialog) {
    dialog.classList.add('gc-theme-gallery');
    dialog.translate = false;
    const standardHeading = text('h3', '', 'gc-gallery-standard-heading');
    standardHeading.id = dialog.id + '-standard-title';
    const ordinary = text('ul', '', 'gc-gallery-grid');
    ordinary.setAttribute('aria-labelledby', standardHeading.id);
    const heading = text('h3');
    const rewards = text('ul', '', 'gc-gallery-grid');
    heading.id = dialog.id + '-reward-title';
    rewards.setAttribute('aria-labelledby', heading.id);
    const legacySection = text('section');
    legacySection.hidden = true;
    const legacyHeading = text('h3');
    legacyHeading.id = dialog.id + '-legacy-title';
    const legacy = text('ul', '', 'gc-gallery-grid');
    legacy.setAttribute('aria-labelledby', legacyHeading.id);
    legacySection.append(legacyHeading, legacy);
    dialog.replaceChildren(standardHeading, ordinary, heading, rewards, legacySection);
    const view = { standardHeading, ordinary, heading, rewards, legacySection, legacyHeading, legacy };
    Object.assign(view, GamesChestDialogWindow.mount(dialog, {
      restoreFocus: () => view.trigger?.focus({ preventScroll: true }),
    }));
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      view.previewObserver?.disconnect();
      view.ordinary.replaceChildren();
      view.rewards.replaceChildren();
      view.legacy.replaceChildren();
      view.onClose?.();
    });
    mounted.set(dialog, view);
    return view;
  }

  function open(dialog, { entries, featured = [], current, trigger, preview, choose, onClose, illustratedRewards = true }) {
    if (dialog.open) return;
    const view = mounted.get(dialog) ?? mount(dialog);
    view.previewObserver?.disconnect();
    Object.assign(view, { trigger, onClose });
    const [title, , rewardTitle, closeLabel, active, locked, unlocked] = labels();
    const number = new Intl.NumberFormat(document.documentElement.lang || 'en');
    view.render({ heading: title, closeLabel });
    view.heading.textContent = rewardTitle;
    view.standardHeading.textContent = standardTitles[localeIndex()];
    view.legacyHeading.textContent = legacyTitles[localeIndex()];
    const ordinary = new Map(entries.filter(entry => !entry.reward).map(entry => [entry.id, entry]));
    const standard = new Map([...ordinary.values()].map(entry => [catalogueSlot(entry, entries), entry]));
    const rewardEntries = entries.filter(entry => entry.reward &&
      (illustratedRewards || !scenicIds.includes(catalogueSlot(entry, entries))));
    const earned = new Map(rewardEntries.map(entry => [catalogueSlot(entry, entries), entry]));
    const fullStandard = standardIds.every(id => standard.has(id));
    const studio = fullStandard && standard.get('studio');
    const showStudio = studio && hasSavedStudio(current);
    const fullScenic = scenicIds.every(id => earned.has(id));
    const ordered = fullStandard ? standardIds.map(id => standard.get(id)) :
      [...new Set([...featured, ...ordinary.keys()])].filter(id => ordinary.has(id)).map(id => ordinary.get(id));
    const rewards = fullScenic ? scenicIds.map(id => earned.get(id)) :
      rewardEntries.sort((a, b) => a.reward.goal - b.reward.goal);
    const pending = new WeakMap();
    const observer = typeof IntersectionObserver === 'function' ? new IntersectionObserver(records => {
      if (!dialog.open) return;
      for (const { isIntersecting, target } of records) {
        const sample = pending.get(target);
        if (!isIntersecting || !target.isConnected || !sample) continue;
        observer.unobserve(target);
        target.append(sample);
        delete target.dataset.gcPreviewPending;
        pending.delete(target);
      }
    }, { root: view.body, rootMargin: '64px 0px' }) : null;
    view.previewObserver = observer;
    dialog.querySelectorAll('.gc-gallery-offer').forEach(button=>button.remove());
    const tile = entry => {
      const row = text('li');
      const button = text('button', '', 'gc-gallery-tile');
      button.type = 'button';
      button.dataset.themeChoice = entry.id;
      const slot = catalogueSlot(entry, entries);
      button.dataset.themeSlot = slot;
      const selected = entry.id === current;
      const isLocked = entry.available === false;
      button.setAttribute('aria-pressed', String(selected));
      if (isLocked) button.setAttribute('aria-disabled', 'true');
      const miniature = text('span', '', 'gc-gallery-preview');
      miniature.setAttribute('aria-hidden', 'true');
      miniature.dataset.gcPalette = slot;
      let visual = miniature;
      if (!entry.reward && standardIds.includes(slot)) {
        visual = text('span', '', 'gc-gallery-standard-preview');
        visual.setAttribute('aria-hidden', 'true');
        visual.dataset.gcPalette = slot;
        visual.append(miniature);
      }
      const sample = preview(entry);
      if (observer && sample instanceof HTMLIFrameElement) {
        miniature.dataset.gcPreviewPending = '';
        pending.set(miniature, sample);
        observer.observe(miniature);
      } else {
        miniature.append(sample);
      }
      const name = (entry.reward ? fullScenic : fullStandard) ? catalogue.name(slot) : entry.label;
      button.append(visual, text('strong', name, 'gc-gallery-tile-name'));
      if (entry.reward && isLocked) {
        const { count, goal, description, extra } = entry.reward;
        const detail = text('small', locked, 'gc-gallery-details');
        if (description) detail.append(text('span', description));
        if (Number.isFinite(count)) {
          detail.append(text('span', number.format(Math.min(count, goal)) + '/' + number.format(goal)));
          const progress = text('progress');
          progress.max = goal;
          progress.value = count;
          progress.setAttribute('aria-hidden', 'true');
          detail.append(progress);
        }
        if (extra) detail.append(text('span', extra));
        button.append(detail);
      } else if (selected || entry.reward) {
        button.append(text('small', selected ? active : unlocked, 'gc-gallery-details'));
      }
      button.onclick = () => {
        if (entry.available === false) return;
        dialog.close();
        choose(entry.id);
      };
      row.append(button);
      const offerAction = entry.reward?.action ?? (catalogueSlot(entry, entries) === 'starry-sky'
        ? window.GamesChestCoins?.offer() : undefined);
      if (isLocked && offerAction) {
        const { label, open } = offerAction;
        const offer = text('button', name + ' · ' + label, 'gc-dialog-button gc-gallery-offer');
        offer.type = 'button';
        offer.onclick = () => {
          dialog.addEventListener('close', () => open(), { once:true });
          dialog.close();
        };
        view.rewards.after(offer);
      }
      return row;
    };
    view.ordinary.replaceChildren(...ordered.map(tile));
    view.rewards.replaceChildren(...rewards.map(tile));
    view.heading.hidden = view.rewards.hidden = !rewards.length;
    view.legacy.replaceChildren(...(showStudio ? [tile(studio)] : []));
    view.legacySection.hidden = !showStudio;
    view.open();
  }

  function frame(src, title, sandbox = false) {
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = title;
    iframe.tabIndex = -1;
    iframe.loading = 'lazy';
    iframe.inert = true;
    if (sandbox) iframe.setAttribute('sandbox', 'allow-scripts');
    return iframe;
  }

  function tableau({ palette, scenery, rows, label }) {
    const url = new URL('theme-tableau.html', assetUrl);
    url.search = new URLSearchParams({ palette, scenery, rows: JSON.stringify(rows), v: new URL(assetUrl).searchParams.get('v') ?? '' });
    return frame(url.href, label);
  }

  function scene({ theme, palette, image, layout, items, columns }) {
    const sample = text('span', '', 'gc-gallery-sample gc-gallery-' + layout);
    const pictureTheme = Object.keys(pictures).find(id => pictures[id] === image);
    sample.dataset.gcPalette = theme ?? pictureTheme ??
      ({ herbal: 'sage', 'night-sky': 'navy' })[palette] ?? palette ?? 'classic';
    if (image) {
      const source = Object.values(pictures).includes(image) ? new URL(image, assetUrl).href : image;
      sample.style.backgroundImage = 'url("' + source + '")';
    }
    if (columns) sample.style.setProperty('--columns', columns);
    for (const value of items) {
      const item = text('span', typeof value === 'string' ? value : '');
      if (typeof value !== 'string') item.append(value);
      if (typeof value === 'string' && /[♦♥]/.test(value)) item.classList.add('red');
      sample.append(item);
    }
    return sample;
  }

  globalThis.GamesChestThemeGallery = { open, mountTrigger, frame, scene, tableau, catalogue, get more() { return labels()[1]; }, get completed() { return labels()[7]; } };
})();
