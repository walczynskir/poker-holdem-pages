(() => {
  const versionLabel = document.querySelector('#footer-version, #app-version');
  const parse = value => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value ?? '')?.slice(1).map(Number);
  const current = parse(versionLabel?.textContent.trim());
  if (!current) return;
  const newer = (version, baseline) => {
    if (!version || !baseline) return false;
    const difference = version.findIndex((part, index) => part !== baseline[index]);
    return difference !== -1 && version[difference] > baseline[difference];
  };
  const labels = {
    pl: ['Dostępna aktualizacja', 'Aktualizuj', 'Aktualizowanie…', 'Spróbuj ponownie za chwilę.', 'Ponów'],
    en: ['Update available', 'Update', 'Updating…', 'Try again in a moment.', 'Retry'],
    de: ['Update verfügbar', 'Aktualisieren', 'Wird aktualisiert…', 'Versuche es gleich noch einmal.', 'Erneut versuchen'],
    es: ['Actualización disponible', 'Actualizar', 'Actualizando…', 'Inténtalo de nuevo en un momento.', 'Reintentar'],
    fr: ['Mise à jour disponible', 'Mettre à jour', 'Mise à jour…', 'Réessayez dans un instant.', 'Réessayer'],
    it: ['Aggiornamento disponibile', 'Aggiorna', 'Aggiornamento…', 'Riprova tra poco.', 'Riprova'],
    ar: ['يتوفر تحديث', 'تحديث', 'جارٍ التحديث…', 'حاول مجددًا بعد قليل.', 'إعادة المحاولة'],
    hi: ['अपडेट उपलब्ध है', 'अपडेट करें', 'अपडेट हो रहा है…', 'कुछ देर में फिर कोशिश करें।', 'फिर कोशिश करें'],
    uk: ['Доступне оновлення', 'Оновити', 'Оновлення…', 'Спробуйте ще раз за мить.', 'Повторити'],
    zh: ['有可用更新', '更新', '正在更新…', '请稍后重试。', '重试']
  };
  const script = document.currentScript;
  const versionUrl = script.dataset.versionUrl;
  const endpoint = new URL(versionUrl ?? 'version.json', versionUrl ? document.baseURI : script.src);
  endpoint.searchParams.set('check-update', '1');
  const activationTimeout = Number(script.dataset.updateTimeoutMs) || 20000;
  const panel = document.createElement('div');
  panel.className = 'game-update';
  panel.hidden = true;
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  const button = document.createElement('button');
  button.type = 'button';
  // Reserve the busy label's space before the first tap, including after a locale switch.
  const reserve = document.createElement('span');
  reserve.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  button.append(reserve, label);
  panel.append(status, button);
  document.querySelector('main').before(panel);
  let latest;
  let checking = false;
  let updating = false;
  let failed = false;

  function render() {
    const [available, update, busy, error, retry] = labels[document.documentElement.lang.split('-')[0]] ?? labels.en;
    panel.hidden = !newer(latest, current);
    status.textContent = panel.hidden ? '' : failed ? error : available + ' · v' + latest.join('.');
    reserve.dataset.busy = busy;
    label.textContent = updating ? busy : failed ? retry : update;
    button.setAttribute('aria-busy', String(updating));
    button.disabled = updating;
  }

  async function check() {
    if (checking || updating || document.hidden) return;
    checking = true;
    try {
      const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) return;
      const version = parse((await response.json()).version);
      if (updating || !version) return;
      if (newer(version, latest)) failed = false;
      latest = version;
      render();
    } catch { /* Checking may fail while offline. */ }
    finally { checking = false; }
  }

  function workerVersion(worker) {
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => finish(), 300);
      function finish(value) {
        clearTimeout(timer);
        channel.port1.close();
        resolve(parse(value));
      }
      channel.port1.onmessage = event => finish(event.data);
      try { worker.postMessage('game-update-version', [channel.port2]); }
      catch { finish(); }
    });
  }

  async function activateUpdate(target) {
    const serviceWorker = navigator.serviceWorker;
    const registration = await serviceWorker?.getRegistration();
    if (!registration) {
      if (serviceWorker?.controller || !navigator.onLine) throw new Error('Missing registration');
      return; // Plain online page, no worker controlling navigation.
    }

    const events = new AbortController();
    const options = { signal: events.signal };
    let wake;
    let installing;
    let fetching = true;
    let updateError;
    let deadline;
    function changed() {
      deadline = Date.now() + activationTimeout;
      wake?.();
    }
    function watchInstall() {
      installing = registration.installing;
      installing?.addEventListener('statechange', changed, options);
      changed();
    }
    function nextChange() {
      // Reconcile missed transitions, including a tab returning from the background.
      return new Promise(resolve => {
        const timer = setTimeout(resolve, 1000);
        wake = () => { clearTimeout(timer); resolve(); };
      });
    }
    try {
      serviceWorker.addEventListener('controllerchange', changed, options);
      registration.addEventListener('updatefound', watchInstall, options);
      watchInstall();
      registration.update()
        .catch(error => { updateError = error; })
        .finally(() => { fetching = false; changed(); });
      let requested;
      let checked;
      while (true) {
        const controller = serviceWorker.controller;
        if (controller && controller !== checked) {
          const version = await workerVersion(controller);
          if (controller !== serviceWorker.controller) continue;
          if (version && !newer(target, version)) return;
          if (version) checked = controller;
        }
        const waiting = registration.waiting;
        if (waiting && waiting !== requested) {
          waiting.postMessage('game-update-activate');
          requested = waiting;
          changed();
        }
        // Downloading the offline cache may take much longer than handover.
        if (registration.installing) {
          if (registration.installing !== installing) watchInstall();
          deadline = Date.now() + activationTimeout;
        } else if (!waiting && registration.active?.state !== 'activating') {
          if (updateError) throw updateError;
          if (installing?.state === 'redundant') throw new Error('Installation failed');
        }
        if (!fetching && Date.now() >= deadline && registration.active?.state !== 'activating') {
          throw new Error('Updated worker did not take control');
        }
        await nextChange();
      }
    } finally {
      events.abort();
    }
  }

  button.addEventListener('click', async () => {
    if (updating) return;
    updating = true;
    failed = false;
    render();
    try {
      await activateUpdate(latest);
      location.reload();
    } catch {
      updating = false;
      failed = true;
      render();
    }
  });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  setInterval(check, 5 * 60 * 1000);
  check();
})();
