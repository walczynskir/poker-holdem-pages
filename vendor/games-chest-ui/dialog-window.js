/* Shared chrome for a native dialog. The caller supplies its content and actions. */
(() => {
  function bind(dialog, { header, accentHeader = false, closeValue = '', restoreFocus }) {
    const close = dialog.ownerDocument.createElement('button');
    close.className = 'gc-dialog-button gc-dialog-close';
    close.type = 'button';
    close.translate = false;
    dialog.classList.add('gc-dialog-window');
    header.classList.add('gc-dialog-window__header');
    header.toggleAttribute('data-gc-dialog-accent', accentHeader);
    header.append(close);
    const view = dialog.ownerDocument.defaultView;
    let observer, measuredWidth, measuredFooter, frame;
    const footerHeight = () => dialog.querySelector('.gc-dialog-window__footer')?.offsetHeight;
    const measure = () => {
      measuredWidth = dialog.clientWidth;
      measuredFooter = footerHeight();
      dialog.style.setProperty('--gc-dialog-info-height', dialog.getBoundingClientRect().height + 'px');
    };
    // Measure the collapsed layout in the new viewport without painting the intermediate state.
    function refit() {
      const notes = dialog.querySelectorAll(':is(.setting-description, .gc-level-slider__note):not([hidden])');
      if (!dialog.open || !notes.length) return;
      const body = dialog.querySelector('.gc-dialog-window__body');
      const scroll = body?.scrollTop;
      for (const note of notes) note.hidden = true;
      measure();
      for (const note of notes) note.hidden = false;
      if (body) body.scrollTop = scroll;
    }
    // Capture before the option or slider toggles its description.
    dialog.addEventListener('click', event => {
      if (!event.target.closest('button.setting-info, button.gc-level-slider__info')) return;
      if (!dialog.querySelector(':is(.setting-info, .gc-level-slider__info)[aria-expanded="true"]')) {
        measure();
        view.addEventListener('resize', refit);
        // A mobile viewport may settle at its final width after the resize event.
        observer ??= new view.ResizeObserver(() => {
          if (frame || (dialog.clientWidth === measuredWidth && footerHeight() === measuredFooter)) return;
          // Changing the dialog height inside its observer triggers an undelivered resize in WebKit.
          frame = view.requestAnimationFrame(() => { frame = undefined; refit(); });
        });
        observer.observe(dialog);
        // After rotation the footer can switch from one row to three after the first measurement.
        const footer = dialog.querySelector('.gc-dialog-window__footer');
        if (footer) observer.observe(footer);
      }
    }, true);
    close.addEventListener('click', () => dialog.close(closeValue));
    dialog.addEventListener('close', () => {
      if (!dialog.open) {
        view.removeEventListener('resize', refit);
        observer?.disconnect();
        view.cancelAnimationFrame(frame);
        frame = undefined;
        dialog.style.removeProperty('--gc-dialog-info-height');
        restoreFocus?.();
      }
    });
    return close;
  }

  function mount(dialog, {
    accentHeader = false, showHeading = true, headingId = dialog.id + '-title', restoreFocus,
  } = {}) {
    const doc = dialog.ownerDocument;
    const header = doc.createElement('div');
    header.translate = false;
    const title = doc.createElement('h2');
    title.id = headingId;
    title.hidden = !showHeading;
    header.append(title);
    const close = bind(dialog, { header, accentHeader, restoreFocus });
    close.autofocus = true;

    const footer = dialog.querySelector(':scope > [data-gc-dialog-footer]');
    footer?.remove();
    const body = doc.createElement('div');
    body.className = 'gc-dialog-window__body';
    body.tabIndex = 0;
    body.setAttribute('role', 'region');
    body.append(...dialog.childNodes);
    dialog.replaceChildren(header, body);
    if (footer) {
      footer.classList.add('gc-dialog-window__footer');
      const actions = [...footer.children];
      if (actions.length > 1 && actions.every(element => element.matches('button')) &&
          !footer.hasAttribute('data-gc-dialog-custom-actions')) {
        const group = doc.createElement('div');
        group.className = 'gc-dialog-window__actions';
        group.append(...actions);
        footer.append(group);
      }
      dialog.append(footer);
    }

    return {
      body,
      close,
      open() {
        dialog.showModal();
        body.scrollTop = 0;
      },
      render({ heading, closeLabel }) {
        title.textContent = heading;
        close.setAttribute('aria-label', closeLabel);
        for (const element of [dialog, body]) {
          if (showHeading) element.setAttribute('aria-labelledby', title.id);
          else {
            element.removeAttribute('aria-labelledby');
            element.setAttribute('aria-label', heading);
          }
        }
      },
    };
  }

  function mountConfirmation(dialog, {
    restoreFocus = opener => opener?.focus({ preventScroll: true }),
    beforeConfirm,
  } = {}) {
    const description = dialog.querySelector('[data-gc-confirmation-description]');
    const cancel = dialog.querySelector('[data-gc-confirmation-cancel]');
    const accept = dialog.querySelector('[data-gc-confirmation-accept]');
    let opener;
    const view = mount(dialog, {
      accentHeader: true,
      restoreFocus() {
        const source = opener;
        opener = undefined;
        requestAnimationFrame(() => {
          if (!dialog.open) restoreFocus(source);
        });
      },
    });
    dialog.setAttribute('data-gc-confirmation', '');
    dialog.setAttribute('aria-describedby', description.id);
    view.close.autofocus = false;
    cancel.autofocus = true;
    cancel.addEventListener('click', () => dialog.close());
    accept.addEventListener('click', () => {
      if (beforeConfirm?.() !== false) dialog.close('confirm');
    });

    return ({ opener: source, heading, closeLabel }) => {
      if (dialog.open) return;
      opener = source;
      dialog.returnValue = '';
      view.render({ heading, closeLabel });
      view.open();
    };
  }

  globalThis.GamesChestDialogWindow = Object.freeze({ bind, mount, mountConfirmation });
})();
