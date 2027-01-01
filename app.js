import { poker, forfeit, settlement as pokerSettlement } from './economy.js?v=0.81.0';
import { renderEconomy, economyText } from './economy-view.js?v=0.81.0';
import { renderValues } from './action-view.js?v=0.81.0';
import { handHistory, recentHands, retainedHands, settlement } from './move-history.js?v=0.65.1';
import { mountMoveHistory } from './history-view.js?v=0.81.0';
import { mountResults, playerWallet } from './results-view.js?v=0.81.0';
import { mergeResults, restoreRecords, validResults } from './results.js?v=0.81.0';
import { createGameAnalytics, mountAnalyticsDialog } from './vendor/games-chest-ui/game-analytics.js?v=1.52.0-7e6d2d2fe073';
import { bindGamePageFullscreen, mountGamePage } from './vendor/games-chest-ui/game-page.js?v=1.52.0-7e6d2d2fe073';
import { mountGameHeader } from './vendor/games-chest-ui/game-header.js?v=1.52.0-7e6d2d2fe073';
import { createPlayerSeat } from './vendor/games-chest-ui/player-seat.js?v=1.52.0-7e6d2d2fe073';
import { copy, languageNames, quickGuide } from './strings.js?v=0.70.1';
import { createAvatarEditor } from './vendor/games-chest-ui/shared-player-editor.js?v=1.52.0-7e6d2d2fe073';
import { bindSettingsInfo, mountSettingsDialog, mountSettingsRadio } from './vendor/games-chest-ui/shared-settings.js?v=1.52.0-7e6d2d2fe073';
import { act, actions, botView, handStarted, pot, ranks, stakes, suits, tableBlind, tableStyles } from './engine.js?v=0.81.0';
import { betScale, betSizes } from './bet-sizes.js?v=0.81.0';
import { chooseMove } from './bot.js?v=0.81.0';
import { lesson as message } from './lessons.js?v=0.76.0';
import { tutorView, positionCode } from './tutor-view.js?v=0.76.0';
import { calculateChart, chartCode, chartDecision, compareOpening, hands } from './preflop-chart.js?v=0.81.0';
import { advise, compareAdvice, recommendBlind } from './advisor.js?v=0.81.0';

import { bankroll, entry, minBuyIn, fullBuyIn, nextBuyIn, regular, capacity, place, speeds, tableOptions, nextRoomHand, openRoom, practiceTable } from './room.js?v=0.81.0';

const $ = id => document.getElementById(id);
const key = 'games-chest-texas-holdem-preview-v1';
const profileKey = key + '.profile';
const analyticsDomain = document.querySelector('meta[name="gc-analytics-domain"]')?.content;
const analyticsTest = document.querySelector('meta[name="gc-analytics-lan-test"]')?.content === 'true';
const analytics = createGameAnalytics({
  storageKey: key + (analyticsTest ? '.analytics-test-v1' : '.analytics-v1'),
  lanTest: analyticsTest,
  websiteId: 'a4d24ffd-fa55-44e7-8c3b-dc5a5e42a2f2',
  game: 'texas-holdem',
  domains: analyticsDomain ? [analyticsDomain] : []
});
const analyticsRound = () => ({ variant: game.players.length + '-players' });

const storedProfile = readProfile();
let importedResults = validResults(storedProfile?.results) ? storedProfile.results : [];
let language = Object.hasOwn(copy, storedProfile?.language) ? storedProfile.language : 'pl';
let contrast = storedProfile?.contrast === true;
let fullscreen = false;
const portrait = matchMedia('(orientation: portrait)');
const tableStage = $('table-stage');
const t = key => copy[language][key];
const l = (key, ...args) => message(language, key, ...args);
const page = $('game-page');
const toolbar = $('toolbar');
const languageControl = $('language');
for (const [locale, label] of Object.entries(languageNames)) {
  const option = new Option(label, locale);
  option.lang = locale;
  languageControl.add(option);
}
mountGamePage(page, {
  header: $('game-header'), progress: $('my-progress'), toolbar, board: $('play-area'),
  main: page.querySelector('main'), footer: page.querySelector('footer'),
});
const refreshHeader = mountGameHeader($('game-header'), {
  brand: $('brand'), language: languageControl, theme: $('open-themes'),
  contrast: $('contrast'), textSize: $('text-size'),
});
const refreshProgress = GamesChestProgressOverview.mount({
  trigger: $('my-progress'), dialog: $('progress'), metricsList: $('progress-metrics'),
  beforeOpen: () => {clearTimeout(timer); refreshProgressView();}, onClose: () => render(),
});

const strategies = ['off', 'gto', 'exploit', 'small'];
const strategyLabels = () => [t('off'), t('approx'), 'Exploitative', 'Small Ball'];
function positionHelp(game) {
  if (game.street === 'done') return '';
  return [
    game.dealer === 0 && l('dealer'), game.small === 0 && l('sb'), game.big === 0 && l('bb'),
    l(game.street === 'preflop' ? 'before' : 'after'),
  ].filter(Boolean).join(' ');
}
// Seat numbers advance clockwise from the human at the bottom.
const tableSeats = [
  ['north'],
  ['west', 'east'],
  ['west', 'north', 'east'],
  ['west', 'northwest', 'northeast', 'east'],
  ['west', 'northwest', 'north', 'northeast', 'east'],
  ['southwest', 'west', 'northwest', 'northeast', 'east', 'southeast'],
  ['southwest', 'west', 'northwest', 'north', 'northeast', 'east', 'southeast'],
  ['southwest', 'west', 'northwest', 'north-west', 'north-east', 'northeast', 'east', 'southeast']
];
const seatPosition = (table, seat) => tableSeats[capacity(table)-2][place(table,seat)-1];
let game = openRoom();
let pausedTable, persisted;
const competitive = () => pausedTable ?? game;
const moneyText = id => economyText(language,id);
const streetName = street => game.practice ? moneyText('practice')+' · '+t(street) : t(street);
let pendingDeal = true;
let welcomeReady = false;
const playerId = seat => game.players[seat]?.id ?? seat;
const defaultName = id => id === 0 ? t('you') : game.room?.members.find(m=>m.id===id)?.name ?? game.room?.retired.find(m=>m.id===id)?.name ?? 'Bot ' + id;
const namesKey = key + '.names';
// Older profiles and backups allowed seat aliases. Only the human owns a
// nickname. Regulars keep their room identity, including after retirement.
let heroName = '';
try { heroName = (storedProfile?.names ?? JSON.parse(localStorage.getItem(namesKey)))?.[0] ?? ''; } catch {}
const playerName = id => id===0 && heroName ? heroName : defaultName(id);
const name = seat => playerName(playerId(seat));
const avatarLabels = new Map([
  ['Anuluj', 'cancel'], ['Zamknij', 'close'], ['Zapisz', 'saveAvatar'],
  ['Nie udało się zapisać ustawień.', 'avatarSaveError']
]);
const avatarEditor = createAvatarEditor({
  language: () => language,
  translate: label => avatarLabels.has(label) ? t(avatarLabels.get(label)) : label,
  defaultPortraits: true,
  storageKey: key + '.avatars', playerName, defaultName,
  getName: () => heroName,
  saveName(player, name) {
    if (player !== 0) return false;
    const next = Array.from(name.trim()).slice(0, 16).join('');
    if (!saveProfile({ names: [next] })) return false;
    heroName = next;
    return true;
  },
  onSave() {
    renderProfile();
    render();
  }
});

function renderProfile() {
  avatarEditor.renderSettings($('profile-editor'), [0]);
}
const number = value => value.toLocaleString(language);
// Preserve the full accounting amount in statistics, action controls and
// accessible names. Only abbreviate the compact table labels.
const tableAmount = value => value<10000 ? number(value) :
  new Intl.NumberFormat(language,{notation:'compact',maximumSignificantDigits:3}).format(value);
const signed = value => (value>0 ? '+' : '') + number(value);
const blindLabel = bb => number(bb / 2) + '/' + number(bb);

let timer;
let renderRevision = 0;
let handTransition;
let latestSeat = null;
const paceSeconds = [1, 2, 3, 4, 5];
const validPace = value => paceSeconds.includes(value);
let botPace = validPace(storedProfile?.botPace) ? storedProfile.botPace : 2;
const betLayouts = ['overlay', 'beside'];
const validBetLayout = value => betLayouts.includes(value);
let betLayout = validBetLayout(storedProfile?.betLayout) ? storedProfile.betLayout : 'overlay';
const { catalogue } = GamesChestThemeGallery;
const rewards = { garden: 10, tropics: 15, beach: 20, 'orange-grove': 25, copper: 35, 'starry-sky': 50 };
const skins = Object.fromEntries([...(catalogue.selectableIds ?? catalogue.standardIds), ...catalogue.scenicIds].map(id => [id, {
  label: catalogue.name(id),
  palette: catalogue.palette(id),
  image: catalogue.pictures[id],
  goal: rewards[id]
}]));
const appearanceKey = key + '.appearance';
let coinSky = false;
try { coinSky = localStorage.getItem(key+'.coin-sky')==='true'; } catch {}
let appearance = { theme: 'classic', hands: 0 };
try { appearance = { ...appearance, ...JSON.parse(localStorage.getItem(appearanceKey)) }; } catch {}
if (Object.hasOwn(skins, storedProfile?.theme)) appearance.theme = storedProfile.theme;
let largeText = storedProfile?.large === true;
const textSizeControl = $('large');
function applyTextSize() {
  document.documentElement.toggleAttribute('data-large-text', largeText);
  textSizeControl.checked = largeText;
}
textSizeControl.addEventListener('change', () => {
  largeText = textSizeControl.checked;
  applyTextSize();
  $('save-note').textContent = saveProfile({ large: largeText }) ? '' : l('saveSize');
});
function availableTheme(id) {
  return Object.hasOwn(skins, id) && ((id==='starry-sky' && coinSky) || !skins[id].goal || appearance.hands >= skins[id].goal);
}
function applyAppearance() {
  const root = document.documentElement;
  const id = availableTheme(appearance.theme) ? appearance.theme : 'classic';
  const skin = skins[id];
  updateThemeTrigger(GamesChestThemeGallery.catalogue.name(id, language), t('theme'));
  root.dataset.pokerTheme = id;
  root.dataset.theme = contrast ? 'contrast' : skin.palette;
  root.dataset.gcPalette = contrast ? 'contrast' : id;
  $('contrast').setAttribute('aria-pressed', String(contrast));
  if (skin.image && !contrast) root.dataset.scenicReward = id;
  else delete root.dataset.scenicReward;
  document.querySelector('.table').classList.toggle('gc-theme-scene-table', Boolean(skin.image && !contrast));
}
const updateThemeTrigger = GamesChestThemeGallery.mountTrigger($('open-themes'), { dialog: $('theme-gallery'), open: openGallery });
function openGallery() {
  clearTimeout(timer);
  GamesChestThemeGallery.open($('theme-gallery'), {
    language, entries: Object.entries(skins).map(([id, skin]) => ({
      id, label: GamesChestThemeGallery.catalogue.name(id, language), available: availableTheme(id),
      reward: skin.goal ? { goal: skin.goal, count: appearance.hands, description: t('completed') } : undefined
    })),
    current: document.documentElement.dataset.pokerTheme, trigger: $('open-themes'),
    preview: ({ id }) => GamesChestThemeGallery.scene({ theme: id, ...skins[id], layout: 'cards', items: ['A♠', 'Q♥', '10♦'] }),
    choose(id) {
      if (!availableTheme(id)) return;
      appearance.theme = id;
      applyAppearance();
      saveProfile({ theme: id });
    },
    onClose: render
  });
}
try {
  persisted=localStorage.getItem(key);
  const saved = JSON.parse(persisted);
  if (saved?.players?.length >= 2 && saved.players.length <= 9 && ['preflop', 'flop', 'turn', 'river', 'done'].includes(saved.street)
    && Array.isArray(saved.payouts) && Array.isArray(saved.board)) {
    if (saved.recentHands !== undefined) saved.recentHands = retainedHands(saved.recentHands);
    saved.bigBlind = tableBlind(saved);
    if (saved.tracking?.[0] && saved.street==='preflop' && !handStarted(saved))
      saved.tracking[0].decisions ??= [];
    saved.botStyles = tableStyles(saved.players.length - 1, saved.botStyles);
    game = saved;
    pendingDeal = false;
    if (Number.isSafeInteger(saved.galleryHands) && saved.galleryHands >= 0) appearance.hands = saved.galleryHands;
    restoreRecords(saved);
  }
} catch {}
function handReceipt() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}
game.coinHand ??= handReceipt();
if (Number.isSafeInteger(storedProfile?.hands)) appearance.hands = Math.max(appearance.hands, storedProfile.hands);
applyAppearance();
applyTextSize();

const strategyKey = key + '-coach';
let adviceCache;
let coachStrategy = 'gto';
try {
  const strategy = storedProfile?.strategy ?? localStorage.getItem(strategyKey);
  if (strategies.includes(strategy)) coachStrategy = strategy;
} catch {}


function make(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function colorDescriptionSuits(element) {
  const parts = element.textContent.split(/([♦♥◇♡])/u);
  if (parts.length === 1) return;
  element.replaceChildren(...parts.map((part, index) =>
    index % 2 ? make('span', 'description-red-suit', part) : part));
}

function cardData(value) {
  const rank = ranks[value % 13].replace('T', '10');
  const suit = suits[Math.floor(value / 13)];
  return { id: value, rank, suit, label: rank + suit };
}

function emptyCard() {
  const empty = make('span', 'card empty');
  empty.setAttribute('aria-hidden', 'true');
  return empty;
}

function renderBoard(count = game.board.length) {
  $('board').replaceChildren(...Array.from({ length: 5 }, (_, index) => {
    if (index >= count) return emptyCard();
    const value = game.board[index];
    return GamesChestPlayingCard.face(cardData(value), 'full');
  }));
}

function actionLabel(player, street) {
  if (player.folded) return t('fold');
  if (player.stack === 0) return 'All-in' + (player.bet ? ' ' + tableAmount(player.bet) : '');
  switch (player.action?.type) {
    case 'check': return t('check');
    case 'call': return t('call') + ' ' + tableAmount(player.action.amount);
    case 'raise': return street === 'preflop' || player.action.increase
      ? l('raiseTo', tableAmount(player.action.amount)) : t('bet') + ' ' + tableAmount(player.action.amount);
    default: return player.bet && player.entryBlind && street==='preflop'
      ? t('entryBlind')+' '+tableAmount(player.entryBlind) : player.bet ? t('bet') + ' ' + tableAmount(player.bet) : '';
  }
}

function statsText(seat, guest = regular(game,seat)) {
  const samples = (seat < 0 ? guest?.profile : game.players[seat].profile)?.vsOpen ?? '';
  const count = code => number([...samples].filter(c=>c===code).length)+'/'+number(samples.length);
  const stats = [];
  if (guest) stats.push(t('sharedHands')+' '+number(guest.hands+Number(seat>0 && game.street==='done')),
    t('visitsCount')+' '+number(guest.visits));
  if (samples.length) stats.push(t('facing')+' · '+t('fold')+' '+count('f')+' · '+t('raise')+' '+count('r'));
  return stats.join(' · ');
}
function walletText({stack, reserve, atRisk, balance}) {
  return t('bankroll')+' '+number(balance)+' · '+t('onFelt')+' '+number(stack)+' · '+
    t('reserve')+' '+number(reserve)+(atRisk ? ' · '+t('atRisk')+' '+number(atRisk) : '');
}
const historyDialog = $('move-history');
const historyWindow = mountMoveHistory(historyDialog, {
  make, t, l, number, signed, cardData, colorDescriptionSuits,
  restoreFocus: () => $(tableStage.hidden ? 'enter-landscape' : 'history-open').focus({preventScroll:true})
});
$('history-open').onclick = () => {
  clearTimeout(timer);
  // Settlement can already be saved while the table is still revealing cards.
  historyWindow.open(handHistory(game, name, handTransition?.counts[0], !!handTransition), game.recentHands);
};
historyDialog.onclose = () => {
  if (game.turn > 0 || handTransition || pendingDeal) render();
};

const resultsDialog = $('results-dialog');
const resultsWindow = mountResults(resultsDialog,{
  make,t,l,number,signed,statsText,walletText,portraitContent,cardData,
  revealing:()=>game.street==='done' && !!handTransition
});
function bindResults(button,id=0) {
  button.onclick = ()=>{
    const source=button.id==='progress-results'?competitive():game;
    resultsWindow(button,source,id,playerName,source.practice?[]:importedResults);
  };
}
bindResults($('progress-results'));
bindResults($('wallet-results'));
bindResults($('room-results'),null);
function resultButton(seat) {
  const button = make('button','gc-dialog-button player-results',t('resultsLabel'));
  button.type='button';
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls','results-dialog');
  bindResults(button,playerId(seat));
  return button;
}
function renderRoomStats() {
  $('wallet-balance').textContent = walletText(playerWallet(game,0));
  $('room-results').hidden = !game.room;
  if (game.room) $('room-results').textContent = t('allOpponents')+' ('+number(game.room.members.length)+')';
  const host = $('observations');
  host.replaceChildren(make('p','',t('memoryNote')));
  for (const [seat] of game.players.entries()) {
    if (!seat) continue;
    const row = make('div','observation');
    const description=make('div','',statsText(seat));
    description.append(make('br',''),resultButton(seat));
    row.append(make('bdi','',name(seat)),description);
    host.append(row);
  }
  for (const change of game.changes ?? []) {
    const row = make('p','');
    row.append(...changeLabels(change));
    host.append(row);
  }
}

function portraitContent(portrait,id,guest) {
  const thumbnail = avatarEditor.thumbnail(id);
  if (guest && id>8 && !thumbnail.querySelector('img,.player-avatar-realistic')) {
    const face = make('span','regular-face');
    face.setAttribute('aria-hidden','true');
    const row = Math.floor(guest.face/8);
    const col = guest.face%8;
    // The atlas has eight columns and slightly uneven rows. Use a square
    // inset to exclude the edge of the adjoining portrait on small screens.
    const top = [0,164,320,482,645,803,958,1105,1254];
    const y = (top[row]+top[row+1])/2;
    const inset = 142, side = 1254;
    const offset = center => (center-inset/2)*100/(side-inset)+'%';
    face.style.backgroundSize = side/inset*100+'%';
    face.style.backgroundPosition = offset((col+.5)*side/8)+' '+offset(y);
    portrait.append(face);
  } else portrait.append(...thumbnail.childNodes);
}

// Every seat opens results. Only Settings opens the shared profile editor.
function tablePortrait(seat, waiting) {
  const portrait = make('button', 'table-portrait');
  const id = waiting?.id ?? playerId(seat);
  portraitContent(portrait,id,waiting ?? (seat && regular(game,seat)));
  portrait.id = waiting ? 'waiting-'+id : 'portrait-'+seat;
  portrait.type = 'button';
  portrait.setAttribute('aria-haspopup','dialog');
  portrait.setAttribute('aria-label',t('resultsLabel')+' · '+playerName(id));
  portrait.setAttribute('aria-controls',resultsDialog.id);
  portrait.onclick = () => {
    clearTimeout(timer);
    resultsDialog.addEventListener('close',()=>{
      if (game.turn>0 || handTransition) render();
      $(portrait.id)?.focus({preventScroll:true});
    },{once:true});
    resultsWindow(portrait,game,id,playerName,game.practice?[]:importedResults);
  };
  return portrait;
}

// card-hand builds its fan from faces. Prepare the slots once, off the
// table, with public placeholders so a covered hand never receives card IDs.
function makeCoveredPair() {
  const pair = make('div', 'cards');
  GamesChestCardHand.render(pair, [cardData(0), cardData(1)], { face: 'full' });
  for (const slot of pair.querySelectorAll('.gc-hand-slot')) {
    slot.removeAttribute('data-card');
    slot.replaceChildren(GamesChestPlayingCard.face({}, 'back'));
  }
  return pair;
}
const coveredPair = makeCoveredPair();

function waitingPanel({place,id,buy}) {
  const guest = game.room.members.find(m=>m.id===id);
  const node = make('div','seat waiting');
  node.dataset.position = tableSeats[capacity(game)-2][place-1];
  const portrait = tablePortrait(null,guest);
  const status = t('waitBB');
  portrait.setAttribute('aria-label',portrait.getAttribute('aria-label')+' · '+status);
  node.append(createPlayerSeat({avatar:portrait, name:playerName(id), value:tableAmount(buy),
    valueLabel:number(buy)+' · '+status, layout:'grid'}), make('span','stake',status));
  node.onclick = event => { if (!event.target.closest('button')) portrait.click(); };
  return node;
}

function seatPanel(seat, table, outcome) {
  const player = table.players[seat];
  const node = make('div', seat ? 'seat' : 'hero');
  node.dataset.seat = seat;
  if (seat) node.dataset.position = seatPosition(table, seat);
  node.classList.toggle('folded', player.folded);
  const won = outcome?.award > 0;
  node.classList.toggle('winner', won);
  const badges = make('span', 'poker-badges');
  for (const [role, label] of [['dealer', 'D'], ['small', 'SB'], ['big', 'BB']]) {
    if (seat === table[role]) badges.append(make('span', 'badge', label));
  }
  const status = won ? (outcome.net > 0 ? l('win') : signed(outcome.net)) : actionLabel(player, table.street);
  const playerSeat = createPlayerSeat({
    avatar: tablePortrait(seat), name: name(seat), value: tableAmount(player.stack),
    shortName: seat && !game.room ? 'B' + seat : undefined,
    valueLabel: [number(player.stack), status].filter(Boolean).join(' · '),
    active: table.turn === seat, layout: 'grid', winner: won,
  });
  const revealed = seat !== 0 && table.showdown && !player.folded;
  node.classList.toggle('revealed', revealed);
  const covered = seat !== 0 && !revealed && !player.folded;
  const cards = covered ? coveredPair.cloneNode(true) : make('div', 'cards');
  cards.style.setProperty('--gc-hand-size', seat ? 'min(var(--rival-size), 52cqw)' : 'var(--hand-size)');
  if (seat === 0 || revealed) {
    GamesChestCardHand.render(cards, player.cards.map(cardData), { face: 'full' });
  }
  node.append(playerSeat, cards);
  // One accessible button per player. The name, stack and cards extend
  // its touch target without adding extra stops to the keyboard order.
  node.onclick = event => {
    if (!event.target.closest('button')) node.querySelector('.table-portrait').click();
  };
  if (badges.childElementCount) node.append(badges);
  if (status) {
    const badge = make('span', 'stake', status);
    // Keep multi-digit bets on one line so they never cover the remaining stack.
    if (!seat && player.bet && !won && !player.folded) {
      const amount = tableAmount(player.action?.amount || player.bet);
      if (status.endsWith(amount)) {
        const label = status.slice(0, -amount.length).trim();
        badge.replaceChildren(make('span', 'wager-label', label), make('bdi', '', amount));
      }
    }
    badge.classList.toggle('latest-move', seat === latestSeat && table.street !== 'done');
    node.append(badge);
  }
  return node;
}

function renderStatus(outcomes) {
  const status = $('status');
  status.classList.toggle('result', game.street === 'done');
  status.classList.toggle('before-flop', game.street === 'done' && !game.board.length);
  if (game.street !== 'done') {
    status.textContent = game.turn === 0 ? t('yourTurn') : name(game.turn) + ' ' + t('thinking');
    return;
  }
  const winners = outcomes.filter(row=>row.award>0);
  const result = make('span', 'prizes');
  const singleWin = winners.length===1 && winners[0].net>0;
  if (!singleWin && winners.length) result.append(t('handResult') + ' · ');
  for (const {seat, net, rank} of winners) {
    const line = make('span', 'prize');
    const who = seat === 0 && singleWin ? l('youWin') : name(seat);
    if (seat !== 0 && singleWin) line.append(make('span', 'winner-label', l('win') + ' · '));
    line.append(make('bdi', '', who), ' ', make('bdi', 'prize-value', signed(net)));
    if (rank != null) line.append(' · ' + l('hands').split(',')[rank]);
    if (result.childElementCount) result.append(' | ');
    result.append(line);
  }
  if (!winners.length) result.append(t('done'));
  status.replaceChildren($('trophy').content.cloneNode(true), result);
  if (!game.showdown) status.append(make('small', 'no-showdown', l('noShowdown')));
}

const lessonMuteKey = key + '-muted-lessons';
let mutedLessons = new Set();
let currentLesson;
let chartView;
try { mutedLessons = new Set(storedProfile?.mutedLessons ?? JSON.parse(localStorage.getItem(lessonMuteKey)) ?? []); } catch {}

function renderTableLesson(view, advice) {
  const preflop = view.board.length === 0;
  currentLesson = preflop ? (view.unopened ? 'opening' : 'preflop-price') : game.street;
  const muted = mutedLessons.has(currentLesson);
  $('table-lesson').hidden = muted;
  $('lesson-mute').hidden = muted;
  $('lesson-mute').textContent = l('mute');
  $('opening-chart-entry').hidden = !preflop;
  if (preflop) $('opening-chart-button').textContent = (view.unopened ? l('chart') : l('preflopChart')) + ' · ' + chartCode(view.cards);
  if (muted) return;
  const context = $('table-lesson-context');
  const options = $('table-lesson-options');
  const spot = advice.limp || advice.facingOpen || advice.raised;
  if (preflop) {
    $('table-lesson-title').textContent = t('preflop') + ' · ' + view.cards.map(card => cardData(card).label).join(' ');
    colorDescriptionSuits($('table-lesson-title'));
    $('table-lesson-title').append(' · ', make('bdi', '', seatCode(0) === 'HJ' ? 'Hijack (HJ)' : seatCode(0)));
    context.textContent = spot?.context ?? (view.unopened ? l('only') : chartHistory(view));
    if (game.players[0].entryBlind) context.append(' ',t('livePost'));
    else if (game.players.some(p=>p.entryBlind)) context.append(' ',t('postHelp'));
    options.textContent = spot?.position ?? '';
    // A shorter table widens the first-in range only if fewer seats
    // can respond. The same cutoff still has three players behind.
    if (view.unopened && game.preflopActions?.length===0 && capacity(game)-game.players.length>=2 &&
        view.playersBehind===game.players.length-1) {
      context.append(' ', t('shortTable').replace('{0}',number(game.players.length)).replace('{1}',number(capacity(game))));
    }
  } else {
    $('table-lesson-title').textContent = t(game.street) + ' · ' + advice.handLabel;
    context.textContent = advice.context;
    options.textContent = advice.next || '';
  }
  $('table-lesson-options').hidden = !$('table-lesson-options').textContent;
  for (const id of ['table-lesson-context', 'table-lesson-options']) {
    colorDescriptionSuits($(id));
  }
}

function saveMutedLessons() {
  saveProfile({ mutedLessons: [...mutedLessons] });
  renderCoach();
}

$('lesson-mute').onclick = () => {
  mutedLessons.add(currentLesson);
  saveMutedLessons();
  $('lesson-restore').focus();
};
$('lesson-restore').onclick = () => {
  mutedLessons.clear();
  saveMutedLessons();
  document.querySelector('#coach-strategy [aria-pressed=true]')?.focus();
};

const chart = $('opening-chart');
const chartWindow = GamesChestDialogWindow.mount(chart, { accentHeader:true,
  restoreFocus: () => $('opening-chart-button').focus() });
const grid = $('opening-grid');
const openingSeats = ['SB','BTN','CO','HJ','LJ','UTG+2','UTG+1','UTG'];
const chartChoice = choice => choice.action + (choice.allIn ? ' · All-in' : '') +
  (choice.borderline ? ' · ' + l('borderline') + ' (↔ ' + choice.alternative + ')' : '');
const marks = { raise:'✓', call:'=', check:'○', fold:'—', allIn:'↑', callAllIn:'◆' };
let openingPosition = '2';
let stopChart;
const positions = mountSettingsRadio($('opening-position'), {
  id:'opening-position', values:openingSeats.map((_,i)=>String(i+1)),
  onChange(value) {
    openingPosition = value;
    renderOpeningGrid();
    chartWindow.body.scrollTop = 0;
  }
});

function chartTitle(view) {
  if (view.preflopStage === 'short-all-in') return l('shortAllIn');
  const allIn = view.ranges.some(range => range.stack === 0);
  const title = view.fullRaises >= 2 ? (view.fullRaises + 1) + '-bet'
    : view.target > view.bigBlind ? l('vsOpen') : view.unopened ? l('chart') : l('limpers');
  return title + (allIn ? ' · All-in' : '');
}

const seatCode = seat => positionCode(game,seat);

function chartHistory(view) {
  if (view.unopened) return l('only');
  const history = (game.preflopActions || []).filter(action => ['raise','call'].includes(action.type));
  if (!history.length) return t('pot') + ' ' + number(view.pot);
  return history.map(({seat, type, amount}, index) => {
    const allIn = !game.players[seat].stack && history.findLastIndex(a => a.seat === seat) === index;
    const action = l(type === 'raise' ? 'pastRaise' : 'pastCall', number(amount));
    return name(seat) + ' (' + seatCode(seat) + ') · ' + action + (allIn ? ' · All-in' : '');
  }).join(' → ');
}

function renderOpeningGrid() {
  stopChart?.();
  const behind = Number(openingPosition);
  const comparing = chartView.unopened && behind !== chartView.playersBehind;
  const view = comparing ? compareOpening(chartView, behind) : chartView;
  const hero = chartCode(view.cards);
  const current = comparing ? advise(view, coachStrategy, language) : adviceCache.result;
  const decision = chartDecision(view, current);
  const heading = chartTitle(view);
  chartWindow.render({ heading, closeLabel:t('close') });
  $('chart-cards').textContent = view.cards.map(card => cardData(card).label).join(' ') + ' · ' + hero;
  colorDescriptionSuits($('chart-cards'));
  $('chart-action').textContent = chartChoice(decision);
  $('chart-position').textContent = comparing ? l('samplePosition') + ' · ' + openingSeats[behind-1]
    : l('position') + ' · ' + seatCode(0) + ' · ' + strategyLabels()[strategies.indexOf(coachStrategy)];
  $('chart-behind').textContent = view.playersBehind ? l('behind') + ' · ' + number(view.playersBehind)
    : view.legal.raise ? l('lastPre') : '';
  $('chart-history').textContent = chartHistory(view);
  $('chart-price').textContent = [t('pot') + ' ' + number(view.pot),
    view.legal.check ? l('free') : l('callCost', number(view.legal.call)),
    view.preflopStage === 'short-all-in' && !view.legal.raise && l('lockedRaise')
  ].filter(Boolean).join(' · ');
  $('opening-chart-key').textContent = l('key', hero);
  $('chart-inspect').textContent = l('inspect');
  grid.setAttribute('aria-label', heading);
  grid.setAttribute('aria-busy', 'true');
  const head = document.createElement('thead');
  const labels = head.insertRow();
  labels.append(make('th', '', ''));
  const body = document.createElement('tbody');
  const cells = new Map();
  for (const [index, { code }] of hands.entries()) {
    if (index % 13 === 0) {
      const row = body.insertRow();
      const rank = ranks[12 - index / 13];
      for (const line of [labels, row]) {
        const label = make('th', '', rank);
        label.scope = line === labels ? 'col' : 'row';
        line.append(label);
      }
    }
    const cell = body.lastChild.insertCell();
    cell.dataset.hand = code;
    cell.textContent = '·';
    cell.tabIndex = code === hero ? 0 : -1;
    if (code === hero) {
      cell.classList.add('opening-hero');
      cell.setAttribute('aria-current', 'true');
      body.lastChild.cells[0].className = 'chart-axis';
    }
    cells.set(code, cell);
  }
  labels.cells[cells.get(hero).cellIndex].className = 'chart-axis';
  grid.replaceChildren(head, body);

  const legend = $('chart-legend');
  legend.replaceChildren();
  const actions = new Set();
  const results = new Map();
  const cache = adviceCache;
  function paint(row) {
    for (const result of row) {
      const { code, move, allIn, borderline } = result;
      const symbol = allIn ? (move === 'raise' ? 'allIn' : 'callAllIn') : move;
      const cell = cells.get(code);
      cell.textContent = marks[symbol];
      cell.dataset.move = symbol;
      cell.classList.toggle('chart-edge', !!borderline);
      cell.title = code + ' · ' + chartChoice(result);
      if (borderline && !actions.has('edge')) {
        const item = make('span', 'chart-item');
        item.style.order = Object.keys(marks).length;
        item.append(make('b', 'chart-edge'), l('borderline'));
        legend.append(item);
        actions.add('edge');
      }
      if (cell === document.activeElement && code !== hero) $('chart-inspect').textContent = cell.title;
      cell.setAttribute('aria-label', (code === hero ? l('myHand') + ' · ' : '') + cell.title);
      if (!actions.has(symbol)) {
        const item = make('span', 'chart-item');
        item.style.order = Object.keys(marks).indexOf(symbol);
        const icon = make('b', '', marks[symbol]);
        icon.dataset.move = symbol;
        item.append(icon, t(move) + (allIn ? ' · All-in' : ''));
        legend.append(item);
        actions.add(symbol);
      }
      results.set(code, result);
    }
    if (results.size === hands.length) {
      grid.setAttribute('aria-busy', 'false');
      if (!comparing) cache.chart = [...results.values()];
    }
  }
  // Always show the player's live recommendation immediately.
  if (!comparing && cache.chart) return paint(cache.chart);
  paint([{ code:hero, ...decision }]);
  stopChart = calculateChart({ view, language, strategy:coachStrategy }, paint);
}

function inspectCell(cell) {
  if (!cell?.dataset.hand) return;
  grid.querySelector('[tabindex="0"]').tabIndex = -1;
  cell.tabIndex = 0;
  cell.focus({ preventScroll:true });
  cell.scrollIntoView({ block:'nearest', inline:'nearest' });
  $('chart-inspect').textContent = cell.matches('.opening-hero') ? l('inspect') : cell.title || cell.dataset.hand + ' …';
}
grid.onclick = event => inspectCell(event.target);
grid.onkeydown = event => {
  const cell = event.target;
  const delta = { ArrowRight:[0,1], ArrowLeft:[0,-1], ArrowDown:[1,0], ArrowUp:[-1,0] }[event.key];
  if (!delta || !cell.dataset.hand) return;
  event.preventDefault();
  inspectCell(grid.rows[cell.parentNode.rowIndex + delta[0]]?.cells[cell.cellIndex + delta[1]]);
};
$('opening-chart-button').onclick = () => {
  openingPosition = String(chartView.playersBehind);
  $('chart-comparison').hidden = !chartView.unopened || chartView.legal.check || !chartView.legal.raise || chartView.ranges.some(r => !r.stack);
  if (!$('chart-comparison').hidden) {
    const duel = chartView.dealer && chartView.playersBehind===1;
    positions.render({ label:l('behind') + (duel ? '' : ' · 9-max'), timing:'', value:openingPosition,
      labels:openingSeats.map((code,i)=>number(i+1) + ' · ' + (duel && !i ? 'D / SB' : code)) });
  }
  renderOpeningGrid();
  chartWindow.open();
};
chart.addEventListener('close', () => stopChart?.());

const strategyButtons = [...$('coach-strategy').querySelectorAll('button')];

function renderCoach() {
  const strategy = coachStrategy;
  const enabled = strategy !== 'off';
  const visible = !handTransition && game.turn === 0 && enabled;
  $('coach-quick').textContent = '';
  $('proposal').hidden = $('coach-result').hidden = !visible;
  $('lesson-restore').hidden = !mutedLessons.size;
  $('coach-off').hidden = !enabled;
  $('coach-instruction').textContent = l(!enabled ? 'enableCoach' : visible ? 'chooseCoach' : 'nextCoach');
  const labels = strategyLabels();
  const view = visible ? tutorView(game, name) : null;
  if (visible) {
    const key = JSON.stringify([language, view]);
    if (adviceCache?.key !== key) {
      adviceCache = { key, comparison:compareAdvice(view, language) };
    }
    if (adviceCache.strategy !== strategy) {
      $('coach-numbers').open = false;
      $('coach-examples').open = false;
      adviceCache.strategy = strategy;
      adviceCache.result = adviceCache.comparison[strategy];
      adviceCache.chart = null;
      adviceCache.confidence = renderValues($('coach-values'),view,strategy,adviceCache.result,{make,l,t,language});
    }
  }
  for (const button of strategyButtons) {
    const mode = button.value;
    button.setAttribute('aria-pressed', String(mode === strategy));
    button.querySelector('span').textContent = labels[strategies.indexOf(mode)];
    const action = button.querySelector('strong');
    action.hidden = !visible;
    action.textContent = visible ? adviceCache.comparison[mode].action : '';
  }
  if (!visible) return;
  const { legal, unopened } = view;
  chartView = view;
  renderTableLesson(view, adviceCache.result);
  const { action, metrics, metricsTitle, reason, limp, facingOpen } = adviceCache.result;
  const { difference } = adviceCache.comparison;
  $('coach-pick').textContent = (difference ? labels[strategies.indexOf(strategy)] : l('allAgree')) + ' · ' + action +
    (adviceCache.result.borderline ? ' · ' + l('borderline') : '');
  if (adviceCache.confidence) {
    $('coach-pick').append(make('span','coach-confidence',l(adviceCache.confidence)));
  }
  const summary = strategy === 'exploit' ? adviceCache.comparison.exploitSummary : difference;
  $('coach-difference').hidden = !summary;
  $('coach-difference').textContent = summary;
  $('coach-quick').textContent = $('coach-action').textContent = action;
  $('coach-numbers').hidden = !metrics;
  $('coach-numbers-title').textContent = metricsTitle;
  $('coach-numbers-note').hidden = !legal.call || !!limp || !!facingOpen || !!adviceCache.result.raised || (unopened && legal.call >= game.target && legal.raise);
  $('coach-metrics').textContent = metrics;
  $('coach-why').textContent = adviceCache.result.why;
  colorDescriptionSuits($('coach-why'));
  const { example, plan } = adviceCache.result;
  for (const [id, text] of [['coach-example', example], ['coach-plan', plan]]) {
    const row = $(id);
    row.hidden = !text || mutedLessons.has(currentLesson);
    row.textContent = text || '';
    colorDescriptionSuits(row);
    if (text && id === 'coach-plan') row.prepend(make('strong', '', l('watch')), ' ');
  }
  $('coach-reason').textContent = reason;
  colorDescriptionSuits($('coach-reason'));
  colorDescriptionSuits($('coach-metrics'));
}

function selectStrategy(mode) {
  if (mode === coachStrategy) return;
  coachStrategy = mode;
  closeBet();
  saveProfile({ strategy: mode });
  renderCoach();
}

for (const button of strategyButtons) button.onclick = () => selectStrategy(button.value);
$('coach-off').onclick = () => {
  selectStrategy('off');
  strategyButtons[0].focus();
};



// The exact total is printed below a compact sample of the chip stacks.
const chipValues = [100000,10000,1000, 500, 100, 25, 5, 1];
function chipStacks(amount, mixed = false) {
  const stacks = make('span', 'chip-stacks');
  stacks.setAttribute('aria-hidden', 'true');
  for (const value of chipValues) {
    let count = Math.floor(amount / value);
    // Break one large chip into smaller denominations for round-number pots.
    if (mixed && value > 5 && count * value === amount && stacks.childElementCount < 2) count--;
    if (!count) continue;
    amount -= count * value;
    const stack = make('span', 'chip-stack');
    stack.dataset.value = value;
    for (let i = 0; i < Math.min(count, 5); i++) stack.append(make('i', 'chip'));
    stacks.append(stack);
    if (!amount || stacks.childElementCount === 3) break;
  }
  return stacks;
}

const felt = tableStage.querySelector('.table');
const motion = GamesChestCardMotion.mount(tableStage);
const potChips = $('pot-chips');
// Let the two inner bets follow the seats until they reach the actual
// label group. Its width depends on the language, blinds and current pot.
// Use layout pixels so a manually rotated table has the same coordinates.
const roundSize = new ResizeObserver(([entry]) => {
  $('wagers').style.setProperty('--round-half', entry.contentRect.width / 2 + 'px');
});
roundSize.observe(felt.querySelector('.round'));

function renderPot(table) {
  const amount = pot(table);
  $('pot-value').textContent = t('pot') + ' ' + tableAmount(amount);
  $('pot-value').title=number(amount);
  const visible = table.street === 'done' ? 0 : amount;
  if (potChips.dataset.amount === String(visible)) return;
  potChips.dataset.amount = visible;
  if (visible) potChips.replaceChildren(chipStacks(visible, true));
  else potChips.replaceChildren();
}

// Layout coordinates stay in the table's axes even in rotated portrait mode.
function chipCenter(node, parent = felt) {
  let x = node.offsetWidth / 2;
  let y = node.offsetHeight / 2;
  for (; node && node !== parent; node = node.offsetParent) {
    x += node.offsetLeft + node.clientLeft;
    y += node.offsetTop + node.clientTop;
  }
  return { x, y };
}

function payWinners(from) {
  for (const {seat, award:amount} of settlement(game)) {
    if (!amount) continue;
    const to = chipCenter(felt.querySelector(`[data-seat="${seat}"] .gc-player-value`));
    const chips = chipStacks(amount, true);
    chips.classList.add('payout');
    chips.dataset.seat = seat;
    chips.dataset.amount = amount;
    chips.style.left = from.x + 'px';
    chips.style.top = from.y + 'px';
    felt.append(chips);
    const arrive = `translate(${to.x - from.x}px, ${to.y - from.y}px)`;
    const flight = chips.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.25)', offset: .18, easing: 'ease-in-out' },
      { transform: arrive, opacity: 1, offset: .82 },
      { transform: arrive + ' scale(.55)', opacity: 0 }
    ], { duration: 850 });
    flight.onfinish = flight.oncancel = () => chips.remove();
  }
}

function renderWagers(table, showBets) {
  const layer = $('wagers');
  layer.classList.remove('collect');
  if (!showBets) {
    layer.replaceChildren();
    return;
  }
  const pending = new Map(Array.from(layer.children, node => [node.dataset.position, node]));
  table.players.forEach(({ bet }, seat) => {
    // Folded players' chips stay committed until this street closes.
    if (!bet) return;
    const position = seat ? seatPosition(table, seat) : 'south';
    const wager = pending.get(position) ?? make('div', 'wager');
    pending.delete(position);
    wager.dataset.position = position;
    wager.setAttribute('role', 'img');
    wager.setAttribute('aria-label', [name(seat), l('total'), number(bet)].join(' · '));
    // Keep an unchanged stack in place while other players act.
    if (wager.dataset.amount !== String(bet)) {
      wager.dataset.amount = bet;
      wager.title=number(bet);
      wager.replaceChildren(chipStacks(bet), make('bdi', 'chip-amount', tableAmount(bet)));
    } else {
      wager.lastElementChild.textContent = number(bet);
    }
    if (!wager.parentNode) layer.append(wager);
  });
  for (const wager of pending.values()) wager.remove();
}

function renderSeats(table, showBets = table.street !== 'done', outcomes = []) {
  $('opponents').closest('.table').classList.toggle('four-across', capacity(table) === 9);
  const focusedAvatar = document.activeElement?.closest('.table .table-portrait');
  $('opponents').replaceChildren(...table.players.slice(1).map((_, index) => seatPanel(index + 1, table, outcomes[index + 1])),
    ...(game.waiting ?? []).map(waitingPanel));
  $('hero').replaceChildren(seatPanel(0, table, outcomes[0]));
  if (focusedAvatar) $(focusedAvatar.id)?.focus({ preventScroll: true });
  renderWagers(table, showBets);
  $('table-blinds').textContent = blindLabel(game.bigBlind);
  renderPot(table);
}

// Only occupied seats enter the engine's clockwise deal. The motion layer
// needs slot identities, never the values of the hidden cards.
function handZones() {
  return game.players.map((_, i) => {
    const seat = (game.dealer + 1 + i) % game.players.length;
    return {
      id: seat, back: seat !== 0, cards: [seat + '-a', seat + '-b'],
      nodes: () => felt.querySelectorAll(`[data-seat="${seat}"] .cards .gc-playing-card`)
    };
  });
}

function boardZone(start, end) {
  return {
    id: 'board', cards: game.board.slice(start, end),
    nodes: () => Array.from($('board').children).slice(start, end)
  };
}

function dealCards(zones, paint) {
  const dealer = () => felt.querySelector(`[data-seat="${game.dealer}"] .badge`);
  if (!portrait.matches || !fullscreen) {
    return motion.transition([], zones, paint, { mode: 'deal', dealer });
  }
  // Manual landscape rotates the whole table in CSS. The shared flight
  // layer lives in viewport coordinates, outside that rotated container.
  paint();
  const from = motion.captureBack(dealer());
  if (!from) return;
  const origin = from.rect;
  const size = Math.min(42, Math.max(22, origin.width));
  from.rect = { width: size, height: size * 1.48, left: origin.left + (origin.width - size) / 2,
    top: origin.top + (origin.height - size * 1.48) / 2 };
  from.angle = 90;
  const moves = [];
  for (const zone of zones) {
    zone.nodes().forEach((node, round) => {
      const to = zone.back ? motion.captureBack(node) : motion.capture(node);
      const frame = node.closest('.gc-hand-slot') || node;
      const transform = getComputedStyle(frame).transform;
      const matrix = new DOMMatrix(transform === 'none' ? undefined : transform);
      const { left, top, width, height } = to.rect;
      to.rect = { left:left+(width-node.offsetWidth)/2, top:top+(height-node.offsetHeight)/2,
        width:node.offsetWidth, height:node.offsetHeight };
      to.angle = 90 + Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      to.target = node;
      moves.push({ from, to, flip: !zone.back, round });
    });
  }
  return motion.play(moves.sort((a,b) => a.round - b.round), 'deal');
}

function tableReady() {
  return !tableStage.hidden && !historyDialog.open && !resultsDialog.open && !$('coach-dialog').open && !privacyChoice.dialog.open && !document.querySelector('#gc-welcome[open]') && !$('theme-gallery').open && !$('strategy-guide').open && !$('help').open && !$('avatar-dialog').open && !$('avatar-settings').open && !$('progress').open && !$('new-game-dialog').open && !$('game-picker').open;
}

function renderHandTransition() {
  const { counts, table } = handTransition;
  // The snapshot shows the last action. Later all-in reveals share it,
  // but the chips have already been collected.
  const closingStreet = counts[0] === handTransition.previousCount;
  renderSeats(table, closingStreet);
  const status = name(latestSeat) + ' · ' + actionLabel(table.players[latestSeat], table.street);
  const count = counts[0];
  const street = count === 0 ? 'preflop' : count === 3 ? 'flop' : count === 4 ? 'turn' : 'river';
  $('street').textContent = streetName(street);
  $('street-help').textContent = l(street);
  renderBoard(count);
  $('status').textContent = status;
  $('status').classList.remove('result');
  closeBet();
  for (const id of ['fold', 'call', 'raise-open']) $(id).disabled = true;
  renderCoach();
  if (tableReady()) {
    // When another bot acts next, share a single interval between
    // watching the closing action and seeing the newly dealt board.
    const interval = botPace * 1000;
    const nextBot = closingStreet && game.turn > 0;
    const pause = nextBot ? interval / 2 : closingStreet && latestSeat > 0 ? interval : 850;
    if (closingStreet) {
      const layer = $('wagers');
      const center = chipCenter(potChips, layer.offsetParent);
      layer.style.setProperty('--pot-x', center.x + 'px');
      layer.style.setProperty('--pot-y', center.y + 'px');
      layer.style.setProperty('--pause', pause + 'ms');
      layer.classList.add('collect');
    }
    timer = setTimeout(() => {
      counts.shift();
      const award = !counts.length && game.street === 'done' && !tableStage.hidden &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const from = award && chipCenter(potChips);
      if (!counts.length) {
        handTransition = null;
        latestSeat = null;
      }
      const end = counts[0] ?? game.board.length;
      const paint = () => paintTable(nextBot ? interval - pause : botPace * 1000);
      if (end > count) dealCards([boardZone(count, end)], paint);
      else paint();
      if (award) payWinners(from);
    }, pause);
  }
}

async function render() {
  const revision = ++renderRevision;
  motion.cancel();
  if (pendingDeal && !welcomeReady) return;
  if (pendingDeal && tableReady()) {
    pendingDeal = false;
    // Post the blinds now, but give the first bot its full pause after the
    // last card lands. A newer render takes over if this deal is cancelled.
    try {
      await dealCards(handZones(), () => paintTable(null));
    } finally {
      if (revision === renderRevision) scheduleBot();
    }
  } else paintTable();
}

function paintTable(delay) {
  cancelActionTouch();
  felt.querySelectorAll('.payout').forEach(chips => chips.remove());
  clearTimeout(timer);
  refreshProgressView();
  refreshNewTable({ label: t('newTable'), optionsLabel: t('tableOptions'), confirmStart: confirmNewTable() });
  if (handTransition) {
    renderHandTransition();
    return;
  }
  const outcomes = game.street === 'done' ? settlement(game) : [];
  renderSeats(game,game.street !== 'done',outcomes);
  $('street').textContent = streetName(game.street);
  $('street-help').textContent = l(game.street);
  $('position-help').textContent = positionHelp(game);
  renderBoard();
  renderStatus(outcomes);
  renderCoach();
  closeBet();
  const legal = game.turn === 0 ? actions(game) : null;
  $('moves').hidden = game.street === 'done';
  $('next-panel').hidden = game.street !== 'done';
  if (game.street !== 'preflop') $('seat-change').hidden = true;
  if (game.street === 'done') {
    const next = nextBuyIn(game);
    $('next-label').textContent = !next ? t('newTable')
      : !game.players[0].stack ? t('rebuy')+' · '+number(next.refill)
      : t('next') + (next.refill ? ' · ' + isolated('+' + number(next.refill)) : '');
  }
  $('fold').disabled = !legal;
  $('call').disabled = !legal;
  $('raise-open').disabled = !legal?.raise;
  const callingAllIn = legal && legal.call === game.players[0].stack;
  $('call').textContent = legal?.check ? t('check') : t('call');
  if (legal && !legal.check) {
    $('call').append(callingAllIn ? ' All-in ' : ' ', make('bdi', 'call-amount', number(legal.call)));
  }
  const allInOnly = legal?.raise && legal.min === legal.max;
  $('raise-label').textContent = allInOnly ? 'All-in · ' + number(legal.max) : t(game.target ? 'raise' : 'bet');
  if (allInOnly) $('raise-open').removeAttribute('aria-expanded');
  if (delay !== null) scheduleBot(delay);
}

function scheduleBot(delay = botPace * 1000) {
  if (game.turn > 0 && tableReady()) {
    timer = setTimeout(() => {
      const move = chooseMove(botView(game));
      submit(...move);
    }, delay);
  }
}

function save(state = game) {
  if (state.practice) return true;
  try {
    const write = data => {
      if (localStorage.getItem(key)!==persisted) throw Error('Newer table in another tab');
      const raw=JSON.stringify({ ...data, galleryHands: appearance.hands });
      if (raw!==persisted) localStorage.setItem(key, raw);
      persisted=raw;
    };
    try {
      write(state);
    } catch (error) {
      // If storage is full, prioritise the live hand. Only discard older
      // summaries in memory after the smaller transaction succeeds.
      if (error.name !== 'QuotaExceededError') throw error;
      const hero=state.results?.players[0];
      if (hero?.study?.recent.length) {
        const study={...hero.study,recent:[]};
        const results={...state.results,players:{...state.results.players,0:{...hero,study}}};
        write({...state,results,recentHands:[]});
        hero.study=study;
      } else if (state.recentHands?.length) write({...state,recentHands:[]});
      else throw error;
      state.recentHands=[];
    }
    $('storage-warning').hidden = true;
    return true;
  } catch {
    $('storage-warning').hidden = false;
    return false;
  }
}

function submit(type, amount) {
  if (handTransition) return;
  const seat = game.turn;
  const previousStreet = game.street;
  const previousCount = game.board.length;
  let players;
  const coach=seat===0 && coachStrategy!=='off' && adviceCache?.strategy===coachStrategy &&
    adviceCache.key===JSON.stringify([language,tutorView(game,name)]) ? adviceCache : null;
  if (!act(game, type, amount, snapshot => { players = snapshot; },coach)) return;
  if (seat===0) game.coinDecision=true;
  if (!game.practice && previousStreet!=='done' && game.street==='done') {
    game.coinSettlement=pokerSettlement(game);
  }
  latestSeat = seat;
  if (!game.practice && seat === 0) game.analyticsMarker = analytics.move(game.analyticsMarker, analyticsRound());
  if (game.coinSettlement) appearance.hands++;
  if (game.street !== previousStreet) {
    const counts = [previousCount];
    if (game.showdown) counts.push(...[3, 4, 5].filter(count => count > previousCount));
    handTransition = { counts, previousCount, table: { players, capacity:capacity(game), street: previousStreet, turn: null,
      dealer: game.dealer, small: game.small, big: game.big } };
  }
  if (save() && game.coinSettlement) window.GamesChestCoins?.submit(game.coinHand,game.coinSettlement);
  if (!game.practice && game.street === 'done') analytics.finish(game.analyticsMarker, analyticsRound());
  render();
}

$('fold').onclick = () => submit('fold');
$('call').onclick = () => submit('call');
const amount = $('amount');
const betSlider = $('bet-slider');
const betPanel = $('raise-panel');
const betPresets = $('bet-presets');
const betMarks = $('bet-marks');
let scale;
const peekButton = $('bet-peek');
const resumeBet = $('bet-resume');
let trackLength;

function layoutBetSlider() {
  if (betPanel.hidden) return;
  trackLength = betMarks.clientHeight;
  const capacity = Math.max(0, Math.min(4, Math.floor(trackLength / 29) - 1));
  scale = betScale(Number(amount.min), Number(amount.max), capacity, game.bigBlind);
  betSlider.max = scale.limit;
  const segments = scale.marks.length + 1;
  betMarks.replaceChildren(...scale.marks.map((total, index) => {
    const mark = make('span', '');
    const label = make('bdi', '', number(total / game.bigBlind) + ' BB');
    mark.onclick = () => setBet(total);
    mark.append(label);
    mark.style.bottom = (index + 1) * 100 / segments + '%';
    return mark;
  }));
  betMarks.dataset.min = Number(amount.min) === 2 * game.bigBlind ? number(2) + ' BB' : 'Min';
  // The range and the stepper both operate on the exact street total.
  syncBetControls();
}

new ResizeObserver(() => {
  if (betMarks.clientHeight !== trackLength) layoutBetSlider();
}).observe(betMarks);

function peekTable(visible) {
  resumeBet.hidden = !visible;
  betPanel.inert = visible;
  betPanel.classList.toggle('peeking', visible);
}

function closeBet() {
  betPanel.hidden = true;
  betPanel.classList.remove('looking');
  peekTable(false);
  tableStage.classList.remove('sizing');
  $('raise-open').setAttribute('aria-expanded', 'false');
}

function cancelBet() {
  closeBet();
  $('raise-open').focus({ preventScroll: true });
}

function syncBetControls() {
  const min = Number(amount.min), max = Number(amount.max);
  const total = amount.valueAsNumber;
  const valid = amount.validity.valid;
  const hero = game.players[0];
  const cost = total - hero.bet;
  betSlider.value = scale.position(Number.isFinite(total) ? total : min);
  const chips = scale.chips(betSlider.valueAsNumber);
  betMarks.style.setProperty('--fill', 100 * betSlider.valueAsNumber / scale.limit + '%');
  for (const button of betPresets.children) {
    button.classList.toggle('matches-amount', valid && Number(button.value) === total);
  }
  scale.marks.forEach((mark, index) => {
    betMarks.children[index].classList.toggle('selected', valid && total === mark);
  });
  betSlider.setAttribute('aria-valuetext', number(chips) + ' ' + l('chips') + ' · ' + number(chips / game.bigBlind) + ' BB');
  $('bet-less').disabled = chips <= min;
  $('bet-more').disabled = chips >= max;
  $('bet-custom').disabled = !valid;
  $('bet-custom').classList.toggle('all-in', valid && total === max);
  $('bet-action').textContent = !valid ? l('total') : total === max ? 'All-in · ' + number(total)
    : game.target ? l('raiseTo', number(total)) : t('bet') + ' ' + number(total);
  $('bet-cost').textContent = valid
    ? t('addChips') + ' ' + number(cost) + ' · ' + t('chipsLeft') + ' ' + number(hero.stack - cost)
    : number(min) + '–' + number(max) + ' ' + l('chips');
}

function setBet(value) {
  amount.value = Math.max(Number(amount.min), Math.min(Number(amount.max), value));
  syncBetControls();
}

$('raise-open').onclick = () => {
  const legal = actions(game);
  if (!legal?.raise || game.turn !== 0 || handTransition) return;
  if (legal.min === legal.max) return submit('raise', legal.max);
  amount.min = legal.min;
  amount.max = legal.max;
  const suggested = $('coach-result').hidden ? undefined : adviceCache?.result.amount;
  const sizes = betSizes(game, suggested, number);
  betPanel.classList.toggle("large-bets",legal.max>=100000);
  betPresets.replaceChildren(...sizes.map(({ total, label, recommended }) => {
    const button = make('button', total === legal.max ? 'all-in' : '');
    button.type = 'button';
    button.value = total;
    const caption = label === 'Min' && total === game.bigBlind * 2 ? number(2) + ' BB'
      : label === 'pot' ? t('pot') : label === 'coach' ? ''
      : ['⅓', '½', '¾'].includes(label) ? label + ' ' + t('potPart')
      : label;
    const title = make('span', '', caption);
    if (['⅓', '½', '¾'].includes(label)) {
      title.replaceChildren(label, make('i', 'pot-unit', t('potPart')));
    }
    if (recommended) {
      const bulb = $('coach-open').querySelector('svg').cloneNode(true);
      title.prepend(bulb);
      button.classList.add('recommended');
      button.setAttribute('aria-label', [t('coach'), caption, number(total)].filter(Boolean).join(' · '));
    }
    button.append(title, make('strong', '', number(total)));
    button.onclick = () => placeBet(total);
    return button;
  }));
  tableStage.classList.add('sizing');
  $('bet-heading').textContent = t(game.target ? 'raise' : 'bet');
  betPanel.hidden = false;
  $('raise-open').setAttribute('aria-expanded', 'true');
  amount.value = suggested ?? legal.min;
  layoutBetSlider();
  betPresets.firstElementChild.focus({ preventScroll: true });
};
betSlider.oninput = () => setBet(scale.drag(betSlider.valueAsNumber, trackLength, amount.valueAsNumber));
// The portrait fallback rotates the entire stage clockwise. Up the felt is
// then right on screen, regardless of the interface language.
function slideRotated(event) {
  if (!portrait.matches || betPanel.hidden || event.touches.length !== 1) return;
  const { left, width } = betMarks.getBoundingClientRect();
  if (!width) return;
  event.preventDefault();
  const fraction = Math.max(0, Math.min(1, (event.touches[0].clientX - left) / width));
  setBet(scale.drag(fraction * scale.limit, width, amount.valueAsNumber));
}
betSlider.addEventListener('touchstart', slideRotated, { passive: false });
betSlider.addEventListener('touchmove', slideRotated, { passive: false });
function stepBet(delta) {
  setBet(scale.chips(betSlider.valueAsNumber) + delta);
}
betSlider.onkeydown = event => {
  if (event.key === 'PageUp' || event.key === 'PageDown') {
    event.preventDefault();
    const current = scale.chips(betSlider.valueAsNumber);
    setBet(event.key === 'PageUp'
      ? scale.marks.find(mark => mark > current) ?? Number(amount.max)
      : scale.marks.findLast(mark => mark < current) ?? Number(amount.min));
    return;
  }
  const right = document.documentElement.dir === 'rtl' ? -1 : 1;
  const delta = { ArrowRight: right, ArrowLeft: -right, ArrowUp: 1, ArrowDown: -1 }[event.key];
  if (delta) {
    event.preventDefault();
    stepBet(delta);
  }
};
amount.oninput = syncBetControls;
amount.onfocus = () => amount.select();
$('bet-less').onclick = () => stepBet(-1);
$('bet-more').onclick = () => stepBet(1);
$('bet-cancel').onclick = cancelBet;
betPanel.onkeydown = event => {
  if (event.key === 'Escape') {
    event.preventDefault();
    cancelBet();
  }
};
// A hold reveals the obscured seats only until release. A tap leaves them
// visible until the user returns. Neither path touches the pending amount.
let peekStart;
peekButton.onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0) return;
  peekStart = event.timeStamp;
  peekButton.setPointerCapture(event.pointerId);
  betPanel.classList.add('looking');
};
peekButton.onpointerup = event => {
  if (!event.isPrimary) return;
  betPanel.classList.remove('looking');
  if (event.timeStamp - peekStart < 300 && peekButton.contains(document.elementFromPoint(event.clientX, event.clientY))) {
    peekTable(true);
    resumeBet.focus({ preventScroll: true });
  }
};
peekButton.onpointercancel = peekButton.onlostpointercapture = () => betPanel.classList.remove('looking');
peekButton.oncontextmenu = event => event.preventDefault();
peekButton.onclick = event => {
  if (event.detail === 0 && !betPanel.hidden) {
    peekTable(true);
    resumeBet.focus({ preventScroll: true });
  }
};
resumeBet.onclick = () => {
  peekTable(false);
  peekButton.focus({ preventScroll: true });
};
resumeBet.onkeydown = event => { if (event.key === 'Escape') resumeBet.click(); };
document.addEventListener('pointerdown', event => {
  if (!betPanel.hidden && !betPanel.contains(event.target) && !resumeBet.contains(event.target)) closeBet();
});
function placeBet(total) {
  if (!betPanel.hidden && !betPanel.inert && game.turn === 0 && !handTransition) submit('raise', total);
}
betPanel.onsubmit = event => {
  event.preventDefault();
  if (amount.validity.valid) placeBet(amount.valueAsNumber);
};
const nextButton = $('next');
// A thumb can slip inside a button far enough for the browser to drop click.
// Finish a single touch on release and suppress its compatibility click, which
// could otherwise hit the control that just replaced it. Mouse and keyboard
// activation continue to use the same button handlers.
let actionTouch;
let openingTap;
betPanel.addEventListener('input', () => { openingTap = null; });
const actionRow = document.querySelector('#controls .bet-row');
const actionButton = target => target.closest(':is(#moves, #next-panel, #raise-panel) button:not(#bet-peek)');
const tapTolerance = 24;
function cancelActionTouch() {
  actionTouch = null;
}
function staysOnButton(touch) {
  const { button, start } = actionTouch;
  if (touch.identifier !== start.identifier) return false;
  const { clientX: x, clientY: y } = touch;
  if (button === nextButton) {
    // Mobile hit testing can target Next even when the centre of a thumb
    // is in the gutter. Allow travel across this single, non-betting action.
    const box = button.getBoundingClientRect();
    const margin = 8;
    return x >= box.left - margin && x <= box.right + margin &&
      y >= box.top - margin && y <= box.bottom + margin;
  }
  return Math.hypot(x - start.clientX, y - start.clientY) <= tapTolerance &&
    button.contains(document.elementFromPoint(x, y));
}
document.addEventListener('touchstart', event => {
  const button = event.touches.length === 1 && actionButton(event.target);
  actionTouch = button && !button.disabled ? { button, start: event.touches[0] } : null;
}, { passive: true });
actionRow.addEventListener('touchmove', event => {
  if (!actionTouch) return;
  // Otherwise Chrome can make touchend non-cancelable after the first move.
  if (event.cancelable) event.preventDefault();
  if (!staysOnButton(event.touches[0])) cancelActionTouch();
}, { passive: false });
actionRow.addEventListener('touchcancel', cancelActionTouch);
actionRow.addEventListener('contextmenu', cancelActionTouch);
actionRow.addEventListener('touchend', event => {
  const button = actionButton(event.target);
  if (!button || !event.cancelable) return;
  event.preventDefault();
  const touch = event.changedTouches[0];
  const start = actionTouch?.start;
  const valid = actionTouch?.button === button && !button.disabled &&
    !event.touches.length && staysOnButton(touch);
  cancelActionTouch();
  if (!valid) return;
  // A double tap on Next or Raise must not play the action appearing
  // under the same fingertip. Other targets stay responsive immediately.
  const previous = openingTap;
  openingTap = button === nextButton || button === $('raise-open')
    ? { button, start, end: touch, time: event.timeStamp } : null;
  if (previous && (previous.button === nextButton ? button.closest('#moves') : button === $('bet-custom')) &&
      event.timeStamp - previous.time < 350 &&
      [previous.start, previous.end].some(point =>
        Math.hypot(touch.clientX - point.clientX, touch.clientY - point.clientY) <= tapTolerance)) return;
  button.click();
}, { passive: false });
nextButton.onclick = () => {
  if (game.street !== 'done' || handTransition || $('next-panel').hidden) return;
  if (!nextBuyIn(game)) return showNewTable(nextButton);
  commitDeal(nextRoomHand(game));
};
const guide = $('strategy-guide');
page.append(guide);
guide.querySelector('.guide-heading').remove();
function focusGuideOpener() {
  if ($('help').open) return $('help-guide').focus({preventScroll:true});
  const opener = tableStage.hidden ? 'portrait-guide' : fullscreen && !$('coach-dialog').open ? 'coach-open' : 'guide-button';
  $(opener).focus({ preventScroll: true });
}
const guideWindow = GamesChestDialogWindow.mount(guide, { accentHeader: true,
  restoreFocus: focusGuideOpener });
const lastLesson = guide.querySelectorAll('[data-lesson]').length - 1;
let lesson = 0;

function showLesson(index, focusHeading = false) {
  lesson = index;
  for (const button of guide.querySelectorAll('[data-guide]')) {
    if (Number(button.dataset.guide) === lesson) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  for (const section of guide.querySelectorAll('[data-lesson]')) {
    section.hidden = Number(section.dataset.lesson) !== lesson;
    if (!section.hidden && focusHeading) section.querySelector('h3').focus();
  }
  $('guide-prev').disabled = lesson === 0;
  $('guide-next').textContent = lesson === lastLesson ? l('toTable') : l('nextStep');
}

function openGuide() {
  clearTimeout(timer);
  showLesson(0);
  guideWindow.open();
  guide.querySelector('article:not([hidden]) h3').focus();
}

$('help-guide').onclick = $('guide-button').onclick = $('portrait-guide').onclick = openGuide;
guide.onclose = () => render();
guide.querySelector('.guide-nav').onclick = event => {
  const button = event.target.closest('[data-guide]');
  if (button) showLesson(Number(button.dataset.guide), true);
};
$('guide-prev').onclick = () => showLesson(lesson - 1, true);
$('guide-next').onclick = () => {
  if (lesson !== lastLesson) return showLesson(lesson + 1, true);
  guide.close();
  if ($('help').open) $('help').close();
};
for (const [heading,control] of [['help-hints','coach-open'],['help-history','history-open'],['help-bet','raise-open']]) {
  $(heading).prepend($(control).querySelector('svg').cloneNode(true));
}
const refreshHelp = GamesChestHelpDialog.mount($('help'), {
  opener: $('help-button'), beforeOpen: () => clearTimeout(timer),
  restoreFocus: () => GamesChestToolbar.focus($('help-button')),
});
$('help').addEventListener('close', render);
$('game-picker').addEventListener('close', render);
$('game-picker-button').addEventListener('click', () => clearTimeout(timer));
const settings = $('avatar-settings');
const settingsButton = $('open-settings');
const paceSlider = GamesChestLevelSlider.mount($('bot-pace-setting'), { id: 'bot-pace' });
function renderPaceSlider() {
  const seconds = new Intl.NumberFormat(language, { style: 'unit', unit: 'second', unitDisplay: 'short' });
  const label = make('span', 'setting-caption');
  label.append(make('span', 'setting-name', t('botPace')), ' ', make('small', 'setting-timing', t('now')));
  paceSlider.set({
    label, value: botPace, help: t('botPaceNote'), helpLabel: t('help'),
    levels: paceSeconds.map(value => ({ value, label: seconds.format(value) }))
  });
}
const layoutHost = $('bet-layout-setting');
const layoutRadio = mountSettingsRadio(layoutHost, {
  id: 'bet-layout', values: betLayouts, onChange: chooseBetLayout
});
const layoutRow = make('div', 'setting-row');
layoutRow.dataset.gcInfoFor = 'bet-layout-note';
layoutRow.append(layoutHost.querySelector('.setting-caption'));
const layoutNote = make('p', 'setting-description');
layoutNote.id = 'bet-layout-note';
layoutNote.hidden = true;
layoutHost.prepend(layoutRow);
layoutHost.append(layoutNote);

function renderBetLayout() {
  tableStage.dataset.betLayout = betLayout;
  layoutRadio.render({ label: t('betLayout'), timing: t('now'), value: betLayout, labels: betLayouts.map(t) });
  layoutNote.textContent = t('betLayoutNote');
  peekButton.hidden = betLayout !== 'overlay';
  const alternate = t(betLayout === 'overlay' ? 'beside' : 'overlay');
  for (const [id,label] of [['bet-layout-toggle', t('betLayout') + ' · ' + alternate],
    ['bet-peek',t('peek')], ['bet-cancel',t('cancel')]]) {
    $(id).title = label;
    $(id).setAttribute('aria-label', label);
  }
}

function chooseBetLayout(next) {
  const saved = saveProfile({ betLayout: next });
  if (saved) betLayout = next;
  renderBetLayout();
  if (settings.open) settingsUI.showSaveResult(saved);
  else if (!saved) $('storage-warning').hidden = false;
}
$('bet-layout-toggle').onclick = () => chooseBetLayout(betLayout === 'overlay' ? 'beside' : 'overlay');
const settingsUI = mountSettingsDialog(settings, {
  sharedWindow: true,
  opener: settingsButton,
  restoreFocus: () => GamesChestToolbar.focus(settingsButton),
  onOpen() {
    clearTimeout(timer);
    syncPace();
    renderProfile();
    renderRoomStats();
  },
  backupScope: locale => copy[locale].backupScope
});
settingsUI.render(language);
paceSlider.input.addEventListener('input', () => {
  const next = paceSlider.value;
  const saved = saveProfile({ botPace: next });
  if (saved) botPace = next;
  else renderPaceSlider();
  settingsUI.showSaveResult(saved);
});

function profile() {
  return {
    theme: appearance.theme, large: largeText, language, contrast, hands: appearance.hands,
    names: [heroName],
    botPace, betLayout, strategy: coachStrategy, mutedLessons: [...mutedLessons], results:importedResults
  };
}

function readProfile() {
  try { return JSON.parse(localStorage.getItem(profileKey)); } catch { return null; }
}

function syncPace() {
  const value = readProfile()?.botPace;
  if (!validPace(value) || value === botPace) return;
  botPace = value;
  renderPaceSlider();
}
window.addEventListener('storage', event => {
  if (event.key === profileKey) syncPace();
});
window.addEventListener('pageshow', syncPace);

function saveProfile(changes) {
  try {
    // A suspended tab may still be waiting for its storage event. Only write
    // the fields the player edited over the latest settings from other tabs.
    const latest = readProfile();
    const next = { ...profile(), ...latest, ...changes };
    if (Number.isSafeInteger(latest?.hands)) next.hands = Math.max(latest.hands, appearance.hands);
    localStorage.setItem(profileKey, JSON.stringify(next));
    return true;
  } catch { return false; }
}

const backup = settingsUI.backup;
const baseSchema = {
  game: 'texas-holdem', languages: Object.keys(copy),
  options: {
    names: value => Array.isArray(value) && value.length <= 10000 &&
      value.every(name => typeof name === 'string' && Array.from(name).length <= 16),
    strategy: value => strategies.includes(value),
    mutedLessons: value => Array.isArray(value) && value.length <= 20 &&
      value.every(lesson => typeof lesson === 'string' && lesson.length <= 60)
  },
  validProgress: value => value && Object.keys(value).every(key=>key==='hands' || key==='results') &&
    (!Object.hasOwn(value,'results') || validResults(value.results)) &&
    Number.isSafeInteger(value.hands) && value.hands >= 0
};
const schema = { ...baseSchema, options: { ...baseSchema.options, botPace: validPace, betLayout: validBetLayout } };
// Old backups have an exact set of options. Validate the former table lock
// before discarding it, including files from before pace and layout options.
const legacySchema = { ...baseSchema, options: { ...baseSchema.options, editingLocked: value => typeof value === 'boolean' } };
const paceSchema = { ...legacySchema, options: { ...legacySchema.options, botPace: validPace } };
const layoutSchema = { ...paceSchema, options: { ...paceSchema.options, betLayout: validBetLayout } };
backup.exportButton.onclick = () => {
  try {
    syncPace();
    const current = profile();
    const local = competitive().results && structuredClone(competitive().results);
    if (local?.players[0]) local.players[0].name=heroName;
    const results = mergeResults(importedResults,local);
    const text = GamesChestBackup.stringify(current,
      { hands: current.hands, results }, schema);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    link.download = 'texas-holdem-backup.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    backup.status.textContent = '';
  } catch { backup.status.textContent = t('exportError'); }
};
const confirmSettingsImport = $('confirm-settings-import');
const openImportConfirmation = GamesChestDialogWindow.mountConfirmation(confirmSettingsImport);

let pendingImport;
let importGeneration = 0;
backup.importButton.onclick = () => backup.file.click();
backup.file.onchange = async () => {
  const [file] = backup.file.files;
  backup.file.value = '';
  if (!file) return;
  const generation = ++importGeneration;
  try {
    if (file.size > GamesChestBackup.maxBytes) throw Error('size');
    const text = await file.text();
    if (generation !== importGeneration || !settings.open) return;
    // Older backups use exact option sets from before the layout or pace setting.
    const options = JSON.parse(text)?.configuration?.options;
    const format = !Object.hasOwn(options ?? {}, 'editingLocked') ? schema
      : Object.hasOwn(options, 'betLayout') ? layoutSchema
      : Object.hasOwn(options, 'botPace') ? paceSchema : legacySchema;
    pendingImport = GamesChestBackup.parse(text, format);
    openImportConfirmation({ opener: backup.importButton, heading: t('restoreTitle'), closeLabel: t('close') });
  } catch {
    if (generation === importGeneration && settings.open) {
      backup.status.textContent = t('invalidBackup');
    }
  }
};
confirmSettingsImport.addEventListener('close', () => {
  if (confirmSettingsImport.returnValue === 'confirm' && pendingImport) {
    syncPace();
    const { preferences, progress } = pendingImport;
    const hands = Math.max(progress.hands, appearance.hands);
    // Keep imported rooms separate. Numeric player IDs are local to each room.
    const results = mergeResults(importedResults,progress.results??[]).filter(r=>r.id!==competitive().results?.id);
    const canUseTheme = Object.hasOwn(skins, preferences.theme) &&
      hands >= (skins[preferences.theme].goal ?? 0);
    const next = {
      theme: canUseTheme ? preferences.theme : appearance.theme, large: preferences.large,
      language: preferences.language ?? language, contrast: preferences.contrast === true, hands,
      names: [preferences.names[0] ?? ''],
      botPace: preferences.botPace ?? botPace, betLayout: preferences.betLayout ?? betLayout,
      strategy: preferences.strategy, mutedLessons: preferences.mutedLessons, results
    };
    if (saveProfile(next)) {
      importedResults = results;
      appearance = { theme: next.theme, hands };
      largeText = next.large;
      language = next.language;
      contrast = next.contrast;
      botPace = next.botPace;
      betLayout = next.betLayout;
      heroName = next.names[0];
      mutedLessons = new Set(next.mutedLessons);
      coachStrategy = next.strategy;
      refreshInterface();
      applyTextSize();
      render();
      backup.status.textContent = canUseTheme ? t('restored') : t('restored') + ' ' + t('keptTheme');
    } else backup.status.textContent = t('saveError');
  }
  pendingImport = undefined;
  if (settings.open) backup.importButton.focus();
});
settings.addEventListener('close', () => { importGeneration++; });
settings.addEventListener('close', render);
document.addEventListener('gc-welcome-open', () => clearTimeout(timer));
// The shared dialog builds its labels once. Remount only when the language changes.
let privacyChoice;
function renderPrivacy() {
  const languageLink = settings.querySelector('[data-copy="privacy"]');
  languageLink.href = 'privacy.html?lang=' + encodeURIComponent(language);
  languageLink.hreflang = language;
  if (privacyChoice?.dialog.lang === language) return;
  privacyChoice?.dialog.remove();
  const notice = !analytics.enabledHost ? l('preview') : analyticsTest ? l('lan') : '';
  privacyChoice = mountAnalyticsDialog(analytics, {
    privacyUrl: languageLink.href,
    onOpen: () => clearTimeout(timer),
    onClose: render,
    labels: {
      title: t('analytics'), privacy: t('privacy'), close: t('close'),
      description: [l('purpose'), l('consent'), notice].filter(Boolean).join(' '),
      decline: l('decline'), accept: l('accept'), enabled: l('enabled'), disabled: l('disabled'),
      saveError: l('saveError'),
    },
  });
  privacyChoice.dialog.lang = language;
}
$('analytics-settings').onclick = event => privacyChoice.open(event.currentTarget);
function promptForAnalytics() {
  if (analytics.decision() === undefined && !document.querySelector('dialog[open]')) privacyChoice.open();
}
document.addEventListener('gc-welcome-close', () => {
  promptForAnalytics();
  render();
});

const newTableDialog = $('new-game-dialog');
const openNewTable = GamesChestNewGameDialog.mount(newTableDialog, { sharedWindow: true });
// Use the shared compact header and footer on short landscape screens.
const shortDialog = matchMedia('(orientation: landscape) and (max-height: 360px)');
function sizeTableDialog() {
  newTableDialog.toggleAttribute('data-gc-dialog-fixed-height', shortDialog.matches);
}
shortDialog.addEventListener('change', sizeTableDialog);
const seatSlider = GamesChestLevelSlider.mount($('seat-count'), { id: 'seat-slider', min: 2 });
const rotationSlider = GamesChestLevelSlider.mount($('rotation'), { id: 'rotation-slider' });
const stakeSlider = GamesChestLevelSlider.mount($('stakes'), { id: 'stake-slider' });
const stakeNames = { 10: 'lowStakes', 20: 'standardStakes', 50: 'highStakes', 100: 'vipStakes' };
function stakeLevel(bb) {
  const name = stakeNames[bb];
  const blinds = isolated(blindLabel(bb));
  const title=name ? l(name) : ({200:'Elite',500:'Masters',1000:'High Roller',10000:'Millionaire'})[bb];
  return { value: bb, label: title+' · '+blinds };
}
function isolated(text) {
  return language === 'ar' ? '\u2066' + text + '\u2069' : text;
}
bindSettingsInfo(newTableDialog);
function confirmNewTable() {
  return !!game.practice || handStarted(game) || bankroll(game).stack < minBuyIn(game.bigBlind);
}
// Keep the exact carry-over amount available alongside the round BB
// amounts. When changing stakes, keep the chosen chip amount if legal.
const chipSlider = GamesChestLevelSlider.mount($('chip-choices'), {id:'chip-slider'});
chipSlider.input.setAttribute('aria-labelledby','chip-label');
const startTable = newTableDialog.querySelector('[value="restart"]');
let preferredBuyIn;
const practice=$('practice');
const previewGame=()=>practice.checked ? {...game,practice:true} : competitive();
practice.onchange=()=>{
  preferredBuyIn=true;
  previewStakes();
};

function previewStakes() {
  const selected = stakeSlider.value;
  const target = fullBuyIn(selected);
  $('top-up-label').textContent = t('autoTopUp').replace('{0}', isolated(number(100)+' BB ('+number(target)+')'));
  const {minimum,maximum,allowed} = entry(previewGame(),selected,false);
  const choice = entry(previewGame(),selected,preferredBuyIn).chips;
  const levels = new Set([choice,maximum,entry(previewGame(),selected,false).chips]);
  for (let value=minimum;value<maximum;value+=10*selected) levels.add(value);
  $('chip-choices').hidden = !allowed || levels.size<2;
  if (!$('chip-choices').hidden) {
    chipSlider.set({value:choice,label:'BB',levels:[...levels].sort((a,b)=>a-b)
      .map(value=>({value,label:number(value/selected)}))});
  }
  previewWallet();
}
function previewWallet() {
  const selected = stakeSlider.value;
  const {total} = bankroll(previewGame());
  const {chips,left,minimum,allowed,restart} = entry(previewGame(),selected,preferredBuyIn);
  const resume=!!game.practice && !practice.checked;
  startTable.disabled = !resume && !allowed;
  startTable.textContent=resume ? moneyText('resume') : practice.checked ? moneyText('practice') : t('newTable');
  $('reset-warning').hidden=practice.checked || resume || !handStarted(game);
  for (const section of newTableDialog.querySelector('.gc-new-game-dialog__body').children) {
    if (section.contains(practice) || section.id==='reset-warning') continue;
    section.toggleAttribute('data-resuming',resume);
  }
  $('starting-amount').textContent = allowed ? number(chips) : '—';
  $('wallet-preview').hidden=practice.checked;
  $('wallet-preview').textContent = t('bankroll')+' '+number(total)+
    (allowed ? ' · '+t('reserveAfter')+' '+number(left) : '');
  $('bank-reset').hidden = practice.checked || !restart;
  $('stake-warning').hidden = allowed || resume;
  const limits = isolated(number(minimum)+'–'+number(fullBuyIn(selected)));
  $('stake-depth').textContent = allowed ? l('stakeDepth',isolated(number(chips/selected)+' BB'))+' '+t('entryRange')+' '+limits
    : t('minimumBuyIn')+' '+number(minimum);
  const suggested = recommendBlind(allowed ? chips : total);
  const other = entry(previewGame(),suggested,allowed ? chips : total);
  const reason = other.chips === fullBuyIn(suggested) ? 'stakeEqual'
    : other.chips < fullBuyIn(stakes[0]) ? 'stakeLowest' : 'stakeReason';
  $('stake-suggestion').textContent = other.allowed ? l('stakeSuggestion', isolated(blindLabel(suggested))) +
    (selected === suggested ? '' : ' · '+isolated(number(other.chips/suggested)+' BB')) : '';
  $('stake-reason').textContent = other.allowed ? l(reason) : '';
}
stakeSlider.input.setAttribute('aria-describedby', 'stake-preview');
stakeSlider.input.addEventListener('input', previewStakes);
chipSlider.input.addEventListener('input', () => {
  preferredBuyIn = chipSlider.value;
  previewWallet();
});

function changeLabels({seat,name:original,stack,buy,waitingId}) {
  const labels = [];
  if (original) {
    const departed = make('span','',t('leftTable')+' ');
    departed.append(make('bdi','',original),' · '+number(stack));
    labels.push(departed);
  }
  if (waitingId) {
    if (labels.length) labels.push(' ');
    const waiting = make('strong','');
    waiting.append(make('bdi','',playerName(waitingId)), ' · '+t('waitBB'));
    labels.push(waiting);
  }
  if (buy != null) {
    const joined = make('strong','',t('joins')+' ');
    joined.append(make('bdi','',name(seat)),' · '+number(buy));
    if (labels.length) labels.push(' ');
    labels.push(joined);
  }
  return labels;
}
let changeTimer;
function notifyChanges() {
  clearTimeout(changeTimer);
  const notice = $('seat-change');
  notice.hidden = true;
  if (!game.changes.length || game.street!=='preflop') return;
  notice.dir = document.dir;
  notice.replaceChildren(...changeLabels(game.changes[0]));
  if (game.changes.length>1) notice.append(' (+' + number(game.changes.length-1) + ')');
  notice.hidden = false;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const change of game.changes) {
      if (change.buy == null) continue;
      document.querySelector('.seat[data-seat="'+change.seat+'"] .table-portrait')?.animate(
        [{ opacity:0,transform:'translateY(-5px)' },{ opacity:1,transform:'none' }], 450);
    }
  }
  changeTimer = setTimeout(()=>{ notice.hidden=true; },3200);
}
function commitDeal(next) {
  // Save the room, seats, balances and cards together before showing the deal.
  next.coinHand = handReceipt();
  next.coinDecision = false;
  next.coinApplied = game.coinApplied ?? 0;
  if (!!game.practice===!!next.practice) next.recentHands = recentHands(game, name);
  if (!next.practice && handStarted(game)) next.forfeited={id:game.coinHand,facts:forfeit(game)};
  // Two very short stacks can settle on the blind posts alone.
  if (!next.practice && next.street==='done') {
    next.coinSettlement=pokerSettlement(next);
    appearance.hands++;
  }
  if (!save(next)) {
    if (next.coinSettlement) appearance.hands--;
    render();
    return;
  }
  if (next.coinSettlement) window.GamesChestCoins?.submit(next.coinHand,next.coinSettlement);
  if (next.forfeited) window.GamesChestCoins?.submit(next.forfeited.id,next.forfeited.facts);
  clearTimeout(timer);
  if (!next.practice) analytics.abandon();
  handTransition = null;
  latestSeat = null;
  game = next;
  pendingDeal = true;
  refreshLessons();
  render();
  notifyChanges();
}
function initialBuyIn() {
  const {autoTopUp,firstBuyIn} = game.room ?? {};
  if (!autoTopUp) return false; // carry over the current stack within the limits
  return Number.isSafeInteger(firstBuyIn) ? firstBuyIn : true;
}
function replaceTable(count, choice=initialBuyIn(), blind=game.bigBlind, rotation=tableOptions(game.room)) {
  commitDeal(openRoom(game,count,blind,rotation,choice));
}
const entryMode = () => $('entry-mode').querySelector(':checked').value;
function previewEntry() {
  const post = $('entry-mode').querySelector('[value=post]');
  post.disabled = seatSlider.value < 4;
  if (post.disabled && post.checked) $('entry-mode').querySelector('[value=wait]').checked = true;
  const note = {start:'',wait:t('skipToBB'),post:t('livePost')}[entryMode()];
  $('entry-note').textContent = [note,post.disabled && t('postMinimum')].filter(Boolean).join(' ');
  $('entry-note').hidden = !$('entry-note').textContent;
}
seatSlider.input.addEventListener('input',previewEntry);
$('entry-mode').addEventListener('change',previewEntry);
const rotationMode = () => $('rotation-mode').querySelector(':checked').value;
function previewRotation() {
  $('rotation').hidden = rotationMode()==='off';
  $('vacancy-note').hidden = rotationMode()!=='dynamic';
}
$('rotation-mode').addEventListener('change', previewRotation);
function showNewTable(opener) {
  clearTimeout(timer);
  const {rotation,speed,autoTopUp,entryMode} = tableOptions(game.room);
  for (const option of $('entry-mode').querySelectorAll('input')) option.checked = option.value===entryMode;
  $('auto-top-up').checked = autoTopUp;
  for (const option of $('rotation-mode').querySelectorAll('input')) option.checked = option.value===rotation;
  rotationSlider.set({
    value:speed, label:make('strong','',t('rotationSpeed')),
    levels:speeds.map(value=>({value,label:t(value)})), help:t('speedHelp'), helpLabel:t('help')
  });
  previewRotation();
  const committed = game.players[0].total;
  $('reset-warning').hidden = !handStarted(game);
  $('reset-warning').textContent = t('warning') + (committed ? ' ' + l('leavePot', number(committed)) : '');
  practice.checked=!!game.practice;
  $('practice-label').textContent=moneyText('practice');
  $('practice-note').textContent=moneyText('free');
  preferredBuyIn = initialBuyIn();
  stakeSlider.set({
    value: game.bigBlind, label: make('strong', '', l('stakes')), levels: stakes.map(stakeLevel),
    help: l('stakeHelp'), helpLabel: t('help'),
  });
  previewStakes();
  seatSlider.set({
    value: capacity(game), label: make('strong', '', t('players')), help: t('playerHelp'), helpLabel: t('help'),
    levels: Array.from({ length: 8 }, (_, index) => {
      const value = index + 2;
      return { value, label: new Intl.NumberFormat(language).format(value) };
    }),
  });
  previewEntry();
  sizeTableDialog();
  openNewTable({ opener });
  newTableDialog.querySelector('.gc-new-game-dialog__body').scrollTop = 0;
}
const refreshNewTable = GamesChestNewGame.mount($('new-game-controls'), {
  startId: 'new-game', optionsId: 'new-options', dialog: newTableDialog,
  onStart: opener => confirmNewTable() ? showNewTable(opener) : replaceTable(capacity(game)),
  onOptions: showNewTable,
});
const refreshToolbar = GamesChestToolbar.mount(toolbar);
newTableDialog.addEventListener('close', () => {
  if (newTableDialog.returnValue !== 'restart' || startTable.disabled) return render();
  const blind = stakeSlider.value;
  if (pausedTable && !practice.checked) {
    game=pausedTable;
    pausedTable=null;
    latestSeat=null;
    handTransition=null;
    refreshLessons();
    window.GamesChestCoins?.sync();
    return render();
  }
  const options={rotation:rotationMode(), speed:rotationSlider.value, entryMode:entryMode(), autoTopUp:$('auto-top-up').checked};
  const chips=entry(previewGame(),blind,preferredBuyIn).chips;
  if (practice.checked) {
    pausedTable??=game;
    commitDeal(practiceTable(seatSlider.value,blind,options,chips));
  } else replaceTable(seatSlider.value,chips,blind,options);
});
const coachDialog = $('coach-dialog');
const coach = document.querySelector('.coach');
const coachWindow = GamesChestDialogWindow.mount(coachDialog, {
  accentHeader: true, restoreFocus: () => $('coach-open').focus({ preventScroll: true })
});
$('coach-open').onclick = () => {
  clearTimeout(timer);
  coachWindow.open();
};
coachDialog.onclose = () => {
  if (game.turn > 0 || handTransition) render();
};
function updateTableVisibility() {
  const wasHidden = tableStage.hidden;
  tableStage.hidden = portrait.matches && !fullscreen;
  $('portrait-prompt').hidden = !tableStage.hidden;
  $('help-phone').hidden = !tableStage.hidden;
  if (tableStage.hidden) clearTimeout(timer);
  else if (wasHidden && (pendingDeal || game.turn > 0 || handTransition)) render();
}
// Forward the user gesture synchronously to the shared fullscreen controller.
$('enter-landscape').onclick = () => $('fullscreen').click();
let automaticTable = false;
const display = bindGamePageFullscreen(page, {
  button: $('fullscreen'),
  // Only a user gesture can request native browser fullscreen.
  useNative: () => !automaticTable,
  onChange(active) {
    fullscreen = active;
    if (!active) automaticTable = false;
    tableStage.classList.toggle('table-only', active);
    // Keep one live region across both layouts, including a rotation at showdown.
    $('status').classList.toggle('gc-game-prompt', !active);
    if (active) {
      felt.querySelector('.center').append($('status'));
      coachWindow.body.append(coach);
    } else {
      $('coach-open').after($('status'));
      coachDialog.close();
      coachDialog.after(coach);
    }
    updateTableVisibility();
    refreshInterface();
  },
});

// A phone in "Desktop site" mode can omit every mobile user-agent hint.
// Use the screen's short side so a narrow desktop window stays manual.
const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
const smallTouchScreen = touch && Math.min(screen.width, screen.height) <= 600;
const phone = navigator.userAgentData?.mobile || /Mobi|iPhone|iPod/i.test(navigator.userAgent) ||
  (smallTouchScreen && (display.installed || devicePixelRatio > 1 || navigator.maxTouchPoints > 1));
// An older installation can still launch with the pre-0.26 landscape
// default. unlock() restores that same default. Override it for this window.
async function allowPhoneRotation() {
  if (!display.installed || document.hidden || portrait.matches || !screen.orientation?.lock) return;
  try {
    await screen.orientation.lock('any');
  } catch {
    // When the platform rejects orientation requests, follow its viewport.
  }
}
let lastPortrait;
function followOrientation() {
  // A manually rotated table is a fallback while upright. Once the phone
  // actually turns sideways, returning upright should show the regular page.
  if (phone && lastPortrait && !portrait.matches && fullscreen) automaticTable = true;
  lastPortrait = portrait.matches;
  if (phone && !lastPortrait && !fullscreen) {
    automaticTable = true;
    $('fullscreen').click();
  } else if (lastPortrait && automaticTable) {
    $('fullscreen').click();
  } else {
    updateTableVisibility();
  }
  if (phone && !fullscreen && !document.querySelector('dialog[open]')) window.scrollTo(0, 0);
}
function checkRotation() {
  // Resizing browser chrome must not undo a manual exit from fullscreen.
  if (portrait.matches !== lastPortrait) followOrientation();
}
portrait.addEventListener('change', checkRotation);
if (phone) {
  history.scrollRestoration = 'manual';
  window.addEventListener('resize', checkRotation);
  // Reopening an existing app window may cause neither a load nor a rotation.
  // Some windows regain focus without ever reporting a hidden document.
  window.addEventListener('focus', () => {
    if (!portrait.matches && !fullscreen) followOrientation();
  });
  function resumePhone() {
    if (document.hidden) return;
    allowPhoneRotation();
    followOrientation();
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) resumePhone();
  });
  document.addEventListener('visibilitychange', resumePhone);
  allowPhoneRotation();
}
followOrientation();

function refreshProgressView() {
  const entries = Object.entries(rewards);
  const next = entries.find(([id]) => !availableTheme(id));
  refreshProgress({
    language, primary: { kind: 'completed', count: appearance.hands },
    metrics: () => [[t('completed'), appearance.hands],
      [t('bankroll'),competitive().players[0].stack+bankroll(competitive()).reserve],
      [t('net'),competitive().results?.players[0]?.profit ?? '—']],
    rewards: { total: entries.length, unlocked: entries.filter(([id]) => availableTheme(id)).length,
      next: next && { name: GamesChestThemeGallery.catalogue.name(next[0], language), count: appearance.hands, goal: next[1] } },
  });
}
function refreshLessons() {
  const bb = game.bigBlind;
  const examples = {
    gKing: l('gKing', 10 * bb, 3 * bb),
    gBlinds: l('gBlinds', bb / 2, bb),
    gExample: l('gExample', bb / 2, bb, 2.5 * bb),
    examplePrice: l('price', 2 * bb, 6 * bb, 8 * bb),
    exampleOdds: l('formula', 2 * bb, 8 * bb, '25%'),
    exampleRaise: l('gTotal', l('raiseTo', 2.5 * bb)),
  };
  const labels = keys => keys.split(' ').map(key => examples[key] ?? l(key)).join(' ');
  for (const node of document.querySelectorAll('[data-lesson-text]')) {
    node.textContent = labels(node.dataset.lessonText);
    colorDescriptionSuits(node);
  }
  for (const node of document.querySelectorAll('[data-lesson-label]')) {
    node.setAttribute('aria-label', labels(node.dataset.lessonLabel));
  }
  guideWindow.render({ heading: t('guide'), closeLabel: t('close') });
}

function refreshInterface() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  $('status').dir = document.documentElement.dir;
  languageControl.value = language;
  languageControl.setAttribute('aria-label', t('language'));
  $('analytics-settings').closest('section').setAttribute('aria-label', t('privacy'));
  refreshLessons();
  renderPrivacy();
  toolbar.setAttribute('aria-label', t('toolbar'));
  $('board').setAttribute('aria-label', t('board'));
  for (const node of document.querySelectorAll('[data-copy]')) node.textContent = t(node.dataset.copy);
  historyWindow.translate();
  $('history-open').title = t('moveHistory');
  $('history-open').setAttribute('aria-label',t('moveHistory'));
  coachWindow.render({ heading: t('coach'), closeLabel: t('close') });
  $('coach-open').title = t('coach');
  $('coach-open').setAttribute('aria-labelledby', 'coach-strategy-label coach-quick');
  $('fullscreen-label').textContent = t(fullscreen ? 'leave' : 'fullscreen');
  refreshNewTable({ label: t('newTable'), optionsLabel: t('tableOptions'), confirmStart: confirmNewTable() });
  refreshHelp({ heading: t('help'), closeLabel: t('close') });
  for (const tip of $('help').querySelectorAll('[data-tip]')) {
    tip.textContent = quickGuide[language][tip.dataset.tip];
  }
  renderPaceSlider();
  renderBetLayout();
  settingsUI.render(language);
  renderProfile();
  renderRoomStats();
  applyAppearance();
  refreshHeader();
  refreshToolbar();
}
languageControl.addEventListener('change', () => {
  language = languageControl.value;
  saveProfile({ language });
  refreshInterface();
  render();
});
$('contrast').addEventListener('click', () => {
  contrast = !contrast;
  saveProfile({ contrast });
  applyAppearance();
});
refreshInterface();
save();
render();
import('./welcome-content.js?v=0.70.1').then(promptForAnalytics).finally(() => {
  welcomeReady = true;
  if (pendingDeal) render();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Pamięć offline jest niedostępna.', error));
}

for (const [kind, url] of Object.entries($('game-entry').dataset)) {
  if (kind !== 'pwaInstall' && kind !== 'pwaUpdate') continue;
  const script = document.createElement('script');
  script.src = url;
  document.head.append(script);
}

// Store the cumulative number of issued chips with the reserve. Resume a
// conversion after a closed page without adding it to the table or net result.
function reconcileChips(issued) {
  if (game.practice || !game.room || issued <= (game.coinApplied ?? 0)) return;
  // Another tab can already have advanced the table. Do not write its
  // predecessor back when a delayed wallet notification arrives.
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch { return; }
  if (saved?.coinHand !== game.coinHand) return;
  if (saved.coinApplied === issued) {
    game.room.reserve = saved.room.reserve;
    game.coinApplied = issued;
    refreshProgressView();
    return;
  }
  const delta = issued - (game.coinApplied ?? 0);
  const next = { ...game, coinApplied:issued, room:{...game.room,reserve:game.room.reserve+delta} };
  if (!save(next)) return;
  game.room.reserve = next.room.reserve;
  game.coinApplied = issued;
  refreshProgressView();
  render();
}
window.GamesChestCoins?.configure({
  poker, rules:()=>[],
  sky:()=>({available:availableTheme('starry-sky'),reward:{goal:rewards['starry-sky'],count:appearance.hands,description:t('completed')}}),
  saved:()=>JSON.parse(localStorage.getItem(key))?.galleryHands>=rewards['starry-sky'],
  grant() {
    if (coinSky) return;
    coinSky=true;
    try { localStorage.setItem(key+'.coin-sky','true'); } catch {}
    if (appearance.theme==='starry-sky') applyAppearance();
    refreshProgressView();
  },
  use() { appearance.theme='starry-sky'; applyAppearance(); saveProfile({theme:appearance.theme}); },
  chips() {
    let current;
    try { current=JSON.parse(localStorage.getItem(key)); } catch {}
    const real=competitive();
    const reserve=bankroll(real).reserve;
    const bank=real.players[0].stack+reserve;
    const enabled=Boolean(!game.practice && game.room && game.street==='done' &&
      current?.street==='done' && current.coinHand===game.coinHand &&
      current.room?.reserve===reserve && $('storage-warning').hidden);
    return {today:new Date().toDateString(),label:t('reserve'),title:t('bankroll'),reserve,bankroll:bank,token:game.coinHand,
      enabled,rate:poker.rate,render:(...args)=>renderEconomy(...args,{language,make,number,t,l,cardData,bank,enabled})};
  },
  reconcile:reconcileChips
});

// A crash between saving the settled table and queueing its receipt is safe.
// The wallet also checks the receipt inside the write transaction.
if (game.forfeited) window.GamesChestCoins?.submit(game.forfeited.id,game.forfeited.facts);
if (game.coinSettlement) window.GamesChestCoins?.submit(game.coinHand,game.coinSettlement);
window.addEventListener('storage',event=>{
  if (event.key!==key || !event.newValue || event.newValue===persisted || event.newValue!==localStorage.getItem(key)) return;
  const latest=JSON.parse(event.newValue);
  if (!latest?.coinHand || !latest.players?.length) return;
  persisted=event.newValue;
  appearance.hands=Math.max(appearance.hands,latest.galleryHands??0);
  if (pausedTable) { pausedTable=latest; refreshProgressView(); return; }
  game=latest;
  latestSeat=null;
  handTransition=null;
  pendingDeal=false;
  refreshLessons();
  render();
});
