import { expect, it } from 'vitest';
import { statSync } from 'node:fs';
import { defaults, moves } from './engine';
import { choose, styles, thinkTime, type Style } from './opponent';
import { reaction } from './reactions';
import { create, start } from './room';

function fixture(style: Style) {
  const room = create('', 'a', '나', 'normal', 2, { ...defaults, firstBot: style });
  start(room);
  const g = room.game!;
  g.turn = 1;
  g.floor = [9];
  g.players[1].hand = [0, 1, 2, 8];
  return g;
}

it('첫 상대 지정 후 서로 다른 세 성향을 다음 판에도 유지한다', () => {
  const room = create('', 'a', '나', 'normal', 4, { ...defaults, firstBot: 'sets' });
  start(room);
  const roles = () => room.game!.players.slice(1).map((p) => p.style);
  const first = roles();
  expect(first[0]).toBe('sets');
  expect(new Set(first)).toEqual(new Set(styles));
  room.game!.phase = 'end';
  start(room);
  expect(roles()).toEqual(first);
});

it('같은 손패에서도 흔들기와 고의 위험을 다르게 판단한다', () => {
  const bold = fixture('bold'),
    safe = fixture('safe');
  const play = (g: typeof bold) => choose(g, moves(g), () => 0);
  expect(play(bold)).toBe('shake0');
  expect(play(safe)).toBe('play8');
  expect(thinkTime(bold, () => 0)).toBeLessThan(thinkTime(safe, () => 0));
  bold.phase = safe.phase = 'decide';
  expect(play(bold)).toBe('go');
  expect(play(safe)).toBe('stop');
});

it('족보꾼은 고도리에 가까워지는 열끗을 우선한다', () => {
  const g = fixture('sets');
  g.players[1].hand = [0, 12];
  g.players[1].won = [4];
  g.floor = [2, 14];
  expect(choose(g, moves(g), () => 0)).toBe('play12');
  g.players[1].style = 'bold';
  expect(choose(g, moves(g), () => 0)).toBe('play0');
});

it.each(styles)('%s 상황 대사는 해당 AI의 새 동작 한 번에만 연결한다', (style) => {
  const g = fixture(style);
  for (const [id, note] of [
    '2고',
    '스톱',
    '광팔이',
    '1월 흔들기',
    '폭탄',
    '뻑',
    '싹쓸이',
    '따닥',
    '고도리',
  ].entries()) {
    const next = { ...g, rev: g.rev + 1, notes: [note] };
    const line = reaction(g, next)!;
    expect(line).toMatchObject({ id, style });
    expect(line.text).toContain(g.players[1].name);
    expect(statSync('src/reactions/' + style + '/' + id + '.mp3').size).toBeGreaterThan(4096);
    expect(reaction(g, { ...next, rev: g.rev })).toBeUndefined();
    expect(reaction({ ...g, turn: 0 }, next)).toBeUndefined();
  }
});
