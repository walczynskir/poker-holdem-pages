import { settlement } from './move-history.js?v=0.65.1';
import { mountHistoryOrder } from './vendor/holdem-history/history-panel.js?v=1.52.0-7e6d2d2fe073';

export function mountMoveHistory(dialog, { make, t, l, number, signed, cardData, colorDescriptionSuits, restoreFocus }) {
  const view = GamesChestDialogWindow.mount(dialog, {accentHeader:true, restoreFocus});
  const get = id => dialog.querySelector('#' + id);
  const list = get('log');
  const older = get('older-hand');
  const newer = get('newer-hand');
  const order = mountHistoryOrder(get('history-order'), {list, onChange:render});
  let hands, index;

  function cards(values) {
    const node = make('bdi','log-cards',values.map(value => cardData(value).label).join(' '));
    node.dir = 'ltr';
    colorDescriptionSuits(node);
    return node;
  }

  function playerLabel(player) {
    const label = make('span','log-name');
    label.append(make('bdi','',player.name));
    if (player.dealer) label.append(make('bdi','log-dealer','D'));
    return label;
  }

  function moveRow(hand, i) {
    const {seat, type, amount, pot, allIn} = hand.moves[i];
    const row = make('li','log-move');
    row.dataset.gcHistoryAnchor = String(i+1);
    if (i === hand.moves.length-1) row.setAttribute('aria-current','step');
    let action;
    if (type === 'fold') action = t('fold');
    else if (type === 'check') action = t('logCheck');
    else {
      const key = {entryBlind:'entryBlind',raise:'logRaise',bet:'logBet',call:'logCall'}[type];
      action = (key ? t(key) : type)+' '+number(amount);
    }
    if (allIn) action += ' · All-in';
    row.append(make('span','log-number',number(i+1)),playerLabel(hand.players[seat]),
      make('bdi','log-action',action),make('span','log-pot',t('pot')+' '+number(pot)));
    return row;
  }

  function renderSettlement(hand) {
    const section = make('section','log-end');
    section.append(make('strong','log-heading',t('done')));
    if (hand.players.some((player,seat) => seat && player.cards.length)) {
      const shown = make('div','log-shown');
      shown.append(t('shownCards'));
      for (const player of hand.players) if (player.cards.length) {
        const pair = make('span','');
        pair.append(playerLabel(player),cards(player.cards));
        shown.append(pair);
      }
      section.append(shown);
    }
    const rows = settlement(hand).filter(r=>r.total || r.received)
      .sort((a,b)=>b.award-a.award || b.refund-a.refund);
    for (const {seat,award,refund,received,total,net,rank} of rows) {
      const row = make('div','log-award');
      row.append(playerLabel(hand.players[seat]));
      if (rank != null) row.append(l('hands').split(',')[rank]);
      if (net != null) {
        const result = make('strong','log-net',t('handResult')+' ');
        result.append(make('bdi','',signed(net)));
        row.append(result);
      }
      const details = make('div','log-breakdown');
      const add = (key,value) => details.append(make('span','',t(key)+' '+number(value)));
      if (award) add('potPayout',award);
      if (refund) add('returnedBet',refund);
      if (refund || !award) add('received',received);
      if (total != null) add('contributed',total);
      row.append(details);
      section.append(row);
    }
    return section;
  }

  function render() {
    const hand = hands[index];
    older.disabled = index === hands.length-1;
    newer.disabled = index === 0;
    for (const [button,key] of [[older,'olderHand'],[newer,'newerHand']]) {
      button.title = t(key);
      button.setAttribute('aria-label',button.title);
    }
    const label = (index ? t('resultHand') : t('currentHand'))+' '+number(hand.hand);
    const stakes = make('bdi','',number(hand.bigBlind/2)+'/'+number(hand.bigBlind));
    stakes.dir = 'ltr';
    get('history-hand').replaceChildren(label,' · ',stakes,' · ',cards(hand.players[0].cards));
    get('history-partial').hidden = !hand.partial;
    order.update(hand.moves.length);
    const reversed = order.value === 'last';
    const rounds = [['preflop',0],['flop',3],['turn',4],['river',5]];
    const sections = [];
    for (const [street,count] of rounds) {
      if (count > hand.board.length) break;
      const section = make('section','');
      const heading = make('strong','log-heading',t(street));
      if (count) heading.append(cards(hand.board.slice(0,count)));
      section.append(heading);
      const rows = make('ol','log-rows');
      for (let offset=0; offset<hand.moves.length; offset++) {
        const i = order.index(offset);
        if (hand.moves[i].street === street) rows.append(moveRow(hand,i));
      }
      if (rows.childElementCount) section.append(rows);
      sections.push(section);
    }
    if (hand.awards.length) sections.push(renderSettlement(hand));
    list.replaceChildren(...(reversed ? sections.reverse() : sections));
    view.body.scrollTop = 0;
  }
  older.onclick = () => { index++; render(); };
  newer.onclick = () => { index--; render(); };
  function translate() {
    view.render({heading:t('moveHistory'), closeLabel:t('close')});
    if (dialog.open) render();
  }
  return {
    translate,
    open(current, previous = []) {
      hands = [current, ...previous];
      index = 0;
      render();
      view.open();
    }
  };
}
