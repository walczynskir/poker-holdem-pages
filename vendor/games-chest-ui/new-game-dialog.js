(() => {
  const labels = {
    pl: ['Zamknij', 'Anuluj'], en: ['Close', 'Cancel'], de: ['Schließen', 'Abbrechen'],
    es: ['Cerrar', 'Cancelar'], fr: ['Fermer', 'Annuler'], it: ['Chiudi', 'Annulla'],
    uk: ['Закрити', 'Скасувати'], ar: ['إغلاق', 'إلغاء'],
    hi: ['बंद करें', 'रद्द करें'], 'zh-Hans': ['关闭', '取消']
  };

  function mountScrollRegion(region) {
    const frame = region.ownerDocument.createElement('div');
    frame.className = 'gc-new-game-dialog__scroll-frame';
    region.before(frame);
    frame.append(region);

    function updateHint() {
      frame.toggleAttribute('data-gc-scroll-more',
        region.scrollHeight - region.clientHeight - region.scrollTop > 1);
    }

    region.addEventListener('focusin', event => {
      const option = event.target.closest('label') ?? event.target;
      const item = option.getBoundingClientRect();
      const viewport = region.getBoundingClientRect();
      const endPadding = parseFloat(getComputedStyle(region).scrollPaddingBlockEnd) || 0;
      if (item.top < viewport.top) region.scrollTop += item.top - viewport.top;
      else if (item.bottom > viewport.bottom - endPadding) {
        region.scrollTop += item.bottom - viewport.bottom + endPadding;
      }
    });
    region.addEventListener('scroll', updateHint, { passive: true });
    new ResizeObserver(updateHint).observe(region);
    new MutationObserver(updateHint).observe(region, { subtree: true, childList: true, characterData: true });
  }

  function mount(dialog, { sharedWindow = false } = {}) {
    const doc = dialog.ownerDocument;
    const header = dialog.querySelector('.gc-new-game-dialog__header');
    const title = header.querySelector('h2');
    if (!title.id) title.id = dialog.id + '-title';
    dialog.setAttribute('aria-labelledby', title.id);

    const dismiss = dialog.querySelector('[data-gc-dialog-cancel]');
    const actions = dialog.querySelector('.gc-new-game-dialog__actions');
    const body = dialog.querySelector('.gc-new-game-dialog__body');
    if (body) body.prepend(...body.querySelectorAll(':scope > [data-gc-dialog-warning]'));
    const regions = dialog.querySelectorAll('.gc-new-game-dialog__body [data-gc-dialog-scroll]');
    regions.forEach(mountScrollRegion);
    let trigger;
    function restoreFocus() {
      const previous = trigger;
      trigger = undefined;
      previous?.focus({ preventScroll: true });
    }

    const cancel = () => dialog.close('cancel');
    let close;
    if (sharedWindow) {
      close = GamesChestDialogWindow.bind(dialog, {
        header, accentHeader: true, closeValue: 'cancel', restoreFocus,
      });
      body?.classList.add('gc-dialog-window__body');
      dialog.querySelector('.gc-new-game-dialog__footer')?.classList.add('gc-dialog-window__footer');
    } else {
      close = doc.createElement('button');
      close.type = 'button';
      close.className = 'gc-dialog-button gc-dialog-close';
      close.translate = false;
      header.append(close);
      close.addEventListener('click', cancel);
      dialog.addEventListener('close', () => {
        if (!dialog.open) restoreFocus();
      });
    }
    close.classList.add('gc-new-game-dialog__close');
    dismiss?.addEventListener('click', cancel);
    if (dismiss) dismiss.translate = false;

    function sizeActions() {
      if (!actions || !dialog.open) return;
      actions.style.removeProperty('--gc-new-dialog-action-width');
      actions.removeAttribute('data-gc-actions-compact');
      const buttons = actions.querySelectorAll(':scope > button:not([hidden])');
      const visibleButtons = [...buttons].filter(button => button.getBoundingClientRect().width);
      const measureWidth = () => Math.ceil(Math.max(0,
        ...visibleButtons.map(button => button.getBoundingClientRect().width)));
      const count = visibleButtons.length;
      const gap = parseFloat(getComputedStyle(actions).columnGap) || 0;
      const availableWidth = actions.getBoundingClientRect().width;
      const fitsRow = width => count * width + (count - 1) * gap <= availableWidth;
      let width = measureWidth();
      if (count > 1 && !fitsRow(width) &&
          visibleButtons.some(button => button.querySelector(':scope > [data-gc-action-compact]'))) {
        actions.setAttribute('data-gc-actions-compact', '');
        const compactWidth = measureWidth();
        if (fitsRow(compactWidth)) width = compactWidth;
        else actions.removeAttribute('data-gc-actions-compact');
      }
      actions.toggleAttribute('data-gc-actions-stacked', count > 1 && !fitsRow(width));
      if (width) actions.style.setProperty('--gc-new-dialog-action-width', width + 'px');
    }

    if (actions) {
      let frame;
      const refreshActions = () => {
        if (frame || !dialog.open) return;
        frame = requestAnimationFrame(() => { frame = undefined; sizeActions(); });
      };
      new ResizeObserver(refreshActions).observe(actions);
      new MutationObserver(refreshActions).observe(actions, {
        subtree: true, childList: true, characterData: true, attributeFilter: ['hidden']
      });
    }

    return function open({ opener = doc.activeElement, initialFocus = dismiss ?? close } = {}) {
      if (dialog.open) return;
      trigger = opener;
      dialog.returnValue = 'cancel';
      const [closeLabel, cancelLabel] = labels[doc.documentElement.lang] ?? labels.en;
      close.setAttribute('aria-label', closeLabel);
      if (dismiss) dismiss.textContent = cancelLabel;
      const descriptions = [...dialog.querySelectorAll(
        ':is([data-gc-dialog-description], [data-gc-dialog-warning]):not([hidden], [hidden] *)')]
        .map(element => element.id).filter(Boolean);
      if (descriptions.length) dialog.setAttribute('aria-describedby', descriptions.join(' '));
      else dialog.removeAttribute('aria-describedby');

      dialog.querySelector('[autofocus]')?.removeAttribute('autofocus');
      initialFocus.autofocus = true;
      dialog.showModal();
      sizeActions();
      doc.fonts?.ready.then(sizeActions);
      initialFocus.focus({ preventScroll: true });
    };
  }

  globalThis.GamesChestNewGameDialog = Object.freeze({ mount });
})();
