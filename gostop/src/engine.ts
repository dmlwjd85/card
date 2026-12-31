import { choose, type Style } from './opponent';
import { basis, has, type Extra } from './rules';
import { placeCards, visibleFloor, type Places } from './floor';
import { group, isJoker, maxJokers, month, same, score, worth } from './cards';

export type Seat = { uid: string; name: string; bot: boolean; style?: Style };
export type Rules = { start: number; unit: number; sale: number; firstBot?: Style; jokers?: number; extras?: Extra[] };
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
  turns: number; // 끝낸 차례 수. 첫뻑과 첫따닥을 가린다.
  ppuks: number; // 이번 판에 싼 횟수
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
  places: Places;
  phase: Phase;
  rev: number;
  winner: number;
  lastGo: number;
  notes: string[];
  bill: string[];
  played: number[];
  drawn: number;
  jokers: number[]; // 이번 동작에서 더미를 뒤집다가 나온 조커
  pending: number[];
  choices: number[];
  stuck: Record<number, number>;
  sold: number[];
  stake: number; // 나가리 배판이면 2, 4, 8
};
export const tally = (s: Pick<Game, 'rules'>, cards: number[]) => score(cards, has(s.rules, 'gukjin'));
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
  const jokers = Math.min(maxJokers, Math.max(0, rules.jokers ?? 0));
  const deck = shuffle(Array.from({ length: 48 + jokers }, (_, i) => i));
  const lead = prev ? (prev.winner < 0 ? prev.lead : prev.winner) : 0;
  const floor = deck.splice(0, n === 2 ? 8 : 6);
  const players = seats.map(({ uid, name, bot, style }, i) => {
    const cash = prev?.players[i].cash ?? rules.start;
    return {
      uid,
      name,
      bot,
      style,
      cash,
      before: cash,
      hand: deck.splice(0, n === 2 ? 10 : 7).sort((a, b) => a - b),
      won: [] as number[],
      go: 0,
      threshold: n === 2 ? 7 : 3,
      shakes: [],
      skips: 0,
      turns: 0,
      ppuks: 0,
    };
  });
  // 바닥에 깔린 조커는 선이 가져가고, 빈자리는 더미에서 채운다.
  for (let i = 0; i < floor.length; i++)
    while (isJoker(floor[i])) players[lead].won.push(...floor.splice(i, 1, deck.shift()!));
  const four = (cards: number[]) => cards.some((c) => same(cards, c).length === 4);
  const lucky = players.findIndex((p) => four(p.hand));
  if (four(floor) || (lucky >= 0 && !has(rules, 'chongtong'))) return deal(seats, rules, prev);
  const game: Game = {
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
    places: placeCards(floor),
    deck,
    stuck: {},
    played: [],
    drawn: -1,
    jokers: [],
    pending: [],
    choices: [],
    sold: [],
    stake: prev && prev.winner < 0 && has(rules, 'nagari') ? Math.min(8, (prev.stake ?? 1) * 2) : 1,
  };
  if (lucky >= 0) snatch(game, lucky, '총통');
  return game;
}
// 다른 사람마다 기준 점수의 몇 배를 바로 주고받는다.
function collect(s: Game, w: number, times: number, name: string) {
  const amount = basis(s.players.length) * times * s.rules.unit;
  s.players.forEach((p, i) => {
    if (i === w || i === s.seller) return;
    p.cash -= amount;
    s.players[w].cash += amount;
  });
  s.bill.push(s.players[w].name + ' ' + name + ' · 한 사람에게 ' + amount.toLocaleString() + '전씩');
  s.notes.push(name);
}
// 총통과 삼뻑: 점수를 셈하지 않고 그 자리에서 이긴다.
function snatch(s: Game, w: number, name: string) {
  collect(s, w, s.stake ?? 1, name);
  s.phase = 'end';
  s.winner = w;
}
function settle(s: Game, w: number) {
  s.phase = 'end';
  s.winner = w;
  if (w < 0) {
    s.notes.push('나가리');
    return;
  }
  const winner = s.players[w],
    v = tally(s, winner.won);
  const base = v.total + Math.min(2, winner.go);
  s.players.forEach((p, i) => {
    if (i === w || i === s.seller) return;
    const other = tally(s, p.won);
    const factors: string[] = [];
    if (v.g >= 3 && !other.g) factors.push('광박');
    if (v.p >= 10 && other.p > 0 && other.p < (s.players.length === 2 ? 8 : 6)) factors.push('피박');
    if (v.a >= 7) factors.push('멍따');
    if (winner.go > 2) factors.push(winner.go + '고');
    if (winner.shakes.length) factors.push('흔들기');
    if ((s.stake ?? 1) > 1) factors.push('배판');
    const gobak = s.lastGo !== -1 && s.lastGo !== w;
    const payer = gobak ? s.players[s.lastGo] : p;
    const mult =
      (s.stake ?? 1) *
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
      // 피, 쌍피, 쓰리피 순서로 값이 싼 것부터 내준다.
      const c = p.won.filter((c) => group(c) === 3).sort((a, b) => worth(a) - worth(b))[0];
      if (c !== undefined) {
        p.won.splice(p.won.indexOf(c), 1);
        s.players[s.turn].won.push(c);
      }
    });
}
// 낼 패도, 폭탄 뒤 뒤집을 차례도 남지 않았다. 더미에는 뒤집히지 않은 조커가 남을 수 있어 더미 장수로 세지 않는다.
const over = (s: Game) => s.players.every((p) => !p.hand.length && !p.skips);
function finish(s: Game) {
  const p = s.players[s.turn],
    before = tally(s, p.won);
  const opening = !p.turns++;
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
      if (opening && has(s.rules, 'ttadak')) collect(s, s.turn, 1, '첫따닥');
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
  if (!s.floor.length && !over(s)) {
    s.notes.push('싹쓸이');
    take++;
  }
  p.won.push(...s.pending);
  s.pending = [];
  steal(s, take);
  const value = tally(s, p.won);
  for (const k of Object.keys(value.points))
    if (!(k in before.points) && !['피', '띠', '열끗'].includes(k)) s.notes.push(k);
  if (value.total >= p.threshold) {
    if (!p.hand.length && !p.skips) settle(s, s.turn);
    else s.phase = 'decide';
  } else advance(s);
}
function advance(s: Game) {
  if (over(s)) {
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
  const p = s.players[s.turn];
  // 더미에서 나온 조커는 뒤집은 사람이 갖고, 보통 패가 나올 때까지 한 장 더 뒤집는다.
  while (isJoker(s.drawn)) {
    s.jokers.push(s.drawn);
    p.won.push(s.drawn);
    s.notes.push('조커');
    if (has(s.rules, 'steal')) steal(s, 1);
    s.drawn = s.deck.pop()!;
  }
  if (matches.length === 1 && cards.length === 1 && month(c) === month(s.drawn)) {
    s.floor.push(...s.pending, s.drawn);
    s.pending = [];
    s.stuck[month(c)] = s.turn;
    s.notes.push('뻑');
    p.ppuks++;
    // 첫 차례부터 한 번도 안 거르고 쌌을 때만 뻑값을 받는다. 차례마다 두 배가 된다.
    if (has(s.rules, 'triple') && p.ppuks === 3) return snatch(s, s.turn, '삼뻑');
    if (has(s.rules, 'first') && p.ppuks === p.turns + 1 && p.ppuks <= 3)
      collect(s, s.turn, 2 ** p.turns, ['첫뻑', '연뻑', '삼연뻑'][p.turns]);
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
  const previous = placeCards(visibleFloor(s), s.places);
  s.rev++;
  s.notes = [];
  s.jokers = [];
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
    p.threshold = tally(s, p.won).total + 1;
    s.lastGo = i;
    s.notes.push(++p.go + '고');
    advance(s);
  } else if (move === 'stop') settle(s, i);
  else if (move.startsWith('pick')) resolve(s, c);
  else if (move.startsWith('shake')) {
    p.shakes.push(month(c));
    s.notes.push(month(c) + '월 흔들기');
  } else if (move.startsWith('play') && isJoker(c)) {
    // 낸 조커는 바로 내 피가 된다. 더미에서 한 장을 받아 이어서 한 번 더 낸다.
    s.played = [c];
    s.drawn = -1;
    p.won.push(c);
    p.hand = [...p.hand.filter((x) => x !== c), s.deck.pop()!].sort((a, b) => a - b);
    s.notes.push('조커');
    if (has(s.rules, 'steal')) steal(s, 1);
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
  // 수거될 패도 이번 동작에서 어디에 떨어지는지 모든 화면에 전달한다.
  const landing = [...visibleFloor(s), ...s.played, ...(s.drawn < 0 ? [] : [s.drawn])];
  s.places = placeCards(
    landing.filter((c) => !isJoker(c)),
    previous,
  );
  return true;
}
export function bot(s: Game) {
  return choose(s, moves(s));
}
