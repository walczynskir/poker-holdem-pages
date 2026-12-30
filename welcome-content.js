import { copy, quickGuide } from './strings.js?v=0.70.1';

GamesChestWelcome.mount({
  game: 'poker',
  destination: document.querySelector('#avatar-settings .settings-body'),
  getContent(language) {
    const turn = (quickGuide[language] ?? quickGuide.en).turn;
    return document.getElementById('table-stage').hidden
      ? (copy[language] ?? copy.en).landscapePrompt + ' ' + turn
      : turn;
  },
});
