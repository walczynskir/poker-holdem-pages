// One rolling sample per seat and kind of opportunity. Only completed
// hands count, so a raise can't be used as evidence for itself.
export const band = behind => behind >= 5 ? 'early' : behind <= 2 ? 'late' : 'middle';

// A first raise after one or more limps faces different incentives from an
// unopened pot. Never borrow ordinary samples (including responses to a 3-bet).
const sampleKey = (behind, limped) => (limped ? 'iso-' : '') + band(behind);
const replyKey = limped => limped ? 'iso-vsThree' : 'vsThree';

function appendRead(player, key, result) {
  const prior = player.reads?.[key];
  const recent = typeof prior === 'string' ? prior : '';
  player.reads = { ...player.reads, [key]: (recent + result).slice(-16) };
}

export function recordHand(game, position) {
  const history = game.preflopActions;
  if (!history?.length) return;
  // The tutor has been present for every hand. Each bot remembers only
  // public openings and responses to a 3-bet it saw while seated.
  const observers = game.room?.members.filter(m => game.players.some(p => p.id === m.id));
  function remember(player, key, result) {
    appendRead(player, key, result);
    if (!observers) return;
    for (const observer of observers) {
      if (observer.id === player.id) continue;
      const profile = observer.memory[player.id] ??= {};
      appendRead(profile, key, result);
    }
  }
  let opener = null;
  let threeBet = false;
  let directKey;
  let limped = false;
  for (const move of history) {
    const player = game.players[move.seat];
    if (!opener) {
      // A newcomer's free check need not close preflop betting.
      if (move.type === 'check' && player.entryBlind) continue;
      if (move.type === 'check' && !limped) break;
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
      if (!move.raiseBlocked) remember(player, sampleKey(behind, limped), result);
      if (move.type === 'call') limped = true;
      if (move.type === 'check') break;
      if (move.type === 'raise') {
        opener = move;
        if (!limped && !move.allIn && move.amount <= 5 * game.bigBlind) directKey = threeKey(behind);
      }
    } else if (!threeBet) {
      // Folds keep the same opportunity open for the next seat. After a
      // caller, raising is a squeeze and belongs to a different sample.
      if (directKey && !move.raiseBlocked && !move.shortOnly &&
          (move.type !== 'raise' || move.fullRaise)) {
        remember(player, directKey, move.type[0]);
      }
      if (move.type !== 'fold') directKey = null;
      if (move.type !== 'raise') continue;
      if (!move.fullRaise) break;
      threeBet = true;
    } else if (move.seat === opener.seat) {
      remember(player, replyKey(limped), move.type[0]);
      break;
    } else if (move.type === 'raise') break;
  }
}

function counts(sample) {
  const s = typeof sample === 'string' && /^[frcw]{1,16}$/.test(sample) ? sample : '';
  return { total:s.length, raises:s.replace(/[fc]/g,'').length,
    folds:s.split('f').length-1, weak:s.split('w').length-1 };
}

// Group by the position of the original opener. Stealing from the button
// should not make a re-raise against an early open look routine.
const threeKey = behind => 'three-' + band(behind);
export function readThreeBet(reads, behind) {
  const {raises,total} = counts(reads?.[threeKey(behind)]);
  const frequency = raises / total;
  const wide = total >= 8 && frequency >= (band(behind)==='late' ? .4 : .3);
  const tight = total >= 12 && raises === 0;
  return {raises,total,wide,tight};
}

export function readOpener(reads, behind, limped = false) {
  const key = band(behind);
  const opens = counts(reads?.[sampleKey(behind, limped)]);
  const replies = counts(reads?.[replyKey(limped)]);
  const frequency = opens.raises / opens.total;
  const wide = opens.total >= 8 && (frequency >= (key === 'early' ? .35 : key === 'middle' ? .45 : .60)
    || (opens.weak >= 2 && frequency >= .25));
  const tight = opens.total >= 12 && frequency <= (key === 'late' ? .17 : .09);
  return { ...opens, wide, tight, replies, foldsOften: replies.total >= 6 && replies.folds / replies.total >= .7 };
}
