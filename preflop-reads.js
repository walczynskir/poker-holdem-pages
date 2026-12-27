// One rolling sample per seat and kind of opportunity. Only completed
// hands count, so a raise can't be used as evidence for itself.
export const band = behind => behind >= 5 ? 'early' : behind <= 2 ? 'late' : 'middle';

function remember(player, key, result) {
  const prior = player.reads?.[key];
  const recent = typeof prior === 'string' ? prior : '';
  player.reads = { ...player.reads, [key]: (recent + result).slice(-16) };
}

export function recordHand(game, position) {
  const history = game.preflopActions;
  if (!history?.length) return;
  let opener = null;
  let threeBet = false;
  for (const move of history) {
    const player = game.players[move.seat];
    if (!opener) {
      // Only include genuine chances to open. A limp ends that sequence.
      if (move.type === 'check') break;
      const behind = game.players.length - 1 - position(game, move.seat);
      if (move.type === 'raise' && !move.fullRaise) break;
      let result = move.type[0];
      if (move.type === 'raise' && game.showdown && !player.folded) {
        // Only exposed hands. An unusual opening is evidence of a wider
        // range, never proof that this player was bluffing.
        const [hi, lo] = player.cards.map(c => c % 13 + 2).sort((a,b) => b-a);
        const suited = Math.floor(player.cards[0]/13) === Math.floor(player.cards[1]/13);
        if (hi !== lo && !suited && lo <= 8 && hi <= 13) result = 'w';
      }
      remember(player, band(behind), result);
      if (move.type === 'call') break;
      if (move.type === 'raise') opener = move;
    } else if (!threeBet) {
      if (move.type !== 'raise') continue;
      if (!move.fullRaise) break;
      threeBet = true;
    } else if (move.seat === opener.seat) {
      remember(player, 'vsThree', move.type[0]);
      break;
    } else if (move.type === 'raise') break;
  }
}

function counts(sample) {
  const s = typeof sample === 'string' && /^[frcw]{1,16}$/.test(sample) ? sample : '';
  return { total:s.length, raises:s.replace(/[fc]/g,'').length,
    folds:s.split('f').length-1, weak:s.split('w').length-1 };
}

export function readOpener(reads, behind) {
  const key = band(behind);
  const opens = counts(reads?.[key]);
  const replies = counts(reads?.vsThree);
  const frequency = opens.raises / opens.total;
  const wide = opens.total >= 8 && (frequency >= (key === 'early' ? .35 : key === 'middle' ? .45 : .60)
    || (opens.weak >= 2 && frequency >= .25));
  const tight = opens.total >= 12 && frequency <= (key === 'late' ? .17 : .09);
  return { ...opens, wide, tight, replies, foldsOften: replies.total >= 6 && replies.folds / replies.total >= .7 };
}
