export const playerPortraits = {
  dragon: 'Smok', ninja: 'Ninja', detective: 'Detektyw',
  astronaut: 'Astronauta', artist: 'Artysta', robot: 'Robot'
};

export function createAvatarFace({ portraitOrPhoto, name, language = 'pl' }) {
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
