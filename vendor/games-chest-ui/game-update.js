// The registration owns the download and the handover. Automatic checks never
// replace the controller of a running game. Manual restart is opt-in.
(() => {
  const workers = navigator.serviceWorker;
  if (!workers || window !== window.top) return;

  let request;
  function check() {
    if (navigator.onLine === false) return;
    return request ??= download().finally(() => { request = null; });
  }
  async function download() {
    try {
      // Registration may happen after this script. Only wait in the background.
      const registration = await workers.ready;
      if (navigator.onLine === false || registration.installing || registration.waiting) return;
      await registration.update();
      // A successful installation waits until the last controlled client closes.
      // The next navigation then starts with one consistent, fully cached release.
    } catch {
      // Leave the active cache intact. Reconnect, resume or the timer retries.
    }
  }

  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  setInterval(check, 5 * 60 * 1000);
  check();

  // Keep the footer unchanged for normal play. Only an explicit diagnostic
  // request reads version.json, and only the restart action can switch workers.
  const selector = '#footer-version, #app-version';
  let taps = 0, lastTap = 0, trigger;
  function activate(event) {
    const target = event.target.closest(selector);
    if (!target) { taps = 0; return; }
    if (event.repeat || (event.type === 'keydown' && !['Enter', ' '].includes(event.key))) return;
    if (event.type === 'keydown') event.preventDefault();
    const now = performance.now();
    taps = target === trigger && now - lastTap < 1200 ? taps + 1 : 1;
    trigger = target;
    lastTap = now;
    if (taps === 5) {
      taps = 0;
      if (!document.querySelector('#gc-update-dialog') && window.GamesChestDialogWindow) openStatus(target);
    }
  }
  document.addEventListener('click', activate);
  document.addEventListener('keydown', activate);
  function enableKeyboard() {
    const footer = document.querySelector(selector);
    if (footer) footer.tabIndex = 0;
  }
  window.addEventListener('load', enableKeyboard, { once: true });
  if (document.readyState === 'complete') enableKeyboard();

  // Title, close, installed, latest, check, restart, checking, current,
  // downloading, ready, offline, retryable failure, other window, restarting.
  const labels = {
    en: ['Game update','Close','Installed','Latest available','Check again','Update and restart','Checking for updates…','You have the latest version.','Downloading the update…','Ready to install','Offline. Reconnect to check for updates.','Update unavailable. Please try again.','Close other tabs or windows of this game, then try again.','Restarting…'],
    pl: ['Aktualizacja gry','Zamknij','Zainstalowana','Najnowsza dostępna','Sprawdź ponownie','Aktualizuj i uruchom ponownie','Sprawdzanie aktualizacji…','Masz najnowszą wersję.','Pobieranie aktualizacji…','Gotowa do instalacji','Brak połączenia. Połącz się z siecią, by sprawdzić aktualizacje.','Aktualizacja niedostępna. Spróbuj ponownie.','Zamknij pozostałe karty lub okna tej gry i spróbuj ponownie.','Ponowne uruchamianie…'],
    de: ['Spielupdate','Schließen','Installiert','Neueste Version','Erneut prüfen','Aktualisieren und neu starten','Suche nach Updates…','Die Version ist aktuell.','Update wird geladen…','Bereit zur Installation','Offline. Verbinde dich mit dem Internet.','Update nicht verfügbar. Versuche es erneut.','Schließe alle anderen Tabs oder Fenster dieses Spiels und versuche es erneut.','Neustart…'],
    es: ['Actualizar juego','Cerrar','Instalada','Última disponible','Volver a comprobar','Actualizar y reiniciar','Buscando actualizaciones…','Ya tienes la última versión.','Descargando actualización…','Lista para instalar','Sin conexión. Conéctate para comprobar si hay actualizaciones.','Actualización no disponible. Inténtalo de nuevo.','Cierra las otras pestañas o ventanas de este juego e inténtalo de nuevo.','Reiniciando…'],
    fr: ['Mise à jour du jeu','Fermer','Version installée','Dernière version','Vérifier à nouveau','Mettre à jour et redémarrer','Recherche de mises à jour…','Le jeu est à jour.','Téléchargement en cours…','Prête à installer','Hors ligne. Reconnectez-vous pour vérifier les mises à jour.','Mise à jour indisponible. Réessayez.','Fermez les autres onglets ou fenêtres de ce jeu et réessayez.','Redémarrage…'],
    it: ['Aggiornamento gioco','Chiudi','Installata','Ultima disponibile','Controlla di nuovo','Aggiorna e riavvia','Ricerca aggiornamenti…','Hai la versione più recente.','Download in corso…','Pronta da installare','Sei offline. Riconnettiti per controllare gli aggiornamenti.','Aggiornamento non disponibile. Riprova.','Chiudi le altre schede o finestre del gioco e riprova.','Riavvio…'],
    uk: ['Оновлення гри','Закрити','Встановлена','Остання доступна','Перевірити ще раз','Оновити й перезапустити','Перевірка оновлень…','У вас остання версія.','Завантаження оновлення…','Готова до встановлення','Немає мережі. Підключіться для перевірки оновлень.','Оновлення недоступне. Спробуйте ще раз.','Закрийте інші вкладки чи вікна цієї гри та спробуйте ще раз.','Перезапуск…'],
    ar: ['تحديث اللعبة','إغلاق','الإصدار المثبّت','أحدث إصدار','تحقّق مجددًا','تحديث وإعادة التشغيل','جارٍ البحث عن تحديثات…','لديك أحدث إصدار.','جارٍ تنزيل التحديث…','جاهز للتثبيت','لا يوجد اتصال. اتصل بالإنترنت للتحقق من التحديثات.','التحديث غير متاح. حاول مجددًا.','أغلق علامات التبويب أو النوافذ الأخرى لهذه اللعبة ثم حاول مجددًا.','جارٍ إعادة التشغيل…'],
    hi: ['गेम अपडेट','बंद करें','इंस्टॉल किया गया','नवीनतम संस्करण','फिर जाँचें','अपडेट कर फिर शुरू करें','अपडेट खोज रहे हैं…','आपके पास नवीनतम संस्करण है।','अपडेट डाउनलोड हो रहा है…','इंस्टॉल करने के लिए तैयार','ऑफ़लाइन। अपडेट जाँचने के लिए इंटरनेट से जुड़ें।','अपडेट उपलब्ध नहीं है। फिर कोशिश करें।','इस गेम के अन्य टैब या विंडो बंद करके फिर कोशिश करें।','फिर शुरू हो रहा है…'],
    'zh-Hans': ['游戏更新','关闭','已安装版本','最新版本','重新检查','更新并重启','正在检查更新…','已是最新版本。','正在下载更新…','可以安装','当前离线。请联网以检查更新。','无法更新，请重试。','请关闭此游戏的其他标签页或窗口，然后重试。','正在重启…'],
  };

  function ask(worker, message) {
    return new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      const timeout = setTimeout(() => { port1.close(); reject(new Error('No worker response')); }, 6000);
      port1.onmessage = event => {
        clearTimeout(timeout);
        port1.close();
        resolve(event.data);
      };
      worker.postMessage(message, [port2]);
    });
  }

  async function latest(scope, signal) {
    const response = await fetch(new URL('version.json?check-update=1', scope), { cache: 'no-store', signal });
    if (!response.ok) throw new Error('Version unavailable');
    const { version } = await response.json();
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid version');
    return version;
  }

  function openStatus(opener) {
    const lang = document.documentElement.lang;
    const [heading, closeLabel, installed, available, retry, restart, checking, current,
      downloading, ready, offline, failed, busy, restarting] = labels[lang] || labels[lang.split('-')[0]] || labels.en;
    const dialog = document.createElement('dialog');
    dialog.id = 'gc-update-dialog';
    function add(tag, text, parent = dialog) {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    }
    const list = add('dl', '');
    add('dt', installed, list);
    const version = opener.textContent.trim().replace(/^v/, '');
    add('dd', 'v' + version, list);
    add('dt', available, list);
    const remote = add('dd', '—', list);
    const status = add('p', checking);
    status.setAttribute('role', 'status');
    const footer = add('div', '');
    footer.setAttribute('data-gc-dialog-footer', '');
    const action = add('button', retry, footer);
    action.className = 'gc-dialog-button primary';
    action.type = 'button';
    document.body.append(dialog);
    const view = GamesChestDialogWindow.mount(dialog, { accentHeader: true,
      restoreFocus() { dialog.remove(); opener.focus({ preventScroll: true }); } });
    view.render({ heading, closeLabel });
    view.open();

    let pending, installing, registration, committed = false;
    const lifetime = new AbortController();
    const { signal } = lifetime;
    dialog.addEventListener('close', () => lifetime.abort(), { once: true });
    function show(state, text, disabled = false) {
      dialog.dataset.updateState = state;
      status.textContent = text;
      action.textContent = pending ? restart : retry;
      action.disabled = disabled;
    }
    async function inspect() {
      if (committed || signal.aborted) return;
      pending = null;
      remote.textContent = '—';
      show('checking', checking, true);
      try {
        registration = await workers.getRegistration();
        if (!registration?.active) throw new Error('No registration');
        const online = navigator.onLine !== false;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 9000);
        const info = online ? latest(registration.scope, controller.signal).catch(() => null) : null;
        const update = online && !registration.waiting && !registration.installing
          ? check() : null;
        const release = await info;
        clearTimeout(timeout);
        if (release) remote.textContent = 'v' + release;
        if (update) {
          // A slow worker request must not lock the dialog. Let the browser
          // finish in the background and keep the retry action available.
          let limit;
          try {
            await Promise.race([update, new Promise((_, reject) => {
              limit = setTimeout(() => reject(new Error('Update timeout')), 15000);
            })]);
          } finally { clearTimeout(limit); }
        }
        if (signal.aborted) return;
        const worker = registration.installing;
        if (worker) {
          show('downloading', downloading, true);
          installing = worker;
          worker.addEventListener('statechange', () => {
            if (worker !== installing || worker.state === 'installing') return;
            installing = null;
            if (worker.state === 'redundant') show('error', failed);
            else inspect();
          }, { signal });
        } else if (registration.waiting) {
          const candidate = registration.waiting;
          const queued = await ask(candidate, 'game-update-version');
          if (candidate !== registration.waiting) return inspect();
          pending = candidate;
          show('ready', ready + ' · v' + queued);
        } else if (!release) {
          show('offline', offline);
        } else if (release === version) {
          show('current', current);
        } else {
          show('error', failed);
        }
      } catch {
        show('error', failed);
      }
    }

    async function apply() {
      const worker = pending;
      committed = true;
      show('restarting', restarting, true);
      view.close.disabled = true;
      try {
        if (worker !== registration.waiting) throw new Error('Update replaced');
        const result = await ask(worker, 'game-update-restart');
        if (result === 'busy') {
          show('busy', busy);
          return;
        }
        if (result !== 'accepted') throw new Error('Restart refused');
        // Wait for this exact registration to take control after activation,
        // including cache cleanup. No listener reloads a passive game tab.
        const end = Date.now() + 15000;
        while (worker.state !== 'activated' || workers.controller !== worker) {
          if (worker.state === 'redundant' || Date.now() > end) throw new Error('Activation timeout');
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        location.reload();
        return;
      } catch {
        pending = null;
        show('error', failed);
      } finally {
        committed = false;
        view.close.disabled = false;
      }
    }
    dialog.addEventListener('cancel', event => { if (committed) event.preventDefault(); });
    action.addEventListener('click', () => pending ? apply() : inspect());
    inspect();
  }
})();
