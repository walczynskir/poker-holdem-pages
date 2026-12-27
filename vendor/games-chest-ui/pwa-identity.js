// Take one snapshot at launch. Toggling fullscreen in a tab must not change its identity.
(() => {
  const installed = navigator.standalone || ['standalone', 'fullscreen', 'minimal-ui']
    .some(mode => matchMedia('(display-mode: ' + mode + ')').matches);
  const legacy = installed && new URL(location.href).searchParams.get('gc-app') !== '1';
  const link = document.querySelector('link[rel="manifest"]');

  function setManifest(language = 'pl') {
    const suffix = language === 'pl' ? '' : '-' + language;
    const path = (legacy ? 'manifest' : 'install') + suffix + '.webmanifest';
    if (link.getAttribute('href') !== path) link.setAttribute('href', path);
  }

  window.GamesChestPwaIdentity = { setManifest };
  if (!document.currentScript.hasAttribute('data-localized')) setManifest();
})();
