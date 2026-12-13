import type { Game } from './engine';

// 서버와 기기가 같은 동작 목록으로 재생 길이를 정한다. 이전 차례의 패는 다시 날리지 않는다.
export function sequence(before: Game, after: Game) {
  if (before.round !== after.round || after.rev !== before.rev + 1) return;
  const play = before.phase === 'play' && before.deck.length !== after.deck.length;
  const picking = before.phase === 'pick';
  if (!play && !picking && !(before.phase === 'play' && after.phase === 'pick')) return;
  if (picking && after.phase === 'pick' && before.drawn === after.drawn) return;
  const thrown = picking ? [] : after.played;
  const draw = before.deck.length > after.deck.length ? after.drawn : -1;
  const won = after.players[before.turn].won.filter((c) => !before.players[before.turn].won.includes(c));
  return { thrown, draw, won };
}

export type Steps = NonNullable<ReturnType<typeof sequence>>;
export const tempo = {
  throw: 318,
  botThrow: 428,
  stagger: 42,
  bounce: 86,
  flip: 510,
  reveal: 298,
  gather: 209,
  sort: 265,
  align: 168,
  fan: 14,
};
export function timing(before: Game, { thrown, draw, won }: Steps) {
  const launch = before.players[before.turn].bot ? tempo.botThrow : tempo.throw;
  const flipAt = thrown.length ? launch + tempo.bounce + (thrown.length - 1) * tempo.stagger : 0;
  const gatherAt = flipAt + (draw >= 0 ? tempo.flip + tempo.reveal + tempo.bounce : 0);
  const duration =
    gatherAt +
    (won.length ? tempo.gather + tempo.sort + 2 * tempo.fan * Math.min(4, won.length - 1) : tempo.align);
  return { flipAt, gatherAt, duration };
}
export function turnDuration(before: Game, after: Game) {
  const steps = sequence(before, after);
  return steps ? timing(before, steps).duration : 0;
}
