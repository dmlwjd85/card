import { expect, it } from 'vitest';
import { isJoker, kind, month, score } from './cards';
import { act, bot, deal, defaults, moves, type Game } from './engine';
import { placeCards } from './floor';
import { create, start } from './room';
import { extraKeys, type Extra } from './rules';
import { sequence, turnDuration } from './turn';

const seats = [0, 1, 2, 3].map((i) => ({ name: '이름' + i, uid: 'u' + i, bot: false }));
function table(n: number, extras: Extra[], floor: number[], hand: number[], deck: number[], jokers = 0) {
  let g: Game;
  do g = deal(seats.slice(0, n), { ...defaults, jokers, extras });
  while (g.phase === 'end');
  g.phase = 'play';
  g.turn = 0;
  g.floor = floor;
  g.places = placeCards(floor);
  g.players[0].hand = hand;
  g.players[0].won = [];
  g.deck = deck;
  return g;
}
const go = (g: Game, move: string) => {
  const before = structuredClone(g);
  expect(act(g, g.turn, g.rev, move), move).toBe(true);
  return before;
};

it('조커는 쌍피와 쓰리피로 번갈아 들어가고 어느 달과도 짝이 아니다', () => {
  expect([48, 49, 50, 51].map(kind)).toEqual(['쌍피', '쓰리피', '쌍피', '쓰리피']);
  expect(score([48, 49, 50, 51]).p).toBe(10);
  const every = Array.from({ length: 54 }, (_, i) => month(i));
  expect(new Set(every.slice(48)).size).toBe(6);
  expect(every.slice(48).every((m) => m > 12)).toBe(true);
});
it('손에서 낸 조커는 내 피가 되고 한 장을 받아 이어서 낸다', () => {
  const g = table(2, [], [20], [0, 48], [30, 9, 13], 1);
  const before = go(g, 'play48');
  expect(g.players[0].won).toEqual([48]);
  expect(g.players[0].hand).toEqual([0, 13]);
  expect([g.turn, g.phase, g.deck.length]).toEqual([0, 'play', 2]);
  expect(sequence(before, g)).toMatchObject({ thrown: [48], jokers: [], draw: -1, won: [48] });
  expect(turnDuration(before, g)).toBeGreaterThan(0);
  expect(Object.keys(g.places).map(Number).some(isJoker)).toBe(false);
});
it('뒤집다 나온 조커는 뒤집은 사람이 갖고 보통 패가 나올 때까지 뒤집는다', () => {
  const g = table(2, [], [1, 20], [0, 9], [30, 24, 49, 48], 2);
  const before = go(g, 'play0');
  expect(g.players[0].won.sort((a, b) => a - b)).toEqual([0, 1, 48, 49]);
  expect(g.drawn).toBe(24);
  expect(sequence(before, g)).toMatchObject({ jokers: [48, 49], draw: 24 });
  expect(g.turn).toBe(1);
});
it('바닥에 깔린 조커는 선이 가져가고 빈자리를 채운다', () => {
  for (let i = 0; i < 200; i++) {
    const g = deal(seats.slice(0, 2 + (i % 3)), { ...defaults, jokers: 6 });
    expect(g.floor.some(isJoker)).toBe(false);
    expect(g.floor).toHaveLength(i % 3 ? 6 : 8);
    g.players.forEach((p, k) => expect(p.won.every(isJoker) && (k === g.lead || !p.won.length)).toBe(true));
  }
});
it('조커 피 뺏기를 켜면 상대의 가장 싼 피부터 한 장씩 온다', () => {
  const g = table(3, ['steal'], [20], [0, 48], [30, 9, 13], 1);
  g.players[1].won = [41, 2];
  g.players[2].won = [49];
  go(g, 'play48');
  expect(g.players[0].won.sort((a, b) => a - b)).toEqual([2, 48, 49]);
  expect(g.players[1].won).toEqual([41]);
});
it('첫 차례에 싸면 뻑값을 받고 이어서 또 싸면 두 배를 받는다', () => {
  const g = table(3, ['first', 'triple'], [1, 5, 20], [0, 4, 8], [30, 31, 6, 25, 29, 2]);
  go(g, 'play0');
  expect(g.notes).toEqual(['뻑', '첫뻑']);
  expect(g.players.map((p) => p.cash)).toEqual([100600, 99700, 99700]);
  g.turn = 0;
  g.deck = [30, 31, 6];
  go(g, 'play4');
  expect(g.notes).toEqual(['뻑', '연뻑']);
  expect(g.players.map((p) => p.cash)).toEqual([101800, 99100, 99100]);
});
it('첫 차례를 그냥 넘긴 뒤의 뻑에는 뻑값이 없다', () => {
  const g = table(2, ['first'], [1, 20], [12, 0, 8], [30, 31, 36]);
  go(g, 'play12');
  g.turn = 0;
  g.deck = [30, 31, 2];
  go(g, 'play0');
  expect(g.notes).toEqual(['뻑']);
});
it('세 번 싸면 그 자리에서 이기고, 끄면 계속한다', () => {
  for (const extras of [['triple'], []] as Extra[][]) {
    const g = table(2, extras, [1, 20], [0, 9], [30, 31, 2]);
    g.players[0].ppuks = 2;
    g.players[0].turns = 5;
    go(g, 'play0');
    if (!extras.length) {
      expect(g.phase).toBe('play');
      continue;
    }
    expect([g.phase, g.winner]).toEqual(['end', 0]);
    expect(g.notes).toEqual(['뻑', '삼뻑']);
    expect(g.players.map((p) => p.cash)).toEqual([100700, 99300]);
    expect(moves(g)).toEqual([]);
  }
});
it('첫 차례 따닥이면 돈을 받는다', () => {
  const g = table(2, ['ttadak'], [1, 2, 20], [0, 9], [30, 31, 3]);
  go(g, 'play0');
  go(g, 'pick1');
  expect(g.notes).toContain('첫따닥');
  expect(g.players[0].cash).toBe(100700);
});
it('총통을 켜면 같은 달 네 장을 받은 사람이 바로 이긴다', () => {
  let wins = 0;
  for (let i = 0; i < 700; i++) {
    const g = deal(seats.slice(0, 2), { ...defaults, extras: ['chongtong'] });
    if (g.phase !== 'end') continue;
    wins++;
    const hand = g.players[g.winner].hand;
    expect(hand.some((c) => hand.filter((x) => month(x) === month(c)).length === 4)).toBe(true);
    expect(g.players[g.winner].cash).toBe(100700);
  }
  expect(wins).toBeGreaterThan(0);
});
it('나가리 다음 판은 두 배이고 이기면 본래대로 돌아온다', () => {
  const rules = { ...defaults, extras: ['nagari'] as Extra[] };
  let g = deal(seats.slice(0, 2), rules);
  const stakes = [g.stake];
  for (let i = 0; i < 4; i++) {
    g.winner = -1;
    g = deal(g.players, rules, g);
    stakes.push(g.stake);
  }
  expect(stakes).toEqual([1, 2, 4, 8, 8]);
  g.phase = 'decide';
  g.turn = 0;
  g.players[0].won = [0, 8, 28];
  g.players[1].won = [40];
  const cash = g.players[0].cash;
  act(g, 0, g.rev, 'stop');
  expect(g.players[0].cash - cash).toBe(3 * 8 * 100);
  expect(g.bill[0]).toContain('배판');
  expect(deal(g.players, rules, g).stake).toBe(1);
});
it('국진은 점수가 높은 쪽으로 친다', () => {
  const junk = [2, 3, 6, 7, 10, 11, 14, 15];
  expect(score([...junk, 32]).total).toBe(0);
  expect(score([...junk, 32], true)).toMatchObject({ total: 1, p: 10, a: 0, asJunk: true });
  expect(score([4, 12, 16, 20, 24, 29, 32], true)).toMatchObject({ asJunk: false, a: 7 });
});
it('방 설정은 아는 규칙과 여섯 장까지의 조커만 받는다', () => {
  const room = create('', 'a', '나', 'normal', 2, { ...defaults, jokers: 3, extras: ['first', 'x' as Extra] });
  expect(room.rules).toMatchObject({ jokers: 3, extras: ['first'] });
  expect(create('', 'a', '나', 'normal', 2, defaults).rules).toMatchObject({ jokers: 0, extras: [] });
  for (const jokers of [-1, 7, 1.5]) expect(() => create('', 'a', '나', 'normal', 2, { ...defaults, jokers })).toThrow();
});
it.each([2, 3, 4])('%i인: 조커와 모든 규칙을 켜고 400판을 두어도 패와 돈이 맞고 멈추지 않는다', (n) => {
  for (let k = 0; k < 7; k++) {
    const room = create('', 'u0', '나', 'normal', n, { ...defaults, jokers: k, extras: k % 2 ? extraKeys : extraKeys.filter((_, i) => i % 2 === 0) });
    for (let round = 0; round < 58; round++) {
      expect(start(room)).toBe(true);
      const g = room.game!;
      for (let step = 0; g.phase !== 'end'; step++) {
        if (step > 160) throw Error('교착 ' + JSON.stringify({ hands: g.players.map((p) => p.hand), deck: g.deck, phase: g.phase }));
        const list = moves(g);
        const before = structuredClone(g);
        if (!act(g, g.turn, g.rev, round % 2 ? bot(g) : list[(step + round) % list.length])) throw Error('거절');
        const all = [...g.floor, ...g.deck, ...g.pending, ...g.players.flatMap((p) => [...p.hand, ...p.won])];
        if (g.phase === 'pick') all.push(...(g.drawn < 0 ? g.played : [g.drawn]));
        if (all.length !== 48 + k || new Set(all).size !== all.length) throw Error('패 누락');
        if (g.players.reduce((sum, p) => sum + p.cash, 0) !== 100000 * n) throw Error('정산 오류');
        if (g.deck.some((c) => c === undefined) || g.drawn === undefined) throw Error('더미가 바닥났다');
        if (g.floor.some(isJoker)) throw Error('바닥에 조커');
        const steps = sequence(before, g);
        if (steps && steps.jokers.concat(steps.thrown.filter(isJoker)).some((c) => !g.players[before.turn].won.includes(c))) throw Error('조커 주인');
      }
    }
  }
});
