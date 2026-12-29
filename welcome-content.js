import { copy, rules } from './strings.js?v=0.65.0';

GamesChestWelcome.mount({
  game: 'poker',
  destination: document.querySelector('#avatar-settings .settings-body'),
  getTitle: language => (copy[language] ?? copy.en).help,
  getContent: language => (rules[language] ?? rules.en)[0],
});
