// The caller commits the new state immediately. Only the flight layer is transient.
globalThis.GamesChestCardMotion = (() => {
  const duration = { move: 220, collect: 320, flip: 300, deal: 280, return: 170, undo: 210, redo: 210, finish: 230 };

  // A newly exposed reserve card has no separate DOM node before the move.
  function captureBack(node, { secondary = false } = {}) {
    if (!node) return null;
    const copy = GamesChestPlayingCard.face({}, 'back');
    copy.toggleAttribute('data-gc-secondary-back', secondary);
    return { rect: node.getBoundingClientRect(), copy };
  }

  function capture(node) {
    if (!node) return null;
    const face = node.matches('.gc-playing-card') ? node : node.querySelector('.gc-playing-card');
    // solitaire-board draws its stock with CSS and puts faces inside card buttons.
    const shell = face?.classList.contains('gc-pc-solitaire') && face.parentElement?.closest('.playing-card');
    const rect = (shell || face || node).getBoundingClientRect();
    if (!face && node.matches('.stock-card.has-stock')) {
      return captureBack(node, { secondary: node.classList.contains('second-deck-back') });
    }
    if (!face && node.matches('.playing-card.empty, .gc-solitaire-empty')) {
      // Re-rendering replaces the empty slot before the card arrives. Keep its
      // themed surface in the inert layer, without copying controls or focus.
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      const copy = node.ownerDocument.createElement('span');
      copy.className = 'gc-card-motion-slot';
      const marker = node.querySelector(':scope > .gc-pile-marker');
      if (marker) {
        const symbol = marker.cloneNode(true);
        const ink = marker.ownerDocument.defaultView.getComputedStyle(marker);
        symbol.style.fontSize = ink.fontSize;
        symbol.style.lineHeight = ink.lineHeight;
        symbol.style.opacity = ink.opacity;
        copy.append(symbol);
      } else {
        copy.textContent = node.textContent;
      }
      for (const prop of ['backgroundColor', 'border', 'borderRadius', 'boxShadow', 'color', 'font', 'opacity']) {
        copy.style[prop] = style[prop];
      }
      // Only "under" uses this surface. It must never fly as a card.
      return { rect, slot: copy };
    }
    const copy = face?.cloneNode(true);
    if (copy) {
      copy.removeAttribute('id');
      copy.removeAttribute('data-gc-motion-pending');
      copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
      const style = face.ownerDocument.defaultView.getComputedStyle(shell || face);
      if (!shell) copy.style.boxShadow = style.boxShadow;
      copy.style.borderRadius = style.borderRadius;
      const index = face.querySelector('.gc-pc-index');
      if (index) copy.style.setProperty('--gc-index-size', index.ownerDocument.defaultView.getComputedStyle(index).fontSize);
      const mark = face.querySelector('.gc-pc-mark')?.getBoundingClientRect();
      if (mark) copy.style.setProperty('--gc-card-exposed', (face.dataset.gcEdge === 'top' ? mark.height : mark.width) + 'px');
    }
    const slot = face?.parentElement;
    if (copy && slot?.matches('.gc-solitaire-slot[data-gc-count]') && copy.classList.contains('gc-pc-solitaire')) {
      // The face flies without its counter, but the rank must keep the same clearance.
      return { rect, copy, count: slot.dataset.gcCount, depth: slot.dataset.gcPileDepth };
    }
    return { rect, copy };
  }

  function mount(root, { enabled = true } = {}) {
    const doc = root.ownerDocument;
    const win = doc.defaultView;
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)');
    const events = new AbortController();
    let current;
    const active = () => enabled && !reduced.matches && !doc.hidden && !events.signal.aborted && !!win.Element.prototype.animate;
    function cancel() {
      if (!current) return;
      const { layer, animations, hidden } = current;
      current = null;
      layer.remove();
      for (const face of hidden) face.removeAttribute('data-gc-motion-pending');
      for (const animation of animations) animation.cancel();
    }

    function position(rect) {
      const el = doc.createElement('div');
      el.className = 'gc-card-flight';
      const { left, top, width, height } = rect;
      Object.assign(el.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
      return el;
    }

    function readCard(node, zone) {
      if (!node) return null;
      const face = node.matches('.gc-playing-card') ? node : node.querySelector('.gc-playing-card');
      const snapshot = zone.back ? captureBack(node) : capture(node);
      if (!snapshot?.copy) return null;
      const { rect, copy } = snapshot;
      copy.removeAttribute('data-state');
      copy.removeAttribute('data-note');
      // Keep the indices and artwork in place when leaving the table container.
      if (face && !zone.back) {
        const parts = '.gc-pc-art, .gc-pc-corner';
        const originals = face.querySelectorAll(parts);
        copy.querySelectorAll(parts).forEach((part, i) => {
          part.style.transform = win.getComputedStyle(originals[i]).transform;
        });
      }
      // A bounding box encloses the rotated card. Rotate its actual dimensions
      // on the flight, independently of any face-down flip.
      const frame = face?.closest('.gc-hand-slot') || node;
      const style = win.getComputedStyle(frame);
      const matrix = new win.DOMMatrix(style.transform === 'none' ? undefined : style.transform);
      const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI + (parseFloat(style.rotate) || 0);
      const sideways = zone.back && rect.width > rect.height;
      const width = sideways ? rect.height : angle ? frame.offsetWidth : rect.width;
      const height = sideways ? rect.width : angle ? frame.offsetHeight : rect.height;
      return {
        rect: { width, height, left: rect.left + (rect.width - width) / 2, top: rect.top + (rect.height - height) / 2 },
        angle: sideways ? 90 : angle, copy, target: zone.stack ? null : face || node
      };
    }

    // Match opaque identities independently of sorting. A short fan of backs
    // can represent many cards. Read each changed zone on its side of render().
    function indexZones(zones) {
      const positions = new Map();
      for (const zone of zones) {
        let nodes;
        const read = i => {
          nodes ??= Array.from(zone.nodes());
          return readCard(nodes[Math.min(i, nodes.length - 1)], zone);
        };
        zone.cards.forEach((id, i) => positions.set(id, { zone, i, read: () => read(i) }));
      }
      return positions;
    }

    function transition(before, after, render, { mode = 'move', dealer, durationMs } = {}) {
      cancel();
      if (!active()) {
        render();
        return Promise.resolve();
      }
      const previous = indexZones(before);
      const next = indexZones(after);
      const changes = [];
      for (const [id, dest] of next) {
        const src = previous.get(id);
        if (!dealer && (!src || (src.zone.id === dest.zone.id && !!src.zone.back === !!dest.zone.back))) continue;
        changes.push({ src, dest, from: dealer ? null : src.read() });
      }
      // Render exactly once, synchronously, even with no visible transfers.
      render();
      if (!changes.length) return Promise.resolve();
      let origin;
      if (dealer) {
        const node = dealer();
        if (!node) return Promise.resolve();
        origin = captureBack(node);
        const { rect } = origin;
        const width = Math.min(42, Math.max(22, rect.height));
        origin.rect = { width, height: width * 1.48, left: rect.left + (rect.width - width) / 2,
          top: rect.top + (rect.height - width * 1.48) / 2 };
        // One circuit per card, in the physical seat order supplied by the game.
        changes.sort((a, b) => a.dest.i - b.dest.i);
      } else if (mode === 'collect') {
        changes.sort((a, b) => a.src.i - b.src.i);
      }
      const moves = changes.map(({ src, dest, from }) => ({
        from: origin || from, to: dest.read(), flip: (dealer ? true : !!src.zone.back) !== !!dest.zone.back
      }));
      return play(moves, mode, { durationMs });
    }

    // A new move supersedes its predecessor. A resize only ends the flight,
    // the committed result still belongs to the same position.
    let presentation = 0;
    async function playSolitaire(moves, mode, { result, onWin, onLoss } = {}) {
      const turn = ++presentation;
      await play(moves, result === 'won' ? 'finish' : mode);
      if (turn !== presentation || events.signal.aborted) return;
      if (result === 'won') onWin?.();
      if (result === 'lost' && !doc.querySelector('dialog[open]')) onLoss?.();
    }

    function dealSolitaire({ groups, stock, reserve, reserveCount = 1 }) {
      ++presentation;
      cancel();
      if (!active() || doc.querySelector('dialog[open]')) return Promise.resolve();
      // Deal across one band of columns at a time (e.g. 7 + 6 on a phone).
      // Slot stride can differ between short and tall piles in the same band.
      const targets = groups.flatMap(group => {
        const piles = Array.from(group.querySelectorAll('.gc-solitaire-pile'), pile => ({
          row: Math.round(pile.getBoundingClientRect().top),
          slots: pile.querySelectorAll('.gc-solitaire-slot:not(.gc-solitaire-empty)')
        }));
        return piles.flatMap(({ row, slots }) => Array.from(slots, (to, depth) => ({ row, depth, to })))
          .sort((a, b) => a.row - b.row || a.depth - b.depth).map(item => item.to);
      });
      if (!targets.length) return Promise.resolve();
      const from = captureBack(stock || targets[0]);
      if (!stock) {
        const bounds = root.getBoundingClientRect();
        const { width, height } = from.rect;
        from.rect = { width, height, left: bounds.left + (bounds.width - width) / 2,
          top: bounds.top + (bounds.height - height) / 2 };
      }
      const moves = [];
      if (reserve && reserveCount > 0) {
        // Only the top face exists in the DOM. Keep the backs underneath it
        // until that face lands, without asking the game for any hidden ranks.
        const back = captureBack(reserve);
        back.coveredBy = reserve.querySelector('.gc-playing-card');
        for (let i = 1; i < reserveCount; i++) moves.push({ from, to: back });
        moves.push({ from, to: reserve, flip: true });
      }
      for (const to of targets) moves.push({ from, to, flip: !to.querySelector('.gc-pc-back') });
      return play(moves, 'deal');
    }

    async function play(moves, mode = 'move', { durationMs = duration[mode] } = {}) {
      cancel();
      if (!active() || !moves.length) return;
      if (!Object.hasOwn(duration, mode)) throw new TypeError('Unknown card motion');
      if (!Number.isFinite(durationMs) || durationMs < 0) throw new RangeError('Invalid flight duration');
      const layer = doc.createElement('div');
      layer.className = 'gc-card-motion';
      layer.dataset.motion = mode;
      layer.inert = true;
      layer.setAttribute('aria-hidden', 'true');
      const animations = [], hidden = new Set();
      const batch = current = { layer, animations, hidden };
      try {
        // Measure the whole group before inserting any clones or hiding faces.
        const flights = moves.map(({ from, to, under, flip = mode === 'flip' }) => ({
          start: from?.rect ? from : capture(from), end: to?.rect ? to : capture(to), flip, under,
          target: to?.rect ? to.target : to?.matches('.gc-playing-card') ? to : to?.querySelector('.gc-playing-card')
        }));
        // Seven cards in flight for a 40-card deal. Bound the wait for larger packs.
        const covered = new Map();
        const dealStep = Math.min(40, 1600 / Math.max(1, flights.length - 1));
        let delay = 0;
        for (const [i, { start, end, flip, target, under }] of flights.entries()) {
          if (!start || !end || !(start.copy || end.copy)) continue;
          const a = start.rect, b = end.rect;
          if (!a.width || !a.height || !b.width || !b.height) continue;
          const surface = under?.copy ?? under?.slot;
          if (surface) {
            const base = position(b);
            if (under.count !== undefined) {
              base.classList.add('gc-solitaire-slot');
              base.style.setProperty('--gc-slot-size', b.width + 'px');
              base.dataset.gcCount = under.count;
              if (under.depth !== undefined) base.dataset.gcPileDepth = under.depth;
            }
            base.append(surface.cloneNode(true));
            // Stationary cards stay in pile order below the positive z-indices of flights.
            layer.append(base);
          }
          const flight = position(b);
          // A game can replace a captured face when multiple cards share a destination.
          if (end.count !== undefined) flight.dataset.gcMotionCounted = '';
          const turn = flip && start.copy && end.copy;
          if (turn) flight.append(start.copy.cloneNode(true), end.copy);
          else {
            const art = mode === 'finish' ? start.copy || end.copy : end.copy || start.copy;
            const copy = art.cloneNode(true);
            if (mode === 'finish' && copy.dataset.gcEdge) copy.dataset.gcEdge = 'center';
            flight.append(copy);
          }
          layer.append(flight);
          if (target) hidden.add(target);
          const x = a.left + a.width / 2 - b.left - b.width / 2;
          const y = a.top + a.height / 2 - b.top - b.height / 2;
          const angle = start.angle || 0;
          const turnBy = (end.angle || 0) - angle;
          const transform = (progress, lift) => {
            const t = 1 - progress;
            return 'translate3d(' + x * t + 'px,' + (y * t - lift) + 'px,0)' +
              ' rotate(' + (angle + progress * turnBy) + 'deg) scale(' + (progress + t * a.width / b.width) + ',' + (progress + t * a.height / b.height) + ')';
          };
          const lift = Math.min(12, Math.hypot(x, y) * .05, Math.min(a.top, b.top) * .35);
          // Waiting cards stay in their original pile order. Each departing card
          // then travels above the previous ones, also on a shared destination.
          const zIndex = flights.length + i + 1;
          flight.style.zIndex = flights.length - i;
          flight.style.transform = transform(0, 0);
          if (mode === 'deal' && start.copy?.classList.contains('gc-pc-back')) flight.style.visibility = 'hidden';
          const frames = [0, .5, 1].map(t => ({
            transform: transform(t, t === .5 ? Math.max(0, lift) : 0), zIndex, visibility: 'visible'
          }));
          const timing = { duration: durationMs, delay, easing: 'cubic-bezier(.25,.55,.3,1)', fill: 'forwards' };
          const travel = flight.animate(frames, timing);
          animations.push(travel);
          if (end.coveredBy) {
            if (!covered.has(end.coveredBy)) covered.set(end.coveredBy, []);
            covered.get(end.coveredBy).push(flight);
          }
          if (mode === 'deal' && target) {
            // Hand each card back as it lands, avoiding a whole-board repaint at the end.
            travel.finished.then(() => {
              if (current !== batch) return;
              target.removeAttribute('data-gc-motion-pending');
              hidden.delete(target);
              covered.get(target)?.forEach(back => back.remove());
              flight.remove();
            }, () => {});
          }
          if (turn && mode === 'deal') {
            // Keep the paper opaque. Repeated edge-on flips expose the table in flashes.
            const [back, face] = flight.children;
            face.style.transform = 'none';
            animations.push(
              back.animate([{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0, offset: .94 }, { opacity: 0 }], timing),
              face.animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .8 }, { opacity: 1 }], timing)
            );
          } else if (turn) {
            for (const [k, side] of Array.from(flight.children).entries()) {
              const angle = k ? -180 : 0;
              // Explicitly switch sides at 90° for WebKit's separately composited indices.
              animations.push(side.animate([0, .5, .5, 1].map((t, j) => ({
                transform: 'rotateY(' + (angle + t * 180) + 'deg)', offset: t,
                opacity: j < 2 ? 1 - k : k
              })), timing));
            }
          }
          if (mode === 'deal') delay += dealStep;
          if (mode === 'finish') delay += Math.max(55, 190 * .87 ** i);
        }
        for (const face of hidden) face.setAttribute('data-gc-motion-pending', '');
        (doc.fullscreenElement || doc.body).append(layer);
        await Promise.allSettled(animations.map(animation => animation.finished));
      } finally {
        if (current === batch) cancel();
      }
    }

    const listen = (node, type) => node.addEventListener(type, cancel, { signal: events.signal, capture: true });
    listen(win, 'resize');
    listen(win, 'scroll');
    listen(doc, 'fullscreenchange');
    listen(doc, 'visibilitychange');
    listen(reduced, 'change');
    listen(root, 'pointerdown');
    listen(root, 'keydown');
    return {
      capture, captureBack, play, transition, cancel, dealSolitaire, playSolitaire,
      setEnabled(value) { enabled = !!value; if (!enabled) cancel(); },
      destroy() { cancel(); events.abort(); }
    };
  }
  return { mount };
})();
