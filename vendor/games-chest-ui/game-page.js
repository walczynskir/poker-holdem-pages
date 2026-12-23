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
      unlock();
      button.removeEventListener('click', toggle);
      doc.removeEventListener('fullscreenchange', nativeChanged);
    }
  };
}
