const copy = {
  pl: ['Ustawienia', 'Zamknij', 'Cofnij i Przywróć', 'Działa od razu', 'Informacje o opcji', 'Konfiguracja i postępy', 'Eksportuj kopię', 'Importuj kopię', 'Nie udało się zapisać ustawień.'],
  en: ['Settings', 'Close', 'Undo and Redo', 'Applies immediately', 'About this setting', 'Configuration and progress', 'Export backup', 'Import backup', 'Could not save your settings.'],
  de: ['Einstellungen', 'Schließen', 'Rückgängig und Wiederholen', 'Gilt sofort', 'Info zur Einstellung', 'Konfiguration und Fortschritt', 'Sicherung exportieren', 'Sicherung importieren', 'Einstellungen konnten nicht gespeichert werden.'],
  es: ['Ajustes', 'Cerrar', 'Deshacer y rehacer', 'Se aplica al instante', 'Información de la opción', 'Configuración y progreso', 'Exportar copia', 'Importar copia', 'No se pudieron guardar los ajustes.'],
  fr: ['Paramètres', 'Fermer', 'Annuler et rétablir', 'S’applique immédiatement', 'À propos de ce réglage', 'Configuration et progression', 'Exporter une copie', 'Importer une copie', 'Impossible d’enregistrer les paramètres.'],
  it: ['Impostazioni', 'Chiudi', 'Annulla e ripristina', 'Si applica subito', 'Informazioni sull’opzione', 'Configurazione e progressi', 'Esporta copia', 'Importa copia', 'Impossibile salvare le impostazioni.'],
  uk: ['Налаштування', 'Закрити', 'Скасування й повтор ходу', 'Діє відразу', 'Про це налаштування', 'Конфігурація та прогрес', 'Експортувати копію', 'Імпортувати копію', 'Не вдалося зберегти налаштування.'],
  ar: ['الإعدادات', 'إغلاق', 'التراجع والإعادة', 'يُطبّق فورًا', 'حول هذا الإعداد', 'الإعدادات والتقدم', 'تصدير نسخة احتياطية', 'استيراد نسخة احتياطية', 'تعذّر حفظ الإعدادات.'],
  hi: ['सेटिंग', 'बंद करें', 'चाल वापस लें और फिर करें', 'तुरंत लागू होता है', 'इस सेटिंग के बारे में', 'कॉन्फ़िगरेशन और प्रगति', 'बैकअप निर्यात करें', 'बैकअप आयात करें', 'सेटिंग सहेजी नहीं जा सकीं।'],
  'zh-Hans': ['设置', '关闭', '撤销与重做', '立即生效', '关于此设置', '配置与进度', '导出备份', '导入备份', '无法保存设置。']
};

export function bindSettingsDialog(dialog, opener, {
  restoreFocus = () => opener.focus({ preventScroll: true }), bindInfo = true
} = {}) {
  dialog.querySelector('.settings-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', restoreFocus);
  if (bindInfo) bindSettingsInfo(dialog);
}

const infoBindings = new WeakMap();

// The caption is kept separate so translating it never removes the button.
export function bindSettingsInfo(container) {
  const doc = container.ownerDocument;
  for (const row of container.querySelectorAll('[data-gc-info-for]')) {
    if (row.querySelector('.setting-info')) continue;
    const caption = row.firstElementChild;
    if (!caption || !row.dataset.gcInfoFor) throw Error('Expected a caption and data-gc-info-for target.');
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'setting-info gc-dialog-button';
    button.textContent = 'ⓘ';
    button.setAttribute('aria-controls', row.dataset.gcInfoFor);
    const updateName = () => {
      const language = doc.documentElement.lang;
      const label = caption.querySelector('.setting-name') ?? caption;
      const name = (copy[language] ?? copy.en)[4] + ' · ' + label.textContent.trim();
      if (button.getAttribute('aria-label') !== name) button.setAttribute('aria-label', name);
    };
    updateName();
    new MutationObserver(updateName).observe(caption, { childList: true, subtree: true, characterData: true });
    row.append(button);
  }

  const collapse = [];
  for (const button of container.querySelectorAll('.setting-info')) {
    const description = doc.getElementById(button.getAttribute('aria-controls'));
    if (!description || description.closest('dialog') !== button.closest('dialog')) continue;
    if (!infoBindings.has(button)) {
      const expand = open => {
        description.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
      };
      const reset = () => expand(false);
      button.addEventListener('click', () => expand(description.hidden));
      button.closest('dialog')?.addEventListener('close', reset);
      infoBindings.set(button, reset);
      reset();
    }
    collapse.push(infoBindings.get(button));
  }
  return () => collapse.forEach(reset => reset());
}

function fitSettingsSelects(dialog, body) {
  const fields = [...body.querySelectorAll('.setting-item > .setting-select')].map(wrapper => {
    const row = wrapper.previousElementSibling;
    return {
      wrapper, row, select: wrapper.querySelector('select'),
      caption: row.querySelector('.setting-caption'), info: row.querySelector('.setting-info')
    };
  });
  if (!fields.length) return () => {};

  const document = dialog.ownerDocument;
  const view = document.defaultView;
  const ruler = document.createElement('span');
  ruler.setAttribute('aria-hidden', 'true');
  Object.assign(ruler.style, {
    position: 'absolute', visibility: 'hidden', pointerEvents: 'none',
    insetInlineStart: '0', insetBlockStart: '0'
  });
  dialog.append(ruler);

  function measure(text, style, maxWidth) {
    ruler.style.font = style.font;
    ruler.style.lineHeight = style.lineHeight;
    ruler.style.letterSpacing = style.letterSpacing;
    ruler.style.textTransform = style.textTransform;
    ruler.style.inlineSize = maxWidth === undefined ? 'max-content' : `${maxWidth}px`;
    ruler.style.whiteSpace = maxWidth === undefined ? 'nowrap' : 'normal';
    ruler.style.overflowWrap = style.overflowWrap;
    ruler.textContent = text.trim();
    return ruler.getBoundingClientRect();
  }

  function fitsLabel(caption, available) {
    if (available <= 0) return false;
    const lines = caption.children.length ? [...caption.children] : [caption];
    return lines.every(line => {
      const style = view.getComputedStyle(line);
      const maxLines = line.classList.contains('setting-timing') ? 1 : 2;
      const { height } = measure(line.textContent, style, available);
      return ruler.scrollWidth <= Math.ceil(available) &&
        height <= maxLines * Number.parseFloat(style.lineHeight) + 0.5;
    });
  }

  let pending = false;
  function refresh() {
    if (!dialog.open || pending) return;
    pending = true;
    view.requestAnimationFrame(() => {
      pending = false;
      if (!dialog.open) return;
      for (const { wrapper, row, select, caption, info } of fields) {
        const style = view.getComputedStyle(select);
        const horizontalSpace = Number.parseFloat(style.paddingInlineStart) + Number.parseFloat(style.paddingInlineEnd) +
          Number.parseFloat(style.borderInlineStartWidth) + Number.parseFloat(style.borderInlineEndWidth);
        const option = select.selectedOptions[0];
        const controlWidth = Math.max(44, Math.ceil(measure(option?.label ?? '', style).width + horizontalSpace));
        const gap = Number.parseFloat(view.getComputedStyle(row).columnGap);
        const labelSpace = row.clientWidth - controlWidth - (info ? info.offsetWidth + 2 * gap : gap);
        const inline = fitsLabel(caption, labelSpace);
        const wasInline = wrapper.parentElement === row;
        if (inline) wrapper.style.setProperty('--gc-settings-select-width', `${controlWidth}px`);
        if (inline === wasInline) continue;

        const focused = document.activeElement === select;
        if (inline) row.insertBefore(wrapper, info);
        else row.after(wrapper);
        if (focused) select.focus({ preventScroll: true });
      }
      ruler.textContent = '';
    });
  }

  new view.ResizeObserver(refresh).observe(body);
  document.fonts?.addEventListener('loadingdone', refresh);
  for (const { select } of fields) select.addEventListener('change', refresh);
  return refresh;
}

function radioOptions(group, id, values, onChange) {
  const doc = group.ownerDocument;
  return values.map(value => {
    const option = doc.createElement('label');
    const input = doc.createElement('input');
    const text = doc.createElement('span');
    input.type = 'radio';
    input.name = id;
    input.value = value;
    input.addEventListener('change', () => onChange(value));
    option.append(input, text);
    group.append(option);
    return { input, text };
  });
}

// Legacy games keep option values, translations and change handlers on the
// backing field. Only explicitly marked short lists use this adapter.
function mountChoiceField(select) {
  const doc = select.ownerDocument;
  const wrapper = select.parentElement;
  const title = select.labels[0];
  const group = doc.createElement('div');
  group.className = 'gc-settings-radio__options';
  group.setAttribute('role', 'radiogroup');
  title.id ||= select.id + '-title';
  group.setAttribute('aria-labelledby', title.id);
  select.hidden = true;
  wrapper.classList.remove('setting-select');
  wrapper.append(group);
  const items = radioOptions(group, select.id + '-choice',
    Array.from(select.options, option => option.value), value => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  function sync() {
    items.forEach(({ input, text }, i) => {
      const option = select.options[i];
      if (text.textContent !== option.textContent) text.textContent = option.textContent;
      input.checked = option.selected;
      input.disabled = select.disabled || option.disabled;
    });
  }
  select.addEventListener('change', sync);
  // Importing a profile or translating the settings may finish after render.
  new MutationObserver(sync).observe(select, { childList: true, subtree: true,
    characterData: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
  return sync;
}

// Keep the same native inputs across translations, imports and renders.
export function mountSettingsRadio(host, { id, values, onChange }) {
  if (values.length < 2 || new Set(values).size !== values.length) {
    throw new RangeError('Expected distinct settings options');
  }
  host.classList.add('setting-item', 'gc-settings-radio');
  host.innerHTML = `<div class="setting-caption"><span></span><small class="setting-timing"></small></div>
    <div class="gc-settings-radio__options" role="radiogroup"></div>`;
  const label = host.querySelector('.setting-caption > span');
  const timing = host.querySelector('.setting-timing');
  const group = host.querySelector('[role="radiogroup"]');
  label.id = id + '-label';
  timing.id = id + '-timing';
  group.setAttribute('aria-labelledby', label.id);
  group.setAttribute('aria-describedby', timing.id);
  const items = radioOptions(group, id, values, onChange);
  return {
    render({ label: title, timing: when, labels, value }) {
      if (!values.includes(value) || labels.length !== items.length) {
        throw new RangeError('Expected a matching value and one label per option');
      }
      label.textContent = title;
      timing.textContent = when;
      items.forEach(({ input, text }, i) => {
        input.checked = input.value === value;
        text.textContent = labels[i];
      });
    }
  };
}

const cardCopy = {
  "pl": ["Układ kart w ręce", "Wachlarz", "Dwa rzędy", "Tempo gry", "Wolne", "Normalne", "Szybkie", "Ustawia czas między ruchami komputerów."],
  "en": ["Hand layout", "Fan", "Two rows", "Game speed", "Slow", "Normal", "Fast", "Sets the delay between computer moves."],
  "de": ["Kartenanordnung", "Fächer", "Zwei Reihen", "Spieltempo", "Langsam", "Normal", "Schnell", "Bestimmt die Pause zwischen Computerzügen."],
  "es": ["Cartas en la mano", "Abanico", "Dos filas", "Ritmo de juego", "Lento", "Normal", "Rápido", "Ajusta la pausa entre turnos de la máquina."],
  "fr": ["Disposition des cartes", "Éventail", "Deux rangées", "Vitesse du jeu", "Lent", "Normal", "Rapide", "Règle la pause entre les coups de l’ordinateur."],
  "it": ["Disposizione delle carte", "Ventaglio", "Due file", "Velocità di gioco", "Lento", "Normale", "Veloce", "Regola la pausa tra le mosse del computer."],
  "uk": ["Розклад карт у руці", "Віяло", "Два ряди", "Темп гри", "Повільно", "Звичайно", "Швидко", "Визначає паузу між ходами комп’ютера."],
  "ar": ["ترتيب أوراق اليد", "مروحة", "صفّان", "سرعة اللعب", "بطيء", "عادي", "سريع", "يحدد الفترة بين حركات الحاسوب."],
  "hi": ["पत्तों की व्यवस्था", "पंखा", "दो पंक्तियाँ", "खेल की गति", "धीमी", "सामान्य", "तेज़", "कंप्यूटर की चालों के बीच का अंतर तय करता है।"],
  "zh-Hans": ["手牌布局", "扇形", "两行", "游戏速度", "慢", "正常", "快", "设置电脑出牌的间隔。"]
};

// Mount before mountSettingsDialog so that the normal info-button binding
// handles the hand description. The game owns delays, saves and hand limits.
export function mountCardSettings(dialog, { onLayout, onPace }) {
  const doc = dialog.ownerDocument;
  const hand = dialog.querySelector('[data-gc-settings-hand]');
  const paceHost = dialog.querySelector('[data-gc-settings-pace]');
  const radio = mountSettingsRadio(hand, {
    id: 'hand-layout', values: ['fan', 'rows'], onChange: onLayout
  });
  const caption = hand.querySelector('.setting-caption');
  const row = doc.createElement('div');
  row.className = 'setting-row';
  const info = doc.createElement('button');
  info.type = 'button';
  info.className = 'setting-info gc-dialog-button';
  info.textContent = 'ⓘ';
  const description = doc.createElement('p');
  description.className = 'setting-description';
  description.id = 'hand-layout-note';
  description.hidden = true;
  info.setAttribute('aria-controls', description.id);
  info.setAttribute('aria-expanded', 'false');
  row.append(caption, info);
  hand.prepend(row);
  hand.append(description);

  paceHost.classList.add('setting-item');
  const slider = GamesChestLevelSlider.mount(paceHost, { id: 'play-pace' });
  slider.input.addEventListener('input', () => onPace(slider.value));
  let lastLanguage, lastHelp;
  return {
    render({ language, handLayout, pace, handHelp, paceHelp }) {
      const [layout, fan, rows, title, slow, normal, fast, defaultHelp] = cardCopy[language] ?? cardCopy.en;
      const [, , , timing, helpLabel] = copy[language] ?? copy.en;
      radio.render({ label: layout, labels: [fan, rows], value: handLayout, timing });
      info.setAttribute('aria-label', helpLabel + ' · ' + layout);
      info.hidden = !handHelp;
      description.textContent = handHelp ?? '';
      if (language === lastLanguage && lastHelp === paceHelp && slider.value === pace) return;
      const label = doc.createElement('span');
      label.className = 'setting-caption';
      const when = doc.createElement('small');
      when.className = 'setting-timing';
      when.textContent = timing;
      label.append(title, when);
      slider.set({
        label, helpLabel, help: paceHelp ?? defaultHelp, value: pace,
        levels: [{ value: 'slow', label: slow }, { value: 'normal', label: normal }, { value: 'fast', label: fast }]
      });
      lastLanguage = language;
      lastHelp = paceHelp;
    }
  };
}

const landscapeCopy = {
  pl: ['Sterowanie w poziomie', 'Po lewej', 'Po prawej'],
  en: ['Landscape controls', 'Left', 'Right'],
  de: ['Bedienung im Querformat', 'Links', 'Rechts'],
  es: ['Controles en horizontal', 'Izquierda', 'Derecha'],
  fr: ['Commandes en paysage', 'À gauche', 'À droite'],
  it: ['Comandi in orizzontale', 'A sinistra', 'A destra'],
  uk: ['Керування в альбомній орієнтації', 'Ліворуч', 'Праворуч'],
  ar: ['التحكم في الوضع الأفقي', 'اليسار', 'اليمين'],
  hi: ['लैंडस्केप में नियंत्रण', 'बाईं ओर', 'दाईं ओर'],
  'zh-Hans': ['横屏操作区', '左侧', '右侧']
};

// Preserve the previous layout for a device without a preference. Once chosen,
// left/right mean physical sides, even if the document direction changes.
function mountLandscapeControls(host, onError) {
  if (!host) return;
  const doc = host.ownerDocument;
  const key = 'games-chest-landscape-controls';
  const values = ['left', 'right'];
  let side;
  try {
    const saved = doc.defaultView.localStorage.getItem(key);
    if (values.includes(saved)) side = saved;
  } catch { /* Storage can be disabled. Keep the choice in memory. */ }

  function choose(value) {
    side = value;
    doc.documentElement.dataset.gcLandscapeControls = side;
    try {
      doc.defaultView.localStorage.setItem(key, side);
    } catch { onError(); }
  }
  const controls = mountSettingsRadio(host, { id: 'gc-landscape-side', values, onChange: choose });
  // A tap on the already selected side also makes the initial choice explicit.
  host.addEventListener('click', event => {
    if (!side && event.target.matches('input[type="radio"]') &&
        event.target.value === doc.documentElement.dataset.gcLandscapeControls) choose(event.target.value);
  });
  return (language, timing) => {
    const [label, ...labels] = landscapeCopy[language] ?? landscapeCopy.en;
    const start = host.dataset.gcSettingsSide === 'start';
    const value = side ?? (start !== (language === 'ar') ? 'left' : 'right');
    doc.documentElement.dataset.gcLandscapeControls = value;
    controls.render({ label, labels, timing, value });
  };
}

const awakeCopy = {
  pl: ['Nie wygaszaj ekranu podczas gry', 'Działa w pełnym ekranie. Pauza lub przejście do innej aplikacji przywraca zwykłe wygaszanie. Ekran zużywa więcej energii. System może wyłączyć tę funkcję.'],
  en: ['Keep screen awake during play', 'Only in fullscreen. Pausing or switching apps restores the usual screen timeout. Keeping the screen on uses more battery. Your device may override this setting.'],
  de: ['Bildschirm beim Spielen eingeschaltet lassen', 'Nur im Vollbild. Bei einer Pause oder einem App-Wechsel gilt wieder die normale Abschaltzeit. Diese Funktion verbraucht mehr Strom und kann vom System deaktiviert werden.'],
  es: ['Mantener la pantalla encendida al jugar', 'Solo en pantalla completa. Al pausar o cambiar de aplicación se restablece el tiempo habitual. Consume más batería y el sistema puede desactivarlo.'],
  fr: ['Garder l’écran allumé pendant la partie', 'En plein écran uniquement. Une pause ou un changement d’application rétablit le délai habituel. Cette option consomme plus de batterie et le système peut la désactiver.'],
  it: ['Mantieni lo schermo acceso durante la partita', 'Solo a schermo intero. In pausa o cambiando app si ripristina lo spegnimento normale. Consuma più batteria e il sistema può disattivare questa opzione.'],
  uk: ['Не вимикати екран під час гри', 'Лише в повноекранному режимі. Пауза або перехід до іншої програми відновлює звичайний час очікування. Ця функція споживає більше енергії, і система може її вимкнути.'],
  ar: ['إبقاء الشاشة مضاءة أثناء اللعب', 'في وضع ملء الشاشة فقط. يعود وقت إطفاء الشاشة المعتاد عند الإيقاف المؤقت أو تبديل التطبيق. تستهلك هذه الميزة طاقة إضافية وقد يعطّلها النظام.'],
  hi: ['खेलते समय स्क्रीन चालू रखें', 'केवल फ़ुल स्क्रीन में। खेल रोकने या ऐप बदलने पर स्क्रीन सामान्य समय के बाद बंद होगी। यह सुविधा ज़्यादा बैटरी लेती है और सिस्टम इसे बंद कर सकता है।'],
  'zh-Hans': ['游戏时保持屏幕常亮', '仅在全屏模式下生效。暂停或切换应用后恢复正常熄屏时间。保持屏幕常亮会增加耗电量，系统可能停用此功能。'],
};

function mountScreenAwakeSetting(body, onError) {
  const doc = body.ownerDocument;
  const view = doc.defaultView;
  if (typeof view.navigator.wakeLock?.request !== 'function') return;
  const toolbar = body.querySelector('[data-gc-settings-toolbar]');
  const game = toolbar?.dataset.gcSettingsToolbar || doc.querySelector('[data-game]')?.dataset.game || view.location.pathname;
  const key = 'games-chest-screen-awake:' + game;
  const item = doc.createElement('div');
  item.className = 'setting-item';
  item.innerHTML = `<div class="setting-row" data-gc-info-for="gc-screen-awake-note">
    <label for="gc-screen-awake"><input id="gc-screen-awake" type="checkbox" checked>
      <span class="setting-caption"><span class="setting-name"></span><small class="setting-timing"></small></span>
    </label>
  </div>
  <p id="gc-screen-awake-note" class="setting-description" hidden></p>`;
  const input = item.querySelector('input');
  try { input.checked = view.localStorage.getItem(key) !== 'off'; }
  catch { /* Keep the default in private browsing. */ }
  const notify = () => doc.dispatchEvent(new Event('gc-screen-awake-change'));
  input.addEventListener('change', () => {
    notify();
    try { view.localStorage.setItem(key, input.checked ? 'on' : 'off'); }
    catch { onError(); }
  });
  if (toolbar) toolbar.after(item);
  else body.insertBefore(item, body.querySelector(':scope > [data-gc-settings-backup]'));
  notify();
  return (language, timing) => {
    const [label, help] = awakeCopy[language] ?? awakeCopy.en;
    item.querySelector('.setting-name').textContent = label;
    item.querySelector('.setting-timing').textContent = timing;
    item.querySelector('p').textContent = help;
  };
}

const toolbarCopy = {
  pl: ['Belka w pełnym ekranie', 'Zawsze widoczna', 'Schowana w poziomie', 'Zawsze schowana', 'Pokaż belkę gry', 'Dotknij ☰, aby wysunąć belkę nad grą. Zamknij ją przez ×, dotknięcie poza belką lub przesunięcie w górę.'],
  en: ['Full-screen toolbar', 'Always visible', 'Hidden in landscape', 'Always hidden', 'Show game toolbar', 'Tap ☰ to open the toolbar over the game. Tap × or outside the toolbar, or swipe up to close it.'],
  de: ['Leiste im Vollbild', 'Immer sichtbar', 'Im Querformat ausblenden', 'Immer ausblenden', 'Spielleiste anzeigen', 'Mit ☰ öffnest du die Leiste über dem Spiel. Zum Schließen auf × oder daneben tippen oder nach oben wischen.'],
  es: ['Barra en pantalla completa', 'Siempre visible', 'Oculta en horizontal', 'Siempre oculta', 'Mostrar barra de juego', 'Toca ☰ para abrir la barra sobre el juego. Para cerrarla, toca × o fuera de la barra, o desliza hacia arriba.'],
  fr: ['Barre en plein écran', 'Toujours visible', 'Masquée en paysage', 'Toujours masquée', 'Afficher la barre de jeu', 'Touchez ☰ pour afficher la barre au-dessus du jeu. Pour la fermer, touchez × ou en dehors de la barre, ou balayez vers le haut.'],
  it: ['Barra a schermo intero', 'Sempre visibile', 'Nascosta in orizzontale', 'Sempre nascosta', 'Mostra barra di gioco', 'Tocca ☰ per aprire la barra sopra il gioco. Per chiuderla, tocca × o fuori dalla barra oppure scorri verso l’alto.'],
  uk: ['Панель у повноекранному режимі', 'Завжди видима', 'Схована в альбомній орієнтації', 'Завжди схована', 'Показати панель гри', 'Натисніть ☰, щоб відкрити панель поверх гри. Щоб закрити, натисніть × чи поза панеллю або проведіть угору.'],
  ar: ['شريط الأدوات في ملء الشاشة', 'ظاهر دائمًا', 'مخفي في الوضع الأفقي', 'مخفي دائمًا', 'إظهار شريط اللعبة', 'اضغط على ☰ لإظهار الشريط فوق اللعبة. لإغلاقه اضغط على × أو خارج الشريط أو اسحب لأعلى.'],
  hi: ['फ़ुल स्क्रीन में टूलबार', 'हमेशा दिखाएँ', 'लैंडस्केप में छिपाएँ', 'हमेशा छिपाएँ', 'गेम का टूलबार दिखाएँ', 'गेम के ऊपर टूलबार खोलने के लिए ☰ दबाएँ। बंद करने के लिए × या बाहर टैप करें या ऊपर स्वाइप करें।'],
  'zh-Hans': ['全屏工具栏', '始终显示', '横屏时隐藏', '始终隐藏', '显示游戏工具栏', '点按 ☰ 在游戏上方打开工具栏。点按 × 或工具栏外部，或向上滑动即可关闭。']
};

function mountToolbarSetting(host, opener, onError) {
  if (!host) return;
  const toolbar = opener.closest('[data-gc-page-part="toolbar"]');
  const game = host.dataset.gcSettingsToolbar;
  if (!game || !toolbar) throw Error('Expected data-gc-settings-toolbar="game-id" and a game-page toolbar.');
  const drawer = GamesChestToolbar.mountDrawer(toolbar);
  const values = ['show', 'auto', 'hide'];
  const key = 'games-chest-toolbar:' + game;
  const doc = host.ownerDocument;
  let value = values.includes(host.dataset.gcToolbarDefault) ? host.dataset.gcToolbarDefault : 'show';
  try {
    const saved = doc.defaultView.localStorage.getItem(key);
    if (values.includes(saved)) value = saved;
  } catch { /* The in-memory choice still works. */ }
  let language;
  const radio = mountSettingsRadio(host, {
    id: 'gc-toolbar-mode', values,
    onChange(next) {
      value = next;
      render(language);
      try { doc.defaultView.localStorage.setItem(key, value); }
      catch { onError(); }
    }
  });
  const row = doc.createElement('div');
  row.className = 'setting-row';
  const note = doc.createElement('p');
  note.className = 'setting-description';
  note.id = 'gc-toolbar-mode-note';
  note.hidden = true;
  host.querySelector('.setting-caption > span').classList.add('setting-name');
  row.dataset.gcInfoFor = note.id;
  row.append(host.querySelector('.setting-caption'));
  host.prepend(row);
  host.append(note);
  function render(lang) {
    language = lang;
    const [label, show, auto, hide, menu, help] = toolbarCopy[lang] ?? toolbarCopy.en;
    const [, closeLabel, , timing] = copy[lang] ?? copy.en;
    radio.render({ label, labels:[show, auto, hide], timing, value });
    note.textContent = help;
    drawer.render({ value, label:menu, closeLabel });
  }
  render(doc.documentElement.lang);
  return render;
}

export function mountSettingsDialog(dialog, {
  opener, onOpen, restoreFocus = () => {
    if (opener.closest('[data-gc-page-part="toolbar"]') && globalThis.GamesChestToolbar) GamesChestToolbar.focus(opener);
    else opener.focus({ preventScroll: true });
  },
  bindInfo = true, undoRedo, backupScope, sharedWindow = false
}) {
  const body = dialog.querySelector('.settings-body');
  const undo = body.querySelector('[data-gc-settings-undo]');
  const backupSection = body.querySelector('[data-gc-settings-backup]');
  const retry = body.querySelector('[data-gc-settings-retry]');
  const existingError = body.querySelector('.settings-save-error');
  const saveError = existingError ?? dialog.ownerDocument.createElement(retry ? 'div' : 'p');
  let saveErrorMessage = existingError?.querySelector('[data-gc-settings-error-text]');
  if (!existingError) {
    saveErrorMessage = retry ? dialog.ownerDocument.createElement('p') : saveError;
    saveError.className = 'settings-save-error';
    saveErrorMessage.setAttribute('role', 'alert');
    saveError.hidden = true;
    if (retry) saveError.append(saveErrorMessage, retry);
    body.prepend(saveError);
  }

  if (undo && !undo.querySelector('input[type="checkbox"]')) {
    undo.classList.add('setting-item');
    undo.innerHTML = `<div class="setting-row">
      <label for="undo-redo"><input id="undo-redo" type="checkbox">
        <span class="setting-caption"><span data-gc-settings-undo-label></span><small class="setting-timing"></small></span>
      </label>
      <button type="button" class="setting-info gc-dialog-button" aria-controls="undo-redo-note" aria-expanded="false">ⓘ</button>
    </div>
    <p id="undo-redo-note" class="setting-description" hidden></p>`;
  }
  const undoInput = undo?.querySelector('input[type="checkbox"]');
  if (undoInput && undoRedo?.write) undoInput.addEventListener('change', event => undoRedo.write(event.target.checked));

  let backup;
  if (backupSection) {
    backupSection.classList.add('settings-section');
    if (!backupSection.querySelector('input[type="file"]')) {
      backupSection.setAttribute('aria-labelledby', 'backup-title');
      backupSection.innerHTML = `<h3 id="backup-title" data-gc-settings-backup-title></h3>
    <p class="settings-file-scope"></p>
    <div class="settings-backup-actions">
      <button id="export-preferences" type="button" class="gc-dialog-button" data-gc-settings-export></button>
      <button id="import-preferences" type="button" class="gc-dialog-button" data-gc-settings-import></button>
    </div>
    <input id="preferences-file" type="file" accept=".json,application/json" hidden>
    <p id="preferences-status" role="status"></p>`;
    }
    backup = {
      exportButton: backupSection.querySelector('[data-gc-settings-export]'),
      importButton: backupSection.querySelector('[data-gc-settings-import]'),
      file: backupSection.querySelector('input[type="file"]'),
      status: backupSection.querySelector('[role="status"]')
    };
  }

  const renderAwake = mountScreenAwakeSetting(body, () => { saveError.hidden = false; });
  const renderToolbar = mountToolbarSetting(body.querySelector('[data-gc-settings-toolbar]'), opener, () => {
    saveError.hidden = false;
  });
  const renderSide = mountLandscapeControls(body.querySelector('[data-gc-settings-side]'), () => {
    saveError.hidden = false;
  });
  const choices = Array.from(body.querySelectorAll('select[data-gc-radio-options]'), mountChoiceField);
  const fit = fitSettingsSelects(dialog, body);
  function refreshSelects() {
    fit();
    for (const sync of choices) sync();
  }
  if (choices.length) dialog.addEventListener('change', () => queueMicrotask(refreshSelects));
  const header = dialog.querySelector('.settings-header');
  const heading = sharedWindow ? header.querySelector(':scope > h2') : dialog.querySelector('.settings-heading h2');
  let closeButton;
  if (sharedWindow) {
    closeButton = GamesChestDialogWindow.bind(dialog, { header, accentHeader: true, restoreFocus });
    closeButton.autofocus = true;
    body.classList.add('gc-dialog-window__body');
    const summary = header.querySelector(':scope > .settings-summary') ?? body.querySelector(':scope > .settings-summary');
    if (summary) body.prepend(summary);
    if (bindInfo) bindSettingsInfo(dialog);
  } else {
    closeButton = dialog.querySelector('.settings-close');
    bindSettingsDialog(dialog, opener, { restoreFocus, bindInfo });
  }
  opener.addEventListener('click', () => {
    if (dialog.open) return;
    if (!existingError) saveError.hidden = true;
    onOpen?.();
    dialog.showModal();
    refreshSelects();
  });

  return {
    backup,
    render(language) {
      const [title, close, undoLabel, timing, info, backupTitle, exportLabel, importLabel, error] = copy[language] ?? copy.en;
      renderSide?.(language, timing);
      renderToolbar?.(language);
      renderAwake?.(language, timing);
      if (heading.textContent !== title) heading.textContent = title;
      closeButton.setAttribute('aria-label', close);
      opener.setAttribute('aria-label', title);
      if (saveErrorMessage && saveErrorMessage.textContent !== error) saveErrorMessage.textContent = error;
      if (undoInput) {
        if (undoRedo?.read) undoInput.checked = undoRedo.read();
        const label = undo.querySelector('[data-gc-settings-undo-label]');
        if (label && label.textContent !== undoLabel) label.textContent = undoLabel;
        if (undoRedo?.description) {
          const button = undo.querySelector('.setting-info');
          const note = dialog.ownerDocument.getElementById(button.getAttribute('aria-controls'));
          undo.querySelector('.setting-timing').textContent = timing;
          button.setAttribute('aria-label', info + ' · ' + undoLabel);
          note.textContent = undoRedo.description(language);
        }
      }
      if (backup) {
        backupSection.querySelector('[data-gc-settings-backup-title]').textContent = backupTitle;
        if (backupScope) backupSection.querySelector('.settings-file-scope').textContent = backupScope(language);
        backup.exportButton.textContent = exportLabel;
        backup.importButton.textContent = importLabel;
      }
      refreshSelects();
      return title;
    },
    showSaveResult(saved, { scroll = true } = {}) {
      saveError.hidden = saved;
      if (!saved && scroll) saveError.scrollIntoView({ block: 'nearest' });
    }
  };
}

/** Only games that edit players on the board need a lock. */
export function mountSeatSettings(dialog, { table, editor, avatarEditingText, onVisible, onLocked }) {
  const host = dialog.querySelector('[data-gc-settings-seats]');
  const fields = [['show-avatars', 'visible', 'visibleDetail', onVisible]];
  if (onLocked) fields.push(['lock-avatar-editing', 'label', 'detail', onLocked]);
  host.innerHTML = fields.map(([id]) => `<div class="setting-item">
    <div class="setting-row">
      <label for="${id}"><input type="checkbox" id="${id}"><span class="setting-caption">
        <span id="${id}-label"></span><small class="setting-timing"></small>
      </span></label>
      <button type="button" class="setting-info gc-dialog-button" aria-controls="${id}-note" aria-expanded="false">ⓘ</button>
    </div>
    <p id="${id}-note" class="setting-description" hidden></p>
  </div>`).join('') + '<div id="seat-editors"></div>';
  const items = fields.map(([id, label, detail, commit]) => {
    const input = host.querySelector('#' + id);
    input.addEventListener('change', () => commit(input.checked));
    const item = input.closest('.setting-item');
    return (language, checked) => {
      const [, , , timing, info] = copy[language] ?? copy.en;
      input.checked = checked;
      const title = avatarEditingText(label, language);
      item.querySelector('#' + id + '-label').textContent = title;
      item.querySelector('.setting-timing').textContent = timing;
      item.querySelector('.setting-info').setAttribute('aria-label', info + ' · ' + title);
      item.querySelector('.setting-description').textContent = avatarEditingText(detail, language);
    };
  });
  const editors = host.querySelector('#seat-editors');
  return {
    render({ language, showAvatars = true, avatarEditingLocked = false }, players) {
      table.dataset.gcSeatStyle = showAvatars ? 'mini' : 'names';
      items[0](language, showAvatars);
      items[1]?.(language, avatarEditingLocked);
      editor.renderSettings(editors, players);
    }
  };
}
