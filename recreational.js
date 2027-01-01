// Some inexperienced players overvalue high cards and draws. These
// biases belong to the opponent, never to the tutor or to the deal.
import { handShape } from './opening-ranges.js?v=0.81.0';
import { commitment } from './commitment.js?v=0.81.0';

export function recreationalMove(view,profile,random,move,post) {
  if (!profile?.mistakes || !view.ranges?.length) return;
  const {legal,bigBlind:bb,pot,preflopStage:stage}=view;
  const {mistakes,gamble,call}=profile;
  const price=legal.call/(pot+legal.call);
  const c=commitment(view);
  const facing=!!legal.call;
  const cheap=mistakes*(.20+call*.65);
  if (!post) {
    const {high,low,suited}=handShape(view.cards);
    const pair=high===low;
    const broadway=low>=10;
    const favourite=pair || broadway || high===14 && (suited || low>=8);
    const tempting=favourite || high===14 || suited && high>=10 || high>=12 && low>=8;
    if (!tempting) return;
    // Deep open shoves are rarer than attempts to take down a raised pot.
    if (c && c.total===legal.max && favourite && c.total<=125*bb && view.target<=15*bb &&
        (move[0]!=='fold' || view.fullRaises<=1)) {
      const appeal=pair && high>=8 || high===14 && low>=10 ? 1 : .55;
      const chance=stage==='unopened' ? .12 : stage==='limp' ? .18 : .28;
      if (random()<gamble*appeal*chance) return ['raise',c.total];
    }
    if (!facing || move[0]!=='fold') return;
    if (legal.call<=4*bb && random()<cheap*(favourite ? 1 : .55)) return ['call'];
    if (favourite && legal.call<=100*bb && (pair && high>=6 || broadway && high>=12) &&
        price<=.5 && random()<cheap*(.24+.52*gamble)) return ['call'];
    return;
  }
  const {hand,outs,exposed,equity,count}=post;
  if (hand.shared) return;
  const draw=outs>=8 && view.board.length<5;
  const made=hand.strong || hand.top;
  if (c && !exposed && count<=3 && (made || draw) && equity>.26 &&
      c.spr<=(hand.strong ? 6 : draw ? 2 : 3.5) &&
      random()<gamble*(made ? .53 : .35)/count) return ['raise',c.total];
  // Weak players chase a draw or a pair even at an unfavourable price.
  if (move[0]==='fold' && (made || draw || hand.bet && price<.28) && equity>.10 &&
      random()<cheap*(draw || made ? .8 : .4)) return ['call'];
}
