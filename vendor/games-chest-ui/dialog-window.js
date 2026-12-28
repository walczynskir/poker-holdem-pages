/* Shared chrome for a native dialog. The caller supplies its content and actions. */
(() => {
  const scrollLabels = {
    pl: 'Przewiń w dół', en: 'Scroll down', de: 'Nach unten scrollen', es: 'Desplazar hacia abajo',
    fr: 'Faire défiler vers le bas', it: 'Scorri verso il basso', uk: 'Прокрутити вниз',
    ar: 'مرّر لأسفل', hi: 'नीचे स्क्रॉल करें', zh: '向下滚动',
  };

  function bindScrollButton(dialog, header, close) {
    const doc = dialog.ownerDocument;
    const view = doc.defaultView;
    const more = doc.createElement('button');
    more.type = 'button';
    more.className = 'gc-dialog-window__more';
    more.translate = false;
    more.textContent = '↓';
    more.hidden = true;
    let body, footer, regions, frame;

    // Use spare space in a standard action row. Never resize or cover the actions.
    function hasRoom() {
      if (!footer || footer.clientHeight < 44) return false;
      const group = footer.querySelector(':scope > :is(.gc-dialog-window__actions, .gc-new-game-dialog__actions)');
      if (!group || [...footer.children].some(el => el !== group && el !== more && el.offsetHeight)) return false;
      const bounds = footer.getBoundingClientRect();
      const rtl = view.getComputedStyle(footer).direction === 'rtl';
      return [...group.children].every(el => {
        if (!el.offsetWidth) return true;
        const rect = el.getBoundingClientRect();
        return (rtl ? bounds.right - rect.right : rect.left - bounds.left) >= 56;
      });
    }

    const remaining = region => region.scrollHeight - region.clientHeight - Math.max(0, region.scrollTop);
    function target() {
      return regions.find(region => region.clientHeight && remaining(region) > 1);
    }
    function update() {
      frame = undefined;
      if (!dialog.open) return;
      const next = target();
      if (!next && more === doc.activeElement) {
        if (!body.hasAttribute('tabindex')) body.tabIndex = -1;
        body.focus({ preventScroll: true });
      }
      // Reserve the header space at the end so scrolling cannot rewrap the title.
      more.hidden = !regions.some(region => region.clientHeight && region.scrollHeight > region.clientHeight + 1);
      more.style.visibility = next ? '' : 'hidden';
      if (more.hidden) return;
      const host = hasRoom() ? footer : header;
      if (more.parentNode !== host) {
        const focused = more === doc.activeElement;
        if (host === header) close.before(more);
        else footer.prepend(more);
        if (focused) more.focus({ preventScroll: true });
      }
    }
    function schedule() {
      if (!frame) frame = view.requestAnimationFrame(update);
    }
    more.addEventListener('click', () => {
      const next = target();
      if (next) next.scrollBy(0, Math.max(next.clientHeight / 2, next.clientHeight - 44));
    });

    const sizes = new view.ResizeObserver(schedule);
    function track() {
      sizes.disconnect();
      regions = [...body.querySelectorAll('[data-gc-dialog-scroll]'), body];
      for (const region of regions) {
        sizes.observe(region);
        for (const child of region.children) sizes.observe(child);
      }
      if (footer) sizes.observe(footer);
      schedule();
    }
    const changes = new view.MutationObserver(records => {
      if (records.some(record => record.type === 'childList')) track();
      else schedule();
    });
    function sync() {
      view.cancelAnimationFrame(frame);
      frame = undefined;
      sizes.disconnect();
      changes.disconnect();
      body?.removeEventListener('scroll', schedule, true);
      more.remove();
      if (!dialog.open) return;
      body = dialog.querySelector('.gc-dialog-window__body');
      if (!body) return;
      footer = dialog.querySelector('.gc-dialog-window__footer');
      const lang = dialog.closest('[lang]')?.lang.split('-')[0];
      more.setAttribute('aria-label', scrollLabels[lang] || scrollLabels.en);
      body.addEventListener('scroll', schedule, true);
      changes.observe(body, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ['hidden', 'open', 'class', 'style'] });
      track();
    }
    // bind() also serves custom shells that call showModal() themselves.
    new view.MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    if (dialog.open) sync();
  }

  function bind(dialog, { header, accentHeader = false, closeValue = '', restoreFocus }) {
    const close = dialog.ownerDocument.createElement('button');
    close.className = 'gc-dialog-button gc-dialog-close';
    close.type = 'button';
    close.translate = false;
    dialog.classList.add('gc-dialog-window');
    header.classList.add('gc-dialog-window__header');
    header.toggleAttribute('data-gc-dialog-accent', accentHeader);
    header.append(close);
    bindScrollButton(dialog, header, close);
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
