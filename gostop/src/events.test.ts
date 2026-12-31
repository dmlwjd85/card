import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { act, bot, defaults, type Game } from './engine';
import { cues, members, table } from './banter';
import { happenings, holdAt, roll } from './events';
import { placeCards } from './floor';
import { create, practiceView, start } from './room';
import { extraKeys } from './rules';
import { sequence, timing, turnDuration } from './turn';

function table2(floor: number[], hand: number[], deck: number[]) {
  const room = create('', 'me', '나', 'normal', 2, defaults);
  start(room);
  const g = room.game!;
  g.floor = floor;
  g.places = placeCards(floor);
  g.players[0].hand = hand;
  g.deck = deck;
  const look = () => practiceView(room, 'me').game!;
  return {
    g,
    step(move: string): [Game, Game] {
      const before = look();
      expect(act(g, 0, g.rev, move)).toBe(true);
      return [before, look()];
    },
  };
}
const kinds = ([a, b]: [Game, Game]) => happenings(a, b).map((h) => h.kind + '@' + h.moment);

it('쪽·뻑·폭탄·따닥을 그 일이 벌어지는 순간에 알린다', () => {
  expect(kinds(table2([20], [0, 9], [30, 2]).step('play0'))).toEqual(['jjok@draw']);
  expect(kinds(table2([1, 20], [0, 9], [30, 2]).step('play0'))).toEqual(['ppuk@draw']);
  expect(kinds(table2([3, 20], [0, 1, 2, 9], [30, 24]).step('bomb0'))).toContain('bomb@throw');
  const t = table2([1, 2, 20], [0, 9], [30, 3]);
  expect(kinds(t.step('play0'))).toEqual([]);
  expect(kinds(t.step('pick1'))).toEqual(['ttadak@draw']);
});
it('폭탄 뒤 바닥패를 고르는 동안 폭탄이 두 번 터지지 않는다', () => {
  const t = table2([3, 24, 25, 20], [0, 1, 2, 9], [30, 26]);
  expect(kinds(t.step('bomb0'))).toEqual(['bomb@throw']);
  const [a, b] = t.step('pick24');
  expect(b.notes).toContain('폭탄');
  expect(kinds([a, b])).not.toContain('bomb@throw');
});
it('싼 패를 먹고 판을 비우면 먹기와 싹쓸이가 차례로 나온다', () => {
  const t = table2([0, 1, 2], [3, 9], [30, 24]);
  t.g.stuck = { 1: 1 };
  expect(kinds(t.step('play3'))).toEqual(['eat@gather']);
  const s = table2([0, 24], [3, 9], [30, 25]);
  expect(kinds(s.step('play3'))).toEqual(['sweep@sort']);
});
it('흔들기는 판을 멈추지 않고, 큰일은 모든 기기에서 같은 시간만큼 판을 세운다', () => {
  const shake = table2([20], [0, 1, 2, 9], [30, 24]).step('shake0');
  expect(kinds(shake)).toEqual(['shake@end']);
  expect(turnDuration(...shake)).toBe(0);
  const plain = table2([8, 20], [0, 9], [30, 24]).step('play0');
  const stuck = table2([1, 20], [0, 9], [30, 2]).step('play0');
  const steps = sequence(...stuck)!;
  expect(turnDuration(...stuck) - turnDuration(...plain)).toBe(holdAt(steps.events, 'draw'));
  const { landAt, flipAt, drawAt, gatherAt, duration } = timing(stuck[0], steps);
  expect([landAt, flipAt, drawAt, gatherAt, duration]).toEqual([landAt, flipAt, drawAt, gatherAt, duration].sort((x, y) => x - y));
});
it('모든 글자 그림이 있고 고·스톱·족보마다 외칠 말이 있다', () => {
  const words = 'bomb jjok ttadak ppuk jappuk eat sweep shake go1 go2 go3 go4 stop nagari sell godori hongdan cheongdan chodan samgwang bisamgwang sagwang ogwang gobak gwangbak pibak meongtta joker cheotppuk yeonppuk samyeonppuk samppuk cheotttadak chongtong baepan';
  for (const word of words.split(' ')) expect(existsSync(`src/art/fx/word/${word}.webp`), word).toBe(true);
  for (const m of members) for (const cue of cues) expect(table[m].says[cue].length, m + cue).toBeGreaterThan(0);
});
it('끝까지 둔 판에서 모든 일이 이름과 함께 나온다', () => {
  const seen = new Set<string>();
  for (let round = 0; round < 420; round++) {
    const room = create('', 'me', '나', 'normal', 2 + (round % 3), { ...defaults, jokers: round % 7, extras: extraKeys });
    start(room);
    const g = room.game!;
    if (g.notes.includes('총통')) seen.add('snatch');
    for (let i = 0; i < 400 && g.phase !== 'end'; i++) {
      const before = structuredClone(g);
      const p = g.players[g.turn];
      p.style ??= 'bold';
      act(g, g.turn, g.rev, bot(g));
      const list = happenings(before, g);
      list.forEach((h) => seen.add(h.kind));
      const named = g.notes.filter((n) => n !== '폭탄').length;
      expect(list.filter((h) => h.kind !== 'bomb' && h.kind !== 'bak').length).toBe(named);
      list.forEach((h) => h.kind === 'set' && expect(h.cards!.length).toBeGreaterThan(2));
    }
  }
  for (const kind of ['bomb', 'jjok', 'ttadak', 'ppuk', 'eat', 'sweep', 'go', 'stop', 'nagari', 'sell', 'set', 'bak', 'joker', 'bonus'])
    expect(seen, kind).toContain(kind);
});
it('주사위는 기기마다 같고 고르게 나온다', () => {
  expect(roll({ rev: 12, round: 2 }, 1, 6)).toBe(roll({ rev: 12, round: 2 }, 1, 6));
  const count = [0, 0, 0];
  for (let rev = 0; rev < 3000; rev++) count[roll({ rev, round: 1 }, 7, 3)]++;
  for (const n of count) expect(n).toBeGreaterThan(850);
});
