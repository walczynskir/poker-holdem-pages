(() => {
  function mount(container, { startId, onStart, dialog, optionsId, onOptions }) {
    const makeButton = (id, className, action) => {
      const button = container.ownerDocument.createElement('button');
      button.type = 'button';
      if (id) button.id = id;
      button.className = className;
      if (action) button.addEventListener('click', () => action(button));
      return button;
    };

    const start = makeButton(startId, 'gc-new-game__start primary gc-theme-action', onStart);
    const plus = container.ownerDocument.createElement('span');
    plus.className = 'gc-new-game__plus';
    plus.setAttribute('aria-hidden', 'true');
    plus.textContent = '＋';
    const caption = container.ownerDocument.createElement('span');
    caption.className = 'gc-new-game__label';
    caption.dir = 'auto';
    start.append(plus, caption);

    container.classList.add('gc-new-game');
    container.replaceChildren(start);
    const options = (optionsId || onOptions) && makeButton(optionsId, 'gc-new-game__options', onOptions);
    if (options) {
      options.setAttribute('aria-haspopup', 'dialog');
      options.setAttribute('aria-controls', dialog.id);
      container.append(options);
    }

    return function update({ label, startLabel = label, optionsLabel, confirmStart = false }) {
      caption.textContent = label;
      start.setAttribute('aria-label', startLabel);
      start.title = startLabel;
      if (confirmStart) {
        start.setAttribute('aria-haspopup', 'dialog');
        start.setAttribute('aria-controls', dialog.id);
      } else {
        start.removeAttribute('aria-haspopup');
        start.removeAttribute('aria-controls');
      }
      if (options) {
        options.setAttribute('aria-label', optionsLabel);
        options.title = optionsLabel;
      }
    };
  }

  globalThis.GamesChestNewGame = Object.freeze({ mount });
})();
