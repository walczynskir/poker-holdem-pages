const DRAG_THRESHOLD = 12;
// Slight sideways drift on a wide trigger is not an attempt to pull the drawer.
const CROSS_THRESHOLD = 16;

function bindSwipe(control, getDirection, { begin, move, finish, tap }) {
  let start;
  let suppressClick = false;
  const beyondTap = (distance, cross) => Math.abs(distance) >= DRAG_THRESHOLD || cross >= CROSS_THRESHOLD;
  function movement(event) {
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (start.direction === 'left') return [-dx, Math.abs(dy)];
    return [start.direction === 'up' ? -dy : dy, Math.abs(dx)];
  }
  control.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const direction = getDirection();
    if (!direction && !(tap && event.pointerType === 'touch')) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, direction, dragging: false };
    control.setPointerCapture(event.pointerId);
  });
  control.addEventListener('pointermove', event => {
    if (event.pointerId !== start?.id) return;
    const [distance, cross] = movement(event);
    suppressClick ||= beyondTap(distance, cross);
    if (start.direction && !start.dragging && distance >= DRAG_THRESHOLD && distance > cross) {
      start.dragging = begin(start.direction);
    }
    if (start.dragging) move(Math.max(0, distance), start.direction);
  });
  control.addEventListener('pointerup', event => {
    if (event.pointerId !== start?.id) return;
    const [distance, cross] = movement(event);
    const dragging = start.dragging;
    const sameDirection = start.direction === getDirection();
    start = undefined;
    suppressClick ||= dragging || beyondTap(distance, cross);
    if (dragging) {
      finish(sameDirection && distance >= 32 && distance > cross);
    } else if (tap && sameDirection && !suppressClick && event.pointerType === 'touch') {
      // A quick tap after a swipe may not produce a click. Commit on release and
      // discard only the duplicate click on this trigger until its next pointerdown.
      suppressClick = true;
      tap();
    }
  });
  control.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== start?.id) return;
    const dragging = start.dragging;
    start = undefined;
    if (dragging) finish(false);
  });
  // Keep the touch compatibility mousedown from taking focus back from the open panel.
  control.addEventListener('mousedown', event => {
    if (suppressClick) event.preventDefault();
  });
  control.addEventListener('click', event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}

const orderLabels = {
  pl: ['Kolejność ruchów', 'Od pierwszego', 'Od ostatniego'],
  en: ['Move order', 'Oldest first', 'Newest first'],
  de: ['Zugreihenfolge', 'Älteste zuerst', 'Neueste zuerst'],
  es: ['Orden de jugadas', 'Desde el primero', 'Desde el último'],
  fr: ['Ordre des coups', 'Du plus ancien', 'Du plus récent'],
  it: ['Ordine delle mosse', 'Dalla prima', 'Dall’ultima'],
  uk: ['Порядок ходів', 'Від першого', 'Від останнього'],
  ar: ['ترتيب الحركات', 'من أول حركة', 'من آخر حركة'],
  hi: ['चालों का क्रम', 'पहली चाल से', 'आखिरी चाल से'],
  'zh-Hans': ['走法顺序', '最早的在前', '最新的在前'],
};

// Keep the controls mounted so updating the rows or translating preserves focus.
export function mountHistoryOrder(host, { list, onChange }) {
  host.classList.add('gc-history-order');
  host.setAttribute('role', 'radiogroup');
  host.hidden = true;
  let count = 0;
  const choices = ['first', 'last'].map(value => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'gc-history-order-' + list.id;
    input.value = value;
    input.checked = value === 'first';
    input.setAttribute('aria-controls', list.id);
    input.addEventListener('change', () => {
      onChange(value);
      const scroll = host.closest('[data-gc-history-scroll]');
      if (scroll) scroll.scrollTop = 0;
    });
    const text = document.createElement('span');
    label.append(input, text);
    return { label, input, text };
  });
  host.replaceChildren(...choices.map(choice => choice.label));
  const newestFirst = () => choices[1].input.checked;
  return {
    get value() { return newestFirst() ? 'last' : 'first'; },
    index(offset) { return newestFirst() ? count - 1 - offset : offset; },
    update(length, language = document.documentElement.lang) {
      count = length;
      host.hidden = count < 2;
      const [group, first, last] = orderLabels[language] ?? orderLabels.en;
      host.setAttribute('aria-label', group);
      choices[0].text.textContent = first;
      choices[1].text.textContent = last;
    },
  };
}

// Preserve play order. The first entry leads, including in an RTL document.
export function createTrickHistoryCards(plays, winner) {
  const list = document.createElement('ol');
  list.className = 'gc-history-trick';
  list.setAttribute('role', 'list');
  list.style.setProperty('--gc-play-count', plays.length);
  for (const { player, name, card, bonus } of plays) {
    const item = document.createElement('li');
    item.dataset.player = player;
    const label = document.createElement('bdi');
    label.textContent = name;
    const won = player === winner;
    if (won) label.className = 'gc-history-trick__winner';
    const face = GamesChestPlayingCard.face({ ...card, state: won ? 'winner' : undefined }, 'mini');
    item.append(label, face);
    if (bonus != null) {
      const points = document.createElement('bdi');
      points.dir = 'ltr';
      points.textContent = bonus;
      item.append(points);
    }
    list.append(item);
  }
  return list;
}

/* Pair disclosures with scrollable panels without taking ownership of their contents. */
export function mountHistoryPanel(root, { layout, onCommit } = {}) {
  const view = root.ownerDocument.defaultView;
  const panels = new Map([...root.querySelectorAll('[data-gc-history-trigger]')].map(button => {
    const id = button.getAttribute('aria-controls');
    const section = root.ownerDocument.getElementById(id);
    const scroll = section.querySelector('[data-gc-history-scroll]');
    const surface = root.ownerDocument.createElement('div');
    surface.className = 'gc-history-panel__surface';
    surface.append(...section.childNodes);
    section.append(surface);
    return [id, { button, section, scroll, surface }];
  }));
  let active;
  const leftSide = '(orientation: landscape) and (max-height: 560px)';
  const isLeftDrawer = () => root.dataset.gcHistorySide === 'left' && view.matchMedia(leftSide).matches &&
    root.closest('[data-gc-page-fullscreen]');
  const isTopDrawer = () => root.dataset.gcHistorySide === 'top' &&
    root.hasAttribute('data-gc-history-rail') && view.matchMedia('(orientation: landscape)').matches &&
    root.closest('[data-gc-page-fullscreen]');
  const reducedMotion = view.matchMedia('(prefers-reduced-motion: reduce)');
  const triggers = root.querySelector('.gc-history-panel__triggers');
  const toolbar = root.closest('.gc-game-page')?.querySelector('[data-gc-page-part="toolbar"]');
  // Resolve the board before a landscape toolbar can take ownership of the bar.
  const sibling = root.previousElementSibling;
  const board = sibling?.matches('[data-gc-page-rail]')
    ? sibling.querySelector('[data-gc-page-part="board"]') : sibling;
  let watchingBoard = false;
  root.addEventListener('pointerdown', () => { root.dataset.gcHistoryInput = 'pointer'; }, true);
  root.ownerDocument.addEventListener('keydown', () => { root.dataset.gcHistoryInput = 'keyboard'; }, true);
  function measure() {
    // In fullscreen the grid bounds the shade. The board itself depends on the
    // bar height, so observing it while writing that height can cause a resize loop.
    const fullscreen = root.closest('[data-gc-page-fullscreen]');
    const needsBoard = Boolean(board && !fullscreen);
    if (watchingBoard !== needsBoard) {
      watchingBoard = needsBoard;
      if (watchingBoard) {
        // Re-observing the board during resize delivery can start a loop in WebKit.
        view.requestAnimationFrame(() => {
          if (watchingBoard) sizes.observe(board, { box: 'border-box' });
        });
      } else {
        sizes.unobserve(board);
      }
    }
    const bar = triggers.getBoundingClientRect();
    layout?.style.setProperty('--gc-history-bar-size', bar.height + 'px');
    if (fullscreen) {
      const tools = fullscreen.hasAttribute('data-gc-toolbar-floating')
        ? root.closest('[data-gc-history-host]')?.getBoundingClientRect()
        : toolbar?.getBoundingClientRect();
      root.style.setProperty('--gc-history-toolbar-space', Math.ceil((tools?.bottom ?? 0) + 4) + 'px');
      if (isTopDrawer()) {
        // The trigger strip stays on the physical right even in RTL. Its height
        // and offset can change independently of the toolbar (A+, safe areas).
        root.style.setProperty('--gc-history-top', bar.bottom + 'px');
        root.style.setProperty('--gc-history-right', (view.innerWidth - bar.right) + 'px');
      } else if (root.hasAttribute('data-gc-history-rail')) {
        root.style.setProperty('--gc-history-rail-end', (tools?.right ?? 0) + 'px');
      }
    } else {
      if (board) root.style.setProperty('--gc-history-board-height', board.getBoundingClientRect().height + 'px');
      // The bar may be halfway up a scrolled page when the player opens it.
      root.style.setProperty('--gc-history-available', Math.max(100, Math.floor(bar.top - 6)) + 'px');
    }
  }
  // Rotation can resize both the toolbar and the history bar. Writing the
  // reserved space during delivery can resize an already observed sibling.
  let measureFrame;
  const sizes = new view.ResizeObserver(() => {
    if (measureFrame !== undefined) return;
    measureFrame = view.requestAnimationFrame(() => {
      measureFrame = undefined;
      measure();
    });
  });
  if (root.dataset.gcHistorySide === 'top') sizes.observe(root.ownerDocument.documentElement);
  sizes.observe(triggers, { box: 'border-box' });
  sizes.observe(root, { box: 'border-box' });
  if (toolbar) sizes.observe(toolbar, { box: 'border-box' });
  measure();

  function stopSlide(panel) {
    panel.animation?.cancel();
    panel.depth?.cancel();
    root.style.removeProperty('--gc-history-reveal');
  }

  function slideIn(panel, offset, revealed = 0) {
    if (reducedMotion.matches) return;
    // Tapping and dragging use the same physical edge, even after rotation.
    const from = isLeftDrawer()
      ? (offset === '100%' ? 'translateX(calc(-100% - max(4px, env(safe-area-inset-left))))' : 'translateX(-' + offset + ')')
      : 'translateY(' + (isTopDrawer() ? '-' : '') + offset + ')';
    const timing = { duration: 180, easing: 'ease-out' };
    panel.animation = panel.surface.animate([{ transform: from }, { transform: 'none' }], timing);
    panel.depth = root.animate([{ '--gc-history-reveal': String(revealed) }, { '--gc-history-reveal': '1' }], timing);
  }

  function capture({ scroll }) {
    const { scrollTop: top, clientWidth: width, clientHeight: height } = scroll;
    const position = { top, width, height };
    if (top < 1) return position;
    const edge = scroll.getBoundingClientRect().top + scroll.clientTop;
    const anchor = [...scroll.querySelectorAll('[data-gc-history-anchor]')].find(row => {
      const box = row.getBoundingClientRect();
      return box.height > 0 && box.bottom > edge;
    });
    return anchor ? { ...position, anchor: anchor.dataset.gcHistoryAnchor, offset: anchor.getBoundingClientRect().top - edge }
      : position;
  }

  function restore(panel) {
    const { scroll, position } = panel;
    if (!position) {
      scroll.scrollTop = 0;
      return;
    }
    const anchor = position.anchor && scroll.querySelector(
      '[data-gc-history-anchor="' + CSS.escape(position.anchor) + '"]'
    );
    const box = anchor?.getBoundingClientRect();
    scroll.scrollTop = box?.height
      ? scroll.scrollTop + box.top - scroll.getBoundingClientRect().top - scroll.clientTop - position.offset
      : position.top;
  }

  function select(id, { reveal = false } = {}) {
    const next = panels.get(id);
    if (next?.button.hidden || active === id) return;
    const previous = panels.get(active);
    if (previous) {
      previous.position = capture(previous);
      previous.button.removeAttribute('data-gc-history-stowed');
      stopSlide(previous);
    }
    active = id;
    for (const [key, panel] of panels) {
      panel.section.hidden = key !== active;
      panel.button.setAttribute('aria-expanded', String(key === active));
    }
    if (next) {
      measure();
      if (reveal) next.scroll.focus({ preventScroll: true });
      restore(next);
      next.position = capture(next);
      if (reveal && (!previous || isTopDrawer())) slideIn(next, '100%');
    }
  }

  function close() {
    const panel = panels.get(active);
    select(undefined);
    panel?.button.focus({ preventScroll: true });
    if (panel) onCommit?.(active);
  }

  function bindShelfSwipe(control, id, panel, opening, tap) {
    const { button, section, scroll, surface } = panel;
    let previous;
    function direction() {
      if (isLeftDrawer()) return opening ? null : 'left';
      if (isTopDrawer()) return opening ? 'down' : 'up';
      return opening ? 'up' : 'down';
    }
    bindSwipe(control, direction, {
      tap,
      begin(axis) {
        if (axis !== direction()) return false;
        if (opening ? active === id : active !== id) return false;
        previous = active;
        if (opening) select(id);
        stopSlide(panel);
        section.setAttribute('data-gc-history-dragging', axis);
        return true;
      },
      move(distance, axis) {
        if (active !== id) return;
        const extent = axis === 'left' ? section.offsetWidth : section.offsetHeight;
        const offset = opening ? Math.max(0, extent - distance) : Math.min(extent, distance);
        root.style.setProperty('--gc-history-reveal', String(extent ? 1 - offset / extent : 0));
        button.toggleAttribute('data-gc-history-stowed', !opening && offset === extent);
        section.style.setProperty('--gc-history-drag-offset', offset + 'px');
      },
      finish(commit) {
        const offset = parseFloat(section.style.getPropertyValue('--gc-history-drag-offset')) || 0;
        button.removeAttribute('data-gc-history-stowed');
        section.removeAttribute('data-gc-history-dragging');
        section.style.removeProperty('--gc-history-drag-offset');
        if (active !== id) return;
        const revealed = parseFloat(root.style.getPropertyValue('--gc-history-reveal'));
        root.style.removeProperty('--gc-history-reveal');
        if (!commit) {
          select(previous);
          return;
        }
        if (!opening) {
          close();
          return;
        }
        scroll.focus({ preventScroll: true });
        onCommit?.(active);
        if (offset > 0) slideIn(panel, offset + 'px', revealed);
      }
    });
  }

  const trackSize = new view.ResizeObserver(() => {
    const panel = panels.get(active);
    if (!panel?.position) return;
    if (panel.position.width === panel.scroll.clientWidth &&
        panel.position.height === panel.scroll.clientHeight) return;
    restore(panel);
    panel.position = capture(panel);
  });

  for (const [id, panel] of panels) {
    trackSize.observe(panel.scroll);
    const open = () => {
      select(id, { reveal: true });
      if (active === id) onCommit?.(active);
    };
    const toggle = () => active === id ? close() : open();
    panel.button.addEventListener('click', toggle);
    bindShelfSwipe(panel.button, id, panel, true, toggle);
    const handle = panel.section.querySelector('[data-gc-history-close]');
    if (handle) {
      handle.addEventListener('click', close);
      bindShelfSwipe(handle, id, panel, false);
    }
    panel.scroll.addEventListener('scroll', () => {
      const { scroll, position } = panel;
      // A viewport change may clamp scroll towards the top before the size observer runs.
      if (active !== id || !position) return;
      const sameSize = scroll.clientWidth === position.width && scroll.clientHeight === position.height;
      if (sameSize || scroll.scrollTop > position.top) panel.position = capture(panel);
    });
  }

  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || active === undefined || event.defaultPrevented) return;
    event.preventDefault();
    close();
  });

  return {
    get active() { return active; },
    select,
    placeIn(host) {
      if (root.parentElement === host) return;
      const panel = panels.get(active);
      const { activeElement, body } = root.ownerDocument;
      const topRail = root.dataset.gcHistorySide === 'top';
      // Moving the old rail first can already have dropped focus to the body.
      const focused = root.contains(activeElement) ? activeElement
        : topRail && activeElement === body ? panel?.scroll : null;
      host.append(root);
      if (topRail) measure();
      focused?.focus({ preventScroll: true });
      if (panel) {
        restore(panel);
        panel.position = capture(panel);
      }
    },
    setAvailable(id, available) {
      const panel = panels.get(id);
      const hadFocus = root.ownerDocument.activeElement === panel.button ||
        panel.section.contains(root.ownerDocument.activeElement);
      if (!available && active === id) select(undefined);
      panel.button.hidden = !available;
      if (!available && hadFocus) [...panels.values()].find(entry => !entry.button.hidden)
        ?.button.focus({ preventScroll: true });
    },
    update(id, render) {
      const panel = panels.get(id);
      const visible = active === id;
      if (visible) panel.position = capture(panel);
      render();
      if (visible) {
        restore(panel);
        panel.position = capture(panel);
      }
    },
    reset() {
      select(undefined);
      for (const panel of panels.values()) panel.position = undefined;
    }
  };
}
