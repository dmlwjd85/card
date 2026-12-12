import { group, kind, month, same, score } from './cards';

export type Seat = { uid: string; name: string; bot: boolean };
export type Rules = { start: number; unit: number; sale: number };
export const defaults: Rules = { start: 100000, unit: 100, sale: 500 };
export type Player = Seat & {
  hand: number[];
  won: number[];
  cash: number;
  before: number;
  go: number;
  threshold: number;
  shakes: number[];
  skips: number;
};
export type Phase = 'sell' | 'play' | 'pick' | 'decide' | 'end';
export type Game = {
  players: Player[];
  rules: Rules;
  round: number;
  lead: number;
  turn: number;
  seller: number;
  deck: number[];
  floor: number[];
  phase: Phase;
  rev: number;
  winner: number;
  lastGo: number;
  notes: string[];
  bill: string[];
  played: number[];
  drawn: number;
  pending: number[];
  choices: number[];
  stuck: Record<number, number>;
  sold: number[];
};
function shuffle(cards: number[]) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}
function next(s: Game, i: number) {
  const n = (i + 1) % s.players.length;
  return n === s.seller ? (n + 1) % s.players.length : n;
}
export function deal(seats: Seat[], rules = defaults, prev?: Game): Game {
  const n = seats.length;
  if (n < 2 || n > 4) throw Error('2~4명이 필요해요');
  const deck = shuffle(Array.from({ length: 48 }, (_, i) => i));
  const lead = prev ? (prev.winner < 0 ? prev.lead : prev.winner) : 0;
  const floor = deck.splice(0, n === 2 ? 8 : 6);
  const players = seats.map(({ uid, name, bot }, i) => {
    const cash = prev?.players[i].cash ?? rules.start;
    return {
      uid,
      name,
      bot,
      cash,
      before: cash,
      hand: deck.splice(0, n === 2 ? 10 : 7).sort((a, b) => a - b),
      won: [],
      go: 0,
      threshold: n === 2 ? 7 : 3,
      shakes: [],
      skips: 0,
    };
  });
  if ([floor, ...players.map((p) => p.hand)].some((h) => h.some((c) => same(h, c).length === 4)))
    return deal(seats, rules, prev);
  return {
    players,
    rules,
    lead,
    turn: n === 4 ? (lead + 1) % 4 : lead,
    round: (prev?.round ?? 0) + 1,
    rev: (prev?.rev ?? 0) + 1,
    phase: n === 4 ? 'sell' : 'play',
    seller: -1,
    winner: -1,
    lastGo: -1,
    notes: [],
    bill: [],
    floor,
    deck,
    stuck: {},
    played: [],
    drawn: -1,
    pending: [],
    choices: [],
    sold: [],
  };
}
function settle(s: Game, w: number) {
  s.phase = 'end';
  s.winner = w;
  if (w < 0) {
    s.notes.push('나가리');
    return;
  }
  const winner = s.players[w],
    v = score(winner.won);
  const base = v.total + Math.min(2, winner.go);
  s.players.forEach((p, i) => {
    if (i === w || i === s.seller) return;
    const other = score(p.won);
    const factors: string[] = [];
    if (v.g >= 3 && !other.g) factors.push('광박');
    if (v.p >= 10 && other.p > 0 && other.p < (s.players.length === 2 ? 8 : 6)) factors.push('피박');
    if (v.a >= 7) factors.push('멍따');
    if (winner.go > 2) factors.push(winner.go + '고');
    if (winner.shakes.length) factors.push('흔들기');
    const gobak = s.lastGo !== -1 && s.lastGo !== w;
    const payer = gobak ? s.players[s.lastGo] : p;
    const mult =
      2 **
      (Number(v.g >= 3 && !other.g) +
        Number(factors.includes('피박')) +
        Number(v.a >= 7) +
        Math.max(0, winner.go - 2) +
        winner.shakes.length);
    const amount = base * mult * s.rules.unit;
    payer.cash -= amount;
    winner.cash += amount;
    s.bill.push(
      payer.name +
        (gobak ? ' 고박' : '') +
        ' · ' +
        base +
        '점 × ' +
        mult +
        ' · ' +
        amount.toLocaleString() +
        '전 ' +
        factors.join(' '),
    );
  });
  s.notes.push('스톱');
}
function steal(s: Game, count: number) {
  for (let k = 0; k < count; k++)
    s.players.forEach((p, i) => {
      if (i === s.turn || i === s.seller) return;
      const c = p.won.find((c) => kind(c) === '피') ?? p.won.find((c) => kind(c) === '쌍피');
      if (c !== undefined) {
        p.won.splice(p.won.indexOf(c), 1);
        s.players[s.turn].won.push(c);
      }
    });
}
function finish(s: Game) {
  const p = s.players[s.turn],
    before = score(p.won);
  const c = s.played[0],
    d = s.drawn;
  let take = 0;
  if (s.played.length === 3) {
    s.notes.push('폭탄');
    take++;
  }
  if (c !== undefined && month(c) === month(d)) {
    if (s.pending.length === 2) {
      s.notes.push('쪽');
      take++;
    } else if (s.pending.length === 4) {
      s.notes.push('따닥');
      take++;
    }
  }
  for (const m of new Set(s.pending.map(month))) {
    if (s.stuck[m] !== undefined) {
      const own = s.stuck[m] === s.turn;
      s.notes.push(own ? '자뻑' : '뻑 먹기');
      take += own ? 2 : 1;
      delete s.stuck[m];
    }
  }
  if (!s.floor.length && s.deck.length) {
    s.notes.push('싹쓸이');
    take++;
  }
  p.won.push(...s.pending);
  s.pending = [];
  steal(s, take);
  const value = score(p.won);
  for (const k of Object.keys(value.points))
    if (!(k in before.points) && !['피', '띠', '열끗'].includes(k)) s.notes.push(k);
  if (value.total >= p.threshold) {
    if (!p.hand.length && !p.skips) settle(s, s.turn);
    else s.phase = 'decide';
  } else advance(s);
}
function advance(s: Game) {
  if (!s.deck.length) {
    settle(s, -1);
    return;
  }
  s.phase = 'play';
  s.turn = next(s, s.turn);
}
// 내놓은 패와 뒤집은 패가 같은 달이면 첫 매칭을 보류해 뻑/따닥을 구분한다.
function resolve(s: Game, choice?: number) {
  const drawing = s.drawn !== -1;
  const cards = drawing ? [s.drawn] : s.played;
  const c = cards[0],
    matches = c === undefined ? [] : same(s.floor, c);
  if (matches.length === 2 && choice === undefined) {
    s.phase = 'pick';
    s.choices = matches;
    return;
  }
  s.choices = [];
  if (!matches.length) s.floor.push(...cards);
  else {
    const picked = choice === undefined ? matches : [choice];
    s.pending.push(...cards, ...picked);
    s.floor = s.floor.filter((x) => !picked.includes(x));
  }
  if (drawing) {
    finish(s);
    return;
  }
  s.drawn = s.deck.pop()!;
  if (matches.length === 1 && cards.length === 1 && month(c) === month(s.drawn)) {
    s.floor.push(...s.pending, s.drawn);
    s.pending = [];
    s.stuck[month(c)] = s.turn;
    s.notes.push('뻑');
    finish(s);
    return;
  }
  resolve(s);
}
export function moves(s: Game): string[] {
  const p = s.players[s.turn];
  switch (s.phase) {
    case 'end':
      return [];
    case 'sell':
      return next(s, s.turn) === s.lead ? ['sell'] : ['sell', 'stay'];
    case 'decide':
      return ['stop', 'go'];
    case 'pick':
      return s.choices.map((c) => 'pick' + c);
    case 'play': {
      const actions = p.hand.map((c) => 'play' + c);
      if (p.skips) actions.push('pass');
      for (const c of p.hand) {
        const triple = same(p.hand, c);
        if (triple.length === 3 && triple[0] === c && !p.shakes.includes(month(c)))
          actions.push((same(s.floor, c).length ? 'bomb' : 'shake') + c);
      }
      return actions;
    }
  }
}
export function act(s: Game, i: number, rev: number, move: string) {
  if (s.rev !== rev || i !== s.turn || !moves(s).includes(move)) return false;
  const p = s.players[i],
    c = Number(move.replace(/^\D+/, ''));
  s.rev++;
  s.notes = [];
  if (move === 'stay') s.turn = next(s, i);
  else if (move === 'sell') {
    s.seller = i;
    s.sold = p.hand.filter((c) => group(c) === 0);
    const price = s.sold.length * s.rules.sale;
    for (const other of s.players)
      if (other !== p) {
        other.cash -= price;
        p.cash += price;
      }
    s.deck = shuffle([...s.deck, ...p.hand]);
    p.hand = [];
    s.phase = 'play';
    s.turn = s.lead;
    s.notes.push('광팔이');
  } else if (move === 'go') {
    p.threshold = score(p.won).total + 1;
    s.lastGo = i;
    s.notes.push(++p.go + '고');
    advance(s);
  } else if (move === 'stop') settle(s, i);
  else if (move.startsWith('pick')) resolve(s, c);
  else if (move.startsWith('shake')) {
    p.shakes.push(month(c));
    s.notes.push(month(c) + '월 흔들기');
  } else {
    s.played = move === 'pass' ? [] : move.startsWith('bomb') ? same(p.hand, c) : [c];
    if (move === 'pass') p.skips--;
    if (s.played.length === 3) {
      p.skips += 2;
      p.shakes.push(month(c));
    }
    p.hand = p.hand.filter((x) => !s.played.includes(x));
    s.drawn = -1;
    resolve(s);
  }
  return true;
}
export function bot(s: Game) {
  const legal = moves(s);
  const p = s.players[s.turn];
  if (s.phase === 'sell')
    return legal.includes('stay') && p.hand.some((c) => group(c) === 0) ? 'stay' : 'sell';
  if (s.phase === 'decide') return p.go === 0 && p.hand.length > 2 ? 'go' : 'stop';
  const weight = (c: number) => [6, 4, 3, kind(c) === '쌍피' ? 5 : 1][group(c)];
  const rank = (move: string) => {
    const c = Number(move.slice(4));
    if (move.startsWith('bomb')) return 100;
    if (move.startsWith('pick')) return weight(c);
    if (!move.startsWith('play')) return 0;
    const match = same(s.floor, c);
    return match.length ? weight(c) + Math.max(...match.map(weight)) : -weight(c);
  };
  return legal.sort((a, b) => rank(b) - rank(a))[0];
}
