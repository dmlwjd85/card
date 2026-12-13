import { describe, expect, it } from 'vitest';
import { CARDS, NOBLES } from './cards';
import { botAction } from './bots';
import { act, createGame, finalPoints, payment, points, tokenCount, winnersOf, type Seat } from './engine';
import type { GameState } from './types';

const seats = (n: number): Seat[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, bot: false }));

function total(state: GameState): number[] {
  const out = state.bank.slice();
  for (const p of state.players) p.tokens.forEach((n, g) => (out[g] += n));
  return out;
}

describe('덱', () => {
  it('90장·귀족 10장, 색마다 같은 수', () => {
    expect(CARDS).toHaveLength(90);
    expect(NOBLES).toHaveLength(10);
    for (let c = 0; c < 5; c += 1) expect(CARDS.filter((x) => x.color === c)).toHaveLength(18);
    expect(new Set(CARDS.map((c) => JSON.stringify([c.tier, c.cost]))).size).toBe(90);
  });
});

describe('준비', () => {
  it('인원별 토큰·진열·귀족', () => {
    const g2 = createGame(seats(2), 1);
    expect(g2.bank).toEqual([4, 4, 4, 4, 4, 5]);
    expect(g2.nobles).toHaveLength(3);
    expect(g2.market.flat().filter(Boolean)).toHaveLength(12);
    const g4 = createGame(seats(4), 1);
    expect(g4.bank).toEqual([7, 7, 7, 7, 7, 5]);
    expect(g4.nobles).toHaveLength(5);
  });
});

describe('토큰 가져오기', () => {
  it('다른 색 1~3개 / 같은 색 2개', () => {
    const g = createGame(seats(2), 2);
    expect(act(g, 0, { type: 'take', gems: [0, 1, 2] }).ok).toBe(true);
    expect(act(g, 0, { type: 'take', gems: [0, 0] }).ok).toBe(true);
    expect(act(g, 0, { type: 'take', gems: [0, 0, 1] }).ok).toBe(false);
    // 서로 다른 색은 1개·2개만 가져와도 된다
    expect(act(g, 0, { type: 'take', gems: [0, 1] }).ok).toBe(true);
    expect(act(g, 0, { type: 'take', gems: [3] }).ok).toBe(true);
    expect(act(g, 0, { type: 'take', gems: [0, 1, 1] }).ok).toBe(false);
    expect(act(g, 1, { type: 'take', gems: [0, 1, 2] }).ok).toBe(false);
  });
  it('4개 미만이면 같은 색 2개 불가', () => {
    let g = createGame(seats(2), 3);
    g = act(g, 0, { type: 'take', gems: [0, 1, 2] }).state;
    expect(act(g, 1, { type: 'take', gems: [0, 0] }).ok).toBe(false);
  });
  it('10개 넘으면 버리기', () => {
    let g = createGame(seats(2), 4);
    g.players[0].tokens = [2, 2, 2, 2, 1, 0];
    g.bank = [2, 2, 2, 2, 3, 5];
    g = act(g, 0, { type: 'take', gems: [0, 1, 2] }).state;
    expect(g.phase).toBe('discard');
    expect(act(g, 0, { type: 'discard', gems: [0] }).ok).toBe(false);
    expect(act(g, 0, { type: 'discard', gems: [0, 1, 2] }).ok).toBe(false);
    const r = act(g, 0, { type: 'discard', gems: [0, 1] });
    expect(r.ok).toBe(true);
    expect(tokenCount(r.state.players[0])).toBe(10);
    expect(r.state.turn).toBe(1);
  });
});

describe('찜·구매', () => {
  it('찜하면 황금 1개, 3장까지', () => {
    let g = createGame(seats(2), 5);
    const id = g.market[0][0]!;
    g = act(g, 0, { type: 'reserve', card: id }).state;
    expect(g.players[0].reserved).toEqual([id]);
    expect(g.players[0].tokens[5]).toBe(1);
    expect(g.market[0][0]).not.toBe(id);
    g.turn = 0;
    g = act(g, 0, { type: 'reserve', tier: 3 }).state;
    g.turn = 0;
    g = act(g, 0, { type: 'reserve', tier: 2 }).state;
    g.turn = 0;
    expect(act(g, 0, { type: 'reserve', tier: 1 }).ok).toBe(false);
  });
  it('보너스·황금으로 사고 토큰은 은행으로', () => {
    const g = createGame(seats(2), 6);
    const id = g.market[0][0]!;
    g.players[0].tokens = [0, 0, 0, 0, 0, 5];
    g.bank[5] = 0;
    const before = total(g);
    expect(payment(g.players[0], id)).not.toBeNull();
    const r = act(g, 0, { type: 'buy', card: id });
    expect(r.ok).toBe(true);
    expect(r.state.players[0].cards).toEqual([id]);
    expect(total(r.state)).toEqual(before);
  });
});

describe('AI끼리 끝까지', () => {
  for (const n of [2, 3, 4]) {
    it(`${n}명 × 30판, 토큰 보존·규칙 위반 없음·끝남`, () => {
      for (let seed = 1; seed <= 30; seed += 1) {
        let g = createGame(seats(n), seed * 7 + n);
        const start = total(g);
        let steps = 0;
        while (g.phase !== 'over' && steps < 2000) {
          const r = act(g, g.turn, botAction(g));
          expect(r.error).toBeUndefined();
          g = r.state;
          expect(total(g)).toEqual(start);
          for (const p of g.players) expect(tokenCount(p) <= 10 || g.phase === 'discard').toBe(true);
          steps += 1;
        }
        expect(g.phase).toBe('over');
        expect(g.winners.length).toBeGreaterThan(0);
        expect(Math.max(...g.players.map(points))).toBeGreaterThanOrEqual(15);
        expect(g.round).toBeLessThan(45);
      }
    });
  }
});

describe('첫 차례 제비뽑기', () => {
  it('셋째 자리부터 시작해도 모두 같은 횟수를 두고 끝난다', () => {
    const seats = [0, 1, 2].map((i) => ({ id: `p${i}`, name: `p${i}`, bot: true, level: 2 as const }));
    let g = createGame(seats, 7, 15, 2);
    expect(g.turn).toBe(2);
    const turns = [0, 0, 0];
    let k = 0;
    while (g.phase !== 'over' && k < 3000) {
      const seat = g.turn;
      // 차례의 본 행동만 센다 (버리기·귀인 고르기는 같은 차례의 뒷정리)
      if (g.phase === 'play') turns[seat] += 1;
      g = act(g, seat, botAction(g)).state;
      k += 1;
    }
    expect(g.phase).toBe('over');
    expect(Math.max(...turns) - Math.min(...turns)).toBe(0);
  });
});

describe('못 들인 찜 −1점', () => {
  it('거상 판은 끝날 때 남은 찜 한 장마다 1점을 깎아 승자를 정한다', () => {
    const seats = [0, 1].map((i) => ({ id: `p${i}`, name: `p${i}`, bot: true, level: 2 as const }));
    const g = createGame(seats, 3);
    g.players[0].extra = 15;
    g.players[1].extra = 15;
    g.players[0].reserved = ['t1-0-0', 't1-0-1'];
    expect(finalPoints(g, g.players[0])).toBe(13);
    expect(winnersOf(g)).toEqual([1]);
  });

  it('대행수 판은 깎지 않는다', () => {
    const seats = [0, 1].map((i) => ({ id: `p${i}`, name: `p${i}`, bot: true, level: 2 as const }));
    const g = createGame(seats, 3, undefined, 0, 'daehaengsu');
    g.players[0].reserved = ['t1-0-0'];
    expect(finalPoints(g, g.players[0])).toBe(points(g.players[0]));
  });
});

describe('먼저 닿은 사람의 찜', () => {
  /** P0이 목표 점수를 넘긴 상태 + 찜 1장 */
  function reached(): GameState {
    const g = createGame(seats(2), 3);
    const big = CARDS.filter((c) => c.tier === 3 && !g.market.flat().includes(c.id)).slice(0, 4);
    g.players[0].cards = big.map((c) => c.id);
    g.decks[2] = g.decks[2].filter((id) => !big.some((c) => c.id === id));
    const held = g.market[0][0]!;
    g.market[0][0] = null;
    g.players[0].reserved = [held];
    expect(points(g.players[0])).toBeGreaterThanOrEqual(g.goal);
    return g;
  }
  const take = (g: GameState, seat: number) => {
    const colors = [0, 1, 2, 3, 4].filter((c) => g.bank[c] > 0).slice(0, 3) as (0 | 1 | 2 | 3 | 4)[];
    const r = act(g, seat, { type: 'take', gems: colors });
    expect(r.ok).toBe(true);
    return r.state;
  };

  it('찜을 들고 있으면 바퀴가 끝나도 판이 끝나지 않고, 내려놓으면 그 바퀴 끝에 끝난다', () => {
    let g = reached();
    g = take(g, 0);
    expect(g.lastRound).toBe(true);
    expect(g.closer).toBe(0);
    g = take(g, 1);
    expect(g.phase).toBe('play');
    expect(g.turn).toBe(0);
    expect(g.log.at(-1)).toMatchObject({ kind: 'hold', left: 1 });
    // 더 찜할 수는 없다
    expect(act(g, 0, { type: 'reserve', tier: 1 }).ok).toBe(false);
    // 찜은 내려놓을 수 있다
    const held = g.players[0].reserved[0];
    const r = act(g, 0, { type: 'drop', card: held });
    expect(r.ok).toBe(true);
    g = r.state;
    expect(g.players[0].reserved).toEqual([]);
    expect(g.decks[0].at(-1)).toBe(held);
    g = take(g, 1);
    expect(g.phase).toBe('over');
  });

  it('남(먼저 닿지 않은 사람)은 내려놓기를 못 하고, 남의 찜은 판 끝을 막지 않는다', () => {
    let g = reached();
    g.players[0].reserved = [];
    const other = g.market[1][0]!;
    g.players[1].reserved = [other];
    g = take(g, 0);
    expect(act(g, 1, { type: 'drop', card: other }).ok).toBe(false);
    g = take(g, 1);
    expect(g.phase).toBe('over');
  });

  it('AI가 먼저 닿았으면 찜을 들이거나 내려놓아 판을 끝낸다', () => {
    let g = reached();
    g = take(g, 0);
    g = take(g, 1);
    const a = botAction(g, 2);
    expect(['buy', 'drop']).toContain(a.type);
  });
});
