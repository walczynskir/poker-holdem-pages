// Public preflop evidence only. A forced post and an all-in call do not
// convey the same information as choosing to push the price up.
export function isShove(r) {
  return r.stack===0 && r.preflop==='raise' && (r.aggressor || r.shoveSpot || r.shoved);
}

export function shoveRange(view,r,mode) {
  if (view.board.length || !isShove(r)) return;
  const blind=view.bigBlind || 20;
  const wager=r.wager ?? view.target;
  // How much could the raiser actually risk? Include the players behind,
  // even when the player asking for advice has only a few chips left.
  const cover=Math.max(view.legal.max ?? wager,...view.ranges.filter(p=>p!==r)
    .map(p=>(p.wager ?? 0)+(p.stack ?? 0)));
  const depth=Math.min(wager,cover)/blind;
  const limps=r.limpers?.length ?? 0;
  const level=r.raiseLevel || 1;
  const stake={10:1,20:.57,50:.25,100:.10}[blind] ?? 0;
  const short=Math.max(0,1-depth/32);
  const position=r.behindAtOpen ?? 3;
  // Interpolate combination weights (not frequencies). An extra unit of
  // weight on marginal hands represents many more combos than on AA.
  const steal=1+Math.min(3,limps)*.09+Math.max(-.25,(3-position)*.08);
  const pressure=level>=3 ? .18 : level===2 ? .5 : steal;
  const base=(short*short*(.22+.24*stake)+.012*stake)*pressure;
  // The saved window counts genuine opportunities, not every hand.
  // Allow weak evidence to move the estimate a little before calling
  // someone a habitual shover. A single shove is never enough.
  const sample=mode==='exploit' && r.shoveSpot && r.profile?.preShoves;
  const total=sample && /^[fr]{1,16}$/.test(sample) ? sample.length : 0;
  const shoves=total ? sample.split('r').length-1 : 0;
  const signal=shoves>=2 ? Math.max(0,shoves-1-total*.12) : 0;
  const reliability=Math.min(1,total/10);
  const blend=Math.min(1,signal*signal/(total+3))*reliability**4;
  const width=base+(1-base)*blend;
  return {depth,width,limps,level,total,shoves};
}

// Two alternative assumptions on the same simulated deals. Both leave
// room for traps and bluffs. These are sensitivity checks, not bounds.
export function shoveWeight({high,low,suited},width) {
  if (high===low ? high>=11 : high===14 && low===13) return 1;
  if (high===low ? high>=9 : high===14 && low>=(suited ? 10 : 11) || high===13 && low===12)
    return .33+.65*width;
  if (high===low || low>=10 || high===14 && suited) return .025+.575*width;
  if (high===14 || high>=11 && low>=9 || suited && high-low<=2) return .002+.098*width;
  return .002;
}
