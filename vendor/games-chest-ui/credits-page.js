(() => {
  const script = document.currentScript;
  const root = document.documentElement;
  const copy = {
    pl: ['Autorzy i licencje', 'Wróć do gry'],
    en: ['Credits and licenses', 'Back to game'],
    de: ['Mitwirkende und Lizenzen', 'Zurück zum Spiel'],
    es: ['Créditos y licencias', 'Volver al juego'],
    fr: ['Crédits et licences', 'Revenir au jeu'],
    it: ['Crediti e licenze', 'Torna al gioco'],
    uk: ['Автори й ліцензії', 'Повернутися до гри'],
    ar: ['المساهمون والتراخيص', 'العودة إلى اللعبة'],
    hi: ['श्रेय और लाइसेंस', 'खेल पर लौटें'],
    'zh-Hans': ['制作人员与许可', '返回游戏'],
  };

  function readPreferences(source) {
    if (!source) return null;
    const [key, property] = source.split(' ');
    try {
      const storage = JSON.parse(localStorage.getItem(key));
      return property ? storage?.[property] : storage;
    } catch {
      return null;
    }
  }

  function applyPreferences() {
    const preferences = readPreferences(script.dataset.gcCreditsPreferences)
      ?? readPreferences(script.dataset.gcCreditsFallback) ?? {};
    const legacySage = script.hasAttribute('data-gc-credits-legacy-sage');
    const themes = new Set([
      'classic', 'porcelain', 'ink', 'ukraine', 'sage', 'aurora', 'forma', 'energy',
      'tangerine', 'navy', 'studio', 'garden', 'tropics', 'beach', 'orange-grove',
      'copper', 'starry-sky', 'contrast',
    ]);
    const aliases = {
      sage: legacySage ? 'classic' : 'sage',
      herbal: 'sage',
      'night-sky': script.dataset.gcCreditsNight || 'navy',
      andromeda: 'starry-sky',
      'tangerine-grove': 'orange-grove',
    };
    const id = Object.hasOwn(aliases, preferences.theme) ? aliases[preferences.theme] : preferences.theme;
    const palette = preferences.contrast === true ? 'contrast' : themes.has(id) ? id : 'classic';
    const requested = new URLSearchParams(location.search).get('lang');
    const [language] = [requested, preferences.language, root.lang, 'pl'].filter(code => Object.hasOwn(copy, code));

    root.lang = language;
    root.dir = language === 'ar' ? 'rtl' : 'ltr';
    root.dataset.theme = palette;
    root.dataset.gcPalette = palette;
    root.toggleAttribute('data-large-text', preferences.large === true);
  }

  if (!script.hasAttribute('data-gc-credits-local-preferences')) applyPreferences();

  const generated = root.hasAttribute('data-gc-credits-page');
  const initialLanguage = root.lang;
  document.addEventListener('DOMContentLoaded', () => {
    const title = document.querySelector('[data-gc-credits-heading]');
    const links = document.querySelectorAll('[data-gc-back-link]');
    function render() {
      const language = generated ? root.lang : initialLanguage;
      const [heading, back] = Object.hasOwn(copy, language) ? copy[language] : copy.pl;
      for (const link of links) if (link.textContent !== back) link.textContent = back;
      if (title) {
        if (title.textContent !== heading) title.textContent = heading;
        const game = title.dataset.gcCreditsHeading;
        document.title = game ? heading + ' · ' + game : heading;
      }
    }
    render();
    if (generated) {
      new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['lang'] });
    }
  }, { once: true });
})();
