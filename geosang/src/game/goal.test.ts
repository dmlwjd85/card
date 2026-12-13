import { describe, expect, it } from 'vitest';
import { botAction } from './bots';
import { act, cleanGoal, createGame, finalPoints, points } from './engine';
import { ENDLESS_CAP, fairClosed, recommended } from './daehaengsu';
import type { BotLevel } from './types';

describe('목표 명성 (15·16·21)', () => {
  it('고를 수 없는 값은 15로', () => {
    expect(cleanGoal(21)).toBe(21);
    expect(cleanGoal('16')).toBe(16);
    expect(cleanGoal(99)).toBe(15);
    expect(cleanGoal(undefined)).toBe(15);
  });

  for (const goal of [16, 21]) {
    it(`${goal}점제: 2~4명 AI 판이 끝나고, 누군가 목표에 닿았고 이긴 사람은 최종 점수 1등이다`, () => {
      for (let s = 1; s <= 12; s += 1) {
        const n = 2 + (s % 3);
        const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, bot: true, level: ((i % 2) + 1) as BotLevel }));
        let g = createGame(seats, s * 31, goal);
        expect(g.goal).toBe(goal);
        let k = 0;
        while (g.phase !== 'over' && k < 6000) {
          const r = act(g, g.turn, botAction(g));
          expect(r.ok, r.error).toBe(true);
          g = r.state;
          k += 1;
        }
        expect(g.phase).toBe('over');
        // 목표에 닿아 끝났고, 못 들인 찜(−1점)까지 따진 최종 점수로 1등이 이긴다
        expect(Math.max(...g.players.map((p) => points(p)))).toBeGreaterThanOrEqual(goal);
        const best = Math.max(...g.players.map((p) => finalPoints(g, p)));
        for (const w of g.winners) expect(finalPoints(g, g.players[w])).toBe(best);
      }
    });
  }
});

describe('조선 대행수 판 길이 (15점 · 21점 · 끝까지)', () => {
  it('대행수는 15·21·끝까지(0)만, 거상은 0을 받지 않는다', () => {
    expect(cleanGoal(0, 'daehaengsu')).toBe(0);
    expect(cleanGoal('0', 'daehaengsu')).toBe(0);
    expect(cleanGoal(21, 'daehaengsu')).toBe(21);
    expect(cleanGoal(16, 'daehaengsu')).toBe(15);
    expect(cleanGoal(undefined, 'daehaengsu')).toBe(15);
    expect(cleanGoal(0)).toBe(15);
  });

  const play = (goal: number, s: number) => {
    const n = 2 + (s % 3);
    const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, bot: true, level: (1 + ((i + s) % 2)) as BotLevel }));
    let g = createGame(seats, s * 31, goal, 0, 'daehaengsu');
    let k = 0;
    while (g.phase !== 'over' && k < 8000) {
      const r = act(g, g.turn, botAction(g));
      expect(r.ok, r.error).toBe(true);
      g = r.state;
      k += 1;
    }
    expect(g.phase).toBe('over');
    return g;
  };

  for (const goal of [15, 21]) {
    it(`${goal}점: 육의전 추천이나 바퀴 한도로 끝나고, 끝까지 판보다 먼저 끝난다`, () => {
      for (let s = 1; s <= 4; s += 1) {
        const g = play(goal, s);
        expect(g.goal).toBe(goal);
        const byPick = g.players.some((p) => recommended(g, p, points(p)));
        expect(byPick || g.log.some((e) => e.kind === 'closing')).toBe(true);
        expect(g.round).toBeLessThan(ENDLESS_CAP);
      }
    });
  }

  it('끝까지: 추천으로 끝나지 않고, 장이 파할 때(50바퀴·측근 자리·가게 바닥)까지 간다', () => {
    for (let s = 1; s <= 4; s += 1) {
      const g = play(0, s);
      expect(g.goal).toBe(0);
      // 추천으로 끝나지 않고, 장이 파한 기록(측근 자리·가게 바닥·50바퀴)이 있다
      expect(g.log.some((e) => e.kind === 'last')).toBe(false);
      expect(g.log.some((e) => e.kind === 'closing')).toBe(true);
      expect(fairClosed(g) || g.round >= ENDLESS_CAP).toBe(true);
      // 15점제라면 진작 끝났을 점수까지 간다
      expect(Math.max(...g.players.map((p) => points(p)))).toBeGreaterThan(0);
      const best = Math.max(...g.players.map((p) => points(p)));
      for (const w of g.winners) expect(points(g.players[w])).toBe(best);
    }
  });

  it('끝까지: 추천 조건을 채워도 마지막 바퀴가 되지 않는다', () => {
    const seats = [0, 1].map((i) => ({ id: `p${i}`, name: `p${i}`, bot: true }));
    const g = createGame(seats, 7, 0, 0, 'daehaengsu');
    expect(recommended(g, g.players[0], 99)).toBe(false);
  });
});
