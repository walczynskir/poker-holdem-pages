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

  // Only an explicit options request may offer a replay or read edited rules.
  const dealCopy = {
    pl: ['Powtórz', 'Powtórz rozdanie', '„Powtórz” przywraca początkowy układ kart i zasady tego rozdania.', 'Powtórzenie nie liczy się jako przegrana.', 'Powtórka rozpoczyna nową partię z tym samym układem kart i zasadami.'],
    en: ['Replay', 'Replay deal', 'Replay restores the original cards and rules of this deal.', 'Replaying does not count as a loss.', 'Replay starts a new game with the same cards and rules.'],
    de: ['Wiederholen', 'Partie wiederholen', 'Wiederholen stellt die ursprünglichen Karten und Regeln dieser Partie wieder her.', 'Die Wiederholung zählt nicht als Niederlage.', 'Wiederholen startet eine neue Partie mit denselben Karten und Regeln.'],
    es: ['Repetir', 'Repetir reparto', 'Repetir recupera las cartas iniciales y las reglas de esta partida.', 'Repetir no cuenta como derrota.', 'Repetir inicia otra partida con las mismas cartas y reglas.'],
    fr: ['Rejouer', 'Rejouer la donne', 'Rejouer rétablit les cartes et les règles initiales de cette donne.', 'Rejouer ne compte pas comme une défaite.', 'Rejouer lance une nouvelle partie avec les mêmes cartes et les mêmes règles.'],
    it: ['Rigioca', 'Rigioca la mano', 'Rigioca ripristina le carte e le regole iniziali della mano.', 'Rigiocare non conta come sconfitta.', 'Rigioca avvia una nuova partita con le stesse carte e regole.'],
    uk: ['Повторити', 'Повторити роздачу', 'Повторення відновлює початкове розташування карт і правила цієї роздачі.', 'Повторення не зараховується як поразка.', 'Повтор починає нову партію з тим самим розкладом і правилами.'],
    ar: ['إعادة', 'إعادة التوزيعة', 'تعيد الإعادة ترتيب الأوراق الأصلي وقواعد هذه التوزيعة.', 'لا تُحسب الإعادة خسارة.', 'تبدأ الإعادة لعبة جديدة بنفس توزيع الأوراق والقواعد.'],
    hi: ['दोहराएँ', 'यही बाज़ी दोहराएँ', 'दोहराने पर इस बाज़ी के शुरुआती पत्ते और नियम वापस आ जाते हैं।', 'दोहराना हार नहीं माना जाता।', 'दोहराने पर उन्हीं पत्तों और नियमों के साथ नया खेल शुरू होता है।'],
    'zh-Hans': ['重玩', '重玩本局', '重玩会恢复本局最初的牌序和规则。', '重玩不计为失败。', '重玩会以相同的牌序和规则开始新的一局。'],
  };
  const replayLabel = language => (dealCopy[language] ?? dealCopy.en)[1];

  function mountSolitaire(dialog, { pending, prepare, onDeal, onReplay, keepSession = false } = {}) {
    const doc = dialog.ownerDocument;
    const body = dialog.querySelector('.gc-new-game-dialog__body');
    const actions = dialog.querySelector('.gc-new-game-dialog__actions');
    const primary = actions.querySelector('button.primary');
    const warning = body.querySelector('[data-gc-dialog-warning]');
    const rules = body.querySelectorAll('[data-gc-deal-rules]');
    const replay = doc.createElement('button');
    replay.type = 'button';
    replay.className = 'gc-dialog-button';
    replay.id = 'restart-deal';
    replay.dataset.gcReplay = '';
    replay.translate = false;
    replay.hidden = true;
    primary.before(replay);
    const description = doc.createElement('p');
    description.id = dialog.id + '-replay';
    description.dataset.gcDialogDescription = '';
    description.translate = false;
    description.hidden = true;
    body.prepend(description);
    const show = mount(dialog, { sharedWindow: true });
    let configured = false;

    // Keep New Game as the form's default submitter, including Enter in a rules field.
    replay.addEventListener('click', () => {
      if (!configured || replay.hidden || !dialog.open) return;
      if (onReplay) onReplay();
      else dialog.close('replay');
    });
    function open({ options = false, canReplay = true, ...args } = {}) {
      if (dialog.open) return;
      configured = options;
      for (const section of rules) section.hidden = !options;
      if (pending && warning) warning.hidden = !pending();
      if (options) prepare?.();
      const [short, full, note, exception, fresh] = dealCopy[doc.documentElement.lang] ?? dealCopy.en;
      replay.textContent = short;
      replay.setAttribute('aria-label', full);
      replay.hidden = description.hidden = !options || !canReplay;
      description.textContent = keepSession ? (warning?.hidden ? note : note + ' ' + exception) : fresh;
      show(args);
      body.scrollTop = 0;
    }
    if (onDeal) {
      dialog.addEventListener('close', () => {
        if (dialog.open) return;
        if (dialog.returnValue === 'replay' && !replay.hidden) onDeal('replay');
        else if (dialog.returnValue === primary.value) onDeal(configured ? 'new' : 'quick');
      });
    }
    if (!onDeal) return { open };
    return {
      open,
      onStart: opener => pending() ? open({ opener }) : onDeal('quick'),
      onOptions: opener => open({ opener, options: true }),
    };
  }

  // Session-based solitaires replay from their persisted starting deck, never from live piles.
  function replayMatch({ cards, rules, variant }, resume) {
    return resume({ id: crypto.randomUUID(), cards: cards.slice(), rules, variant, moves: [], cursor: 0 });
  }

  globalThis.GamesChestNewGameDialog = Object.freeze({ mount, mountSolitaire, replayLabel, replayMatch });
})();
