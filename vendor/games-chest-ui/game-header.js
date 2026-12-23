import { mountLanguageField } from './language-menu.js';

export function mountGameHeader(header, { brand, language, theme, contrast, textSize }) {
  const document = header.ownerDocument;
  const preferenceLabels = [...header.querySelectorAll('.gc-preference-label')];
  const identity = document.createElement('div');
  identity.className = 'gc-game-header__identity';
  brand.classList.add('gc-game-header__brand');
  identity.append(brand);

  if (contrast || textSize) {
    const accessibility = document.createElement('div');
    accessibility.className = 'gc-game-header__accessibility';
    if (contrast) {
      contrast.setAttribute('data-gc-contrast', '');
      accessibility.append(contrast);
    }
    if (textSize) {
      textSize.classList.add('gc-game-header__text-size');
      accessibility.append(textSize);
    }
    identity.append(accessibility);
  }

  header.classList.add('gc-theme-header', 'gc-game-header');
  header.replaceChildren(identity);
  let updateLanguage = () => {};
  if (language || theme) {
    const preferences = document.createElement('div');
    preferences.className = 'gc-theme-preferences gc-preference-fields';
    preferences.append(...preferenceLabels);
    if (language) updateLanguage = mountLanguageField(language, preferences);
    if (theme) preferences.append(theme);
    header.append(preferences);
  }
  return updateLanguage;
}

function mountMarkedHeader(header) {
  const brand = header.querySelector('[data-gc-header-brand]');
  const language = header.querySelector('.gc-preference-fields select');
  const theme = header.querySelector('.gc-theme-trigger');
  const contrast = header.querySelector('[data-gc-contrast]');
  const textSize = header.querySelector('[data-gc-header-text-size]');
  const actions = header.querySelector('[data-gc-header-actions]');
  const details = header.querySelector('[data-gc-header-details]');
  const updateLanguage = mountGameHeader(header, { brand, language, theme, contrast, textSize });
  if (actions) header.querySelector('.gc-game-header__identity').append(actions);
  if (details) header.append(details);
  if (language) {
    const observer = new MutationObserver(updateLanguage);
    observer.observe(header.ownerDocument.documentElement, { attributeFilter: ['lang'] });
    observer.observe(language, { attributeFilter: ['aria-label', 'aria-labelledby', 'title', 'disabled'] });
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-gc-game-header]').forEach(mountMarkedHeader);
  });
}
