import { withPlayerTurnIndicator } from './player-avatar.js';

// Both labels share the same grid cell. Hiding one leaves its intrinsic size
// intact, so choosing the short name cannot cause another resize.
let names;
function fitNames(entries) {
  for (const { target } of entries) {
    const full = target.firstElementChild;
    target.toggleAttribute('data-short', full.scrollWidth > full.clientWidth);
  }
}

export function setPlayerTurn(seat, active) {
  const player = seat.querySelector('.gc-player-seat__player');
  if (active) player.setAttribute('aria-current', 'true');
  else player.removeAttribute('aria-current');
}

/** Provide a fresh editor.avatar(index). The game owns the seat's position and data. */
export function createPlayerSeat({
  avatar, name, shortName, value, valueLabel, status, active = false, layout = 'auto',
  captionLayout = 'stack', badge, winner = false
}) {
  const seat = document.createElement('div');
  seat.className = 'gc-player-seat';
  seat.dataset.layout = layout;
  const player = document.createElement('div');
  player.className = 'gc-player-seat__player';
  player.setAttribute('role', 'group');
  player.setAttribute('aria-label', [name, valueLabel ?? value, status]
    .filter(part => part != null && part !== '').join(' · '));
  const caption = document.createElement('div');
  caption.className = 'gc-player-seat__caption';
  caption.setAttribute('aria-hidden', 'true');
  caption.dataset.caption = captionLayout;
  caption.toggleAttribute('data-winner', winner);
  const label = document.createElement('span');
  label.className = 'gc-player-name';
  label.title = name;
  function text(parent, content, className = '') {
    const part = document.createElement('bdi');
    part.className = className;
    part.textContent = content;
    parent.append(part);
  }
  text(label, name);
  if (shortName && shortName !== name) {
    text(label, shortName);
    names ??= new ResizeObserver(fitNames);
    names.observe(label);
  }
  caption.append(label);
  if (value != null && value !== '') text(caption, value, 'gc-player-value');
  if (status) text(caption, status, 'gc-player-seat__status');
  const portrait = withPlayerTurnIndicator(avatar, { minTouchTarget: true });
  if (badge) {
    badge.classList.add('gc-player-seat__badge');
    portrait.append(badge);
  }
  player.append(portrait, caption);
  seat.append(player);
  setPlayerTurn(seat, active);
  return seat;
}
