(() => {
  // The native range can emit input before a vertical pan starts. WebKit
  // can also send pointercancel on a tap, so follow the original touch.
  function guardTouch(input) {
    let touch;
    function finish(commit) {
      const pending = touch?.pending;
      touch = undefined;
      if (commit && pending !== undefined && pending !== input.value) {
        input.value = pending;
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      }
    }
    input.addEventListener('touchstart', event => {
      const point = event.changedTouches[0];
      touch = { x: point.clientX, y: point.clientY, value: input.value, scrolling: event.touches.length > 1 };
    }, { passive: true });
    input.addEventListener('input', event => {
      if (!touch) return;
      event.stopImmediatePropagation();
      touch.pending = input.value;
      input.value = touch.value;
    }, true);
    function track(event) {
      if (!touch || touch.scrolling) return;
      const point = event.changedTouches[0];
      const dx = Math.abs(point.clientX - touch.x);
      const dy = Math.abs(point.clientY - touch.y);
      if (Math.max(dx, dy) < 8) return;
      if (dx > dy) finish(true);
      else touch.scrolling = true;
    }
    input.addEventListener('touchmove', track, { passive: true });
    input.addEventListener('touchend', event => {
      track(event);
      if (!event.targetTouches.length) finish(!touch?.scrolling);
    });
    input.addEventListener('touchcancel', () => finish(false));
  }

  // Native positions start at min. Games only read and write their own IDs.
  function mount(root, { id, min = 1, outputId = id + '-value' }) {
    const doc = root.ownerDocument;
    function element(tag, className) {
      const node = doc.createElement(tag);
      node.className = 'gc-level-slider__' + className;
      return node;
    }
    const header = element('div', 'header');
    const caption = element('div', 'caption');
    const label = element('label', 'label');
    label.htmlFor = id;
    const output = element('output', 'value');
    output.id = outputId;
    output.htmlFor.add(id);
    output.setAttribute('aria-hidden', 'true');
    const info = element('button', 'info');
    info.type = 'button';
    info.classList.add('gc-dialog-button');
    info.textContent = 'ⓘ';
    const note = element('div', 'note');
    note.id = id + '-note';
    info.setAttribute('aria-controls', note.id);
    function expand(open) {
      note.hidden = !open;
      info.setAttribute('aria-expanded', String(open));
    }
    info.addEventListener('click', () => expand(note.hidden));
    root.closest('dialog')?.addEventListener('close', () => expand(false));
    const control = element('div', 'control');
    const track = element('div', 'track');
    track.setAttribute('aria-hidden', 'true');
    const input = element('input', 'range');
    input.type = 'range';
    input.id = id;
    input.min = String(min);
    input.step = '1';
    const valueBox = element('div', 'value-box');
    valueBox.translate = false;
    caption.append(label, valueBox);
    header.append(caption, info);
    control.append(track, input);
    root.classList.add('gc-level-slider');
    root.replaceChildren(header, control, note);

    let levels;
    function update() {
      const index = input.valueAsNumber - min;
      output.value = levels[index].label;
      input.setAttribute('aria-valuetext', output.value);
      track.style.setProperty('--gc-level-progress', (100 * index / (levels.length - 1)) + '%');
      Array.from(track.children).forEach((tick, i) => tick.toggleAttribute('data-filled', i <= index));
    }
    guardTouch(input);
    input.addEventListener('input', update);
    function set(options) {
      const { levels: choices, value, help, helpLabel } = options;
      const index = choices.findIndex(choice => choice.value === value);
      if (choices.length < 2 || index < 0 || new Set(choices.map(c => c.value)).size !== choices.length) {
        throw new RangeError('Expected distinct levels and a matching value');
      }
      levels = choices;
      label.replaceChildren(options.label);
      info.hidden = !help;
      info.setAttribute('aria-label', [helpLabel, label.textContent].filter(Boolean).join(' · '));
      note.replaceChildren(help || '');
      expand(false);
      // Reserve the widest translated value so a drag never moves the track.
      valueBox.replaceChildren(output, ...levels.map(level => {
        const size = element('span', 'size');
        size.setAttribute('aria-hidden', 'true');
        size.textContent = level.label;
        return size;
      }));
      input.max = String(min + levels.length - 1);
      input.valueAsNumber = index + min;
      track.replaceChildren(...levels.map(() => element('span', 'tick')));
      update();
    }
    return { set, input, get value() { return levels[input.valueAsNumber - min].value; } };
  }
  window.GamesChestLevelSlider = { mount };
})();
