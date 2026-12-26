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
