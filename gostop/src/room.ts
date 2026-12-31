import { styles } from './opponent';
import { extraKeys } from './rules';
import { maxJokers } from './cards';
import { act, bot, deal, type Game, type Rules, type Seat } from './engine';
export const TTL = 20 * 60 * 1000;
export const positions = ['아래', '왼쪽', '위', '오른쪽'];
export const side = (n: number, i: number) => (n === 2 ? i * 2 : n === 3 ? [0, 1, 3][i] : i);
export type Mode = 'normal' | 'table';
export type Room = {
  code: string;
  host: string;
  mode: Mode;
  rules: Rules;
  seats: (Seat | null)[];
  game?: Game;
  active: number;
};
export type View = Omit<Room, 'host'> & { host: boolean; me: number; online: boolean[]; pause?: number };
export type Summary = { code: string; mode: Mode; n: number; total: number; round: number; active: number };
export const expired = (r: Room, now = Date.now()) => now >= r.active + TTL;
export const cleanName = (s: unknown) =>
  typeof s === 'string' ? s.replace(/[^가-힣a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ]/g, '').slice(0, 6) : '';
export function create(code: string, uid: string, name: string, mode: Mode, n: number, rules: Rules): Room {
  if (
    ![2, 3, 4].includes(n) ||
    !['normal', 'table'].includes(mode) ||
    !rules ||
    ![rules.start, rules.unit, rules.sale].every((v) => Number.isInteger(v) && v >= 0 && v <= 10000000) ||
    !rules.start ||
    !rules.unit ||
    !(rules.jokers === undefined || (Number.isInteger(rules.jokers) && rules.jokers >= 0 && rules.jokers <= maxJokers))
  )
    throw Error('게임 설정을 확인해 주세요');
  const seats = Array(n).fill(null);
  if (mode === 'normal') seats[0] = { name: cleanName(name) || '방장', uid, bot: false };
  return {
    code,
    host: uid,
    mode,
    seats,
    active: Date.now(),
    rules: {
      start: rules.start,
      unit: rules.unit,
      sale: rules.sale,
      jokers: rules.jokers ?? 0,
      extras: extraKeys.filter((k) => Array.isArray(rules.extras) && rules.extras.includes(k)),
      firstBot: styles.find((k) => k === rules.firstBot),
    },
  };
}
export function nextBot(r: Room) {
  const free = styles.filter((style) => !r.seats.some((s) => s?.bot && s.style === style));
  if (r.rules.firstBot && free.includes(r.rules.firstBot)) return r.rules.firstBot;
  return free[Math.floor(Math.random() * free.length)] ?? styles[0];
}
export function start(r: Room) {
  if (!r.seats.some((s) => s && !s.bot) || (r.game && r.game.phase !== 'end')) return false;
  const filled = r.seats.map((s, i) => {
    if (s) return s;
    const ai = { uid: 'cpu' + i, name: ['소나무', '매화', '단풍', '달빛'][i], bot: true, style: nextBot(r) };
    r.seats[i] = ai;
    return ai;
  });
  r.seats = filled;
  r.game = deal(filled, r.rules, r.game);
  return true;
}
export function automate(r: Room) {
  const s = r.game;
  if (s && s.phase !== 'end' && s.players[s.turn].bot) return act(s, s.turn, s.rev, bot(s));
  return false;
}
export function view(r: Room, uid: string, connected = (id: string) => !!id): View {
  const me = r.seats.findIndex((s) => s?.uid === uid),
    g = r.game;
  return {
    ...r,
    host: r.host === uid,
    me,
    online: r.seats.map((s) => !!s && (s.bot || connected(s.uid))),
    seats: r.seats.map((s) => s && { ...s, uid: '' }),
    game: g && {
      ...g,
      deck: Array(g.deck.length).fill(-1),
      players: g.players.map((p, i) => ({ ...p, uid: '', hand: i === me ? p.hand : [] })),
    },
  };
}

// 네트워크 직렬화를 거치지 않는 연습에서도 직전 화면은 판정 중 바뀌면 안 된다.
export function practiceView(room: Room, uid: string) {
  return structuredClone(view(room, uid));
}
