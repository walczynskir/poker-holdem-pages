// Each seat remembers only public responses. Strings also survive a shallow
// copy into the next deal without sharing mutable history with the last one.
function recent(profile, key) {
  const value = profile?.[key];
  return typeof value === 'string' && /^[fcr]{1,16}$/.test(value) ? value : '';
}

export function recordDecision(profile, type, context) {
  const next = {
    ...profile,
    decisions: (profile?.decisions ?? 0) + 1,
    raises: (profile?.raises ?? 0) + Number(type === 'raise')
  };
  if (context) next[context] = (recent(profile, context) + type[0]).slice(-16);
  return next;
}

export function responseRead(profiles, context) {
  const samples = profiles.map(p => recent(p, context)).filter(s => s.length >= 3);
  const responses = samples.join('');
  const total = responses.length;
  const folds = responses.split('f').length - 1;
  const raises = responses.split('r').length - 1;
  // Don't extrapolate from a single regular at a full table. More opponents
  // must fold for a steal to succeed, so require stronger evidence there.
  const enough = total >= 8 && samples.length * 3 >= profiles.length * 2;
  const loose = context === 'vsOpen' ? .7 + .02 * profiles.length : .60;
  const sticky = context === 'vsOpen' ? .48 : .28;
  let style = 'base';
  if (enough) {
    if (raises / total >= .20 || folds / total <= sticky) style = 'tight';
    else if (folds / total >= loose && !samples.some(s => s.length >= 5 && s.split('f').length - 1 < s.length / 2)) style = 'wide';
  }
  return { style, total, folds, raises, enough };
}

// One observation per completed hand and phase. A player who first
// checks and later shoves contributes one shove, never two observations.
export function recordShoves(game) {
  const seated=game.room?.members.filter(m=>game.players.some(p=>p.id===m.id)) ?? [];
  for (const [moves,key] of [[game.preflopActions,'preShoves'],[game.postflopActions,'postShoves']]) {
    const seen=new Map();
    for (const a of moves ?? []) {
      if (!a.shoveSpot) continue;
      seen.set(a.seat,a.type==='raise' && a.allIn ? 'r' : 'f');
    }
    for (const [seat,result] of seen) {
      const p=game.players[seat];
      const append=profile=>({...profile,[key]:(recent(profile,key)+result).slice(-16)});
      p.profile=append(p.profile);
      for (const m of seated) if (m.id!==p.id) m.memory[p.id]=append(m.memory[p.id]);
    }
  }
}

export function shoveRead(r,post) {
  if (!r.shoveSpot || r.stack!==0) return;
  const sample=recent(r.profile,post ? 'postShoves':'preShoves');
  const shoves=sample.split('r').length-1;
  if (sample.length>=8 && shoves>=3) return {shoves,total:sample.length,name:r.name};
}
