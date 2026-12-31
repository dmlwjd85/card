import type { Game } from './engine';
import type { Cue } from './banter';
import { isJoker } from './cards';

// 한 차례에 벌어진 일과 그 일이 터지는 때. 그림·소리·대사가 모두 이 표를 본다.
export type Kind =
  | 'bomb'
  | 'jjok'
  | 'ttadak'
  | 'ppuk'
  | 'jappuk'
  | 'eat'
  | 'sweep'
  | 'shake'
  | 'go'
  | 'stop'
  | 'nagari'
  | 'sell'
  | 'joker'
  | 'bonus' // 첫뻑·연뻑·첫따닥처럼 바로 돈을 받는 일
  | 'snatch' // 삼뻑·총통처럼 그 자리에서 이기는 일
  | 'set'
  | 'bak';
// joker는 더미에서 조커가 뒤집힌 순간. 보통 패를 뒤집는 draw보다 먼저다.
export type Moment = 'throw' | 'joker' | 'draw' | 'gather' | 'sort' | 'end';
export type Happening = {
  kind: Kind;
  moment: Moment;
  cue?: Cue;
  word: string; // 화면에 찍히는 글자 그림
  cards?: number[]; // 족보를 이룬 패
  month?: number;
};

const sets: Record<string, [word: Cue, cards: number[]]> = {
  고도리: ['godori', [4, 12, 29]],
  홍단: ['hongdan', [1, 5, 9]],
  청단: ['cheongdan', [21, 33, 37]],
  초단: ['chodan', [13, 17, 25]],
  삼광: ['samgwang', []],
  비삼광: ['bisamgwang', []],
  사광: ['sagwang', []],
  오광: ['ogwang', [0, 8, 28, 40, 44]],
};
const lights = [0, 8, 28, 40, 44];
const windfalls: Record<string, [kind: Kind, cue: Cue, word: string]> = {
  첫뻑: ['bonus', 'cheotppuk', 'cheotppuk'],
  연뻑: ['bonus', 'yeonppuk', 'yeonppuk'],
  삼연뻑: ['bonus', 'yeonppuk', 'samyeonppuk'],
  첫따닥: ['bonus', 'cheotttadak', 'cheotttadak'],
  삼뻑: ['snatch', 'samppuk', 'samppuk'],
  총통: ['snatch', 'chongtong', 'chongtong'],
};

export function happenings(before: Game, after: Game, thrown = after.played): Happening[] {
  const out: Happening[] = [];
  if (before.round !== after.round || after.rev !== before.rev + 1) return out;
  // 폭탄은 세 장이 떨어지는 순간에 터진다. 판정 글은 바닥패를 고른 다음에야 올 수도 있어 낸 장수로 안다.
  const who = before.turn;
  if (thrown.length === 3 && after.players[who].skips > before.players[who].skips)
    out.push({ kind: 'bomb', moment: 'throw', cue: 'bomb', word: 'bomb' });
  for (const note of after.notes) {
    const go = /^(\d+)고$/.exec(note);
    const shake = /^(\d+)월 흔들기$/.exec(note);
    const set = sets[note];
    const windfall = windfalls[note];
    if (go) {
      const n = Math.min(4, Number(go[1]));
      const id = ('go' + n) as Cue;
      out.push({ kind: 'go', moment: 'end', cue: id, word: id });
    } else if (shake) out.push({ kind: 'shake', moment: 'end', cue: 'shake', word: 'shake', month: Number(shake[1]) });
    else if (set) {
      const own = after.players[before.turn].won;
      out.push({
        kind: 'set',
        moment: 'end',
        cue: set[0],
        word: set[0],
        cards: (set[1].length ? set[1] : lights).filter((c) => own.includes(c)),
      });
    } else if (windfall) out.push({ kind: windfall[0], moment: 'end', cue: windfall[1], word: windfall[2] });
    else if (note === '조커')
      out.push({ kind: 'joker', moment: isJoker(thrown[0]) ? 'throw' : 'joker', cue: 'joker', word: 'joker' });
    else if (note === '쪽') out.push({ kind: 'jjok', moment: 'draw', cue: 'jjok', word: 'jjok' });
    else if (note === '따닥') out.push({ kind: 'ttadak', moment: 'draw', cue: 'ttadak', word: 'ttadak' });
    else if (note === '뻑') out.push({ kind: 'ppuk', moment: 'draw', cue: 'ppuk', word: 'ppuk' });
    else if (note === '자뻑') out.push({ kind: 'jappuk', moment: 'gather', cue: 'jappuk', word: 'jappuk' });
    else if (note === '뻑 먹기') out.push({ kind: 'eat', moment: 'gather', cue: 'eat', word: 'eat' });
    else if (note === '싹쓸이') out.push({ kind: 'sweep', moment: 'sort', cue: 'sweep', word: 'sweep' });
    else if (note === '광팔이') out.push({ kind: 'sell', moment: 'end', cue: 'sell', word: 'sell' });
    else if (note === '스톱') out.push({ kind: 'stop', moment: 'end', cue: 'stop', word: 'stop' });
    else if (note === '나가리') out.push({ kind: 'nagari', moment: 'end', cue: 'nagari', word: 'nagari' });
  }
  if (after.phase === 'end' && after.winner >= 0) {
    const bill = after.bill.join(' ');
    for (const [name, word] of [
      ['고박', 'gobak'],
      ['광박', 'gwangbak'],
      ['피박', 'pibak'],
      ['멍따', 'meongtta'],
    ])
      if (bill.includes(name)) out.push({ kind: 'bak', moment: 'end', word });
  }
  return out;
}

// 큰일이 터진 뒤 판을 잠깐 세워 눈에 담을 틈을 준다. 모든 기기가 같은 값으로 셈한다.
const pause: Partial<Record<Kind, number>> = {
  bomb: 620,
  jjok: 260,
  ttadak: 440,
  ppuk: 520,
  jappuk: 160,
  eat: 160,
  sweep: 480,
  joker: 260,
};
export const jokerPause = 260;
export function holdAt(list: Happening[], moment: Moment) {
  return list.reduce((sum, h) => (h.moment === moment ? Math.max(sum, pause[h.kind] ?? 0) : sum), 0);
}

// 모든 기기가 같은 대사를 고르도록 판 번호로 정하는 주사위
export function roll(game: { rev: number; round: number }, salt: number, sides: number) {
  let h = (game.rev * 374761393 + game.round * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) % sides;
}
