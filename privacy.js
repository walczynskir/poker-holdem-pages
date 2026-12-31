import { copy } from './strings.js?v=0.70.1';
import { lesson } from './lessons.js?v=0.76.0';

const requested = new URLSearchParams(location.search).get('lang');
const language = Object.hasOwn(copy, requested) ? requested : 'pl';
const l = (key, ...args) => lesson(language, key, ...args);
const labels = copy[language];
document.documentElement.lang = language;
document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
document.title = labels.privacy + ' · Texas Hold’em';
const sections = {
  back: l('returnGame'), title: labels.privacy, device: l('device'), local: l('local')+' '+l('styleStorage'),
  optional: l('optional'),
  events: [l('preview'), l('where', 'holdem.games-chest.com/', l('accept')), l('events')].join(' '),
  purpose: l('purpose') + ' ' + l('visits'), policy: l('policy'), revoke: l('revoke', labels.analytics),
};
for (const [id, text] of Object.entries(sections)) document.getElementById(id).textContent = text;
