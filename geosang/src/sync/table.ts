import { botAction } from '../game/bots';
import { act, createGame, DEFAULT_GOAL, isDhs, type Seat } from '../game/engine';
import type { Action, ActionResult, GameState } from '../game/types';
import { VARIANT } from '../variant';

/** 화면이 보는 판. 혼자 대전·방 대전·TV 모두 같은 모양으로 준다. */
export interface Table {
  /** 내 자리 (TV 공개판은 null) */
  readonly me: number | null;
  state(): GameState;
  send(action: Action): ActionResult;
  subscribe(listener: (state: GameState) => void): () => void;
  restart?(): void;
  leave(): void;
  /** 방 코드 (혼자 대전은 없음) */
  readonly code?: string;
}

/** 사람 한 차례 시간 제한(ms): 거상 판만. 넘기면 자동으로 둔다 */
export const TURN_LIMIT_MS = 30000;
/** 버리기·귀인 고르기처럼 차례 안의 뒷정리는 시간이 지나도 이만큼은 준다 */
const AFTER_LIMIT_MS = 10000;

/** AI가 생각하는 시간(ms): 사람처럼 2~5초 사이에서 그때그때 */
export type BotDelay = number | [number, number];
export const BOT_DELAY_MS: BotDelay = [2000, 5000];

function pickDelay(d: BotDelay): number {
  return typeof d === 'number' ? d : d[0] + Math.random() * (d[1] - d[0]);
}

/** 첫 차례는 제비뽑기: 사람이 늘 먼저 두지 않게 */
export function pickFirst(players: number): number {
  return Math.floor(Math.random() * players);
}

export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** 화면이 장면(귀인 등장 등)을 보여 주는 동안 AI 차례를 멈추게 하는 고리 */
let holdTurns: () => boolean = () => false;
export function setTurnHold(fn: () => boolean) {
  holdTurns = fn;
}
/** 장면이 끝난 뒤 숨 돌릴 틈(ms) */
const AFTER_HOLD_MS = 900;

/** 판을 쥐고 규칙대로 바꾸고, AI 차례면 알아서 둔다. 혼자 대전과 방장 기기가 같이 쓴다. */
export class Referee {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private clock: ReturnType<typeof setTimeout> | null = null;
  /** 지금 사람 차례 (라운드:자리) — 바뀔 때만 시계를 새로 맞춘다 */
  private turnKey = '';

  constructor(
    public state: GameState,
    private onChange: (state: GameState) => void,
    private delay: BotDelay = BOT_DELAY_MS,
    /** 사람 차례 시간 제한(ms). 0이면 없음 (튜토리얼·대행수) */
    private turnLimit = 0,
  ) {
    if (isDhs(state)) this.turnLimit = 0;
    this.state = this.stamp(state);
    this.schedule();
  }

  apply(seat: number, action: Action): ActionResult {
    const res = act(this.state, seat, action);
    if (!res.ok) return { ok: false, error: res.error };
    this.set(res.state);
    return { ok: true };
  }

  reset(state: GameState) {
    this.turnKey = '';
    this.state = { ...this.state, deadline: undefined };
    this.set(state);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.clock) clearTimeout(this.clock);
    this.clock = null;
  }

  private set(state: GameState) {
    this.state = this.stamp(state);
    this.onChange(this.state);
    this.schedule();
  }

  /** 사람 차례면 끝나야 할 시각을 판에 적는다 */
  private stamp(state: GameState): GameState {
    const p = state.players[state.turn];
    if (!this.turnLimit || state.phase === 'over' || p.bot) {
      this.turnKey = '';
      if (state.deadline === undefined) return state;
      const { deadline: _drop, ...rest } = state;
      return rest;
    }
    const key = `${state.round}:${state.turn}`;
    const now = Date.now();
    let deadline = state.deadline ?? this.state?.deadline ?? now + this.turnLimit;
    if (key !== this.turnKey) deadline = now + this.turnLimit;
    else if (state.phase !== 'play') deadline = Math.max(deadline, now + AFTER_LIMIT_MS);
    this.turnKey = key;
    return deadline === state.deadline ? state : { ...state, deadline };
  }

  /** 사람 차례 시계: 장면이 나오는 동안은 멈추고, 다 되면 대신 둔다 */
  private watch() {
    let moved = false;
    const tick = () => {
      this.clock = null;
      const s = this.state;
      if (!s.deadline || s.phase === 'over' || s.players[s.turn].bot) return;
      if (holdTurns()) {
        // 장면이 끝날 때까지 시계를 미룬다
        this.state = { ...s, deadline: s.deadline + 500 };
        moved = true;
        this.clock = setTimeout(tick, 500);
        return;
      }
      if (moved) {
        moved = false;
        this.onChange(this.state);
      }
      const left = s.deadline - Date.now();
      if (left > 0) {
        this.clock = setTimeout(tick, Math.min(left, 500));
        return;
      }
      this.timeOut();
    };
    this.clock = setTimeout(tick, 500);
  }

  /** 시간 초과: 기록을 남기고 가장 쉬운 수(보부상 수준)로 대신 둔다 */
  private timeOut() {
    const s = structuredClone(this.state);
    const seat = s.turn;
    s.log.push({ seat, kind: 'timeout' });
    let res = act(s, seat, botAction(s, 1));
    if (!res.ok) res = act(s, seat, botAction(s, 2));
    if (res.ok) this.set(res.state);
  }

  private schedule() {
    this.stop();
    const s = this.state;
    if (s.phase !== 'over' && !s.players[s.turn].bot && s.deadline) this.watch();
    if (s.phase === 'over' || !s.players[s.turn].bot) return;
    // 버리기·귀족 고르기는 짧게, 본 행동은 사람이 따라볼 수 있게 천천히
    const wait = s.phase === 'play' ? pickDelay(this.delay) : 600;
    const fire = () => {
      this.timer = null;
      // 귀인 등장 장면이 나오는 동안은 기다렸다가, 끝나면 잠깐 쉬고 둔다
      if (holdTurns()) {
        const waitOut = () => {
          if (holdTurns()) this.timer = setTimeout(waitOut, 250);
          else this.timer = setTimeout(fire, AFTER_HOLD_MS);
        };
        this.timer = setTimeout(waitOut, 250);
        return;
      }
      this.apply(this.state.turn, botAction(this.state));
    };
    this.timer = setTimeout(fire, wait);
  }
}

/** 폰 한 대로 AI와 하는 판 */
export class SoloTable implements Table {
  readonly me = 0;
  private listeners = new Set<(state: GameState) => void>();
  private ref: Referee;

  constructor(
    private seats: Seat[],
    delay: BotDelay = BOT_DELAY_MS,
    seed = newSeed(),
    private goal = DEFAULT_GOAL,
    /** 튜토리얼은 늘 내가 먼저 */
    private randomFirst = true,
  ) {
    this.ref = new Referee(createGame(seats, seed, goal, this.firstSeat(), VARIANT, this.randomFirst), (s) => this.listeners.forEach((fn) => fn(s)), delay, this.randomFirst ? TURN_LIMIT_MS : 0);
  }

  state() {
    return this.ref.state;
  }

  send(action: Action): ActionResult {
    return this.ref.apply(this.me, action);
  }

  subscribe(listener: (state: GameState) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  restart() {
    this.ref.reset(createGame(this.seats, newSeed(), this.goal, this.firstSeat(), VARIANT, this.randomFirst));
  }

  private firstSeat() {
    return this.randomFirst ? pickFirst(this.seats.length) : 0;
  }

  leave() {
    this.ref.stop();
    this.listeners.clear();
  }
}
