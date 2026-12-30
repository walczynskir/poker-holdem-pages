import { responseRead } from './tendencies.js?v=0.73.0';

// Original, deterministic teaching ranges. Each band adds combinations to
// the previous one. Numbers are approximate cumulative percentages, not EV.
// Calibration and assumptions: README, https://beyondgto.com/defense
const bands = [
  [ 3, 'AA KK QQ AKs AKo'],
  [ 5, 'JJ TT AQs AJs KQs AQo'],
  [ 6, 'A5s A4s'],
  [ 8, '99 ATs KJs QJs AJo'],
  [10, '88 KTs QTs JTs KQo'],
  [13, '77 ATo KJo A9s T9s'],
  [15, '66 A8s A7s A3s 98s'],
  [18, '55 A6s A2s K9s Q9s J9s T8s 87s QJo'],
  [22, '44 33 22 76s 65s 54s J8s 97s K8s KTo'],
  [25, 'JTo QTo 86s 75s K7s Q8s'],
  [28, '64s K6s K5s Q7s J7s T7s 96s A9o'],
  [31, 'A8o K9o Q9o K4s'],
  [37, 'A7o A6o A5o J9o T9o T6s 85s Q6s Q5s K3s K2s'],
  [45, 'A4o A3o A2o K8o Q8o J8o T8o 53s J6s Q4s Q3s Q2s'],
  [56, 'K7o K6o K5o Q7o J7o T7o 98o 87o 76o 43s 74s 63s 84s 95s J5s J4s T5s'],
  [62, 'K4o Q6o 97o 86o 65o 54o 32s J3s J2s T4s 94s'],
  [70, 'K3o K2o Q5o Q4o J6o T6o 96o 75o 64o 42s 52s 62s 73s 83s 93s T3s T2s']
];
const tier = new Map(bands.flatMap(([limit, codes]) => codes.split(' ').map(code => [code,limit])));
const shift = (limit, steps) => bands[Math.max(0, Math.min(bands.length-1,
  bands.findIndex(([value]) => value === limit) + steps))][0];

// [continue, re-raise] against a 2.5 BB open, indexed by seats behind the
// opener. BB vs SB in position uses 3 BB. Heads-up the dealer posts SB
// and acts LAST postflop, so the BB uses a separate out-of-position range.
const big   = [null, [56,18], [45,13], [37,10], [31,8], [28,6], [25,6], [22,5], [22,5]];
const small = [null, null,    [18,13], [15,10], [13,8], [10,6], [10,6], [10,5], [10,5]];

// The tutor and the bots use the same chart. A one-step adjustment changes
// only the outer bands. The caller handles legal sizing and explanations.
export function blindPlan({blind, invested, behind, read, effective, callers, isolation,
    inPosition, target, waiting, smallBall = false, shiftBy = 0, semiBluff = false}, hand, code) {
  const sb = invested === blind / 2;
  const vsSB = !sb && behind === 1 && inPosition;
  const headsUp = !sb && behind === 1 && !inPosition;
  const [base, aggressive] = headsUp ? [45,13] : (sb ? small : big)[behind] ?? [22,5];
  const depth = effective / blind;
  const multi = callers > 0 || isolation;
  const band = tier.get(code) ?? Infinity;
  const pair = hand.high === hand.low;
  const draw = !pair && hand.suited && hand.high < 14 && hand.low < 10;
  const wheel = hand.suited && hand.high === 14 && hand.low <= 5;
  const adjustment = shiftBy + (read?.tight ? -2 : read?.wide ? 1 : 0);
  const history = waiting && responseRead([waiting.profile], 'vsOpen');
  const pressure = history?.enough && history.raises / history.total >= .25;

  function choose(total) {
    const size = total / blind;
    // At 2 BB we pay just one more blind. A discount matters much less
    // in the SB, which has posted half as much and can still be squeezed.
    const delta = size - (vsSB ? 3 : 2.5);
    const price = delta <= -.5 ? (sb ? 1 : base <= 25 ? 4 : base <= 31 ? 3 : 2)
      : delta <= -.25 ? 1 : delta <= .25 ? 0 : delta <= .5 ? -1 : delta <= 1 ? -2
      : delta <= 1.5 ? -3 : -4;
    const short = depth < 30 || effective < 10 * total;
    const coverage = shift(base, price + adjustment - (short ? 1 : 0));
    const attack = shift(aggressive, adjustment + Math.min(0,price) - (multi ? 1 : 0));
    const premium = band === 3;
    const light = wheel || draw;
    const steal = read?.wide && read.foldsOften && wheel && !multi && !short && size <= 3;
    const value = !light && band <= attack && (!smallBall || band <= (sb ? 8 : 5)) &&
      !(vsSB && (code === '55' || code === 'QJo'));
    const canPressure = !smallBall && !short && !multi && !read?.tight && size <= 3;
    // An aggressive bot can occasionally re-raise with a playable suited
    // ace, king or connector that the chart would otherwise just call.
    const extraBluff = semiBluff && band <= coverage && hand.suited &&
      (hand.high >= 13 || hand.high - hand.low === 1);
    if (premium || (size <= 5 && (value && (!short || band <= 5) ||
        canPressure && (steal || extraBluff || light && band <= attack)))) {
      return {move:'raise', light:light || extraBluff, steal};
    }
    if (size > 5) {
      // The percentage charts aren't calibrated for a huge open.
      if (size <= 8 && !multi && !read?.tight && (code === 'JJ' || code === 'AQs')) return {move:'call'};
      return {move:'fold', costly:true};
    }
    if (short && (draw || pair && hand.high < 7 || wheel) && effective < 10 * total)
      return {move:'fold',shallow:true};
    if (band > coverage) return {move:'fold'};
    if (multi && !pair && !hand.suited && (hand.low < 10 || band > 13)) return {move:'fold'};
    if (pressure && band > attack) return {move:'fold',pressure:{name:waiting.name,...history}};
    return {move:'call'};
  }

  const choice = choose(target);
  const cheaper = choice.move === 'fold' && target > 2 * blind && !multi && choose(2 * blind).move === 'call';
  const defence = {sb, vsSB, headsUp, multi, light:!!choice.light, steal:!!choice.steal};
  if (choice.move === 'raise') {
    const multiple = (inPosition ? 3 : 4) + callers - (smallBall ? .5 : 0);
    return {move:'raise',multiple,defence};
  }
  return {...choice,defence,cheaper};
}

export function blindDefence(view, spot, hand, code, strategy, raise) {
  const { blind, invested, behind, read, effective, callers, opener } = spot;
  const waiting = strategy === 'exploit' && invested === blind / 2 && view.ranges.find(r =>
    r.canReraise && r.wager === blind && r.preflop === 'wide');
  const plan = blindPlan({blind, invested, behind, read, effective, callers,
    isolation:!!opener.limpers?.length, inPosition:view.inPosition, target:view.target,
    waiting, smallBall:strategy === 'small'}, hand, code);
  return plan.move === 'raise' ? {...raise(plan.multiple),defence:plan.defence} : plan;
}
