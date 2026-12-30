// The roster is ordered by preferred stake, with random identities. Spread
// the six profiles across each limit. A replacement fills the same niche.
const roster = [
  'looseAggressive','loosePassive','balanced','tightAggressive','tightPassive','loosePassive',
  'gambler','tightAggressive','balanced','looseAggressive','loosePassive','balanced',
  'tightAggressive','tightPassive','balanced','looseAggressive','loosePassive','tightAggressive',
  'gambler','tightPassive','balanced','looseAggressive','loosePassive','tightAggressive'
];

// style remains the compatible seat value for old games and table selection.
// Liking to see flops is independent of taking the betting lead.
const profiles = {
  tightAggressive: {style:'neutral',    range:-1, aggression: 1, limp:0,   call:.05, defend:.40, risk:.70},
  looseAggressive: {style:'aggressive', range: 1, aggression: 1, limp:.03, call:.32, defend:.65, risk:.84},
  tightPassive:    {style:'defensive',  range:-1, aggression:-1, limp:.29, call:.09, defend:.20, risk:.23},
  loosePassive:    {style:'defensive',  range: 1, aggression:-1, limp:.66, call:.72, defend:.73, risk:.38},
  balanced:        {style:'neutral',    range: 0, aggression: 0, limp:0,   call:0,   defend:.25, risk:.60},
  gambler:         {style:'aggressive', range: 2, aggression: 1, limp:.19, call:.68, defend:.85, risk:.97}
};

export function assignPersonality(member, index) {
  const name = roster[index % roster.length];
  member.personality = name;
  member.style = profiles[name].style;
  member.preference = ['suited','pair','ace'][(member.face + member.id) % 3];
}

// Only settled net winnings count. Buying chips or returning the uncalled
// part of a bet must not trigger a reaction. Leaving clears the session.
export function reactToResult(member, net, blind) {
  const session = member.session;
  if (Math.abs(net) >= 20 * blind) {
    const chase = net < 0 && member.temper !== 'patient' && member.temper !== 'cautious';
    session.swing = (chase ? 1 : -1) * (member.temper === 'impulsive' ? 4 : 3);
  } else if (session.swing) session.swing -= Math.sign(session.swing);
}

export function approach(view) {
  const base = profiles[view.personality];
  if (!base) return;
  const mood = Math.sign(view.swing || 0);
  return {...base, risk:Math.min(1,base.risk+.18*mood), range:Math.min(2,Math.max(-1,base.range+mood)),
    aggression:Math.sign(base.aggression+mood),
    call:Math.max(0,base.call+.18*mood), defend:base.defend+.12*mood};
}

// Marginal hands a recreational player might take too far. The favourite
// affects frequency, never the price ceiling or the right to act.
export function attraction({high,low,suited}, preference) {
  const pair = high === low;
  const ace = high === 14;
  const favourite = preference === 'pair' ? pair : preference === 'ace' ? ace : suited;
  if (pair || low >= 10 || suited && (ace || high >= 10 || high-low <= 2)) return favourite ? 1.25 : 1;
  if (ace || high >= 11 && low >= 8 || high-low === 1 && low >= 7 || suited && high >= 7)
    return favourite ? 1 : .55;
  return 0;
}
