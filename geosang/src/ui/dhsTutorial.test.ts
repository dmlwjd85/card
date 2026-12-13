import { describe, expect, it } from 'vitest';
import { act, createGame, payment } from '../game/engine';
import { botAction } from '../game/bots';
import type { GameState } from '../game/types';
import { DhsCoach, DHS_TUTORIAL_SEED } from './dhsTutorial';

const seats = [
  { id: 'me', name: '나', bot: false },
  { id: 'bot0', name: '토리', bot: true, level: 1 as const },
];

/** 코치 말대로만 두면 몇 번째 내 차례에 가게를 들이나 */
function followCoach(seed: number): number {
  let s: GameState = createGame(seats, seed, undefined, 0, 'daehaengsu');
  const coach = new DhsCoach();
  coach.next(); // 시작
  coach.next(); // 장날
  for (let myTurn = 1; myTurn <= 6; myTurn++) {
    const v = coach.view(s)!;
    const target = v.focus.cards?.[0];
    let res;
    if (target && payment(s.players[0], target, s)) res = act(s, 0, { type: 'buy', card: target });
    else {
      const piles = v.focus.piles ?? [];
      const gems = piles.length === 1 ? [piles[0], piles[0]] : piles;
      res = act(s, 0, { type: 'take', gems: gems as never });
    }
    if (!res.ok) return 98;
    s = res.state;
    coach.seen(s);
    if (s.players[0].cards.length) return myTurn;
    for (let guard = 0; s.turn !== 0 || s.phase !== 'play'; guard++) {
      if (s.turn === 0 || guard > 20) return 97; // 세금은 튜토리얼 초반엔 없어야 한다
      s = act(s, s.turn, botAction(s)).state;
      coach.seen(s);
    }
  }
  return 99;
}

describe('대행수 튜토리얼', () => {
  it('정해 둔 판에선 코치 말대로 두면 세 번째 차례 안에 첫 가게를 들인다', () => {
    expect(followCoach(DHS_TUTORIAL_SEED)).toBeLessThanOrEqual(3);
  });

  it('걸음마다 화면이 있고 끝까지 넘어간다', () => {
    const s = createGame(seats, DHS_TUTORIAL_SEED, undefined, 0, 'daehaengsu');
    const c = new DhsCoach();
    for (let i = 0; i < 12 && !c.done; i++) {
      expect(c.view(s)).toBeTruthy();
      c.next();
    }
    expect(c.done).toBe(true);
  });

  it.skip('씨앗 고르기', () => {
    const good: number[] = [];
    for (let seed = 20261200; seed < 20263200 && good.length < 8; seed++) if (followCoach(seed) <= 3) good.push(seed);
    console.log('GOOD', good.join(','));
  });
});
