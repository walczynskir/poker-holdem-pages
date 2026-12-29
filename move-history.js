// Store only public events plus the user's own cards. Never retain the room,
// deck, bot memory or concealed hands when a new set of players sits down.
export function handHistory(game, name, visibleCount = game.board.length, settling = false) {
  const { small, big, bigBlind, players } = game;
  const done = game.street === 'done' && !settling;
  const moves = [];
  const bets = players.map(() => 0);
  let pot = 0;
  const posts = [[small,'SB',bigBlind/2], [big,'BB',bigBlind]];
  players.forEach((p,i)=>{ if (p.entryBlind) posts.push([i,'entryBlind',p.entryBlind]); });
  for (const [seat, type, due] of posts) {
    const player = players[seat];
    const amount = Math.min(due, player.total);
    bets[seat] = amount;
    pot += amount;
    const paidBack = game.payouts.filter(p => p.seat === seat).reduce((sum,p) => sum + p.amount, 0);
    const allIn = player.total === amount && player.stack === paidBack;
    moves.push({ street:'preflop', seat, type, amount, pot, allIn });
  }
  // Old saves already contain the preflop decisions. A raise is the new
  // total on this street, a call is the extra cost and a fold pays nothing.
  for (const {seat, type, amount, allIn} of game.preflopActions ?? []) {
    const extra = type === 'raise' ? amount - bets[seat] : type === 'call' ? amount : 0;
    pot += extra;
    bets[seat] += extra;
    moves.push({ street:'preflop', seat, type, amount, pot, allIn:!!allIn });
  }
  for (const {street, seat, type, amount, increase, pot, allIn} of game.postflopActions ?? []) {
    moves.push({ street, seat, type:type === 'raise' && !increase ? 'bet' : type, amount, pot, allIn });
  }
  const awards = [];
  if (done) for (const {seat, amount, returned, score} of game.payouts) {
    const award = awards.find(entry => entry.seat === seat && entry.returned === returned);
    if (award) award.amount += amount;
    else awards.push({seat, amount, returned, rank:score?.[0]});
  }
  return {
    hand:game.hand, bigBlind, moves, awards, board:game.board.slice(0,visibleCount),
    partial:!!game.partialHistory || !game.preflopActions || (!!visibleCount && !game.postflopActions),
    players:players.map((player,seat) => ({
      name:name(seat), dealer:seat === game.dealer,
      ...(done ? {total:player.total} : {}),
      cards:!seat || (done && game.showdown && !player.folded) ? player.cards.slice() : []
    }))
  };
}

// Both the live game and archived hands separate awards from uncalled chips.
// Only the change in stack is a gain or loss for this hand.
export function settlement(hand) {
  const rows = hand.players.map(({total},seat)=>({seat,total,award:0,refund:0}));
  for (const payment of hand.payouts ?? hand.awards) {
    const row = rows[payment.seat];
    if (payment.returned) row.refund += payment.amount;
    else {
      row.award += payment.amount;
      row.rank = payment.score?.[0] ?? payment.rank;
    }
  }
  // Pre-0.65.1 logs have a running pot. Its changes include only the
  // extra chips on a raise, even if a blind was already posted.
  if (!hand.partial && hand.moves && rows.some(r=>r.total==null)) {
    const paid = rows.map(()=>0);
    let pot = 0;
    for (const move of hand.moves) {
      paid[move.seat] += move.pot - pot;
      pot = move.pot;
    }
    if (pot === rows.reduce((sum,r)=>sum+r.award+r.refund,0))
      rows.forEach(r=>{r.total ??= paid[r.seat];});
  }
  for (const row of rows) {
    row.received = row.award + row.refund;
    row.net = row.total==null ? null : row.received - row.total;
  }
  return rows;
}

// Completed hands are newest first. The live hand is stored separately.
const archiveLimit = 3;

export function retainedHands(archive) {
  if (!Array.isArray(archive)) return [];
  return archive.length > archiveLimit ? archive.slice(0, archiveLimit) : archive;
}

export function recentHands(game, name) {
  const previous = retainedHands(game.recentHands);
  if (game.street !== 'done') return previous;
  return [handHistory(game, name), ...previous.slice(0, archiveLimit - 1)];
}
