// The roster is ordered by preferred stake, with random identities. Spread
// the six profiles across each limit. A replacement fills the same niche.
const roster = [
  'looseAggressive','loosePassive','balanced','tightAggressive','tightPassive','loosePassive',
  'gambler','tightAggressive','balanced','looseAggressive','loosePassive','balanced',
  'tightAggressive','tightPassive','balanced','looseAggressive','loosePassive','tightAggressive',
  'gambler','tightPassive','balanced','looseAggressive','loosePassive','tightAggressive'
];

// Keep independent skill slots across the four home groups (12/16/12/8).
// Portraits are shuffled. The same style can occur at several skill levels.
const skills = [
  'beginner','recreational','regular','recreational','beginner','beginner',
  'beginner','advanced','expert','recreational','regular','recreational',
  'regular','beginner','advanced','regular','recreational','beginner',
  'recreational','regular','advanced','recreational','beginner','expert',
  'advanced','regular','beginner','recreational',
  'regular','advanced','regular','expert','advanced','beginner',
  'recreational','regular','advanced','expert','regular','recreational',
  'advanced','expert','regular','advanced','expert','expert','recreational','advanced'
];
const levels = ['beginner','recreational','regular','advanced','expert'];
// Each successive step takes twice as many completed hands.
const thresholds = [0,1,3,7,15];

export function assignSkill(member,index) {
  member.skill ??= skills[index];
  if (member.learning) return;
  // Use the shuffled identity so neither migration nor development
  // consumes a draw from the deal or changes a player's temperament.
  const {id,face,skill}=member;
  const pace=[60,100,160][(Math.floor(face/3)+id)%3];
  const potential=(37*face+17*id)%100;
  const cap=potential<15 ? 0 : potential<50 ? 1 : potential<65 ? 2 : potential<80 ? 3 : 4;
  member.learning={start:skill,pace,ceiling:levels[Math.max(levels.indexOf(skill),cap)]};
  updateSkill(member);
}

// Recompute from the lifetime counter, including hands from older saves.
// Neither moving tables nor restoring the same hand can grant extra credit.
export function updateSkill(member) {
  const {start,pace,ceiling}=member.learning;
  const units=thresholds[levels.indexOf(start)]+member.hands/pace;
  const level=Math.min(levels.indexOf(ceiling),thresholds.findLastIndex(t=>t<=units));
  member.skill=levels[level];
  member.skillProgress=member.skill===ceiling ? 0 :
    (units-thresholds[level])/(thresholds[level+1]-thresholds[level]);
}

export const learner = skill => skill==='beginner' || skill==='recreational';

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
  assignSkill(member,index);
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
  // Measure exposure in full buy-ins at this stake, including chips
  // already posted. Only the acting player knows their own reserve.
  const {skill,skillProgress=0,bankroll,temper,bigBlind}=view;
  const buyIns=bankroll/(100*bigBlind);
  const inexperienced=learner(skill);
  const chasing=inexperienced && temper==='impulsive' && buyIns<2;
  const comfort=chasing ? .25 : Math.max(-.35,Math.min(.25,(buyIns-4)*.085));
  const table={10:1,20:.57,50:.25,100:.10}[bigBlind] ?? 0;
  const adjustment=skill && Number.isFinite(buyIns) ?
    (comfort+(table-.35)*.27)*(inexperienced ? 1 : skill==='expert' ? .2 : .5) : 0;
  const risk=Math.max(.04,Math.min(1,base.risk+.18*mood+adjustment));
  // Interpolate toward the next level. Capped players keep their habits.
  const mistakes=skill==='beginner' ? 1-.44*skillProgress :
    skill==='recreational' ? .56*(1-skillProgress) : 0;
  const samples=skill==='expert' ? 512 : skill==='advanced' ? Math.floor(256*(1+skillProgress)) :
    skill==='regular' ? Math.floor(128*(1+skillProgress)) : 128;
  const gamble=mistakes*table*risk*(1+adjustment);
  return {...base, skill, samples, risk, gamble, mistakes, range:Math.min(2,Math.max(-1,base.range+mood)),
    aggression:Math.sign(base.aggression+mood),
    call:Math.min(1,Math.max(0,base.call+.18*mood+adjustment*.5)), defend:base.defend+.12*mood};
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
