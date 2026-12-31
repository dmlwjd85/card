import { cardEffect } from './fx';
import { turnDuration, tempo } from './turn';
import { expect, it } from 'vitest';
import { act, defaults } from './engine';
import { create, practiceView, start } from './room';
import { sequence } from './solo';
import { visibleFloor, placeCards } from './floor';

function fixture(floor: number[], draw: number) {
  const r = create('', 'me', '나', 'normal', 2, defaults);
  start(r);
  const g = r.game!;
  g.floor = floor;
  g.places = placeCards(floor);
  g.players[0].hand = [0, 8];
  g.deck = [35, draw];
  const snapshot = () => practiceView(r, 'me').game!;
  return {
    snapshot,
    step: (move: string) => {
      expect(act(g, 0, g.rev, move)).toBe(true);
      return snapshot();
    },
  };
}
it('손패와 더미가 모두 맞으면 두 쌍을 모아 정렬한다', () => {
  const { snapshot, step } = fixture([1, 4, 20], 5);
  const old = snapshot(),
    s = step('play0');
  expect(sequence(old, s)).toEqual({ thrown: [0], jokers: [], draw: 5, won: [0, 1, 5, 4], events: [] });
  expect(old.players[0].won).toEqual([]);
});
it('빗나간 두 장이 직전 바닥에 미리 나타나지 않는다', () => {
  const { snapshot, step } = fixture([8], 4);
  const old = snapshot(),
    s = step('play0');
  expect(old.floor).toEqual([8]);
  expect(sequence(old, s)).toEqual({ thrown: [0], jokers: [], draw: 4, won: [], events: [] });
});
it('바닥 두 장 선택 중 앞서 맞춘 패를 남겨 두고 뒤집기는 한 번만 한다', () => {
  const { snapshot, step } = fixture([1, 2, 4, 5], 6);
  const old = snapshot(),
    a = step('play0'),
    b = step('pick2'),
    c = step('pick4');
  expect(sequence(old, a)).toEqual({ thrown: [0], jokers: [], draw: -1, won: [], events: [] });
  expect(visibleFloor(a)).toContain(0);
  expect(sequence(a, b)).toEqual({ thrown: [], jokers: [], draw: 6, won: [], events: [] });
  expect(visibleFloor(b).sort()).toEqual([0, 1, 2, 4, 5, 6]);
  expect(sequence(b, c)).toEqual({ thrown: [], jokers: [], draw: -1, won: [0, 2, 6, 4], events: [] });
});
it('뻑은 패를 가져오지 않는다', () => {
  const { snapshot, step } = fixture([1], 2);
  const old = snapshot(),
    s = step('play0');
  expect(sequence(old, s)?.won).toEqual([]);
  expect(s.floor).toHaveLength(3);
});

it('선택 전후에 두 번 내거나 뒤집는 시간 없이 서버와 화면이 같은 순서를 따른다', () => {
  const { snapshot, step } = fixture([1, 2, 4, 5], 6);
  const old = snapshot(),
    a = step('play0'),
    b = step('pick2'),
    c = step('pick4');
  expect(turnDuration(old, a)).toBe(tempo.throw + tempo.bounce + tempo.align);
  expect(turnDuration(a, b)).toBe(tempo.flip + tempo.reveal + tempo.bounce + tempo.align);
  expect(turnDuration(b, c)).toBe(tempo.gather + tempo.sort + 6 * tempo.fan);
  expect(turnDuration(old, c)).toBe(0);
  expect(turnDuration(c, c)).toBe(0);
});

it('48장 모두 월별 원화와 종류별 타격 색을 갖는다', () => {
  const tiles = new Set<number>();
  for (let id = 0; id < 48; id++) {
    const fx = cardEffect(id);
    expect(fx.tile).toBe(cardEffect(id - (id % 4)).tile);
    expect(fx.tint).toMatch(/^#[0-9a-f]{6}$/);
    tiles.add(fx.tile);
  }
  expect(tiles.size).toBe(12);
  expect(cardEffect(0).power).toBeGreaterThan(cardEffect(2).power);
  expect(cardEffect(41).power).toBeGreaterThan(cardEffect(42).power);
});
