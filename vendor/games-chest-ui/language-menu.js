// Tile order in language-flags.png.
const flagLanguages = ['pl', 'en', 'de', 'es', 'fr', 'it', 'uk', 'ar', 'hi', 'zh'];
let nextListId = 0;

function setFlag(flag, code) {
  const tile = flagLanguages.indexOf(code.split('-')[0].toLowerCase());
  flag.hidden = tile < 0;
  if (tile >= 0) flag.style.backgroundPositionY = `${tile / (flagLanguages.length - 1) * 100}%`;
}

export function mountLanguageField(language, preferences) {
  const document = language.ownerDocument;
  const view = document.defaultView;
  const field = document.createElement('div');
  field.className = 'gc-game-header__language';
  function makeFlag() {
    const flag = document.createElement('span');
    flag.className = 'gc-game-header__language-flag';
    flag.setAttribute('aria-hidden', 'true');
    return flag;
  }

  const flag = makeFlag();
  field.append(language, flag);
  preferences.append(field);

  const list = document.createElement('div');
  if (typeof list.showPopover !== 'function') {
    const update = () => setFlag(flag, language.value);
    update();
    language.addEventListener('change', update);
    return update;
  }

  list.id = `gc-language-list-${++nextListId}`;
  list.className = 'gc-game-header__language-list';
  list.setAttribute('popover', 'auto');
  list.setAttribute('role', 'listbox');

  const trigger = document.createElement('button');
  trigger.className = 'gc-game-header__language-trigger';
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('popovertarget', list.id);
  trigger.setAttribute('aria-controls', list.id);
  const name = document.createElement('span');
  name.id = `${list.id}-name`;
  trigger.append(name);
  field.append(trigger, flag, list);
  language.hidden = true;

  function closeToTrigger() {
    list.hidePopover();
    trigger.focus({ preventScroll: true });
  }

  const options = [...language.options];
  const choices = options.map((option, index) => {
    const item = document.createElement('button');
    const marker = makeFlag();
    setFlag(marker, option.lang || option.value);
    item.type = 'button';
    item.dataset.languageValue = option.value;
    item.setAttribute('role', 'option');
    item.tabIndex = -1;
    item.lang = option.lang || option.value;
    const text = document.createElement('bdi');
    text.textContent = option.label;
    item.append(marker, text);
    item.addEventListener('click', () => {
      closeToTrigger();
      if (language.selectedIndex === index) return;
      language.selectedIndex = index;
      language.dispatchEvent(new view.Event('input', { bubbles: true }));
      language.dispatchEvent(new view.Event('change', { bubbles: true }));
    });
    list.append(item);
    return item;
  });

  function update() {
    const current = language.selectedOptions[0];
    const label = language.getAttribute('aria-label') || language.labels?.[0]?.textContent.trim() || language.title;
    const labelledBy = language.getAttribute('aria-labelledby');
    name.textContent = current?.label ?? label;
    name.lang = current?.lang || current?.value || '';
    trigger.disabled = language.disabled;
    setFlag(flag, name.lang);
    if (labelledBy) {
      trigger.setAttribute('aria-labelledby', `${labelledBy} ${name.id}`);
      list.setAttribute('aria-labelledby', labelledBy);
    } else if (label) {
      trigger.setAttribute('aria-label', current ? `${label}, ${current.label}` : label);
      list.setAttribute('aria-label', label);
    }
    choices.forEach((choice, index) => {
      const option = options[index];
      choice.disabled = option.disabled || Boolean(option.closest('optgroup')?.disabled);
      choice.setAttribute('aria-selected', String(index === language.selectedIndex));
    });
  }

  function positionList() {
    const anchor = trigger.getBoundingClientRect();
    const viewport = view.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? document.documentElement.clientHeight);
    const gap = 6;
    const below = bottom - anchor.bottom - gap;
    const above = anchor.top - top - gap;
    list.style.inlineSize = `${anchor.width}px`;
    const height = list.scrollHeight || choices.length * 44 + 12;
    const openAbove = below < height && above > below;
    const edge = openAbove ? anchor.top - gap : anchor.bottom + gap;
    list.style.left = `${anchor.left}px`;
    list.style.top = `${edge}px`;
    list.style.setProperty('--gc-language-list-space', `${Math.max(0, (openAbove ? above : below) - 4)}px`);
    list.toggleAttribute('data-open-above', openAbove);
  }

  list.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') positionList();
  });

  list.addEventListener('toggle', event => {
    const isOpen = event.newState === 'open';
    trigger.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      positionList();
      const selected = choices[language.selectedIndex];
      const first = selected?.disabled || !selected ? choices.find(choice => !choice.disabled) : selected;
      first?.focus();
      view.addEventListener('resize', positionList);
      view.addEventListener('scroll', positionList, { passive: true });
    } else {
      view.removeEventListener('resize', positionList);
      view.removeEventListener('scroll', positionList);
    }
  });

  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (!list.matches(':popover-open')) list.showPopover();
  });

  const collator = new Intl.Collator(undefined, { usage: 'search', sensitivity: 'base' });
  let search = '';
  let lastKeyTime = 0;
  list.addEventListener('keydown', event => {
    const enabled = choices.filter(choice => !choice.disabled);
    const index = enabled.indexOf(document.activeElement);
    let target;
    switch (event.key) {
      case 'Tab':
      case 'Escape':
        closeToTrigger();
        if (event.key === 'Escape') event.preventDefault();
        return;
      case 'ArrowDown': target = enabled[index + 1]; break;
      case 'ArrowUp': target = enabled[index - 1]; break;
      case 'Home': target = enabled[0]; break;
      case 'End': target = enabled.at(-1); break;
      default:
        if (event.key.length !== 1 || event.key === ' ' || event.ctrlKey || event.metaKey || event.altKey) return;
        search = (event.timeStamp - lastKeyTime < 500 ? search : '') + event.key;
        lastKeyTime = event.timeStamp;
        target = enabled.find(choice => collator.compare(choice.textContent.slice(0, search.length), search) === 0);
    }
    event.preventDefault();
    target?.focus();
  });

  language.addEventListener('change', update);
  update();
  return update;
}
