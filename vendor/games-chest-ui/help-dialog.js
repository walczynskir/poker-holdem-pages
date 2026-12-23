/* Games provide the translated help content and labels. */
(() => {
  function mount(dialog, {
    opener, beforeOpen, restoreFocus = () => opener.focus({ preventScroll: true }),
  }) {
    const dialogWindow = GamesChestDialogWindow.mount(dialog, { accentHeader: true, restoreFocus });
    dialog.classList.add('gc-help-dialog');
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-controls', dialog.id);
    opener.addEventListener('click', () => {
      beforeOpen?.();
      dialogWindow.open();
    });
    return dialogWindow.render;
  }

  globalThis.GamesChestHelpDialog = Object.freeze({ mount });
})();
