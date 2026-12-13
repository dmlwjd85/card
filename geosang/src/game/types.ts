/** 색 5종 + 황금(와일드). 세계관 이름은 theme.ts가 붙인다. */
export const COLORS = [0, 1, 2, 3, 4] as const;
export type Color = (typeof COLORS)[number];
export const GOLD = 5;
export type Gem = Color | typeof GOLD;

/** 색 5칸 묶음 (비용·보너스·요구치) */
export type Five = [number, number, number, number, number];
/** 색 5칸 + 황금 */
export type Six = [number, number, number, number, number, number];

export type Tier = 1 | 2 | 3;

export interface Card {
  id: string;
  tier: Tier;
  color: Color;
  points: number;
  cost: Five;
}

export interface Noble {
  id: string;
  points: number;
  need: Five;
}

/** AI 수준: 1 보부상(쉬움) · 2 객주(보통) · 3 거상(어려움) */
export type BotLevel = 1 | 2 | 3 | 4;

export interface Player {
  id: string;
  name: string;
  bot: boolean;
  level?: BotLevel;
  tokens: Six;
  cards: string[];
  reserved: string[];
  /** 더미에서 몰래 찜한 카드(남에게는 뒷면만) */
  hidden: string[];
  nobles: string[];
  // ---- 조선 대행수 ----
  /** 도(특산물 색): 그 색 할인 1 */
  prov?: Color;
  /** 측근·동업으로 얻은 명성 */
  extra?: number;
  /** 줄을 댄 측근 */
  lines?: string[];
  /** 지금까지 오른 신분 (0 보부상 ~ 3 대행수 후보) */
  rank?: number;
  /** (예전 판) 동업패를 썼나 */
  partnerUsed?: boolean;
}

/** geosang: 조선의 거상 · daehaengsu: 조선 대행수 */
export type Variant = 'geosang' | 'daehaengsu';

/** prov: 조선 대행수 시작 때 선 차례부터 출신 도 고르기 */
export type Phase = 'prov' | 'play' | 'discard' | 'noble' | 'over';

/** 세계관과 무관하게 남기고, 글은 화면이 테마 이름으로 만든다 */
export type LogEntry =
  | { seat: number; kind: 'take'; gems: Color[] }
  | { seat: number; kind: 'reserve'; card: string | null; tier: Tier; gold: boolean }
  | { seat: number; kind: 'buy'; card: string; partner?: number; round?: number }
  | { seat: number; kind: 'sell'; gems: Color[] }
  | { seat: number; kind: 'line'; court: string; fame: number; round?: number }
  | { seat: number; kind: 'event'; card: string; round?: number; hit?: number[] }
  | { seat: number; kind: 'tax'; gems: Gem[]; round?: number }
  /** 신분이 오름 (1 객주 · 2 거상 · 3 대행수 후보) */
  | { seat: number; kind: 'rank'; rank: number; round: number }
  /** 판을 여는 첫 장면: 봇짐 하나 메고 상경 */
  | { seat: number; kind: 'start' }
  | { seat: number; kind: 'discard'; gems: Gem[] }
  | { seat: number; kind: 'noble'; noble: string }
  | { seat: number; kind: 'pass' }
  | { seat: number; kind: 'last'; round?: number }
  | { seat: number; kind: 'prov'; color: Color }
  /** 조선 대행수: 바퀴가 너무 길어지면 장이 파한다 (마지막 바퀴) */
  | { seat: number; kind: 'closing'; round: number }
  /** 마지막 바퀴가 끝났지만 먼저 닿은 사람이 찜을 들고 있어 한 바퀴 더 */
  | { seat: number; kind: 'hold'; left: number }
  /** 먼저 닿은 사람이 찜한 카드를 더미 밑으로 내려놓음 */
  | { seat: number; kind: 'drop'; card: string }
  /** 시간이 다 돼 자동으로 둠 */
  | { seat: number; kind: 'timeout' };

export interface GameState {
  version: 1;
  seed: number;
  /** 사람 차례가 끝나야 하는 시각 (판을 쥔 기기가 정함, ms). 시간 제한이 없으면 없음 */
  deadline?: number;
  players: Player[];
  bank: Six;
  decks: [string[], string[], string[]];
  /** market[tier-1][slot] — 빈칸은 null */
  market: [(string | null)[], (string | null)[], (string | null)[]];
  nobles: string[];
  turn: number;
  /** 첫 차례 자리 (없으면 0). 한 바퀴는 이 자리에서 시작해 이 자리 앞에서 끝난다 */
  first?: number;
  round: number;
  phase: Phase;
  /** 누군가 목표 점수에 닿으면 그 바퀴 끝에 끝난다 */
  lastRound: boolean;
  /** 목표에 먼저 닿은 자리. 이 사람이 찜한 카드를 다 처리(들이기·내려놓기)해야 판이 끝난다 */
  closer?: number;
  /** noble 단계에서 고를 수 있는 귀족 */
  nobleChoices: string[];
  winners: number[];
  log: LogEntry[];
  goal: number;
  // ---- 조선 대행수 ----
  variant?: Variant;
  /** 시세: 물산별 -1 쌈 · 0 보통 · +1 비쌈 */
  prices?: Five;
  /** 다음 바퀴에 실행될 소문 */
  rumor?: string | null;
  /** 이번 바퀴 장날 */
  event?: string | null;
  rumorDeck?: string[];
  /** 장날 카드 없이 지나간 바퀴 수 (연달아 조용하지 않게, 예전 판용) */
  quiet?: number;
  /** 장날이 서는 바퀴들 (판 전체에 고르게 미리 정함) */
  eventRounds?: number[];
  /** 펼친 측근과 자리(먼저 온 순서대로 자리 번호) */
  courts?: { id: string; slots: number[] }[];
}

export type Action = Move | { type: 'with-discard'; move: Move; gems: Gem[] };

export type Move =
  | { type: 'take'; gems: Color[] }
  | { type: 'reserve'; card?: string; tier?: Tier }
  | { type: 'buy'; card: string; partner?: boolean }
  | { type: 'sell'; gems: Color[] }
  | { type: 'line'; court: string }
  | { type: 'discard'; gems: Gem[] }
  | { type: 'noble'; noble: string }
  | { type: 'pass' }
  /** 조선 대행수: 출신 도 고르기 (특산물 색) */
  | { type: 'prov'; color: Color }
  /** 먼저 닿은 사람만: 찜한 카드를 내려놓기(더미 맨 밑으로) */
  | { type: 'drop'; card: string };

export interface ActionResult {
  ok: boolean;
  error?: string;
}
