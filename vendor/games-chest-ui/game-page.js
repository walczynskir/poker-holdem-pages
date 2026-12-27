export function mountGamePage(root, {
  header, progress, toolbar, board, footer, main = root.ownerDocument.createElement('main'),
}) {
  const part = (element, name) => {
    element?.setAttribute('data-gc-page-part', name);
    return element;
  };

  main.classList.add('gc-game-page__main');
  main.replaceChildren(...[part(progress, 'progress'), part(toolbar, 'toolbar'), part(board, 'board')].filter(Boolean));
  root.classList.add('gc-game-page');
  root.replaceChildren(...[part(header, 'header'), main, part(footer, 'footer')].filter(Boolean));

  if (root.hasAttribute('data-gc-page-theme')) bindGamePageOrientation(root);

  return {
    setFullscreen(active) {
      root.toggleAttribute('data-gc-page-fullscreen', active);
    }
  };
}

// Static game-page markup needs the same rotation signal without rebuilding the DOM.
export function bindGamePageOrientation(root) {
  const view = root.ownerDocument.defaultView;
  if (!view) return;
  const updateOrientation = () => {
    const orientation = view.innerWidth <= view.innerHeight ? 'portrait' : 'landscape';
    if (root.dataset.gcPageOrientation !== orientation) root.dataset.gcPageOrientation = orientation;
  };
  view.addEventListener('resize', updateOrientation);
  updateOrientation();
  return () => view.removeEventListener('resize', updateOrientation);
}

// The in-game view owns this lock. An installed app may also show the normal
// page while the OS still reports display-mode: fullscreen.
function bindScreenWakeLock(doc) {
  const view = doc.defaultView;
  const api = view.navigator.wakeLock;
  if (typeof api?.request !== 'function') return;
  const events = new AbortController();
  const options = { signal: events.signal };
  let fullscreen = false;
  let away = false;
  let frozen = false;
  let pending = false;
  let lock;

  function wanted() {
    return fullscreen && !away && !frozen && !doc.hidden &&
      !doc.querySelector('#gc-screen-awake:not(:checked), .gc-game-clock[data-gc-clock-resting]');
  }

  async function release(token) {
    try { await token.release(); } catch { /* The browser may already have released it. */ }
  }

  async function sync() {
    if (!wanted()) {
      const current = lock;
      lock = undefined;
      if (current) await release(current);
      return;
    }
    if (pending || (lock && !lock.released)) return;
    pending = true;
    try {
      const token = await api.request('screen');
      // A pause, navigation or disconnect can happen while permission is pending.
      if (!wanted()) return release(token);
      if (token.released) return;
      lock = token;
      token.addEventListener('release', () => {
        if (lock === token) lock = undefined;
      }, { once: true });
    } catch {
      // Power saving or browser policy may refuse. Retry only on a state change.
    } finally {
      pending = false;
    }
  }

  doc.addEventListener('gc-screen-awake-change', sync, options);
  doc.addEventListener('visibilitychange', sync, options);
  doc.addEventListener('freeze', () => { frozen = true; sync(); }, options);
  doc.addEventListener('resume', () => { frozen = false; sync(); }, options);
  view.addEventListener('pagehide', () => { away = true; sync(); }, options);
  view.addEventListener('pageshow', () => { away = false; sync(); }, options);
  return {
    setFullscreen(active) { fullscreen = active; sync(); },
    disconnect() { events.abort(); fullscreen = false; sync(); }
  };
}

// Capture display-mode before any toolbar click. Browser fullscreen changes
// this media query too, but the next click must still exit native fullscreen.
export function bindGamePageFullscreen(root, {
  button = root.querySelector('[data-gc-action="fullscreen"]'),
  onChange = () => {},
  useNative = () => true,
  lockLandscape = () => false,
} = {}) {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  const mode = ['fullscreen', 'standalone', 'minimal-ui'].find(name =>
    view.matchMedia('(display-mode: ' + name + ')').matches
  ) || (view.navigator.standalone ? 'standalone' : 'browser');
  const installed = mode !== 'browser';
  const target = doc.documentElement;
  const orientation = view.screen.orientation;
  const wake = bindScreenWakeLock(doc);
  let active = false;
  let ownsNative = false;
  let locked = false;
  let disposed = false;

  root.dataset.gcPageLaunch = mode;
  button.setAttribute('aria-pressed', 'false');
  function unlock() {
    if (!locked) return;
    locked = false;
    orientation.unlock();
  }
  function display(next) {
    if (disposed || active === next) return;
    active = next;
    root.toggleAttribute('data-gc-page-fullscreen', active);
    button.setAttribute('aria-pressed', String(active));
    if (!active) unlock();
    wake?.setFullscreen(active);
    onChange(active);
  }
  function nativeChanged() {
    if (ownsNative && !doc.fullscreenElement) {
      ownsNative = false;
      display(false);
    }
  }
  async function toggle() {
    if (active) {
      display(false);
      if (ownsNative && doc.fullscreenElement === target) {
        try { await doc.exitFullscreen(); } catch { display(doc.fullscreenElement === target); }
      }
      return;
    }

    display(true);
    if (!installed && useNative() && doc.fullscreenEnabled && !doc.fullscreenElement) {
      ownsNative = true;
      try {
        await target.requestFullscreen();
        if ((!active || disposed) && doc.fullscreenElement === target) await doc.exitFullscreen();
      } catch {
        // The layout remains usable even when the browser denies the request.
        ownsNative = false;
      }
    }
    if (!active || disposed || !orientation?.lock || !lockLandscape(mode, ownsNative)) return;
    try {
      await orientation.lock('landscape');
      locked = true;
      if (!active || disposed) unlock();
    } catch { /* Rotation is optional. */ }
  }
  button.addEventListener('click', toggle);
  doc.addEventListener('fullscreenchange', nativeChanged);
  return {
    installed, mode,
    disconnect() {
      disposed = true;
      wake?.disconnect();
      unlock();
      button.removeEventListener('click', toggle);
      doc.removeEventListener('fullscreenchange', nativeChanged);
    }
  };
}
