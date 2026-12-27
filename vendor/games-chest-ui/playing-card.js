// Passive card faces. The owner supplies legal moves, controls and localized labels.
globalThis.GamesChestPlayingCard = (() => {
  const assets = new URL('.', document.currentScript.src);
  const suitNames = { '♣': 'clubs', '♦': 'diamonds', '♠': 'spades', '♥': 'hearts' };
  const shapes = {
    clubs: 'M 0 -49 C -25 -49 -33 -23 -16 -6 C -55 -20 -57 39 -23 32 Q -10 30 -5 16 Q -6 33 -18 44 L 18 44 Q 6 33 5 16 Q 10 30 23 32 C 57 39 55 -20 16 -6 C 33 -23 25 -49 0 -49 Z',
    diamonds: 'M 0 -50 L 36 0 L 0 50 L -36 0 Z',
    spades: 'M 0 -49 C -11 -30 -45 -11 -45 8 C -45 33 -16 39 -5 15 Q -6 33 -18 44 L 18 44 Q 6 33 5 15 C 16 39 45 33 45 8 C 45 -11 11 -30 0 -49 Z',
    hearts: 'M 0 46 C -12 29 -46 5 -46 -19 C -46 -48 -12 -51 0 -28 C 12 -51 46 -48 46 -19 C 46 5 12 29 0 46 Z'
  };
  const court = { J: 'jack', Q: 'queen', K: 'king' };
  const pair = y => [[34,y],[66,y]];
  const ends = [...pair(25),...pair(123)];
  const six = [...ends,...pair(74)];
  const eight = [...ends,...pair(58),...pair(90)];
  const positions = {
    A: [[50,74]], 2: [[50,25],[50,123]], 3: [[50,25],[50,74],[50,123]],
    4: ends, 5: [...ends,[50,74]], 6: six, 7: [...six,[50,49]],
    8: [...six,[50,49],[50,99]], 9: [...eight,[50,74]], 10: [...eight,[50,41],[50,107]]
  };

  function face({ rank, suit, index = rank, label, state }, format = 'full', { exposed = false, band, edge = 'center' } = {}) {
    if (Object.hasOwn(suitNames, suit)) suit = suitNames[suit];
    if (format !== 'back' && !Object.hasOwn(shapes, suit)) throw new TypeError('Unknown card suit');
    const node = document.createElement('span');
    node.className = 'gc-playing-card gc-pc-' + format;
    if (state) node.dataset.state = state;
    node.setAttribute('role','img');
    node.setAttribute('aria-label', label || (format === 'back' ? 'Card back' : [index, suit].join(' ')));
    if (format === 'back') return node;
    const pip = (x,y,w) => '<path transform="translate(' + x + ' ' + y + ') scale(' +
      (y > 74 ? -w : w) / 100 + ')" fill="currentColor" d="' + shapes[suit] + '"/>';
    const corner = '<text x="13" y="21" font-size="21" text-anchor="middle" fill="currentColor"></text>' + pip(13,33,18);
    node.classList.toggle('gc-pc-red', suit === 'diamonds' || suit === 'hearts');
    if (format === 'full' && ['top','center','bottom'].includes(band)) {
      node.dataset.gcBand = band;
      const strip = document.createElement('span');
      strip.className = 'gc-pc-band';
      strip.textContent = index + Object.keys(suitNames).find(symbol => suitNames[symbol] === suit);
      node.append(strip);
      return node;
    }
    if (format === 'mini' || format === 'solitaire') {
      const mark = format === 'mini' ? node : document.createElement('span');
      if (mark !== node) {
        if (!['center', 'left', 'right', 'top'].includes(edge)) throw new TypeError('Unknown exposed card edge');
        mark.className = 'gc-pc-mark';
        node.dataset.gcEdge = edge;
        node.append(mark);
      }
      mark.innerHTML = '<b></b><svg viewBox="-50 -50 100 100">' + pip(0,0,100) + '</svg>';
      mark.firstChild.textContent = index;
      // Only a fully exposed card may switch faces when resized. The tableau
      // can also cover it later by changing its physical edge.
      if (format === 'mini' || edge !== 'center' ||
          !(Object.hasOwn(positions, rank) || Object.hasOwn(court, rank))) return node;
    }

    const portrait = Object.hasOwn(court, rank) ? court[rank] : null;
    const hand = format === 'hand';
    const points = Object.hasOwn(positions, rank) ? positions[rank] : [[50,74]];
    let art;
    if (portrait) {
      art = hand ? '<image width="100" height="148"/>' : '<image x="23" y="29" width="54" height="90"/>';
    } else if (hand && !exposed) {
      art = pip(50,74,96);
    } else {
      // Below a horizontal index the pips can use the space normally reserved for corners.
      const size = rank === 'A' ? (hand ? 80 : 49) : (hand ? 21 : 16);
      art = points.map(([x,y]) => pip(hand ? 50 + (x - 50) * 1.3 : x, y, size)).join('');
    }
    const indexArt = format === 'trick' ? '<g class="gc-pc-corner">' + corner + '</g>' : corner;
    const center = format === 'trick' ? '<g class="gc-pc-art">' + art + '</g>' : art;
    node.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" viewBox="0 0 100 148">' +
      (hand ? art : center + indexArt + '<g class="gc-pc-opposite" transform="rotate(180 50 74)">' + indexArt + '</g>') + '</svg>');
    if (portrait) {
      const file = new URL('court/' + portrait + '-' + suit + '.svg', assets);
      node.querySelector('image').setAttribute('href', file.href);
    }
    if (hand || format === 'trick') {
      const strip = document.createElement('span');
      strip.className = 'gc-pc-index';
      strip.innerHTML = '<b></b><svg viewBox="-50 -50 100 100">' + pip(0,0,100) + '</svg>';
      strip.firstChild.textContent = index;
      node.append(strip);
    }
    if (!hand) {
      for (const text of node.querySelectorAll('text')) {
        text.textContent = index;
        if (index === '10') text.setAttribute('letter-spacing','-2');
      }
    }
    return node;
  }
  // Only collapsed piles need a paper edge. A fan already shows its layers.
  function setPileSize(element, size) {
    element.dataset.gcPileDepth = size >= 5 ? '2' : size > 1 ? '1' : '0';
    return element;
  }

  // The host owns the accessible name and any pointer/keyboard interaction.
  function pileMarker(marker) {
    const symbol = document.createElement('span');
    symbol.className = 'gc-pile-marker';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = marker;
    const suit = /[♠♥♣♦]$/u.exec(marker);
    if (suit) symbol.dataset.gcSuit = suit[0];
    return symbol;
  }

  return { face, setPileSize, pileMarker };
})();
