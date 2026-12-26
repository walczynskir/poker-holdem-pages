// Display already sorted cards. IDs, actions and the selected set belong to the game.
globalThis.GamesChestCardHand = (() => {
  const bound = new WeakSet();
  function bind(holder) {
    bound.add(holder);
    holder.addEventListener('keydown', event => {
      const current = event.target.closest('.gc-hand-slot');
      if (!current) return;
      const row = current.parentNode;
      const index = Array.from(row.children).indexOf(current);
      const vertical = event.key === 'ArrowUp' ? row.previousElementSibling :
        event.key === 'ArrowDown' ? row.nextElementSibling : null;
      const target = vertical ? vertical.children[Math.min(index,vertical.childElementCount-1)] :
        event.key === 'ArrowLeft' ? current.previousElementSibling :
        event.key === 'ArrowRight' ? current.nextElementSibling : null;
      if (!target) return;
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? 'previousElementSibling' : 'nextElementSibling';
      let next = target;
      while (next?.disabled) next = next[direction];
      next?.focus({preventScroll:true});
    });
    let drag;
    function clear() {
      drag?.over?.removeAttribute('data-pointed');
      drag = null;
    }
    holder.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      clear();
      const slot = event.target.closest('button.gc-hand-slot:enabled');
      if (!slot) return;
      drag = { start:event.clientX, id:event.pointerId, slot };
      slot.setPointerCapture(event.pointerId);
    });
    holder.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && Math.abs(event.clientX - drag.start) < 6) return;
      drag.moved = true;
      const slot = document.elementFromPoint(event.clientX,event.clientY)?.closest('button.gc-hand-slot:enabled');
      drag.over?.removeAttribute('data-pointed');
      drag.over = slot && holder.contains(slot) ? slot : null;
      drag.over?.setAttribute('data-pointed','');
    });
    holder.addEventListener('pointercancel', clear);
    holder.addEventListener('click', event => {
      if (!event.detail || !drag?.moved) return clear();
      event.preventDefault();
      event.stopImmediatePropagation();
      const target = drag.over;
      clear();
      if (target?.isConnected) target.click();
    }, true);
  }

  function render(holder, cards, {layout = 'fan', face = 'hand', onChoose, focusId, capacity = cards.length} = {}) {
    holder.classList.add('gc-card-hand');
    if (!bound.has(holder)) bind(holder);
    // Keep the selected number of tracks through the last trick and between deals.
    // Empty rows reserve the same responsive space without creating any controls.
    const two = layout === 'rows';
    const shortHand = face === 'auto' && (cards.length === 2 || cards.length === 3);
    const full = face === 'full' || shortHand;
    holder.toggleAttribute('data-gc-full-faces', full);
    holder.dataset.layout = two ? 'rows' : 'fan';
    const split = Math.ceil(cards.length / 2);
    const groups = two ? [cards.slice(0,split),cards.slice(split)] : [cards];
    // A fixed deal capacity would cover the pips on the last few cards.
    const reserved = two ? Math.ceil(capacity / 2) : capacity;
    const max = Math.max(2, groups[0].length, shortHand ? 0 : reserved);
    holder.style.setProperty('--gc-gaps',max - 1);
    let focus;
    holder.replaceChildren(...groups.map(group => {
      const row = document.createElement('div');
      row.className = 'gc-hand-row';
      group.forEach((card, i) => {
        const slot = document.createElement(onChoose ? 'button' : 'span');
        slot.className = 'gc-hand-slot';
        slot.dataset.card = card.id;
        if (onChoose) {
          slot.type = 'button';
          slot.disabled = !!card.disabled;
          slot.setAttribute('aria-label',card.label);
          if (card.selected !== undefined) slot.setAttribute('aria-pressed',String(card.selected));
          if (card.expanded !== undefined) slot.setAttribute('aria-expanded', String(card.expanded));
          slot.onclick = () => onChoose(card.id);
          if (card.id === focusId) focus = slot;
        }
        if (card.highlight) slot.setAttribute('data-highlight','');
        slot.append(GamesChestPlayingCard.face(card, full ? 'full' : 'hand', { exposed: i === group.length - 1 }));
        const offset = i - (group.length - 1) / 2;
        const t = 2 * offset / (max - 1);
        slot.style.setProperty('--gc-offset', offset);
        slot.style.setProperty('--gc-angle', t * (two ? 3 : 6) + 'deg');
        slot.style.setProperty('--gc-rise', t * t);
        row.append(slot);
      });
      return row;
    }));
    focus?.focus({preventScroll:true});
  }
  return { render };
})();
