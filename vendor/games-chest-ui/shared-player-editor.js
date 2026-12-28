import { createAvatarFace, playerPortraits as portraits, realisticPortraits } from './player-avatar.js';

const avatarLanguages = ['en','de','es','fr','it','uk','ar','hi','zh'];
const avatarCopy = {
  'Imię gracza': ['Player name','Spielername','Nombre del jugador','Nom du joueur','Nome del giocatore','Ім’я гравця','اسم اللاعب','खिलाड़ी का नाम','玩家姓名'],
  'Edytuj gracza': ['Edit player','Spieler bearbeiten','Editar jugador','Modifier le joueur','Modifica giocatore','Редагувати гравця','تعديل اللاعب','खिलाड़ी संपादित करें','编辑玩家'],
  'Powiększenie': ['Zoom','Zoom','Zoom','Zoom','Zoom','Масштаб','التكبير','ज़ूम','缩放'],
  'Poziomo': ['Horizontal','Horizontal','Horizontal','Horizontal','Orizzontale','Горизонтально','أفقيًا','क्षैतिज','水平'],
  'Pionowo': ['Vertical','Vertikal','Vertical','Vertical','Verticale','Вертикально','عموديًا','लंबवत','垂直'],
  'Zmień awatar': ['Change avatar','Avatar ändern','Cambiar avatar','Changer d’avatar','Cambia avatar','Змінити аватар','غيّر صورتك الرمزية','अवतार बदलें','更改头像'],
  'Więcej opcji': ['More options','Weitere Optionen','Más opciones','Plus d’options','Altre opzioni','Більше параметрів','المزيد من الخيارات','और विकल्प','更多选项'],
  'Wybierz zdjęcie': ['Choose a photo','Foto auswählen','Elegir foto','Choisir une photo','Scegli una foto','Вибрати фото','اختر صورة','फ़ोटो चुनें','选择照片'],
  'Przywróć inicjał': ['Restore initial','Initiale wiederherstellen','Restaurar inicial','Rétablir l’initiale','Ripristina iniziale','Відновити ініціал','استعادة الحرف الأول','आद्याक्षर वापस लाएँ','恢复首字母'],
  'Nie udało się wczytać tego pliku. Spróbuj użyć JPG lub PNG.': ['Could not load this file. Try a JPG or PNG.','Diese Datei konnte nicht geladen werden. Versuche es mit JPG oder PNG.','No se pudo cargar el archivo. Prueba con JPG o PNG.','Impossible de charger ce fichier. Essaie un JPG ou un PNG.','Impossibile caricare il file. Prova con JPG o PNG.','Не вдалося завантажити файл. Спробуйте JPG або PNG.','تعذّر تحميل الملف. جرّب JPG أو PNG.','फ़ाइल लोड नहीं हो सकी। JPG या PNG आज़माएँ।','无法加载文件。请尝试 JPG 或 PNG。'],
  'Portrety': ['Portraits','Porträts','Retratos','Portraits','Ritratti','Портрети','صور شخصية','चित्र','肖像'],
  'Ilustracje': ['Illustrations','Illustrationen','Ilustraciones','Illustrations','Illustrazioni','Ілюстрації','رسوم','चित्रण','插画'],
  'Portret': ['Portrait','Porträt','Retrato','Portrait','Ritratto','Портрет','صورة شخصية','चित्र','肖像'],
  'Smok': ['Dragon','Drache','Dragón','Dragon','Drago','Дракон','تنين','ड्रैगन','龙'],
  'Ninja': ['Ninja','Ninja','Ninja','Ninja','Ninja','Ніндзя','نينجا','निंजा','忍者'],
  'Detektyw': ['Detective','Detektiv','Detective','Détective','Detective','Детектив','محقق','जासूस','侦探'],
  'Astronauta': ['Astronaut','Astronaut','Astronauta','Astronaute','Astronauta','Астронавт','رائد فضاء','अंतरिक्ष यात्री','宇航员'],
  'Artysta': ['Artist','Künstler','Artista','Artiste','Artista','Художник','فنان','कलाकार','艺术家'],
  'Robot': ['Robot','Roboter','Robot','Robot','Robot','Робот','روبوت','रोबोट','机器人'],
  'Gotowe awatary': ['Preset avatars','Avatar-Auswahl','Avatares disponibles','Avatars proposés','Avatar disponibili','Готові аватари','صور رمزية جاهزة','उपलब्ध अवतार','预设头像'],
};

const editingCopy = {
  visible: ['Pokazuj awatary przy stole', 'Show avatars at the table', 'Avatare am Tisch anzeigen', 'Mostrar avatares en la mesa', 'Afficher les avatars à la table', 'Mostra gli avatar al tavolo', 'Показувати аватари за столом', 'عرض الصور الرمزية على الطاولة', 'मेज़ पर अवतार दिखाएँ', '在牌桌上显示头像'],
  visibleDetail: ['Po ukryciu awatarów nadal widać imiona i wyniki. Zdjęcia pozostają zapisane.', 'Names and scores stay visible. Photos are kept.', 'Namen und Punkte bleiben sichtbar. Fotos bleiben gespeichert.', 'Los nombres y puntos siguen visibles. Se conservan las fotos.', 'Les noms et les scores restent visibles. Les photos sont conservées.', 'Nomi e punteggi restano visibili. Le foto vengono conservate.', 'Імена й бали залишаються видимими. Фото зберігаються.', 'تظل الأسماء والنتائج ظاهرة وتبقى الصور محفوظة.', 'नाम और अंक दिखाई देते रहेंगे। तस्वीरें सहेजी रहेंगी।', '隐藏头像后仍显示姓名和得分，照片会保留。'],
  label: ['Zablokuj edycję awatarów i imion', 'Lock avatar and name editing', 'Bearbeitung von Avataren und Namen sperren', 'Bloquear la edición de avatares y nombres', 'Verrouiller la modification des avatars et des noms', 'Blocca la modifica di avatar e nomi', 'Заблокувати зміну аватарів та імен', 'قفل تعديل الصور الرمزية والأسماء', 'अवतार और नाम बदलने पर रोक लगाएँ', '锁定头像和姓名编辑'],
  detail: ['Ukrywa ołówki przy wszystkich graczach. Edycję przywrócisz w Ustawieniach.', 'Hides the pencils for all players. You can re-enable editing in Settings.', 'Blendet die Stifte bei allen Spielern aus. In den Einstellungen kannst du die Bearbeitung wieder zulassen.', 'Oculta los lápices de todos los jugadores. Puedes volver a activar la edición en Ajustes.', 'Masque les crayons pour tous les joueurs. Vous pouvez réactiver la modification dans les paramètres.', 'Nasconde le matite di tutti i giocatori. Puoi riattivare la modifica nelle impostazioni.', 'Приховує олівці біля всіх гравців. Знову дозволити редагування можна в налаштуваннях.', 'يخفي أيقونات القلم عند جميع اللاعبين. يمكنك إعادة تفعيل التعديل في الإعدادات.', 'सभी खिलाड़ियों के पेंसिल चिह्न छिप जाते हैं। सेटिंग में बदलाव फिर से चालू कर सकते हैं।', '隐藏所有玩家旁的铅笔图标。可在设置中重新启用编辑。']
};

export function avatarEditingText(key, language) {
  return editingCopy[key]?.[avatarLanguages.indexOf(language.split('-')[0]) + 1];
}

const editorMarkup = `<dialog id="avatar-dialog">
  <form id="avatar-form">
    <div class="avatar-gallery">
      <div id="avatar-collections" role="group" hidden>
        <button type="button" class="gc-dialog-button" data-avatar-copy="Portrety"></button>
        <button type="button" class="gc-dialog-button" data-avatar-copy="Ilustracje"></button>
      </div>
      <div id="avatar-presets" role="group"></div>
    </div>
    <label class="avatar-upload gc-dialog-button" for="avatar-file">
      <span data-avatar-copy="Wybierz zdjęcie"></span>
      <input type="file" id="avatar-file" accept="image/*,.heic,.heif">
    </label>
    <div class="avatar-profile">
      <div class="avatar-preview-wrap">
        <div id="avatar-preview" aria-hidden="true"></div>
        <button type="button" id="avatar-reset">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>
          </svg>
        </button>
      </div>
      <div class="avatar-name">
        <label for="player-name-input" data-avatar-copy="Imię gracza"></label>
        <input id="player-name-input" type="text" dir="auto" autocomplete="off">
      </div>
      <div id="avatar-crop-controls" hidden>
        <label><span data-avatar-copy="Powiększenie"></span><input id="avatar-zoom" type="range" min="100" max="250" value="100"></label>
        <label><span data-avatar-copy="Poziomo"></span><input id="avatar-x" type="range" min="0" max="100" value="50"></label>
        <label><span data-avatar-copy="Pionowo"></span><input id="avatar-y" type="range" min="0" max="100" value="50"></label>
      </div>
    </div>
    <p id="avatar-error" role="status"></p>
  </form>
  <div data-gc-dialog-footer>
    <button class="gc-dialog-button" type="button" id="avatar-cancel" data-avatar-copy="Anuluj"></button>
    <button class="gc-dialog-button primary" type="submit" form="avatar-form" data-avatar-copy="Zapisz"></button>
  </div>
</dialog>`;

export function createAvatarEditor({
  storageKey: key, playerName, language = () => 'pl', translate = value => value,
  getName, defaultName, maxNameLength = 16, saveName, onSave, onOpen, onClose,
  buttonPrefix = 'player-avatar-', editing, defaultPortraits = false, defaultPhotos = defaultPortraits ? realisticPortraits : []
}) {
  document.body.insertAdjacentHTML('beforeend', editorMarkup);
  const $ = id => document.getElementById(id);
  const t = key => avatarCopy[key]?.[avatarLanguages.indexOf(language().split('-')[0])] ?? translate(key, language());
  let entries = [];
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    entries = Array.isArray(stored) ? stored : typeof stored === 'string' ? [stored] : [];
  } catch {}
  let photos = Array.from({ length: Math.max(entries.length, defaultPhotos.length) }, (_, index) => {
    const value = entries[index] ?? defaultPhotos[index];
    return typeof value === 'string' && (value.startsWith('data:image/') || Object.hasOwn(portraits, value) || realisticPortraits.includes(value)) ? value : '';
  });
  let avatarPlayer = 0;
  let returnFocus;
  let cropImage;
  let cropDrag;
  let photoRequest = 0;
  let draftPhoto = '';
  const dialog = $('avatar-dialog');
  const form = $('avatar-form');
  const submit = dialog.querySelector('[type=submit]');
  const isLocked = () => editing?.isLocked() === true;
  const windowView = globalThis.GamesChestDialogWindow.mount(dialog, {
    accentHeader: true,
    headingId: 'avatar-title',
    restoreFocus() {
      photoRequest++;
      cropImage = cropDrag = null;
      const target = isLocked() ? editing.focusWhenLocked : returnFocus;
      requestAnimationFrame(() => {
        if (dialog.open) return;
        onClose?.();
        if (target) document.querySelector(target)?.focus({ preventScroll: true });
      });
    }
  });
  windowView.close.id = 'avatar-close';
  windowView.close.autofocus = false;
  if (editing) {
    form.querySelector('.avatar-profile').insertAdjacentHTML('beforeend', `
      <label class="avatar-editing-lock">
        <input id="avatar-editing-lock" type="checkbox" aria-describedby="avatar-editing-detail">
        <span><span id="avatar-editing-label"></span><small id="avatar-editing-detail"></small></span>
      </label>`);
  }
  const lock = $('avatar-editing-lock');

  // Native scrollbars can disappear on phones. Keep the cue outside the scrolling region.
  const { body } = windowView;
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'avatar-more gc-dialog-button';
  more.textContent = '↓';
  more.hidden = true;
  dialog.querySelector('[data-gc-dialog-footer]').prepend(more);
  const updateMore = () => {
    const atEnd = body.scrollHeight - body.clientHeight - body.scrollTop <= 1;
    if (atEnd && more === document.activeElement) body.focus({ preventScroll: true });
    more.hidden = atEnd;
  };
  more.onclick = () => body.scrollBy(0, Math.max(44, body.clientHeight - 44));
  body.addEventListener('scroll', updateMore);
  const observer = new ResizeObserver(updateMore);
  dialog.addEventListener('close', () => observer.disconnect());

  function face(player, photo) {
    return createAvatarFace({ portraitOrPhoto: photo, name: playerName(player), language: language() });
  }

  function renderAvatarPreview() {
    $('avatar-crop-controls').hidden = !cropImage;
    $('avatar-preview').classList.toggle('cropping', Boolean(cropImage));
    $('avatar-reset').disabled = !draftPhoto && !cropImage;
    for (const choice of $('avatar-presets').children) {
      choice.setAttribute('aria-pressed', String(choice.dataset.preset === draftPhoto));
      const id = choice.dataset.preset;
      choice.setAttribute('aria-label', portraits[id] ? t(portraits[id]) : t('Portret') + ' ' + (realisticPortraits.indexOf(id) + 1));
    }
    if (!cropImage) {
      $('avatar-preview').replaceChildren(face(avatarPlayer, draftPhoto));
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    $('avatar-preview').replaceChildren(canvas);
    drawAvatarCrop();
  }

  function resetDraft(photo) {
    photoRequest++;
    cropImage = cropDrag = null;
    draftPhoto = photo;
    submit.disabled = false;
    $('avatar-file').value = '';
    $('avatar-error').textContent = '';
    renderAvatarPreview();
  }

  function avatarCropGeometry() {
    const { naturalWidth: width, naturalHeight: height } = cropImage;
    const size = Math.min(width, height) * 100 / $('avatar-zoom').valueAsNumber;
    return { size, horizontal: width - size, vertical: height - size };
  }

  function drawAvatarCrop() {
    const canvas = $('avatar-preview').firstElementChild;
    const { size, horizontal, vertical } = avatarCropGeometry();
    canvas.getContext('2d').drawImage(cropImage,
      horizontal * $('avatar-x').valueAsNumber / 100, vertical * $('avatar-y').valueAsNumber / 100,
      size, size, 0, 0, canvas.width, canvas.height);
  }

  for (const id of ['avatar-zoom', 'avatar-x', 'avatar-y']) $(id).oninput = drawAvatarCrop;
  const cropPreview = $('avatar-preview');
  cropPreview.onpointerdown = event => {
    if (!cropImage || !event.isPrimary || event.button !== 0) return;
    cropDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    cropPreview.setPointerCapture(event.pointerId);
  };
  cropPreview.onpointermove = event => {
    if (cropDrag?.id !== event.pointerId) return;
    const { size, horizontal, vertical } = avatarCropGeometry();
    const scale = size / cropPreview.clientWidth;
    if (horizontal) $('avatar-x').valueAsNumber -= (event.clientX - cropDrag.x) * scale * 100 / horizontal;
    if (vertical) $('avatar-y').valueAsNumber -= (event.clientY - cropDrag.y) * scale * 100 / vertical;
    cropDrag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    drawAvatarCrop();
  };
  cropPreview.onlostpointercapture = () => { cropDrag = null; };

  $('avatar-file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    const request = ++photoRequest;
    submit.disabled = true;
    const extension = file.name.split('.').at(-1).toLowerCase();
    const fileTypes = { jpg: 'jpeg', jpeg: 'jpeg', jfif: 'jpeg', png: 'png', webp: 'webp',
      gif: 'gif', avif: 'avif', heic: 'heic', heif: 'heif', bmp: 'bmp' };
    const type = Object.hasOwn(fileTypes, extension) ? fileTypes[extension] : '';
    const source = type && !file.type.startsWith('image/') ? file.slice(0, file.size, 'image/' + type) : file;
    const url = URL.createObjectURL(source);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      if (request !== photoRequest) return;
      cropImage = image;
      draftPhoto = '';
      $('avatar-zoom').value = 100;
      $('avatar-x').value = $('avatar-y').value = 50;
      $('avatar-error').textContent = '';
      renderAvatarPreview();
    } catch {
      if (request === photoRequest) {
        $('avatar-file').value = '';
        $('avatar-error').textContent = t('Nie udało się wczytać tego pliku. Spróbuj użyć JPG lub PNG.');
      }
    } finally {
      URL.revokeObjectURL(url);
      if (request === photoRequest) submit.disabled = false;
    }
  };

  const collections = $('avatar-collections');
  const presets = $('avatar-presets');
  collections.hidden = !defaultPortraits && !photos.some(id => realisticPortraits.includes(id));
  function showCollection(realistic) {
    collections.firstElementChild.setAttribute('aria-pressed', String(realistic));
    collections.lastElementChild.setAttribute('aria-pressed', String(!realistic));
    for (const choice of presets.children) {
      choice.hidden = realisticPortraits.includes(choice.dataset.preset) !== realistic;
    }
  }
  collections.firstElementChild.onclick = () => showCollection(true);
  collections.lastElementChild.onclick = () => showCollection(false);
  const ids = collections.hidden ? Object.keys(portraits) : [...realisticPortraits, ...Object.keys(portraits)];
  presets.replaceChildren(...ids.map(preset => {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.dataset.preset = preset;
    choice.append(face(0, preset));
    choice.onclick = () => resetDraft(preset);
    return choice;
  }));
  $('avatar-cancel').onclick = () => dialog.close();
  $('avatar-reset').onclick = () => resetDraft('');
  form.onsubmit = event => {
    event.preventDefault();
    try {
      const photo = cropImage ? cropPreview.firstElementChild.toDataURL('image/webp', .82) : draftPhoto;
      const next = Array.from({ length: Math.max(photos.length, avatarPlayer + 1) }, (_, index) => index === avatarPlayer ? photo : (photos[index] ?? ''));
      const changed = photo !== (photos[avatarPlayer] ?? '');
      if (changed) localStorage.setItem(key, JSON.stringify(next));
      const name = $('player-name-input').value;
      const nameChanged = name !== getName(avatarPlayer);
      const saved = editing
        ? (!nameChanged && lock.checked === isLocked()) || editing.save(avatarPlayer, { name, locked: lock.checked })
        : !nameChanged || saveName(avatarPlayer, name);
      if (!saved) {
        if (changed) localStorage.setItem(key, JSON.stringify(photos));
        throw new Error('Could not save player name');
      }
      photos = next;
      dialog.close();
      onSave();
    } catch { $('avatar-error').textContent = t('Nie udało się zapisać ustawień.'); }
  };
  const label = player => t('Edytuj gracza') + ' · ' + playerName(player);

  function open(player, focusSelector) {
    if (isLocked()) return;
    avatarPlayer = player;
    returnFocus = focusSelector;
    windowView.render({ heading: label(player), closeLabel: t('Zamknij') });
    const name = $('player-name-input');
    name.maxLength = maxNameLength;
    name.value = getName(player);
    name.placeholder = defaultName(player);
    for (const node of dialog.querySelectorAll('[data-avatar-copy]')) node.textContent = t(node.dataset.avatarCopy);
    $('avatar-presets').setAttribute('aria-label', t('Gotowe awatary'));
    $('avatar-reset').setAttribute('aria-label', t('Przywróć inicjał'));
    $('avatar-reset').title = t('Przywróć inicjał');
    if (lock) {
      lock.checked = false;
      $('avatar-editing-label').textContent = avatarEditingText('label', language());
      $('avatar-editing-detail').textContent = avatarEditingText('detail', language());
    }
    resetDraft(photos[player] ?? '');
    collections.setAttribute('aria-label', t('Gotowe awatary'));
    showCollection(!collections.hidden && !Object.hasOwn(portraits, draftPhoto));
    presets.querySelector('[autofocus]')?.removeAttribute('autofocus');
    const initialChoice = presets.querySelector('[aria-pressed="true"]') ?? presets.querySelector("button:not([hidden])");
    initialChoice.setAttribute('autofocus', '');
    onOpen?.();
    more.setAttribute('aria-label', t('Więcej opcji'));
    windowView.open();
    observer.observe(body);
    observer.observe(form);
    updateMore();
  }

  // Computer turns can redraw the table while Settings is open. Keep the
  // same buttons (and keyboard focus) when the player list hasn't changed.
  const renderedPlayers = new WeakMap();
  const editor = {
    open, label,
    renderSettings(host, players) {
      host.hidden = isLocked();
      host.classList.add('gc-player-editors');
      const rows = host.hidden ? [] : players.map(player => ({
        player, name: playerName(player), title: label(player), photo: photos[player], lang: language()
      }));
      const previous = renderedPlayers.get(host);
      if (previous?.length === rows.length && rows.every((row, i) => {
        const old = previous[i];
        return row.player === old.player && row.name === old.name && row.title === old.title &&
          row.photo === old.photo && row.lang === old.lang;
      })) return;
      host.replaceChildren(...rows.map(({ player, name: displayName, title }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = buttonPrefix + 'settings-' + player;
        button.className = 'gc-dialog-button';
        button.setAttribute('aria-label', title);
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', dialog.id);
        const name = document.createElement('bdi');
        name.textContent = displayName;
        const edit = document.createElement('span');
        edit.setAttribute('aria-hidden', 'true');
        edit.textContent = '✎';
        button.append(editor.thumbnail(player), name, edit);
        button.onclick = () => open(player, '#' + button.id);
        return button;
      }));
      renderedPlayers.set(host, rows);
    },
    avatar(player) {
      if (!isLocked()) return editor.button(player);
      const avatar = editor.thumbnail(player);
      avatar.classList.add('player-avatar-static');
      return avatar;
    },
    thumbnail(player) {
      const thumbnail = document.createElement('span');
      thumbnail.className = 'player-avatar-thumbnail';
      thumbnail.setAttribute('aria-hidden', 'true');
      thumbnail.append(face(player, photos[player]));
      return thumbnail;
    },
    button(player) {
      const control = document.createElement('button');
      control.type = 'button';
      control.id = buttonPrefix + player;
      control.className = 'player-avatar-button';
      control.setAttribute('aria-label', label(player));
      control.setAttribute('aria-haspopup', 'dialog');
      control.setAttribute('aria-controls', 'avatar-dialog');
      const pencil = document.createElement('span');
      pencil.className = 'player-avatar-pencil';
      pencil.textContent = '✎';
      pencil.setAttribute('aria-hidden', 'true');
      control.append(face(player, photos[player]), pencil);
      control.onclick = event => {
        event.stopPropagation();
        open(player, '#' + control.id);
      };
      return control;
    }
  };
  return editor;
}
