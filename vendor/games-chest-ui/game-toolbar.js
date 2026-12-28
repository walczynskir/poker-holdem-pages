(() => {
  const foldOrder = ['games', 'help', 'fullscreen', 'settings', 'end'];
  const labels = {
    pl: 'Więcej opcji', en: 'More options', de: 'Weitere Optionen', es: 'Más opciones',
    fr: 'Plus d’options', it: 'Altre opzioni', uk: 'Додаткові параметри',
    ar: 'المزيد من الخيارات', hi: 'और विकल्प', 'zh-Hans': '更多选项'
  };

  // Only an explicit settings slot enables the drawer. Keep the original
  // toolbar in place so handlers, overflow items and game state survive.
  const drawers = new WeakMap();
  const layouts = new WeakMap();
  function mountDrawer(toolbar) {
    if (drawers.has(toolbar)) return drawers.get(toolbar);
    const page = toolbar.closest('.gc-game-page');
    const doc = toolbar.ownerDocument;
    const view = doc.defaultView;
    const board = page.querySelector('[data-gc-page-part="board"]');
    const anchor = page.querySelector('[data-gc-toolbar-anchor]');
    const landscape = view.matchMedia('(orientation: landscape)');
    const shade = doc.createElement('div');
    shade.className = 'gc-toolbar-shade';
    shade.hidden = true;
    // A toolbar inside the board would become inert with the game. Keep
    // its original insertion point for the normal and pinned layouts.
    const main = toolbar.closest('.gc-game-page__main');
    const nested = main && toolbar.parentElement !== main;
    const slot = nested ? doc.createComment('toolbar') : null;
    if (nested) {
      toolbar.before(slot);
      main.prepend(shade);
    } else toolbar.before(shade);

    function iconButton(name, path) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'gc-toolbar-' + name;
      button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
      return button;
    }
    const menu = iconButton('toggle', 'M3 5h18M3 12h18M3 19h18');
    const close = iconButton('dismiss', 'M5 5l14 14m0-14L5 19');
    if (!toolbar.id) toolbar.id = 'gc-game-toolbar';
    menu.setAttribute('aria-controls', toolbar.id);
    menu.setAttribute('aria-expanded', 'false');
    menu.hidden = close.hidden = true;
    if (anchor) anchor.append(menu);
    else toolbar.before(menu);
    toolbar.prepend(close);

    let mode = 'show', floating = false, open = false, previousInert, drag;
    const focusMenu = () => menu.focus({ preventScroll: true });
    function display(next) {
      if (next === open) return;
      open = next;
      drag = null;
      menu.setAttribute('aria-expanded', String(open));
      shade.hidden = !open;
      toolbar.inert = floating && !open;
      page.toggleAttribute('data-gc-toolbar-open', open);
      if (open) {
        previousInert = board.inert;
        close.focus({ preventScroll: true });
        board.inert = true;
      } else {
        board.inert = previousInert;
        toolbar.querySelector('.gc-toolbar-more[aria-expanded="true"]')?.click();
        if (floating && !doc.querySelector('dialog[open]')) focusMenu();
      }
    }
    function sync() {
      const next = page.hasAttribute('data-gc-page-fullscreen') &&
        (mode === 'hide' || (mode === 'auto' && landscape.matches));
      if (floating === next) return;
      const restore = toolbar.contains(doc.activeElement) || menu === doc.activeElement;
      floating = next;
      display(false);
      page.toggleAttribute('data-gc-toolbar-floating', floating);
      if (nested) {
        if (floating) shade.after(toolbar);
        else slot.after(toolbar);
      }
      menu.hidden = close.hidden = !floating;
      toolbar.dispatchEvent(new view.CustomEvent('gc-toolbar-layout', { detail: { floating } }));
      toolbar.inert = floating;
      // The dismiss button changes capacity even when the outer width stays put.
      layouts.get(toolbar)?.();
      if (restore) {
        if (floating) focusMenu();
        else focus(toolbar.querySelector('[data-gc-action="fullscreen"]'));
      }
    }
    new view.MutationObserver(sync).observe(page, { attributeFilter: ['data-gc-page-fullscreen'] });
    landscape.addEventListener('change', () => { sync(); display(false); });
    menu.addEventListener('click', () => display(true));
    shade.addEventListener('click', () => display(false));
    toolbar.addEventListener('click', event => {
      const action = event.target.closest('button, a[href]');
      if (!open || !action || action.matches('.gc-toolbar-more')) return;
      if (action.hasAttribute('data-gc-toolbar-keep-open')) {
        const active = doc.activeElement;
        if (!toolbar.contains(active) || (active === action && action.disabled)) {
          const next = action.disabled
            ? toolbar.querySelector('button[data-gc-toolbar-keep-open]:enabled:not([hidden])') ?? close
            : action;
          next.focus({ preventScroll: true });
        }
        return;
      }
      // Let the action finish opening its own dialog before returning focus.
      queueMicrotask(() => display(false));
    });
    toolbar.addEventListener('keydown', event => {
      if (!open) return;
      if (event.key === 'Escape' && !toolbar.querySelector('.gc-toolbar-more[aria-expanded="true"]') && !event.defaultPrevented) {
        event.preventDefault();
        display(false);
      }
      if (event.key !== 'Tab') return;
      const items = [...toolbar.querySelectorAll('button:enabled, select:enabled, a[href]')]
        .filter(el => el.tabIndex >= 0 && el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    });
    toolbar.addEventListener('pointerdown', event => {
      if (!open || !event.isPrimary || event.button || event.target.closest('.gc-toolbar-panel')) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.target.setPointerCapture(event.pointerId);
    });
    toolbar.addEventListener('pointercancel', () => { drag = null; });
    toolbar.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const dy = drag.y - event.clientY;
      if (dy > 19 && dy > Math.abs(event.clientX - drag.x)) display(false);
      drag = null;
    });
    const drawer = {
      render({ value, label, closeLabel }) {
        mode = value;
        menu.setAttribute('aria-label', label);
        close.setAttribute('aria-label', closeLabel);
        sync();
      },
      menu
    };
    drawers.set(toolbar, drawer);
    return drawer;
  }

  function focus(button) {
    const toolbar = button.closest('[data-gc-page-part="toolbar"]');
    if (toolbar?.inert && drawers.has(toolbar)) {
      drawers.get(toolbar).menu.focus({ preventScroll: true });
      return;
    }
    const target = button.hasAttribute('data-gc-folded')
      ? button.closest('.gc-game-toolbar')?.querySelector('.gc-toolbar-more')
      : button;
    target?.focus({ preventScroll: true });
  }

  function mount(toolbar) {
    const doc = toolbar.ownerDocument;
    const tools = toolbar.querySelector('.game-tools');
    const newGame = toolbar.querySelector('.gc-new-game');
    const buttons = new Map([...tools.querySelectorAll(':scope > [data-gc-action]')]
      .map(button => [button.dataset.gcAction, button]));
    const makeButton = () => Object.assign(doc.createElement('button'), { type: 'button' });
    const more = makeButton();
    more.id = 'gc-toolbar-more';
    more.className = 'gc-toolbar-more';
    more.textContent = '…';
    more.hidden = true;
    more.setAttribute('aria-controls', 'gc-toolbar-panel');
    more.setAttribute('aria-expanded', 'false');
    tools.append(more);

    const panel = doc.createElement('div');
    panel.id = 'gc-toolbar-panel';
    panel.className = 'gc-toolbar-panel';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-labelledby', more.id);
    panel.hidden = true;
    toolbar.append(panel);
    toolbar.classList.add('gc-game-toolbar');

    function close() {
      panel.hidden = true;
      more.setAttribute('aria-expanded', 'false');
    }

    const options = new Map(foldOrder.filter(name => buttons.has(name)).map(name => {
      const option = makeButton();
      const source = buttons.get(name);
      option.dir = 'auto';
      option.hidden = true;
      option.addEventListener('click', () => {
        close();
        more.focus({ preventScroll: true });
        source.click();
      });
      panel.append(option);
      return [source, option];
    }));

    more.addEventListener('click', () => {
      if (!panel.hidden) {
        close();
        return;
      }
      panel.hidden = false;
      more.setAttribute('aria-expanded', 'true');
      panel.querySelector('button:not([hidden]):not(:disabled)')?.focus();
    });
    toolbar.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || panel.hidden) return;
      event.preventDefault();
      close();
      more.focus({ preventScroll: true });
    });
    doc.addEventListener('click', event => {
      if (!panel.hidden && !panel.contains(event.target) && !more.contains(event.target)) close();
    });

    const expansions = [
      [newGame],
      ...['games', 'fullscreen', 'help', 'settings'].map(name => [buttons.get(name)]),
      [buttons.get('undo'), buttons.get('redo')],
      [buttons.get('end')]
    ];
    const widths = element => element.getBoundingClientRect().width;
    const gap = style => parseFloat(style.columnGap) || 0;

    function layout() {
      const lang = doc.documentElement.lang;
      more.setAttribute('aria-label', labels[lang] ?? labels.en);
      more.title = more.getAttribute('aria-label');
      const focus = doc.activeElement;
      const visible = [...buttons.values()].filter(button => button.parentElement === tools && !button.hidden);
      const dismiss = toolbar.querySelector('.gc-toolbar-dismiss:not([hidden])');
      const foldable = [...options.keys()].filter(button => !button.hidden && (dismiss || button.dataset.gcAction !== 'end'));
      for (const button of [newGame, ...visible]) button.setAttribute('data-compact', '');

      toolbar.removeAttribute('data-gc-tight');
      const style = getComputedStyle(toolbar);
      const stacked = style.flexDirection.startsWith('column');
      const capacity = widths(toolbar) - (dismiss ? widths(dismiss) + gap(style) : 0)
        - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
        - parseFloat(style.borderInlineStartWidth) - parseFloat(style.borderInlineEndWidth);
      const target = parseFloat(style.getPropertyValue('--gc-toolbar-target'));
      const primary = widths(newGame);
      function needed(count) {
        const toolsGap = gap(getComputedStyle(tools));
        return primary + (count ? gap(style) + (target + toolsGap) * count - toolsGap : 0);
      }

      let move = 0;
      if (!stacked && needed(visible.length) > capacity) {
        // Try smaller gaps before moving any icons into the menu.
        toolbar.setAttribute('data-gc-tight', '');
        if (needed(visible.length) > capacity) {
          toolbar.removeAttribute('data-gc-tight');
          move = Math.min(2, foldable.length);
          while (move && move < foldable.length && needed(visible.length - move + 1) > capacity) move++;
        }
      }
      const folded = new Set(foldable.slice(0, move));

      for (const [source, option] of options) {
        const inPanel = folded.has(source);
        source.toggleAttribute('data-gc-folded', inPanel);
        option.hidden = !inPanel;
        option.disabled = source.disabled;
        option.textContent = source.getAttribute('aria-label') || source.title || source.textContent.trim();
      }
      more.hidden = !move;
      if (!move) close();
      if (folded.has(focus) || (panel.contains(focus) && focus.hidden)) {
        (move ? more : foldable[0])?.focus({ preventScroll: true });
      } else if (focus === more && !move) {
        foldable[0]?.focus({ preventScroll: true });
      }
      if (stacked) return;

      for (const group of expansions) {
        const shown = group.filter(button => button && !button.hidden && !folded.has(button));
        if (!shown.length) continue;
        for (const button of shown) button.removeAttribute('data-compact');
        if (widths(newGame) + widths(tools) + gap(style) <= capacity + .5) continue;
        for (const button of shown) button.setAttribute('data-compact', '');
        break;
      }
    }

    let frame;
    function refresh() {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = undefined; layout(); });
    }
    layouts.set(toolbar, layout);
    const observer = new ResizeObserver(refresh);
    observer.observe(toolbar);
    buttons.get('games')?.addEventListener('game-picker-label-change', refresh);
    refresh();
    return refresh;
  }

  globalThis.GamesChestToolbar = Object.freeze({ mount, focus, mountDrawer });
})();
