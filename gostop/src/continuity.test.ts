import { describe, expect, it } from 'vitest';
import { act, deal, moves } from './engine';
import { coordinates, placeCards, visibleFloor } from './floor';
import { choose, thinkTime } from './opponent';

const game = () => deal(['나', '매화'].map((name, i) => ({ name, uid: String(i), bot: !i })));

describe('바닥 위치', () => {
  it('제일 먼저 깔린 패가 빠져도 남은 패의 자리와 층이 유지된다', () => {
    const initial = placeCards([2, 4, 5, 8, 14, 16, 20, 24]);
    const after = placeCards([5, 8, 14, 16, 20, 24, 29], initial);
    for (const c of [5, 8, 14, 16, 20, 24]) expect(after[c]).toEqual(initial[c]);
    expect(after[29].slot).not.toBe(initial[2].slot);
    expect(placeCards([5, 8, 14, 16, 20, 24, 29, 40], after)[40].slot).toBe(initial[2].slot);
  });
  it('모든 화면 배치에서 최대 12달 네 층과 중앙 더미 사이에 여유가 있다', () => {
    const entries = Object.values(placeCards(Array.from({ length: 48 }, (_, i) => i)));
    for (const [x, y] of [
      ['x', 'y'],
      ['midX', 'midY'],
      ['narrowX', 'narrowY'],
    ] as const) {
      const placed = entries.map((p) => ({ slot: p.slot, x: coordinates(p)[x], y: coordinates(p)[y] }));
      placed.push({ slot: -1, x: 0, y: 0 });
      for (const a of placed) {
        for (const b of placed) {
          if (a.slot === b.slot) continue;
          if (Math.abs(a.x - b.x) < 1.05 && Math.abs(a.y - b.y) < 1.65)
            throw Error('패 영역 충돌 ' + JSON.stringify([x, a, b]));
        }
      }
    }
  });
  it('두 장 중 하나를 선택하는 동안에도 남은 패는 움직이지 않는다', () => {
    const s = game();
    s.players[0].hand = [0, 24];
    s.floor = [1, 2, 4, 5];
    s.places = placeCards(s.floor);
    s.deck = [8, 6];
    for (const move of ['play0', 'pick1', 'pick4']) {
      const old = s.places;
      expect(act(s, 0, s.rev, move)).toBe(true);
      for (const c of visibleFloor(s)) if (old[c]) expect(s.places[c]).toEqual(old[c]);
    }
    expect(s.floor).toEqual([2, 5]);
  });
});

describe('AI의 판단', () => {
  it('고도리를 완성할 수 있다면 광 한 장보다 우선하며 비공개 패에 영향받지 않는다', () => {
    const g = game();
    g.players[0].hand = [0, 29];
    g.players[0].won = [4, 12];
    g.floor = [2, 30];
    const move = () => choose(g, moves(g), () => 0);
    expect(move()).toBe('play29');
    g.players[1].hand = [28];
    g.deck = [3, 1];
    expect(move()).toBe('play29');
  });
  it('상대의 고와 내 다음 득점 기회에 따라 결정을 바꾼다', () => {
    const s = game();
    s.phase = 'decide';
    s.players[0].won = [0, 8, 28];
    s.players[0].hand = [44, 11, 7];
    s.floor = [45];
    s.players[1].won = [];
    expect(choose(s, moves(s))).toBe('go');
    s.players[1].go = 1;
    expect(choose(s, moves(s))).toBe('stop');
  });
  it('여러 후보나 고·스톱이 있을 때 더 오래 생각한다', () => {
    const s = game();
    s.floor = [0, 5, 10];
    s.players[0].hand = [1];
    const forced = thinkTime(s, () => 0);
    expect(forced).toBeGreaterThan(1200);
    s.players[0].hand = [1, 6, 9];
    const complex = thinkTime(s, () => 0);
    expect(complex).toBeGreaterThan(forced);
    expect(thinkTime(s, () => 0.8)).toBeGreaterThan(complex);
    s.phase = 'decide';
    expect(thinkTime(s, () => 0)).toBeGreaterThan(complex);
  });
});
