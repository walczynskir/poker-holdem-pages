export const playerPortraits = {
  dragon: 'Smok', ninja: 'Ninja', detective: 'Detektyw',
  astronaut: 'Astronauta', artist: 'Artysta', robot: 'Robot'
};

// Stable seat order and IDs share one offline asset (three rows of three).
export const realisticPortraits = Object.freeze(Array.from({ length: 9 }, (_, i) => 'portrait-' + (i + 1)));

export function createAvatarFace({ portraitOrPhoto, name, language = 'pl' }) {
  const index = realisticPortraits.indexOf(portraitOrPhoto);
  if (index >= 0) {
    const face = document.createElement('span');
    face.className = 'player-avatar-realistic';
    face.setAttribute('aria-hidden', 'true');
    face.style.backgroundImage = 'url("' + new URL('avatars/portraits.jpg', import.meta.url).href + '")';
    face.style.backgroundPosition = (index % 3) * 50 + '% ' + Math.floor(index / 3) * 50 + '%';
    return face;
  }
  const portrait = Object.hasOwn(playerPortraits, portraitOrPhoto);
  const image = portrait || portraitOrPhoto?.startsWith('data:image/');
  const element = document.createElement(image ? 'img' : 'span');
  element.setAttribute('aria-hidden', 'true');
  if (image) {
    element.src = portrait ? new URL('avatars/' + portraitOrPhoto + '.png', import.meta.url).href : portraitOrPhoto;
    if (portrait) element.className = 'player-avatar-portrait';
    element.alt = '';
  } else {
    element.textContent = Array.from(name)[0]?.toLocaleUpperCase(language) ?? '';
  }
  return element;
}

export function withPlayerTurnIndicator(avatar, { minTouchTarget = false } = {}) {
  const frame = avatar.ownerDocument.createElement('span');
  frame.className = 'gc-player-turn-avatar';
  if (minTouchTarget) {
    frame.setAttribute('data-gc-player-touch-target', '');
    if (avatar.matches('.player-avatar-button')) {
      const face = avatar.ownerDocument.createElement('span');
      face.className = 'gc-player-avatar-face';
      face.append(...avatar.childNodes);
      avatar.append(face);
    }
  }
  frame.append(avatar);
  return frame;
}
