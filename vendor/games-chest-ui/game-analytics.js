const activeWindow = 120_000;
const reportInterval = 30_000;

function eventData({ variant, difficulty }) {
  return Object.fromEntries(Object.entries({ variant, difficulty })
    .filter(([, value]) => typeof value === 'string' && /^[a-z0-9-]{1,48}$/.test(value)));
}

export function createGameAnalytics({ storageKey, websiteId, game, domains = [], lanTest = false }) {
  const match = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(location.hostname);
  const localAddress = match && (match[1] === '10' ||
    (match[1] === '192' && match[2] === '168') ||
    (match[1] === '172' && Number(match[2]) >= 16 && Number(match[2]) <= 31));
  const test = lanTest && localAddress && location.protocol === 'http:';
  const permitted = domains.includes(location.hostname) && (location.protocol === 'https:' || test);
  const tag = test ? game + '-test' : game;
  let choice;
  let tracker;
  let waiting = [];
  let round;
  let report;

  function readChoice() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      if (value?.enabled === false || (value?.enabled === true && Number.isSafeInteger(value.since))) return value;
    } catch {}
  }

  choice = readChoice();

  function consent() {
    // Re-read before sending so revocation in another tab stops transmission immediately.
    return choice?.enabled && readChoice()?.since === choice.since;
  }

  function flush() {
    if (!permitted || !consent() || !navigator.onLine || !waiting.length) return;
    if (tracker?.ready) {
      for (const [event, data] of waiting.splice(0)) {
        const request = event === 'game-open' ? window.umami.track() : window.umami.track(event, data);
        Promise.resolve(request).catch(() => {});
      }
      return;
    }
    if (tracker) return;
    const script = document.createElement('script');
    tracker = { script, ready: false };
    script.src = 'https://cloud.umami.is/script.js';
    Object.assign(script.dataset, {
      websiteId, tag, domains: domains.join(','), autoTrack: 'false',
      excludeSearch: 'true', excludeHash: 'true', doNotTrack: 'true'
    });
    script.onload = () => {
      if (tracker?.script !== script) return;
      if (typeof window.umami?.track !== 'function') {
        script.remove();
        tracker = undefined;
        return;
      }
      tracker.ready = true;
      flush();
    };
    script.onerror = () => {
      if (tracker?.script === script) tracker = undefined;
      script.remove();
    };
    document.head.append(script);
  }

  function emit(event, data) {
    if (!permitted || !consent()) return;
    if (waiting.length >= 100) waiting.shift();
    waiting.push([event, data]);
    flush();
  }

  function tick(stop = false) {
    if (!round || round.last === undefined) return;
    const now = performance.now();
    const until = Math.min(now, round.expires);
    round.pending += Math.max(0, until - round.last);
    const paused = stop || now >= round.expires || document.hidden || Boolean(document.querySelector('dialog[open]'));
    round.last = paused ? undefined : now;
    if (!paused && round.pending < reportInterval) return;
    const seconds = Math.floor(round.pending / 1000);
    if (!seconds) return;
    round.pending -= seconds * 1000;
    emit('game-active-time', { ...round.data, seconds });
  }

  function reset() {
    round = undefined;
    waiting = [];
    if (tracker && !tracker.ready) {
      tracker.script.remove();
      tracker = undefined;
    }
  }

  function setChoice(enabled) {
    const next = enabled ? { enabled: true, since: consent() ? choice.since : Date.now() } : { enabled: false };
    const previous = choice;
    let saved = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      saved = true;
    } catch {}
    // Fail closed on storage errors. An in-memory refusal still applies to this page.
    choice = saved || !enabled ? next : { enabled: false };
    if (!consent()) reset();
    else if (choice.since !== previous?.since) emit('game-open');
    return saved;
  }

  function refreshChoice() {
    const next = readChoice();
    if (next?.since !== choice?.since || !next?.enabled) reset();
    choice = next;
  }

  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) refreshChoice();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) tick(true); });
  window.addEventListener('pagehide', () => tick(true));
  window.addEventListener('pageshow', event => { if (event.persisted) refreshChoice(); });
  window.addEventListener('online', flush);
  document.addEventListener('focusin', () => { if (document.querySelector('dialog[open]')) tick(true); });
  setInterval(() => { tick(); flush(); }, reportInterval);
  if (consent()) emit('game-open');

  return {
    enabledHost: Boolean(permitted),
    decision: () => choice?.enabled,
    setChoice,
    move(marker, { variant, difficulty } = {}) {
      if (!permitted || !consent()) return;
      tick();
      if (!round) {
        const data = eventData({ variant, difficulty });
        round = { data, pending: 0 };
        if (marker !== choice.since) emit('game-round-start', data);
      }
      if (!document.hidden && !document.querySelector('dialog[open]')) {
        round.last = performance.now();
        round.expires = round.last + activeWindow;
      }
      return choice.since;
    },
    finish(marker, { variant, difficulty } = {}) {
      tick(true);
      if (permitted && consent() && marker === choice.since) {
        const data = round?.data ?? eventData({ variant, difficulty });
        emit('game-round-finish', data);
      }
      round = undefined;
    },
    abandon() {
      tick(true);
      round = undefined;
    }
  };
}

export function mountAnalyticsDialog(analytics, { labels, privacyUrl, openers = [], onOpen, onClose }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'gc-game-analytics';
  const description = document.createElement('p');
  description.id = dialog.id + '-description';
  description.textContent = labels.description;
  dialog.setAttribute('aria-describedby', description.id);
  const privacy = document.createElement('a');
  privacy.href = privacyUrl;
  privacy.textContent = labels.privacy;
  privacy.target = '_blank';
  privacy.rel = 'noopener noreferrer';
  const status = document.createElement('p');
  const error = document.createElement('p');
  error.role = 'status';
  error.hidden = true;
  error.textContent = labels.saveError;
  const footer = document.createElement('div');
  footer.setAttribute('data-gc-dialog-footer', '');
  for (const [enabled, label] of [[false, labels.decline], [true, labels.accept]]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'gc-dialog-button';
    button.textContent = label;
    button.addEventListener('click', () => {
      if (analytics.setChoice(enabled)) dialog.close();
      else error.hidden = false;
    });
    footer.append(button);
  }
  dialog.append(description, status, privacy, error, footer);
  document.body.append(dialog);
  let opener;
  const view = GamesChestDialogWindow.mount(dialog, { accentHeader: true, restoreFocus() {
    if (analytics.decision() === undefined) analytics.setChoice(false);
    opener?.focus({ preventScroll: true });
    onClose?.();
  } });
  view.render({ heading: labels.title, closeLabel: labels.close });
  function open(source) {
    if (dialog.open) return;
    opener = source ?? document.activeElement;
    error.hidden = true;
    const choice = analytics.decision();
    status.hidden = choice === undefined;
    status.textContent = choice ? labels.enabled : labels.disabled;
    onOpen?.();
    view.open();
  }
  for (const source of openers) source.addEventListener('click', () => open(source));
  return { open, dialog };
}
