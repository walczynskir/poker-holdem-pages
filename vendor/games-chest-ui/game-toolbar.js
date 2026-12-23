(() => {
  const foldOrder = ['games', 'help', 'fullscreen', 'settings'];
  const labels = {
    pl: 'Więcej opcji', en: 'More options', de: 'Weitere Optionen', es: 'Más opciones',
    fr: 'Plus d’options', it: 'Altre opzioni', uk: 'Додаткові параметри',
    ar: 'المزيد من الخيارات', hi: 'और विकल्प', 'zh-Hans': '更多选项'
  };

  function focus(button) {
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
      const foldable = [...options.keys()].filter(button => !button.hidden);
      for (const button of [newGame, ...visible]) button.setAttribute('data-compact', '');

      toolbar.removeAttribute('data-gc-tight');
      const style = getComputedStyle(toolbar);
      const stacked = style.flexDirection.startsWith('column');
      const capacity = widths(toolbar) - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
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
    const observer = new ResizeObserver(refresh);
    observer.observe(toolbar);
    buttons.get('games')?.addEventListener('game-picker-label-change', refresh);
    refresh();
    return refresh;
  }

  globalThis.GamesChestToolbar = Object.freeze({ mount, focus });
})();
