import { describe, expect, it } from 'vitest';
import { act, createGame, payment } from '../game/engine';
import { botAction } from '../game/bots';
import type { GameState } from '../game/types';
import { Coach, TUTORIAL_SEED, goalCard, suggestThree, suggestTwo } from './tutorial';

const seats = [
  { id: 'me', name: '나', bot: false },
  { id: 'bot0', name: '토리', bot: true, level: 1 as const },
];

/** 코치 말대로만 두면 몇 번째 내 차례에 가게를 들이나 */
function followCoach(seed: number, takes: number[][] = []): number {
  let s: GameState = createGame(seats, seed);
  const coach = new Coach();
  coach.next(); // 시작
  for (let myTurn = 1; myTurn <= 6; myTurn++) {
    const v = coach.view(s)!;
    const card = v.focus.cards?.[0];
    let res;
    if (card && payment(s.players[0], card)) res = act(s, 0, { type: 'buy', card });
    else {
      const piles = v.focus.piles ?? [];
      const gems = piles.length === 1 ? [piles[0], piles[0]] : piles;
      takes.push(gems);
      res = act(s, 0, { type: 'take', gems: gems as never });
    }
    if (!res.ok) return 98;
    s = res.state;
    coach.seen(s);
    if (s.players[0].cards.length) return myTurn;
    for (let guard = 0; s.turn !== 0 || s.phase !== 'play'; guard++) {
      if (s.turn === 0 || guard > 20) return 97; // 버리기·귀인 고르기는 튜토리얼 초반엔 없어야 한다
      s = act(s, s.turn, botAction(s)).state;
      coach.seen(s);
    }
  }
  return 99;
}

describe('튜토리얼', () => {
  it('정해 둔 판에선 세 번째 차례에 첫 가게를 들인다', () => {
    const takes: number[][] = [];
    expect(followCoach(TUTORIAL_SEED, takes)).toBe(3);
    expect(new Set(takes[0]).size).toBe(3); // ① 서로 다른 3개
    expect(takes[1].length === 2 && takes[1][0] === takes[1][1]).toBe(true); // ② 같은 것 2개
  });

  it('추천은 늘 규칙에 맞는다', () => {
    const s = createGame(seats, TUTORIAL_SEED);
    const goal = goalCard(s);
    expect(goal).toBeTruthy();
    expect(new Set(suggestThree(s, goal, true)).size).toBe(3);
    expect(suggestTwo(s, goal)).not.toBeNull();
  });

  it.skip('씨앗 고르기', () => {
    const good: number[] = [];
    for (let seed = 20261200; seed < 20262200 && good.length < 8; seed++) if (followCoach(seed) === 3) good.push(seed);
    console.log('GOOD', good.join(','));
  });
});
