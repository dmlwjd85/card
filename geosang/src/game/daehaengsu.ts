/**
 * 조선 대행수: 거상 위에 얹는 규칙 데이터.
 * 측근 12명 · 장날 카드 24장 · 특수 가게 24장 · 도(특산물).
 * 엔진(engine.ts)이 이 표를 읽어 판을 굴린다.
 */
import { CARDS, card } from './cards';
import { GOLD, type Color, type Five, type GameState, type Player, type Six } from './types';

// ---------------- 도 ----------------
export const PROVINCES: { name: string; town: string; color: Color }[] = [
  { name: '경기', town: '개성', color: 1 },
  { name: '전라', town: '강진', color: 0 },
  { name: '평안', town: '납청', color: 2 },
  { name: '강원', town: '원주', color: 3 },
  { name: '황해', town: '해주', color: 4 },
];

export function provinceOf(color: Color) {
  return PROVINCES.find((p) => p.color === color) ?? PROVINCES[0];
}

// ---------------- 특수 가게 ----------------
export type SpecialKind = 'inn' | 'port' | 'pawn' | 'fair' | 'post' | 'academy';
export const SPECIAL_INFO: Record<SpecialKind, { name: string; text: string }> = {
  inn: { name: '객주', text: '물산 받기 때 1개 더' },
  port: { name: '포구', text: '관아 세금 1개 면제' },
  pawn: { name: '전당포', text: '물산 1개만 팔아도 엽전' },
  fair: { name: '장시', text: '비싼 시세를 무시' },
  post: { name: '역참', text: '계약증 3장까지' },
  academy: { name: '서원', text: '줄대기 가게 수 1곳 덜' },
};
/** 현판은 4종만 쓴다 (역참·서원은 효과가 작고 외울 것만 늘려서 뺌. 타입은 예전 판을 위해 남김) */
const KINDS: SpecialKind[] = ['inn', 'port', 'pawn', 'fair'];

/** 기존 90장 중 1·2단계 24장에 현판을 단다 (색마다 고르게) */
function buildSpecials(): Map<string, SpecialKind> {
  const picked: string[] = [];
  for (let c = 0; c < 5; c += 1) {
    picked.push(`t1-${c}-2`, `t1-${c}-5`, `t2-${c}-0`, `t2-${c}-2`);
  }
  for (let c = 0; c < 4; c += 1) picked.push(`t1-${c}-6`);
  const map = new Map<string, SpecialKind>();
  picked.forEach((id, i) => {
    if (CARDS.some((x) => x.id === id)) map.set(id, KINDS[i % KINDS.length]);
  });
  return map;
}
export const SPECIALS = buildSpecials();

export function specialOf(cardId: string): SpecialKind | null {
  return SPECIALS.get(cardId) ?? null;
}

export function hasSpecial(p: Player, kind: SpecialKind): boolean {
  return p.cards.some((id) => SPECIALS.get(id) === kind);
}

// ---------------- 장날 카드 ----------------
/**
 * 장날 카드: 모두 나쁜 일. 도마다 짝이 되는 카드 하나에 내성(면역)이 있다.
 * 판에 앉은 사람들의 도 수만큼만 카드를 만들고(1대1), 한 판에 한 번씩만, 한 바퀴 동안 적용.
 * 한 바퀴 전에 소문이 돈다: 다음 바퀴에 터질 카드를 미리 보여 줘서 팔아 두거나 세금에 대비할 수 있게 한다.
 */
export type RumorKind = 'har' | 'dro' | 'sink' | 'qing' | 'insp' | 'fest' | 'trade' | 'calm';
export const RUMOR_INFO: Record<RumorKind, { name: string; art: number; text: (c: string) => string }> = {
  har: { name: '풍년 값 폭락', art: 0, text: (c) => `이번 바퀴엔 ${c}을 팔 수 없어요` },
  dro: { name: '가뭄', art: 1, text: (c) => `이번 바퀴엔 ${c}이 드는 가게가 1개씩 비싸요` },
  sink: { name: '조운선 침몰', art: 2, text: (c) => `이번 바퀴엔 ${c}을 받을 수 없어요` },
  qing: { name: '청나라 사신 접대', art: 3, text: () => '이번 바퀴엔 엽전을 물산 대신 쓸 수 없어요' },
  insp: { name: '암행어사 출두', art: 4, text: () => '이번 바퀴 세금 기준이 6개로 내려가요' },
  // 좋은 일 카드 2장 (모두에게, 면역 없음)
  fest: { name: '대풍년', art: 0, text: (c) => `이번 바퀴엔 ${c}이 드는 가게가 1개씩 싸요` },
  trade: { name: '청나라 교역', art: 3, text: (c) => `이번 바퀴엔 ${c} 1개만 팔아도 엽전` },
  calm: { name: '평온한 장날', art: -1, text: () => '오늘은 장이 평온해요' },
};

/** 장날 카드마다 해설 음성 (일레븐랩스 도윤) */
export const RUMOR_VOICE: Record<RumorKind, number> = { fest: 0, dro: 1, sink: 2, trade: 3, insp: 4, calm: 5, har: 6, qing: 7 };

/** 좋은 일 카드인가 */
export const isBoon = (kind: RumorKind) => kind === 'fest' || kind === 'trade';

/** 도(특산물 색) ↔ 면역인 장날 카드 */
export const IMMUNE_TO: Record<number, RumorKind> = {
  1: 'insp', // 경기: 한양 코앞이라 장부가 늘 깨끗
  0: 'dro', // 전라: 벽골제 저수지
  2: 'qing', // 평안: 의주 만상, 청 사신을 다뤄 봄
  3: 'sink', // 강원: 뱃길 대신 산길로 나름
  4: 'har', // 황해: 해주 먹은 풍년에도 값이 안 떨어짐
};
export const IMMUNE_WHY: Record<RumorKind, string> = {
  insp: '한양 코앞이라 장부가 늘 깨끗',
  dro: '벽골제 저수지가 있어 끄떡없음',
  qing: '의주 상인이라 사신 접대에 익숙',
  sink: '뱃길 대신 산길로 물산을 나름',
  har: '먹은 풍년에도 값이 안 떨어짐',
  fest: '',
  trade: '',
  calm: '',
};

/** 이 장날 카드에 면역인 도 (특산물 색) */
export function immuneProv(kind: RumorKind): Color | null {
  const hit = Object.entries(IMMUNE_TO).find(([, k]) => k === kind);
  return hit ? (Number(hit[0]) as Color) : null;
}

/** 판에 앉은 도마다 나쁜 일 카드 1장 + 좋은 일 카드 2장 (색이 붙는 카드는 색을 무작위로) */
export function rumorDeckFor(provs: Color[], rand: () => number): string[] {
  const bad = provs.map((prov) => {
    const kind = IMMUNE_TO[prov];
    const color = kind === 'insp' || kind === 'qing' ? 0 : Math.floor(rand() * 5);
    return `${kind}-${color}`;
  });
  const good = [`fest-${Math.floor(rand() * 5)}`, `trade-${Math.floor(rand() * 5)}`];
  return [...bad, ...good];
}

/** (예전 판과 시험용) 모든 장날 카드 */
export function rumorIds(): string[] {
  const out: string[] = [];
  for (const k of ['har', 'dro', 'sink'] as RumorKind[]) for (let c = 0; c < 5; c += 1) out.push(`${k}-${c}`);
  out.push('qing-0', 'insp-0');
  for (let c = 0; c < 5; c += 1) out.push(`fest-${c}`, `trade-${c}`);
  return out;
}

export function rumor(id: string): { kind: RumorKind; color: Color } {
  const [k, c] = id.split('-');
  return { kind: k as RumorKind, color: Number(c) as Color };
}

/** 지금 바퀴의 장날 효과 (판 전체 기준) */
export function eventIs(state: GameState, kind: RumorKind): Color | null {
  if (!state.event) return null;
  const r = rumor(state.event);
  return r.kind === kind ? r.color : null;
}

/** 이 사람이 지금 장날 카드에 면역인가: 짝이 되는 도이거나, 상선에게 줄을 댔거나 */
export function isImmune(state: GameState, p: Player): boolean {
  if (!state.event) return true;
  const kind = rumor(state.event).kind;
  if (isBoon(kind)) return false; // 좋은 일은 모두 받는다
  if (p.prov !== undefined && IMMUNE_TO[p.prov] === kind) return true;
  const seat = state.players.indexOf(p);
  return !!state.courts?.some((r) => r.id === 'sangseon' && r.slots.includes(seat));
}

/** 이 장날 카드가 터지면 이 사람도 걸리는가 (소문 미리 보기용: 좋은 일은 모두, 나쁜 일은 면역이면 안 걸림) */
export function cardHits(state: GameState, p: Player, id: string): boolean {
  const kind = rumor(id).kind;
  if (isBoon(kind)) return true;
  if (p.prov !== undefined && IMMUNE_TO[p.prov] === kind) return false;
  const seat = state.players.indexOf(p);
  return !state.courts?.some((r) => r.id === 'sangseon' && r.slots.includes(seat));
}

/** 이 사람에게 걸리는 장날 효과 (면역이면 없음) */
export function eventFor(state: GameState, p: Player, kind: RumorKind): Color | null {
  const c = eventIs(state, kind);
  return c !== null && !isImmune(state, p) ? c : null;
}

/** (예전 판) 장날 카드가 터질 확률 (남은 카드가 있을 때, 바퀴마다). 조용한 바퀴가 연달아 QUIET_MAX번이면 꼭 터진다 */
export const EVENT_CHANCE = 0.7;
export const QUIET_MAX = 1;

/** 판마다 같은 결과가 나오는 바퀴별 주사위 */
function roundRoll(state: GameState, round = state.round): number {
  let x = (state.seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** 장날이 서는 첫 바퀴와 마지막 바퀴: 판이 보통 30바퀴 안팎이라, 막판 결판 무렵(25바퀴~)엔 장날을 다 치른 뒤가 되게 */
export const EVENT_FIRST = 3;
export const EVENT_LAST = 24;

/**
 * 장날 카드 수만큼 장이 서는 바퀴를 판 전체에 고르게 정한다 (EVENT_FIRST~EVENT_LAST).
 * 간격은 고르되 판마다 ±1바퀴 흔들어 늘 같은 바퀴는 아니게. 이웃한 장날은 2바퀴 이상 떨어진다.
 */
export function planEvents(state: GameState) {
  const n = state.rumorDeck?.length ?? 0;
  if (!n) {
    state.eventRounds = [];
    return;
  }
  const step = n > 1 ? (EVENT_LAST - EVENT_FIRST) / (n - 1) : 0;
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const base = Math.round(EVENT_FIRST + i * step);
    const jit = i === 0 || i === n - 1 ? 0 : Math.floor(roundRoll(state, 1000 + i) * 3) - 1;
    const prev = out.length ? out[out.length - 1] : EVENT_FIRST - 2;
    out.push(Math.max(prev + 2, base + jit));
  }
  state.eventRounds = out;
}

/** 이 바퀴에 장날 카드가 터지는가 (미리 정해 둔 바퀴라 한 바퀴 앞을 미리 알 수 있다) */
function firesAt(state: GameState, round: number, quiet: number, left: number): boolean {
  if (left <= 0) return false;
  if (state.eventRounds) return state.eventRounds.includes(round);
  // 예전 판(장날 바퀴를 안 정해 둔 판): 바퀴마다 확률로
  return round > 1 && (quiet >= QUIET_MAX || roundRoll(state, round) < EVENT_CHANCE);
}

/** 바퀴가 시작될 때: 지난 장날은 끝나고, 남은 카드 중 하나가 무작위로 터질 수 있다. 다음 바퀴 소문도 정한다 */
export function startRound(state: GameState) {
  if (!state.prices) return;
  state.event = null;
  state.prices = [0, 0, 0, 0, 0];
  state.rumor = null;
  const deck = state.rumorDeck ?? [];
  if (firesAt(state, state.round, state.quiet ?? 0, deck.length)) {
    state.quiet = 0;
    const ev = deck.shift()!;
    state.event = ev;
    const r = rumor(ev);
    if (r.kind === 'dro') state.prices[r.color] = 1;
    if (r.kind === 'fest') state.prices[r.color] = -1;
    const hit = state.players.map((_, i) => i).filter((i) => !isBoon(r.kind) && cardHits(state, state.players[i], ev));
    state.log.push({ seat: -1, kind: 'event', card: ev, round: state.round, hit });
  } else if (state.round > 1) state.quiet = (state.quiet ?? 0) + 1;
  // 소문: 다음 바퀴에 터질 카드 (덱 맨 위). 안 터질 바퀴면 소문도 없다
  const left = state.rumorDeck ?? [];
  state.rumor = firesAt(state, state.round + 1, state.quiet ?? 0, left.length) ? left[0] : null;
}

// ---------------- 측근 ----------------
export type CourtNeed =
  | { kind: 'any'; n: number }
  | { kind: 'color'; color: Color; n: number }
  | { kind: 'tier'; tier: 1 | 2 | 3; n: number }
  | { kind: 'distinct'; n: number }
  | { kind: 'all5' };

export type CourtPay = { goods?: Partial<Record<Color, number>>; coin?: number; anyGoods?: number; distinct5?: boolean };

export interface Court {
  id: string;
  /** 측근 자리 이름 */
  title: string;
  /** 쓰는 초상(귀인 0~11) */
  portrait: number;
  need: CourtNeed;
  pay: CourtPay | null;
  /** 1·2·3번째 자리 명성 */
  fame: [number, number, number];
  /** 상선: 장날 2장을 미리 본다 */
  /** 상선: 줄을 대면 장날 카드에 면역 */
  shield?: boolean;
}

export const COURTS: Court[] = [
  { id: 'seja', title: '세자', portrait: 9, need: { kind: 'distinct', n: 3 }, pay: { distinct5: true }, fame: [3, 2, 1] },
  { id: 'jejo', title: '제조상궁', portrait: 6, need: { kind: 'tier', tier: 2, n: 1 }, pay: { goods: { 0: 1, 1: 1, 3: 1 }, coin: 1 }, fame: [3, 2, 1] },
  { id: 'byeong', title: '병조판서', portrait: 8, need: { kind: 'color', color: 2, n: 1 }, pay: { goods: { 2: 3 } }, fame: [3, 2, 1] },
  { id: 'daebi', title: '대비마마', portrait: 3, need: { kind: 'color', color: 1, n: 1 }, pay: { goods: { 1: 3 } }, fame: [3, 2, 1] },
  { id: 'doseung', title: '도승지', portrait: 0, need: { kind: 'color', color: 3, n: 1 }, pay: { goods: { 3: 2, 4: 2 } }, fame: [3, 2, 1] },
  { id: 'yejo', title: '예조판서', portrait: 4, need: { kind: 'color', color: 0, n: 1 }, pay: { goods: { 0: 2, 2: 2 } }, fame: [3, 2, 1] },
  { id: 'hojo', title: '호조판서', portrait: 2, need: { kind: 'any', n: 3 }, pay: { coin: 2 }, fame: [3, 2, 1] },
  { id: 'sangseon', title: '상선', portrait: 7, need: { kind: 'any', n: 2 }, pay: { coin: 1, anyGoods: 2 }, fame: [2, 1, 1], shield: true },
  { id: 'yeong', title: '영의정', portrait: 5, need: { kind: 'tier', tier: 3, n: 1 }, pay: null, fame: [3, 2, 1] },
  { id: 'jwa', title: '좌의정', portrait: 1, need: { kind: 'any', n: 6 }, pay: null, fame: [3, 2, 1] },
  { id: 'u', title: '우의정', portrait: 10, need: { kind: 'tier', tier: 1, n: 4 }, pay: null, fame: [3, 2, 1] },
  { id: 'jungjeon', title: '중전', portrait: 11, need: { kind: 'all5' }, pay: null, fame: [3, 2, 1] },
];

export function court(id: string): Court {
  const c = COURTS.find((x) => x.id === id);
  if (!c) throw new Error(`unknown court ${id}`);
  return c;
}

/** 줄대기 조건(가게) 설명 */
export function needText(need: CourtNeed, colorName: (c: number) => string): string {
  switch (need.kind) {
    case 'any':
      return `가게 ${need.n}곳`;
    case 'color':
      return `${colorName(need.color)} 가게 ${need.n}곳`;
    case 'tier':
      return `${need.tier}단계 가게 ${need.n}곳`;
    case 'distinct':
      return `서로 다른 색 가게 ${need.n}곳`;
    case 'all5':
      return '다섯 색 가게 1곳씩';
  }
}

export function payText(pay: CourtPay | null, colorName: (c: number) => string): string {
  if (!pay) return '보여 주기만';
  const parts: string[] = [];
  if (pay.distinct5) parts.push('서로 다른 물산 5개');
  for (const [c, n] of Object.entries(pay.goods ?? {})) parts.push(`${colorName(Number(c))} ${n}`);
  if (pay.anyGoods) parts.push(`아무 물산 ${pay.anyGoods}`);
  if (pay.coin) parts.push(`엽전 ${pay.coin}`);
  return parts.join(' · ');
}

/** 가게 조건을 얼마나 채웠나: 가진 수 / 필요한 수 (서원은 '가게 수' 조건을 1곳 덜어 준다) */
export function courtProgress(p: Player, id: string): { have: number; need: number } {
  const need = court(id).need;
  const easy = hasSpecial(p, 'academy') ? 1 : 0;
  const cards = p.cards.map((cid) => card(cid));
  const colors = new Set(cards.map((c) => c.color)).size;
  switch (need.kind) {
    case 'any':
      return { have: cards.length, need: need.n - easy };
    case 'color':
      return { have: cards.filter((c) => c.color === need.color).length, need: need.n };
    case 'tier':
      return { have: cards.filter((c) => c.tier === need.tier).length, need: Math.max(1, need.n - (need.n > 1 ? easy : 0)) };
    case 'distinct':
      return { have: colors, need: need.n - easy };
    case 'all5':
      return { have: colors, need: 5 };
  }
}

/** 가게 조건을 채웠나 */
export function courtMet(p: Player, id: string): boolean {
  const { have, need } = courtProgress(p, id);
  return have >= need;
}

/** 바칠 것 (모자란 물산은 엽전이 대신). 못 바치면 null */
export function courtPayment(p: Player, id: string, noSubst = false): Six | null {
  const pay = court(id).pay;
  const out: Six = [0, 0, 0, 0, 0, 0];
  if (!pay) return out;
  const left = p.tokens.slice() as Six;
  let gold = 0;
  const takeGood = (c: number, n: number) => {
    const use = Math.min(n, left[c]);
    left[c] -= use;
    out[c] += use;
    gold += n - use;
  };
  if (pay.distinct5) for (let c = 0; c < 5; c += 1) takeGood(c, 1);
  for (const [c, n] of Object.entries(pay.goods ?? {})) takeGood(Number(c), n ?? 0);
  if (pay.anyGoods) {
    for (let k = 0; k < pay.anyGoods; k += 1) {
      const c = [0, 1, 2, 3, 4].sort((a, b) => left[b] - left[a])[0];
      if (left[c] > 0) takeGood(c, 1);
      else gold += 1;
    }
  }
  // 청나라 사신 접대: 모자란 물산을 엽전으로 메울 수 없다
  if (noSubst && gold > 0) return null;
  gold += pay.coin ?? 0;
  if (gold > left[GOLD]) return null;
  out[GOLD] = gold;
  return out;
}

/** 이 측근 줄대기가 지금 되나 */
export function canLine(state: GameState, seat: number, id: string): string | null {
  const p = state.players[seat];
  const row = state.courts?.find((c) => c.id === id);
  if (!row) return '그 측근은 지금 없어요.';
  if (row.slots.includes(seat)) return '한 측근에게는 한 번만 줄을 댈 수 있어요.';
  if (row.slots.length >= 3) return '그 측근은 자리가 다 찼어요.';
  if (!canCourt(state, p)) return `보부상은 문전박대예요. 가게 ${RANK_SHOPS[1]}곳을 들여 객주가 되면 줄을 댈 수 있어요.`;
  if (!courtMet(p, id)) return `조건이 모자라요: ${needText(court(id).need, (c) => ['청자', '홍삼', '유기', '한지', '먹'][c])}`;
  if (!courtPayment(p, id, eventFor(state, p, 'qing') !== null)) return eventFor(state, p, 'qing') !== null ? '청나라 사신 접대로 이번 바퀴엔 엽전을 물산 대신 못 써요.' : '바칠 물산·엽전이 모자라요.';
  return null;
}

/** 다음 자리에서 받는 명성 */
export function nextFame(state: GameState, id: string): number {
  const row = state.courts?.find((c) => c.id === id);
  if (!row || row.slots.length >= 3) return 0;
  return court(id).fame[row.slots.length];
}

// ---------------- 값 계산 ----------------
/** 대행수 판의 가게 비용(색별, 할인·시세·계약까지) */
export function dhsNeed(state: GameState, p: Player, cardId: string, partner: Color | null): Five {
  const c = card(cardId);
  const fair = hasSpecial(p, 'fair');
  const bonus: Five = [0, 0, 0, 0, 0];
  for (const id of p.cards) bonus[card(id).color] += 1;
  if (p.prov !== undefined) bonus[p.prov] += 1;
  if (partner !== null) bonus[partner] += 1;
  const need: Five = [0, 0, 0, 0, 0];
  for (let k = 0; k < 5; k += 1) {
    if (c.cost[k] <= 0) continue;
    let price = (eventFor(state, p, 'dro') === k ? 1 : 0) - (eventIs(state, 'fest') === k ? 1 : 0);
    if (fair && price > 0) price = 0;
    need[k] = Math.max(0, c.cost[k] + price - bonus[k]);
  }
  if (p.reserved.includes(cardId)) {
    // 계약 1개 깎기: 가진 물산으로 못 채우는 색부터
    let at = -1;
    for (let k = 0; k < 5; k += 1) {
      if (need[k] <= 0) continue;
      if (at < 0 || need[k] - p.tokens[k] > need[at] - p.tokens[at]) at = k;
    }
    if (at >= 0) need[at] -= 1;
  }
  return need;
}

/** 동업으로 빌릴 색: 옆자리(다음 차례)에 그 색 가게가 있고, 그 색이 필요한 곳 */
export function partnerColor(state: GameState, seat: number, cardId: string): Color | null {
  const p = state.players[seat];
  if (p.partnerUsed) return null;
  const n = state.players.length;
  const friend = state.players[(seat + 1) % n];
  const fb: Five = [0, 0, 0, 0, 0];
  for (const id of friend.cards) fb[card(id).color] += 1;
  const need = dhsNeed(state, p, cardId, null);
  let best: Color | null = null;
  for (let k = 0; k < 5; k += 1) {
    if (need[k] <= 0 || fb[k] <= 0) continue;
    if (best === null || need[k] - p.tokens[k] > need[best] - p.tokens[best]) best = k as Color;
  }
  return best;
}

/** 관아 세금 기준 */
export function taxLimit(state: GameState, p?: Player): number {
  if (eventIs(state, 'insp') === null) return 8;
  return p && isImmune(state, p) ? 8 : 6;
}

export function goodsCount(p: Player): number {
  return p.tokens[0] + p.tokens[1] + p.tokens[2] + p.tokens[3] + p.tokens[4];
}

/** 낼 세금(내려놓을 물산 수) */
export function taxDue(state: GameState, seat: number): number {
  const p = state.players[seat];
  const over = goodsCount(p) - taxLimit(state, p);
  if (over <= 0) return 0;
  return over + (hasSpecial(p, 'port') ? 0 : 1);
}

// ---------------- 신분 (바닥에서 대행수까지) ----------------
/** 0 보부상 · 1 객주 · 2 거상 · 3 대행수 후보 */
export type Rank = 0 | 1 | 2 | 3;
export const RANK_NAMES = ['보부상', '객주', '거상', '대행수 후보'] as const;
/** 객주·거상이 되는 가게 수 */
export const RANK_SHOPS = [0, 3, 6] as const;
/** 거상이 되려면 가게와 함께 줄을 댄 측근도 있어야 */
export const RANK_LINES = 1;

/** 지금 신분: 가게 3곳이면 객주, 가게 6곳 + 측근 1명이면 거상, 거기에 육의전 가게 + 측근 2명이면 대행수 후보 */
export function rankOf(_state: GameState, p: Player): Rank {
  const shops = p.cards.length;
  const lines = p.lines?.length ?? 0;
  const geosang = shops >= RANK_SHOPS[2] && lines >= RANK_LINES;
  if (geosang && lines >= BALANCE_LINES && topShops(p) >= 1) return 3;
  if (geosang) return 2;
  if (shops >= RANK_SHOPS[1]) return 1;
  return 0;
}

/** 신분이 올라야 열리는 것: 측근 줄대기는 객주부터, 육의전 가게는 거상부터 */
export function canCourt(state: GameState, p: Player): boolean {
  return rankOf(state, p) >= 1;
}
export function shopLocked(state: GameState, p: Player, cardId: string): boolean {
  return card(cardId).tier === 3 && rankOf(state, p) < 2;
}
/** 다음 신분까지 남은 것 (화면 안내) */
export function rankNext(state: GameState, p: Player): string {
  const r = rankOf(state, p);
  const shops = p.cards.length;
  if (r === 0) return `가게 ${RANK_SHOPS[1] - shops}곳 더 들이면 객주 (측근 줄대기가 열려요)`;
  if (r === 1) {
    const need: string[] = [];
    if (shops < RANK_SHOPS[2]) need.push(`가게 ${RANK_SHOPS[2] - shops}곳`);
    if ((p.lines?.length ?? 0) < RANK_LINES) need.push(`측근 ${RANK_LINES}명`);
    return `${need.join(' · ')} 더 갖추면 거상 (육의전 가게가 열려요)`;
  }
  if (r === 2) {
    const need: string[] = [];
    if (topShops(p) < 1) need.push('육의전 가게 1곳');
    const ln = BALANCE_LINES - (p.lines?.length ?? 0);
    if (ln > 0) need.push(`측근 ${ln}명`);
    return `${need.join(' · ')} 더 갖추면 대행수 후보`;
  }
  return '명성을 채워 육의전 추천을 받으면 대행수!';
}

/** 한 길만 파서는 못 이긴다: 육의전 가게 1곳 + 측근 줄 2명을 둘 다 갖춰야 추천을 받는다 */
export const BALANCE_LINES = 2;

/** 육의전(3단계) 가게 수 */
export function topShops(p: Player): number {
  return p.cards.filter((id) => card(id).tier === 3).length;
}

/** 대행수 자격(육의전 가게 + 측근 2명)을 갖췄나 */
export function balanced(_state: GameState, p: Player): boolean {
  return (p.lines?.length ?? 0) >= BALANCE_LINES && topShops(p) >= 1;
}

/** 끝까지 가기 판의 안전장치: 이 바퀴가 되면 마지막 바퀴 */
export const ENDLESS_CAP = 50;

/** 측근 한 명당 찰 수 있는 자리 (2명 판이면 2자리) */
const seatsPer = (state: GameState) => Math.min(3, state.players.length);

/** 한 단계 가게가 시장·더미 모두 바닥남 */
function shopsGone(state: GameState): boolean {
  return state.market.some((row, t) => row.every((id) => !id) && state.decks[t].length === 0);
}

function courtsDone(state: GameState): boolean {
  return !!state.courts?.length && state.courts.every((r) => r.slots.length >= seatsPer(state));
}

/** 끝까지 가기 판: 측근 자리가 모두 찼거나 한 단계 가게가 바닥나면 장이 파함 (바퀴 한도는 engine) */
export function fairClosed(state: GameState): boolean {
  return courtsDone(state) || shopsGone(state);
}

/** 끝까지 가기 판에서 장이 파하는 까닭 (안내 글) */
export function closedWhy(state: GameState): string {
  if (shopsGone(state)) return '가게 한 단계가 바닥났어요';
  if (courtsDone(state)) return '측근 자리가 모두 찼어요';
  return `${state.round}바퀴째, 해가 저물어 장이 파해요`;
}

/** 끝까지 가기 판: 아직 남은 측근 자리 수 */
export function courtSeatsLeft(state: GameState): number {
  return (state.courts ?? []).reduce((n, r) => n + Math.max(0, seatsPer(state) - r.slots.length), 0);
}

/** 육의전 추천: 자격(육의전 가게·측근 2명)을 갖추고 명성이 목표에 닿아야 한다 (끝까지 가기 판엔 추천이 없음). 예전엔 목표−3·−5로 깎아 줬지만 판이 너무 빨리 끝나서 뺐다 */
export function recommended(state: GameState, p: Player, fame: number): boolean {
  const n = state.goal;
  if (!n) return false;
  if (!balanced(state, p)) return false;
  if (fame >= n) return true;
  return false;
}

// ---------------- 여정 이야기 (글) ----------------
/** 판을 여는 첫 장면: 도마다 봇짐에 든 것 */
export const START_LORE: Record<number, string> = {
  1: '개성 삼밭에서 캔 홍삼 몇 뿌리. 봇짐에 든 건 그게 전부다.',
  0: '강진 가마에서 받아 온 청자 몇 점. 깨질세라 품에 안고 올라왔다.',
  2: '납청 유기 몇 벌을 지고 천 리 길을 걸었다. 걸음마다 놋그릇이 운다.',
  3: '원주 한지 한 짐. 비에 젖을세라 기름종이로 싸매고 고개를 넘었다.',
  4: '해주 먹 몇 자루. 글 읽는 이 많은 한양이라면 값을 쳐 주겠지.',
};
export const START_VOW = '가진 건 봇짐 하나. 언젠가 육의전 대행수가 되리라.';

/** 신분이 오를 때 (1 객주 · 2 거상 · 3 대행수 후보) */
export const RANK_LORE: Record<number, { seal: string; title: string; line: string; opens: string }> = {
  1: { seal: '客', title: '장터에 내 가게를 낸 상인', line: '좌판을 걷고 가게 문을 열었다. 이제 궐 안 사람들도 내 이름을 듣기 시작한다.', opens: '측근 줄대기가 열렸어요' },
  2: { seal: '巨', title: '팔도에 이름난 큰 상인', line: '기와 올린 점포가 여섯, 궐에도 줄이 닿았다. 육의전 어른들이 나를 눈여겨보기 시작했다.', opens: '육의전 가게를 들일 수 있어요' },
  3: { seal: '行', title: '육의전이 주목하는 이름', line: '육의전에 현판을 걸고, 궐에 줄도 닿았다. 이제 남은 건 이름값뿐이다.', opens: '명성을 채우면 육의전 추천!' },
};

/** 측근 집 문 앞: 신분에 따라 대접이 달라진다 */
export const DOOR_LINES = [
  '문지기가 앞을 막았다. "봇짐장수가 감히 어디를! 가게라도 내고 오게."',
  '청지기가 한참을 세워 두고서야 안으로 들였다.',
  '거상이 왔다는 기별에 사랑채 문이 먼저 열렸다.',
  '측근이 버선발로 나와 손을 잡았다. "대행수 감이 오셨구려!"',
] as const;

/** 소문을 들었을 때 미리 할 일 */
export const RUMOR_PREP: Record<RumorKind, (c: string) => string> = {
  har: (c) => `대비: 남는 ${c}은 이번 바퀴에 팔아 두세요`,
  dro: (c) => `대비: ${c}이 드는 가게는 이번 바퀴에 들이세요`,
  sink: (c) => `대비: 필요한 ${c}은 이번 바퀴에 받아 두세요`,
  qing: () => '대비: 엽전으로 메울 가게·줄대기는 이번 바퀴에 하세요',
  insp: () => '대비: 물산을 6개 아래로 줄여 두세요 (가게 들이기·팔기)',
  fest: (c) => `기회: ${c}이 드는 가게는 다음 바퀴에 들이면 싸요`,
  trade: (c) => `기회: ${c} 1개는 남겨 뒀다 다음 바퀴에 파세요`,
  calm: () => '',
};
/** 장날에 걸렸을 때: 왜 걸렸고 다음엔 어떻게 막나 */
export const RUMOR_LESSON: Record<RumorKind, string> = {
  har: '다음엔 소문이 돌 때 미리 팔아 두면 피해요',
  dro: '다음엔 소문이 돌 때 그 가게를 먼저 들이면 피해요',
  sink: '다음엔 소문이 돌 때 미리 받아 두면 피해요',
  qing: '다음엔 소문이 돌 때 엽전 쓸 일을 먼저 하면 피해요',
  insp: '다음엔 소문이 돌 때 물산을 6개 아래로 줄이면 피해요',
  fest: '',
  trade: '',
  calm: '',
};
