import type { Game } from './engine';
import { happenings, holdAt, jokerPause, type Happening } from './events';

// 서버와 기기가 같은 동작 목록으로 재생 길이를 정한다. 이전 차례의 패는 다시 날리지 않는다.
export function sequence(before: Game, after: Game) {
  if (before.round !== after.round || after.rev !== before.rev + 1) return;
  const play = before.phase === 'play' && before.deck.length !== after.deck.length;
  const picking = before.phase === 'pick';
  if (!play && !picking && !(before.phase === 'play' && after.phase === 'pick')) return;
  if (picking && after.phase === 'pick' && before.drawn === after.drawn) return;
  const thrown = picking ? [] : after.played;
  const draw = before.deck.length > after.deck.length ? after.drawn : -1;
  const jokers = after.jokers ?? [];
  const won = after.players[before.turn].won.filter((c) => !before.players[before.turn].won.includes(c));
  const events = happenings(before, after, thrown);
  return { thrown, jokers, draw, won, events };
}

// jokers는 보통 패가 나오기 전에 먼저 뒤집힌 조커들이다.
export type Steps = { thrown: number[]; jokers: number[]; draw: number; won: number[]; events: Happening[] };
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
export function timing(before: Game, { thrown, jokers, draw, won, events }: Steps) {
  const launch = before.players[before.turn].bot ? tempo.botThrow : tempo.throw;
  const landAt = thrown.length ? launch : 0;
  const flipAt = thrown.length
    ? launch + tempo.bounce + (thrown.length - 1) * tempo.stagger + holdAt(events, 'throw')
    : 0;
  const jokerAt = flipAt + jokers.length * (tempo.flip + tempo.reveal + tempo.bounce + jokerPause);
  const drawAt = jokerAt + (draw >= 0 ? tempo.flip + tempo.reveal : 0);
  const gatherAt = drawAt + (draw >= 0 ? tempo.bounce : 0) + holdAt(events, 'draw');
  const duration =
    gatherAt +
    (won.length
      ? holdAt(events, 'gather') +
        tempo.gather +
        tempo.sort +
        2 * tempo.fan * Math.min(4, won.length - 1) +
        holdAt(events, 'sort')
      : tempo.align);
  return { landAt, flipAt, drawAt, gatherAt, duration };
}
export function turnDuration(before: Game, after: Game) {
  const steps = sequence(before, after);
  return steps ? timing(before, steps).duration : 0;
}
