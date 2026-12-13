import { CARDS, NOBLES, card, noble } from './cards';
import {
  COURTS,
  canLine,
  court,
  courtPayment,
  dhsNeed,
  eventFor,
  eventIs,
  goodsCount,
  hasSpecial,
  rankOf,
  shopLocked,
  RANK_SHOPS,
  recommended,
  fairClosed,
  ENDLESS_CAP,
  balanced,
  rumorDeckFor,
  planEvents,
  startRound,
  taxDue,
} from './daehaengsu';
import {
  GOLD,
  type Action,
  type Move,
  type BotLevel,
  type Color,
  type Five,
  type GameState,
  type Gem,
  type Player,
  type Six,
  type Tier,
  type Variant,
} from './types';

export function isDhs(state: Pick<GameState, 'variant'>): boolean {
  return state.variant === 'daehaengsu';
}

/** 대행수: 계약증 한도(역참이면 3) */
export function reserveLimit(state: GameState, p: Player): number {
  if (!isDhs(state)) return RESERVE_LIMIT;
  return hasSpecial(p, 'post') ? 3 : 2; // 역참은 예전 판에만 남아 있다
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const TOKEN_LIMIT = 10;
export const RESERVE_LIMIT = 3;
export const MARKET_SLOTS = 4;
export const DEFAULT_GOAL = 15;
/** 고를 수 있는 목표 명성 */
export const GOALS = [15, 16, 21] as const;
/** 대행수에서 고를 수 있는 판 길이: 15점 · 21점 · 끝까지(0 = 목표 점수 없음) */
export const DHS_GOALS = [15, 21, 0] as const;

export function goalsFor(variant: Variant = 'geosang'): readonly number[] {
  return variant === 'daehaengsu' ? DHS_GOALS : GOALS;
}

export function cleanGoal(n: unknown, variant: Variant = 'geosang'): number {
  const v = n === '' || n === null || n === undefined ? NaN : Number(n);
  return goalsFor(variant).includes(v) ? v : DEFAULT_GOAL;
}

/** 끝까지 가기 판인가 (대행수 전용) */
export function isEndless(state: GameState): boolean {
  return isDhs(state) && state.goal === 0;
}

/** AI가 '이기는 점수'로 보는 값 (끝까지 판엔 없음) */
export function goalTarget(state: GameState): number {
  return isEndless(state) ? Infinity : state.goal;
}

/** 인원별 색 토큰 수 (황금은 언제나 5개) */
export function tokensFor(count: number): number {
  if (count <= 2) return 4;
  if (count === 3) return 5;
  return 7;
}

/** 같은 씨앗이면 같은 판이 나오는 난수 (mulberry32) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Seat {
  id: string;
  name: string;
  bot: boolean;
  level?: BotLevel;
}

/**
 * pickProv: 조선 대행수에서 도를 무작위로 주지 않고, 선 차례부터 한 명씩 고르게 한다 (튜토리얼·시험은 무작위)
 */
export function createGame(seats: Seat[], seed: number, goal = DEFAULT_GOAL, first = 0, variant: Variant = 'geosang', pickProv = false): GameState {
  if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) throw new Error('players');
  const rand = rng(seed);
  const each = tokensFor(seats.length);
  const deck = (tier: Tier) => shuffle(CARDS.filter((c) => c.tier === tier).map((c) => c.id), rand);
  const decks: [string[], string[], string[]] = [deck(1), deck(2), deck(3)];
  const market: GameState['market'] = [[], [], []];
  for (let t = 0; t < 3; t += 1) {
    for (let s = 0; s < MARKET_SLOTS; s += 1) market[t].push(decks[t].shift() ?? null);
  }
  const nobles = shuffle(NOBLES.map((n) => n.id), rand).slice(0, seats.length + 1);
  const dhs = variant === 'daehaengsu';
  const provs = dhs ? (shuffle([0, 1, 2, 3, 4] as Color[], rand) as Color[]) : [];
  const state: GameState = {
    version: 1,
    seed,
    players: seats.map((s, i) => ({
      id: s.id,
      name: s.name,
      bot: s.bot,
      ...(s.bot ? { level: s.level ?? 2 } : {}),
      tokens: [0, 0, 0, 0, 0, 0],
      cards: [],
      reserved: [],
      hidden: [],
      nobles: [],
      ...(dhs ? { ...(pickProv ? {} : { prov: provs[i] }), extra: 0, lines: [], rank: 0 } : {}),
    })),
    bank: [each, each, each, each, each, 5],
    decks,
    market,
    nobles: dhs ? [] : nobles,
    turn: first,
    first,
    round: 1,
    phase: 'play',
    lastRound: false,
    nobleChoices: [],
    winners: [],
    log: [],
    goal,
  };
  if (dhs) {
    state.variant = 'daehaengsu';
    state.prices = [0, 0, 0, 0, 0];
    // 도가 정해져 있으면 바로 장날 카드를 만든다 (예전 판과 같은 순서로 섞이게 여기서)
    if (!pickProv) {
      state.rumorDeck = shuffle(rumorDeckFor(provs.slice(0, seats.length), rand), rand);
      planEvents(state);
    }
    state.rumor = null;
    state.event = null;
    state.courts = shuffle(COURTS.map((c) => c.id), rand)
      .slice(0, seats.length + 2)
      .map((id) => ({ id, slots: [] }));
    if (pickProv) {
      state.phase = 'prov';
      state.rumorDeck = [];
    } else {
      state.log.push({ seat: -1, kind: 'start' });
      startRound(state);
    }
  }
  return state;
}

/** 앉은 사람들의 도마다 장날 카드 1장 + 좋은 일 2장, 섞어서 (한 바퀴 전에 소문으로 예고) */
function dealRumors(state: GameState) {
  const rand = rng((state.seed ^ 0x5bd1e995) >>> 0);
  const provs = state.players.map((p) => p.prov).filter((c): c is Color => c !== undefined);
  state.rumorDeck = shuffle(rumorDeckFor(provs, rand), rand);
  planEvents(state);
}

/** 아직 아무도 고르지 않은 도 */
export function freeProvs(state: GameState): Color[] {
  const taken = new Set(state.players.map((p) => p.prov));
  return ([0, 1, 2, 3, 4] as Color[]).filter((c) => !taken.has(c));
}

export function bonuses(player: Player): Five {
  const out: Five = [0, 0, 0, 0, 0];
  for (const id of player.cards) out[card(id).color] += 1;
  return out;
}

export function points(player: Player): number {
  let sum = 0;
  for (const id of player.cards) sum += card(id).points;
  for (const id of player.nobles) sum += noble(id).points;
  return sum + (player.extra ?? 0);
}

/** 거상 판: 끝날 때 못 들인 찜 한 장마다 −1점 */
export const RESERVE_PENALTY = 1;

/** 최종 점수 (거상 판은 남은 찜만큼 깎는다) */
export function finalPoints(state: GameState, player: Player): number {
  return points(player) - (isDhs(state) ? 0 : player.reserved.length * RESERVE_PENALTY);
}

export function tokenCount(player: Player): number {
  return player.tokens.reduce((a, b) => a + b, 0);
}

/** 낼 토큰 (보너스 먼저, 모자라면 황금). 못 사면 null. 대행수 판은 state를 넘겨야 시세·도·계약이 반영된다 */
export function payment(player: Player, cardId: string, state?: GameState, partner: Color | null = null): Six | null {
  const cost = card(cardId).cost;
  const bonus = bonuses(player);
  // 대행수: 육의전 가게는 거상부터 들일 수 있다
  if (state && isDhs(state) && shopLocked(state, player, cardId)) return null;
  const dhsNeedV = state && isDhs(state) ? dhsNeed(state, player, cardId, partner) : null;
  const pay: Six = [0, 0, 0, 0, 0, 0];
  let goldNeed = 0;
  for (let c = 0; c < 5; c += 1) {
    const need = dhsNeedV ? dhsNeedV[c] : Math.max(0, cost[c] - bonus[c]);
    const use = Math.min(need, player.tokens[c]);
    pay[c] = use;
    goldNeed += need - use;
  }
  if (goldNeed > player.tokens[GOLD]) return null;
  // 청나라 사신 접대: 엽전을 물산 대신 쓸 수 없다
  if (goldNeed > 0 && state && isDhs(state) && eventFor(state, player, 'qing') !== null) return null;
  pay[GOLD] = goldNeed;
  return pay;
}

/** 귀족이 찾아올 수 있는지 */
export function nobleFits(player: Player, nobleId: string): boolean {
  const need = noble(nobleId).need;
  const have = bonuses(player);
  return need.every((n, c) => have[c] >= n);
}

export function marketTier(state: GameState, cardId: string): { tier: number; slot: number } | null {
  for (let t = 0; t < 3; t += 1) {
    const slot = state.market[t].indexOf(cardId);
    if (slot >= 0) return { tier: t, slot };
  }
  return null;
}

export function playerScore(state: GameState, seat: number): number {
  return points(state.players[seat]);
}

export interface Outcome {
  ok: boolean;
  error?: string;
  state: GameState;
}

function fail(state: GameState, error: string): Outcome {
  return { ok: false, error, state };
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

/** 고를 수 있는 색 (은행에 남은 색) */
function availableColors(state: GameState): Color[] {
  return ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0);
}

/** 이번 차례에 할 수 있는 일이 하나라도 있나 (없으면 넘기기 허용) */
export function hasMove(state: GameState, seat: number): boolean {
  const p = state.players[seat];
  if (availableColors(state).length > 0) return true;
  if (isDhs(state)) {
    if (goodsCount(p) >= 1 && state.bank[GOLD] > 0) return true;
    if (state.courts?.some((c) => !canLine(state, seat, c.id))) return true;
  }
  if (canDrop(state, seat)) return true;
  if (p.reserved.length < reserveLimit(state, p) && !(state.lastRound && state.closer === seat)) {
    if (state.market.some((row) => row.some((id) => id))) return true;
    if (state.decks.some((d) => d.length > 0)) return true;
  }
  const buyable = [...state.market.flat(), ...p.reserved].filter((id): id is string => !!id);
  return buyable.some((id) => payment(p, id, state));
}

function refill(state: GameState, tier: number, slot: number) {
  state.market[tier][slot] = state.decks[tier].shift() ?? null;
}

/** 대행수: 2개(같은 색은 4개 이상 남았을 때), 객주가 있으면 1개 더 */
function checkTakeDhs(state: GameState, p: Player, gems: Color[]): string | null {
  const cap = hasSpecial(p, 'inn') ? 3 : 2;
  if (!Array.isArray(gems) || gems.length < 1 || gems.length > cap) return `물산은 ${cap}개까지 받을 수 있어요.`;
  if (gems.some((g) => !Number.isInteger(g) || g < 0 || g > 4)) return '그 물산은 받을 수 없어요.';
  const sunk = eventFor(state, p, 'sink');
  if (sunk !== null && gems.includes(sunk)) return '조운선이 가라앉아 이번 바퀴엔 그 물산을 받을 수 없어요.';
  const count = new Map<number, number>();
  for (const g of gems) count.set(g, (count.get(g) ?? 0) + 1);
  for (const [g, n] of count) {
    if (n > 2) return '같은 물산은 2개까지예요.';
    if (n === 2 && state.bank[g] < 4) return '같은 물산 2개는 그 물산이 4개 이상 남았을 때만 돼요.';
    if (state.bank[g] < n) return '다 떨어진 물산이 있어요.';
  }
  if ([...count.values()].filter((n) => n === 2).length > 1) return '같은 물산 2개는 한 가지만 돼요.';
  // 서로 다른 물산은 1개만 받아도 된다
  return null;
}

function checkTake(state: GameState, gems: Color[]): string | null {
  if (!Array.isArray(gems) || gems.length < 1 || gems.length > 3) return '토큰은 1~3개만 가져올 수 있어요.';
  if (gems.some((g) => !Number.isInteger(g) || g < 0 || g > 4)) return '그 토큰은 가져올 수 없어요.';
  const unique = new Set(gems);
  if (gems.length === 2 && unique.size === 1) {
    if (state.bank[gems[0]] < 4) return '같은 색 2개는 그 색이 4개 이상 남았을 때만 돼요.';
    return null;
  }
  if (unique.size !== gems.length) return '서로 다른 색 1~3개, 또는 같은 색 2개만 돼요.';
  if (gems.some((g) => state.bank[g] < 1)) return '다 떨어진 색이 있어요.';
  // 서로 다른 색은 1~3개 어느 쪽이든 된다 (봇짐을 아끼고 싶을 때)
  return null;
}

/** 차례를 마무리: 토큰 초과 → 버리기, 귀족 → 방문, 그다음 다음 사람 */
function finishTurn(state: GameState) {
  const seat = state.turn;
  const p = state.players[seat];
  if (isDhs(state)) {
    const r = rankOf(state, p);
    if (r > (p.rank ?? 0)) {
      p.rank = r;
      state.log.push({ seat, kind: 'rank', rank: r, round: state.round });
    }
  }
  if (isDhs(state) ? taxDue(state, seat) > 0 : tokenCount(p) > TOKEN_LIMIT) {
    state.phase = 'discard';
    return;
  }
  const fits = state.nobles.filter((id) => nobleFits(p, id));
  if (fits.length > 1) {
    state.phase = 'noble';
    state.nobleChoices = fits;
    return;
  }
  if (fits.length === 1) welcomeNoble(state, seat, fits[0]);
  advance(state);
}

function welcomeNoble(state: GameState, seat: number, nobleId: string) {
  state.nobles = state.nobles.filter((id) => id !== nobleId);
  state.players[seat].nobles.push(nobleId);
  state.log.push({ seat, kind: 'noble', noble: nobleId });
}

function advance(state: GameState) {
  const seat = state.turn;
  state.nobleChoices = [];
  const reached = isDhs(state)
    ? recommended(state, state.players[seat], points(state.players[seat]))
    : points(state.players[seat]) >= state.goal;
  if (!state.lastRound && reached) {
    state.lastRound = true;
    state.closer = seat;
    state.log.push({ seat, kind: 'last', round: state.round });
  }
  // 끝까지 가기: 측근 자리가 다 차거나 가게 한 단계가 바닥나면 장이 파한다
  if (isEndless(state) && !state.lastRound && fairClosed(state)) {
    state.lastRound = true;
    state.log.push({ seat: -1, kind: 'closing', round: state.round });
  }
  const next = (seat + 1) % state.players.length;
  const first = state.first ?? 0;
  if (next === first && state.lastRound) {
    // 먼저 닿은 사람이 찜을 들고 있으면, 그걸 다 처리할 때까지 한 바퀴씩 더
    const left = holding(state);
    if (!left) {
      state.phase = 'over';
      state.winners = winnersOf(state);
      return;
    }
    state.log.push({ seat: state.closer ?? seat, kind: 'hold', left });
  }
  if (next === first) {
    state.round += 1;
    if (isDhs(state)) startRound(state);
    // 아무도 추천을 못 받고 판이 늘어지면, 정해진 바퀴에서 장이 파한다
    if (isDhs(state) && !state.lastRound && state.round >= roundCap(state)) {
      state.lastRound = true;
      state.log.push({ seat: -1, kind: 'closing', round: state.round });
    }
  }
  state.turn = next;
  state.phase = 'play';
}

/** 조선 대행수: 이 바퀴가 되면 마지막 바퀴 (판이 끝없이 늘어지지 않게) */
export const DHS_ROUND_CAP = 40;
/** 큰 판(목표 21)의 바퀴 한도 */
export const DHS_ROUND_CAP_BIG = 50;
/** 이 판에서 임금이 부르는(장이 파하는) 바퀴 */
export function roundCap(state: GameState): number {
  return isEndless(state) ? ENDLESS_CAP : state.goal >= 21 ? DHS_ROUND_CAP_BIG : DHS_ROUND_CAP;
}

/** 먼저 닿은 사람이 아직 들고 있는 찜 장수 (0이면 판을 끝낼 수 있다) */
export function holding(state: GameState): number {
  if (!state.lastRound || state.closer === undefined) return 0;
  return state.players[state.closer]?.reserved.length ?? 0;
}

/** 이 자리가 지금 찜을 내려놓을 수 있나 (마지막 바퀴, 먼저 닿은 사람) */
export function canDrop(state: GameState, seat: number): boolean {
  return state.lastRound && state.closer === seat && state.players[seat].reserved.length > 0;
}

/** 점수 최고(남은 찜 −1점씩) → 같으면 산 카드가 적은 사람 */
export function winnersOf(state: GameState): number[] {
  if (isDhs(state)) {
    // 대행수 자격(육의전 가게·측근 2명)을 갖춘 사람이 먼저 → 명성 → 남은 물산+엽전이 많은 사람
    // 끝까지 가기 판은 자격 조건 없이 명성으로만
    const all = state.players.map((p, seat) => ({ seat, pts: points(p), left: tokenCount(p), ok: isEndless(state) || balanced(state, p) }));
    const rows = all.some((r) => r.ok) ? all.filter((r) => r.ok) : all;
    const best = Math.max(...rows.map((r) => r.pts));
    const top = rows.filter((r) => r.pts === best);
    const most = Math.max(...top.map((r) => r.left));
    return top.filter((r) => r.left === most).map((r) => r.seat);
  }
  const rows = state.players.map((p, seat) => ({ seat, pts: finalPoints(state, p), cards: p.cards.length }));
  const best = Math.max(...rows.map((r) => r.pts));
  const top = rows.filter((r) => r.pts === best);
  const fewest = Math.min(...top.map((r) => r.cards));
  return top.filter((r) => r.cards === fewest).map((r) => r.seat);
}

export function act(input: GameState, seat: number, action: Action): Outcome {
  if (action.type !== 'with-discard') return applyMove(input, seat, action);
  // 선택과 납부를 한 번에 검증한다. 둘 중 하나라도 틀리면 원래 판을 유지한다.
  if (input.phase !== 'play' || !action.move || !Array.isArray(action.gems)) return fail(input, '선택을 다시 확인해 주세요.');
  const first = applyMove(input, seat, action.move);
  if (!first.ok) return first;
  if (first.state.phase !== 'discard' || first.state.turn !== seat) return fail(input, '내려놓을 물산이 없어요.');
  const last = applyMove(first.state, seat, { type: 'discard', gems: action.gems });
  return last.ok ? last : fail(input, last.error ?? '선택을 다시 확인해 주세요.');
}

function applyMove(input: GameState, seat: number, action: Move): Outcome {
  if (input.phase === 'over') return fail(input, '게임이 끝났어요.');
  if (seat !== input.turn) return fail(input, '내 차례가 아니에요.');
  const state = clone(input);
  const p = state.players[seat];

  if (state.phase === 'prov') {
    if (action.type !== 'prov') return fail(input, '먼저 출신 도를 골라 주세요.');
    if (!freeProvs(state).includes(action.color)) return fail(input, '이미 누가 고른 도예요.');
    p.prov = action.color;
    state.log.push({ seat, kind: 'prov', color: action.color });
    const next = (seat + 1) % state.players.length;
    if (state.players.every((x) => x.prov !== undefined)) {
      // 모두 골랐으면 장날 카드를 만들고 선 차례부터 시작
      dealRumors(state);
      state.turn = state.first ?? 0;
      state.phase = 'play';
      state.log.push({ seat: -1, kind: 'start' });
      startRound(state);
    } else state.turn = next;
    return { ok: true, state };
  }
  if (action.type === 'prov') return fail(input, '도는 판을 시작할 때만 골라요.');

  if (state.phase === 'discard' && isDhs(state)) {
    const due = taxDue(state, seat);
    if (action.type !== 'discard') return fail(input, `관아 세금: 물산 ${due}개를 내 주세요.`);
    const back: Six = [0, 0, 0, 0, 0, 0];
    for (const g of action.gems ?? []) {
      if (!Number.isInteger(g) || g < 0 || g > 4) return fail(input, '세금은 물산으로만 내요. 엽전은 세지 않아요.');
      back[g] += 1;
    }
    if (back.some((n, g) => n > p.tokens[g])) return fail(input, '가진 것보다 많이 낼 수 없어요.');
    if (action.gems.length !== due) return fail(input, `딱 ${due}개를 내 주세요.`);
    for (let g = 0; g < 5; g += 1) {
      p.tokens[g] -= back[g];
      state.bank[g] += back[g];
    }
    state.log.push({ seat, kind: 'tax', gems: action.gems.slice(), round: state.round });
    state.phase = 'play';
    advance(state);
    return { ok: true, state };
  }

  if (state.phase === 'discard') {
    if (action.type !== 'discard') return fail(input, '토큰을 10개로 맞춰 주세요.');
    const back: Six = [0, 0, 0, 0, 0, 0];
    for (const g of action.gems ?? []) {
      if (!Number.isInteger(g) || g < 0 || g > GOLD) return fail(input, '그 토큰은 버릴 수 없어요.');
      back[g] += 1;
    }
    if (back.some((n, g) => n > p.tokens[g])) return fail(input, '가진 것보다 많이 버릴 수 없어요.');
    if (tokenCount(p) - action.gems.length !== TOKEN_LIMIT) return fail(input, `딱 ${TOKEN_LIMIT}개가 되게 버려 주세요.`);
    for (let g = 0; g < 6; g += 1) {
      p.tokens[g] -= back[g];
      state.bank[g] += back[g];
    }
    state.log.push({ seat, kind: 'discard', gems: action.gems.slice() });
    state.phase = 'play';
    finishTurn(state);
    return { ok: true, state };
  }

  if (state.phase === 'noble') {
    if (action.type !== 'noble' || !state.nobleChoices.includes(action.noble)) return fail(input, '찾아올 손님을 골라 주세요.');
    welcomeNoble(state, seat, action.noble);
    advance(state);
    return { ok: true, state };
  }

  switch (action.type) {
    case 'take': {
      const err = isDhs(state) ? checkTakeDhs(state, p, action.gems) : checkTake(state, action.gems);
      if (err) return fail(input, err);
      for (const g of action.gems) {
        state.bank[g] -= 1;
        p.tokens[g] += 1;
      }
      state.log.push({ seat, kind: 'take', gems: action.gems.slice() });
      break;
    }
    case 'reserve': {
      const limit = reserveLimit(state, p);
      if (state.lastRound && state.closer === seat) return fail(input, '목표에 먼저 닿았으니 더 찜할 수 없어요. 찜한 카드를 처리해 주세요.');
      if (p.reserved.length >= limit) return fail(input, isDhs(state) ? `계약증은 ${limit}장까지예요.` : `찜은 ${limit}장까지예요.`);
      if (isDhs(state) && !action.card) return fail(input, '계약은 펼쳐진 가게로만 맺어요.');
      let id: string | null = null;
      let tier: Tier;
      if (action.card) {
        const at = marketTier(state, action.card);
        if (!at) return fail(input, '그 카드는 지금 진열대에 없어요.');
        id = action.card;
        tier = (at.tier + 1) as Tier;
        refill(state, at.tier, at.slot);
      } else if (action.tier && [1, 2, 3].includes(action.tier)) {
        tier = action.tier;
        id = state.decks[tier - 1].shift() ?? null;
        if (!id) return fail(input, '그 더미는 비었어요.');
        p.hidden.push(id);
      } else {
        return fail(input, '찜할 카드를 골라 주세요.');
      }
      p.reserved.push(id);
      const gold = !isDhs(state) && state.bank[GOLD] > 0;
      if (gold) {
        state.bank[GOLD] -= 1;
        p.tokens[GOLD] += 1;
      }
      state.log.push({ seat, kind: 'reserve', card: action.card ? id : null, tier, gold });
      break;
    }
    case 'buy': {
      const fromMarket = marketTier(state, action.card);
      const fromHand = p.reserved.indexOf(action.card);
      if (!fromMarket && fromHand < 0) return fail(input, '살 수 있는 카드가 아니에요.');
      const partner: Color | null = null;
      if (action.partner) return fail(input, '동업패는 이제 쓰지 않아요.');
      if (isDhs(state) && shopLocked(state, p, action.card)) return fail(input, `육의전 가게는 거상부터 들일 수 있어요. 가게 ${RANK_SHOPS[2]}곳과 측근 1명을 먼저 갖추세요.`);
      const pay = payment(p, action.card, state, partner);
      if (!pay) return fail(input, '토큰이 모자라요.');
      for (let g = 0; g < 6; g += 1) {
        p.tokens[g] -= pay[g];
        state.bank[g] += pay[g];
      }
      if (fromMarket) refill(state, fromMarket.tier, fromMarket.slot);
      else {
        p.reserved.splice(fromHand, 1);
        p.hidden = p.hidden.filter((id) => id !== action.card);
      }
      p.cards.push(action.card);
      state.log.push({ seat, kind: 'buy', card: action.card, round: state.round });
      break;
    }
    case 'sell': {
      if (!isDhs(state)) return fail(input, '지금은 그 행동을 할 수 없어요.');
      const gems = action.gems ?? [];
      if (gems.some((g) => !Number.isInteger(g) || g < 0 || g > 4)) return fail(input, '물산만 팔 수 있어요.');
      const trade = eventIs(state, 'trade');
      const one = hasSpecial(p, 'pawn') || (trade !== null && gems.length === 1 && gems[0] === trade);
      if (gems.length !== (one && gems.length === 1 ? 1 : 2)) return fail(input, one ? '물산 1개 또는 2개를 팔아요.' : '물산 2개를 팔아 엽전 1개를 받아요.');
      const glut = eventFor(state, p, 'har');
      if (glut !== null && gems.includes(glut)) return fail(input, '풍년으로 값이 폭락해서 이번 바퀴엔 그 물산을 팔 수 없어요.');
      const back: Six = [0, 0, 0, 0, 0, 0];
      for (const g of gems) back[g] += 1;
      if (back.some((n, g) => n > p.tokens[g])) return fail(input, '가진 물산보다 많이 팔 수 없어요.');
      if (state.bank[GOLD] <= 0) return fail(input, '창고에 엽전이 없어요.');
      for (let g = 0; g < 5; g += 1) {
        p.tokens[g] -= back[g];
        state.bank[g] += back[g];
      }
      state.bank[GOLD] -= 1;
      p.tokens[GOLD] += 1;
      state.log.push({ seat, kind: 'sell', gems: gems.slice() });
      break;
    }
    case 'line': {
      if (!isDhs(state)) return fail(input, '지금은 그 행동을 할 수 없어요.');
      const err = canLine(state, seat, action.court);
      if (err) return fail(input, err);
      const pay = courtPayment(p, action.court, eventFor(state, p, 'qing') !== null)!;
      for (let g = 0; g < 6; g += 1) {
        p.tokens[g] -= pay[g];
        state.bank[g] += pay[g];
      }
      const row = state.courts!.find((c) => c.id === action.court)!;
      const fame = court(action.court).fame[row.slots.length];
      row.slots.push(seat);
      p.extra = (p.extra ?? 0) + fame;
      p.lines = [...(p.lines ?? []), action.court];
      state.log.push({ seat, kind: 'line', court: action.court, fame, round: state.round });
      break;
    }
    case 'drop': {
      if (!canDrop(state, seat)) return fail(input, '목표에 먼저 닿은 사람만 마지막 바퀴에 찜을 내려놓을 수 있어요.');
      const at = p.reserved.indexOf(action.card);
      if (at < 0) return fail(input, '내가 찜한 카드가 아니에요.');
      p.reserved.splice(at, 1);
      p.hidden = p.hidden.filter((id) => id !== action.card);
      state.decks[card(action.card).tier - 1].push(action.card);
      state.log.push({ seat, kind: 'drop', card: action.card });
      break;
    }
    case 'pass': {
      if (hasMove(state, seat)) return fail(input, '할 수 있는 일이 남아 있어요.');
      state.log.push({ seat, kind: 'pass' });
      break;
    }
    default:
      return fail(input, '지금은 그 행동을 할 수 없어요.');
  }
  finishTurn(state);
  return { ok: true, state };
}

/** 버려야 할 개수 */
export function overflow(state: GameState, seat: number): number {
  if (isDhs(state)) return taxDue(state, seat);
  return Math.max(0, tokenCount(state.players[seat]) - TOKEN_LIMIT);
}

export function allGems(): Gem[] {
  return [0, 1, 2, 3, 4, GOLD];
}
