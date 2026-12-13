import { act, cleanGoal, createGame, MAX_PLAYERS, MIN_PLAYERS, type Seat } from '../game/engine';
import { card } from '../game/cards';
import type { Action, ActionResult, BotLevel, GameState, Variant } from '../game/types';
import type { Net } from './net';
import { newSeed, pickFirst, Referee, TURN_LIMIT_MS, type Table } from './table';
import { VARIANT } from '../variant';

/**
 * 방 데이터 (기존 데이터베이스 규칙의 rooms/$code 아래를 그대로 쓴다. 룰렛 4자리와 겹치지 않게 5자리 코드)
 *  hostUid               방장 기기
 *  config                { game:'gems' }
 *  public                { game, status, mode, seats, view(JSON), at }  모두가 읽는다
 *  secret                판 전체(JSON) — 방장만, 새로고침 복구용
 *  private/{uid}         { reserved(JSON) } — 그 사람 것만, 더미에서 몰래 찜한 카드
 *  joinRequests/{uid}    { name, at, again? } — 참가 신청, 지우면 나감. again=판 번호(round)면 '한 판 더' 준비
 *  actions/{uid}         { n, a(JSON), at } — 내 차례 행동
 *  notices/{uid}         { n, error } — 안 된 행동 알림
 */
export type RoomMode = 'phones' | 'tv';
export type RoomStatus = 'lobby' | 'play' | 'closed';

export interface RoomSeat {
  uid: string;
  name: string;
  bot: boolean;
  level?: BotLevel;
}

export interface RoomPublic {
  game: 'gems';
  variant?: Variant;
  status: RoomStatus;
  mode: RoomMode;
  seats: RoomSeat[];
  view: string | null;
  at: number;
  /** 목표 명성 (15·16·21) */
  goal?: number;
  /** 몇 번째 판인지 (한 판 더 준비 표시에 쓴다) */
  round?: number;
  /** 판이 끝난 뒤 '한 판 더'를 누른 사람 uid */
  ready?: string[];
}

/** 판이 끝난 뒤 다음 판 준비 상황 */
export interface Rematch {
  /** 한 판 더를 누른 사람 이름 */
  ready: string[];
  /** 아직 안 누른 사람 이름 */
  waiting: string[];
  /** 나는 눌렀나 */
  mine: boolean;
}

export interface Room extends Table {
  readonly code: string;
  readonly isHost: boolean;
  readonly mode: RoomMode;
  readonly myUid: string;
  status(): RoomStatus;
  seats(): RoomSeat[];
  /** 목표 명성 */
  goal(): number;
  setGoal?(goal: number): void;
  /** 방 정보·판이 바뀌면 부른다 */
  watch(listener: () => void): () => void;
  addBot?(level?: BotLevel): void;
  removeSeat?(uid: string): void;
  start?(): ActionResult;
  /** 판이 끝난 뒤 '한 판 더' (모두 누르면 같은 방·같은 자리로 바로 시작) */
  again?(): void;
  rematch?(): Rematch | null;
}

/** 사람 자리 중 누가 준비했고 누가 아직인지 */
function rematchOf(pub: RoomPublic | null, myUid: string): Rematch | null {
  if (!pub || pub.status !== 'play') return null;
  const ready = new Set(pub.ready ?? []);
  const humans = pub.seats.filter((s) => !s.bot);
  return {
    ready: humans.filter((s) => ready.has(s.uid)).map((s) => s.name),
    waiting: humans.filter((s) => !ready.has(s.uid)).map((s) => s.name),
    mine: ready.has(myUid),
  };
}

const BOT_NAMES = ['토리', '모모', '루루', '바바'];
const hostKey = VARIANT === 'daehaengsu' ? 'dhs-host' : 'gems-host';
export const guestKey = VARIANT === 'daehaengsu' ? 'dhs-guest' : 'gems-guest';
export const NAME_MAX = 3;

const roomPath = (code: string) => `rooms/${code}`;

export function randomCode(): string {
  return String(Math.floor(10000 + Math.random() * 90000));
}

export function isGemsCode(code: string): boolean {
  return /^\d{5}$/.test(code);
}

/** 남에게 보여 줄 판: 더미 순서는 장수만, 몰래 찜한 카드는 뒷면(h1~h3)만 */
export function publicView(state: GameState): GameState {
  const copy = structuredClone(state);
  copy.decks = copy.decks.map((d) => d.map(() => '?')) as GameState['decks'];
  for (const p of copy.players) {
    p.reserved = p.reserved.map((id) => (p.hidden.includes(id) ? `h${card(id).tier}` : id));
    p.hidden = p.hidden.map((id) => `h${card(id).tier}`);
  }
  return copy;
}

function parse<T>(raw: unknown): T | null {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

// 예전 방은 종류 표시가 없어서 진행 중인 판의 상태로 구분한다.
// 예전 대기실은 방장이 복귀할 때 저장된 게임별 방 번호로 구분한다.
function acceptsRoom(pub: RoomPublic | null, view: GameState | null): pub is RoomPublic {
  if (!pub || pub.game !== 'gems' || pub.status === 'closed') return false;
  if (pub.variant && pub.variant !== VARIANT) return false;
  if (pub.status === 'lobby') return pub.variant === VARIANT;
  return pub.status === 'play' && !!view && (view.variant ?? 'geosang') === VARIANT;
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, NAME_MAX) || '손님';
}

export function saveHost(code: string | null) {
  try {
    if (code) localStorage.setItem(hostKey, code);
    else localStorage.removeItem(hostKey);
  } catch {
    /* 사생활 보호 모드 */
  }
}

export function savedHostCode(): string | null {
  try {
    return localStorage.getItem(hostKey);
  } catch {
    return null;
  }
}

// ======================= 방장 =======================
export class HostRoom implements Room {
  readonly isHost = true;
  private pub: RoomPublic;
  private ref: Referee | null = null;
  private stateListeners = new Set<(s: GameState) => void>();
  private watchers = new Set<() => void>();
  private stops: (() => void)[] = [];
  private seen = new Map<string, number>();
  private requests: Record<string, { name: string; at: number; again?: number }> = {};
  private closed = false;
  private hostReady = false;

  private constructor(
    private net: Net,
    readonly code: string,
    readonly mode: RoomMode,
    pub: RoomPublic,
    state: GameState | null,
  ) {
    this.pub = pub;
    if (state) this.ref = new Referee(state, (s) => this.onGame(s), undefined, TURN_LIMIT_MS);
    this.stops.push(net.on(`${roomPath(code)}/joinRequests`, (v) => this.onRequests(v)));
    this.stops.push(net.on(`${roomPath(code)}/actions`, (v) => this.onActions(v)));
  }

  static async create(net: Net, mode: RoomMode, hostName: string, goal?: number): Promise<HostRoom> {
    let code = '';
    for (let i = 0; i < 8 && !code; i += 1) {
      const tryCode = randomCode();
      const owner = await net.get(`${roomPath(tryCode)}/hostUid`).catch(() => 'x');
      if (owner && owner !== net.uid) continue;
      try {
        await net.set(`${roomPath(tryCode)}/hostUid`, net.uid);
        code = tryCode;
      } catch {
        /* 남의 방이면 규칙이 막는다 → 다른 번호 */
      }
    }
    if (!code) throw new Error('방 번호를 못 정했어요. 다시 해 주세요.');
    await net.set(`${roomPath(code)}/config`, { game: 'gems', at: Date.now() });
    const seats: RoomSeat[] = mode === 'phones' ? [{ uid: net.uid, name: cleanName(hostName), bot: false }] : [];
    const pub: RoomPublic = { game: 'gems', variant: VARIANT, status: 'lobby', mode, seats, view: null, at: Date.now(), goal: cleanGoal(goal, VARIANT) };
    const room = new HostRoom(net, code, mode, pub, null);
    await room.publish();
    saveHost(code);
    return room;
  }

  /** 방장 기기가 새로고침·재접속했을 때 판을 되살린다 */
  static async resume(net: Net, code: string): Promise<HostRoom | null> {
    const owner = await net.get(`${roomPath(code)}/hostUid`).catch(() => null);
    if (owner !== net.uid) return null;
    const pub = (await net.get(`${roomPath(code)}/public`).catch(() => null)) as RoomPublic | null;
    const legacyLobby = pub?.game === 'gems' && pub.status === 'lobby' && !pub.variant && savedHostCode() === code;
    if (legacyLobby) pub.variant = VARIANT;
    if (!acceptsRoom(pub, parse<GameState>(pub?.view))) return null;
    const state = parse<GameState>(await net.get(`${roomPath(code)}/secret`).catch(() => null));
    if (pub.status === 'play' && (!state || (state.variant ?? 'geosang') !== VARIANT)) return null;
    const fixed: RoomPublic = { ...pub, variant: VARIANT, seats: Array.isArray(pub.seats) ? pub.seats : [] };
    const room = new HostRoom(net, code, pub.mode, fixed, pub.status === 'play' ? state : null);
    if (legacyLobby) await room.publish();
    // 이미 처리한 행동은 다시 하지 않는다
    const acts = (await net.get(`${roomPath(code)}/actions`).catch(() => null)) as Record<string, { n: number }> | null;
    for (const [uid, a] of Object.entries(acts ?? {})) room.seen.set(uid, Number(a?.n) || 0);
    return room;
  }

  get myUid() {
    return this.net.uid;
  }

  get me(): number | null {
    if (this.mode === 'tv') return null;
    const i = this.pub.seats.findIndex((s) => s.uid === this.net.uid);
    return i >= 0 ? i : null;
  }

  status() {
    return this.pub.status;
  }

  seats() {
    return this.pub.seats;
  }

  goal() {
    return cleanGoal(this.pub.goal, VARIANT);
  }

  setGoal(goal: number) {
    if (this.pub.status !== 'lobby') return;
    this.pub.goal = cleanGoal(goal, VARIANT);
    void this.publish();
  }

  state(): GameState {
    if (!this.ref) throw new Error('not started');
    return this.ref.state;
  }

  watch(listener: () => void) {
    this.watchers.add(listener);
    return () => this.watchers.delete(listener);
  }

  subscribe(listener: (s: GameState) => void) {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  send(action: Action): ActionResult {
    const me = this.me;
    if (!this.ref || me === null) return { ok: false, error: '참가자가 아니에요.' };
    return this.ref.apply(me, action);
  }

  addBot(level: BotLevel = 2) {
    if (this.pub.status !== 'lobby' || this.pub.seats.length >= MAX_PLAYERS) return;
    const used = new Set(this.pub.seats.map((s) => s.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? 'AI';
    this.pub.seats = [...this.pub.seats, { uid: `bot-${Date.now().toString(36)}`, name, bot: true, level }];
    void this.publish();
  }

  removeSeat(uid: string) {
    if (this.pub.status !== 'lobby' || uid === this.net.uid) return;
    this.pub.seats = this.pub.seats.filter((s) => s.uid !== uid);
    if (!uid.startsWith('bot-')) void this.net.remove(`${roomPath(this.code)}/joinRequests/${uid}`);
    void this.publish();
  }

  start(): ActionResult {
    if (this.pub.seats.length < MIN_PLAYERS) return { ok: false, error: `${MIN_PLAYERS}명 이상 모여야 시작해요. AI를 넣어 보세요.` };
    const seats: Seat[] = this.pub.seats.map((s) => ({ id: s.uid, name: s.name, bot: s.bot, level: s.level }));
    const state = createGame(seats, newSeed(), this.goal(), pickFirst(seats.length), VARIANT, true);
    this.pub.status = 'play';
    this.pub.round = (this.pub.round ?? 0) + 1;
    this.pub.ready = [];
    this.hostReady = false;
    if (this.ref) this.ref.reset(state);
    else this.ref = new Referee(state, (s) => this.onGame(s), undefined, TURN_LIMIT_MS);
    this.onGame(state);
    return { ok: true };
  }

  /** 기다리지 않고 바로 다음 판 (나간 사람 자리는 비운다) */
  restart() {
    const seats = this.pub.seats.filter((s) => s.bot || s.uid === this.net.uid || this.requests[s.uid]);
    if (seats.length < MIN_PLAYERS) {
      this.pub.seats = seats;
      this.backToLobby();
      return;
    }
    this.pub.seats = seats;
    this.start();
  }

  /** 방장도 '한 판 더'. TV 판은 방장이 자리에 없으니 바로 시작 */
  again() {
    if (!this.over()) return;
    if (this.mode === 'tv') return this.restart();
    this.hostReady = true;
    this.checkRematch();
  }

  rematch(): Rematch | null {
    return this.over() ? rematchOf(this.pub, this.net.uid) : null;
  }

  private over(): boolean {
    return this.pub.status === 'play' && this.ref?.state.phase === 'over';
  }

  /** 판이 끝났으면 누가 준비했는지 모으고, 남은 사람이 모두 누르면 같은 자리로 다음 판 */
  private checkRematch() {
    if (!this.over()) return;
    const round = this.pub.round ?? 0;
    const humans = this.pub.seats.filter((s) => !s.bot);
    const isReady = (uid: string) => (uid === this.net.uid ? this.hostReady : this.requests[uid]?.again === round);
    const present = humans.filter((s) => s.uid === this.net.uid || this.requests[s.uid]);
    const ready = humans.filter((s) => isReady(s.uid)).map((s) => s.uid);
    if (present.length && present.every((s) => isReady(s.uid))) {
      this.restart();
      return;
    }
    if (JSON.stringify(ready) !== JSON.stringify(this.pub.ready ?? [])) {
      this.pub.ready = ready;
      void this.publish();
    }
  }

  /** 다시 대기실로 (한 판 끝나고 사람 바꾸기) */
  backToLobby() {
    this.ref?.stop();
    this.ref = null;
    this.pub.status = 'lobby';
    this.pub.view = null;
    this.pub.ready = [];
    this.hostReady = false;
    void this.publish();
  }

  leave() {
    if (this.closed) return;
    this.closed = true;
    this.ref?.stop();
    this.stops.forEach((s) => s());
    saveHost(null);
    const base = roomPath(this.code);
    void (async () => {
      await this.net.set(`${base}/public`, { ...this.pub, status: 'closed', view: null, at: Date.now() }).catch(() => {});
      for (const key of ['secret', 'private', 'joinRequests', 'actions', 'notices', 'config']) {
        await this.net.remove(`${base}/${key}`).catch(() => {});
      }
      // 참가자가 '닫힘'을 볼 시간을 준 뒤 번호를 비운다
      setTimeout(() => {
        void this.net.remove(`${base}/public`).catch(() => {});
        void this.net.remove(`${base}/hostUid`).catch(() => {});
      }, 5000);
    })();
    this.watchers.clear();
    this.stateListeners.clear();
  }

  private onGame(state: GameState) {
    this.pub.view = JSON.stringify(publicView(state));
    void this.publish();
    void this.net.set(`${roomPath(this.code)}/secret`, JSON.stringify(state)).catch(() => {});
    for (const p of state.players) {
      if (p.bot) continue;
      void this.net.set(`${roomPath(this.code)}/private/${p.id}`, { reserved: JSON.stringify(p.reserved) }).catch(() => {});
    }
    this.stateListeners.forEach((fn) => fn(state));
    this.watchers.forEach((fn) => fn());
    if (state.phase === 'over') this.checkRematch();
  }

  private async publish() {
    this.pub.at = Date.now();
    this.watchers.forEach((fn) => fn());
    await this.net.set(`${roomPath(this.code)}/public`, this.pub).catch(() => {});
  }

  private onRequests(raw: unknown) {
    this.requests = (raw && typeof raw === 'object' ? raw : {}) as Record<string, { name: string; at: number; again?: number }>;
    if (this.pub.status !== 'lobby') return this.checkRematch();
    let seats = this.pub.seats.filter((s) => s.bot || s.uid === this.net.uid || this.requests[s.uid]);
    const waiting = Object.entries(this.requests)
      .filter(([uid]) => !seats.some((s) => s.uid === uid))
      .sort((a, b) => (a[1]?.at ?? 0) - (b[1]?.at ?? 0));
    for (const [uid, req] of waiting) {
      if (seats.length >= MAX_PLAYERS) {
        // 자리가 꽉 차면 AI 자리부터 사람에게 내준다
        const bot = seats.findIndex((s) => s.bot);
        if (bot < 0) break;
        seats = seats.filter((_, i) => i !== bot);
      }
      seats.push({ uid, name: cleanName(String(req?.name ?? '')), bot: false });
    }
    // 이름을 바꿨으면 반영
    seats = seats.map((s) => (this.requests[s.uid] ? { ...s, name: cleanName(String(this.requests[s.uid].name ?? s.name)) } : s));
    if (JSON.stringify(seats) !== JSON.stringify(this.pub.seats)) {
      this.pub.seats = seats;
      void this.publish();
    }
  }

  private onActions(raw: unknown) {
    if (!raw || typeof raw !== 'object' || !this.ref) return;
    for (const [uid, entry] of Object.entries(raw as Record<string, { n: number; a: string }>)) {
      const n = Number(entry?.n) || 0;
      if (n <= (this.seen.get(uid) ?? 0)) continue;
      this.seen.set(uid, n);
      const seat = this.ref.state.players.findIndex((p) => p.id === uid);
      const action = parse<Action>(entry.a);
      if (seat < 0 || !action) continue;
      const res = this.ref.apply(seat, action);
      if (!res.ok) void this.net.set(`${roomPath(this.code)}/notices/${uid}`, { n, error: res.error ?? '할 수 없어요.' }).catch(() => {});
    }
  }
}

// ======================= 참가자 =======================
export class GuestRoom implements Room {
  readonly isHost = false;
  private pub: RoomPublic | null = null;
  private view: GameState | null = null;
  private myReserved: string[] | null = null;
  private stateListeners = new Set<(s: GameState) => void>();
  private watchers = new Set<() => void>();
  private stops: (() => void)[] = [];
  private seq = Date.now();
  private lastNotice = 0;
  noticeHandler: ((error: string) => void) | null = null;

  private constructor(
    private net: Net,
    readonly code: string,
  ) {
    const base = roomPath(code);
    this.stops.push(net.on(`${base}/public`, (v) => this.onPublic(v)));
    this.stops.push(net.on(`${base}/private/${net.uid}`, (v) => this.onPrivate(v)));
    this.stops.push(
      net.on(`${base}/notices/${net.uid}`, (v) => {
        const note = v as { n?: number; error?: string } | null;
        if (!note?.n || note.n <= this.lastNotice) return;
        this.lastNotice = note.n;
        if (note.n >= this.seq - 1) this.noticeHandler?.(note.error ?? '할 수 없어요.');
      }),
    );
  }

  static async join(net: Net, code: string, name: string): Promise<GuestRoom> {
    const pub = (await net.get(`${roomPath(code)}/public`).catch(() => null)) as RoomPublic | null;
    if (!acceptsRoom(pub, parse<GameState>(pub?.view))) throw new Error('이 게임에 해당하는 방이 없어요. 방 번호나 초대 링크를 확인해 주세요.');
    const seats = Array.isArray(pub.seats) ? pub.seats : [];
    const already = seats.some((s) => s.uid === net.uid);
    if (pub.status === 'play' && !already) throw new Error('이미 시작한 방이에요.');
    if (!already && seats.filter((s) => !s.bot).length >= MAX_PLAYERS) throw new Error('자리가 꽉 찼어요.');
    await net.set(`${roomPath(code)}/joinRequests/${net.uid}`, { name: cleanName(name), at: Date.now() });
    try {
      localStorage.setItem(guestKey, code);
    } catch {
      /* 무시 */
    }
    return new GuestRoom(net, code);
  }

  get mode(): RoomMode {
    return this.pub?.mode ?? 'phones';
  }

  get myUid() {
    return this.net.uid;
  }

  get me(): number | null {
    const i = this.pub?.seats.findIndex((s) => s.uid === this.net.uid) ?? -1;
    return i >= 0 ? i : null;
  }

  status(): RoomStatus {
    return this.pub?.status ?? 'lobby';
  }

  seats() {
    return this.pub?.seats ?? [];
  }

  goal() {
    return cleanGoal(this.pub?.goal, VARIANT);
  }

  state(): GameState {
    if (!this.view) throw new Error('not started');
    const me = this.me;
    if (me === null || !this.myReserved) return this.view;
    const merged = structuredClone(this.view);
    const mine = merged.players[me];
    // 내 손의 뒷면 카드는 진짜 카드로 (방장이 보낸 내 것)
    if (this.myReserved.length === mine.reserved.length) {
      const masked = mine.reserved;
      mine.reserved = this.myReserved.slice();
      mine.hidden = this.myReserved.filter((_, i) => masked[i].startsWith('h'));
    }
    return merged;
  }

  watch(listener: () => void) {
    this.watchers.add(listener);
    return () => this.watchers.delete(listener);
  }

  subscribe(listener: (s: GameState) => void) {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  send(action: Action): ActionResult {
    const me = this.me;
    if (!this.view || me === null) return { ok: false, error: '참가자가 아니에요.' };
    const check = act(this.state(), me, action);
    if (!check.ok) return { ok: false, error: check.error };
    this.seq += 1;
    void this.net.set(`${roomPath(this.code)}/actions/${this.net.uid}`, { n: this.seq, a: JSON.stringify(action), at: Date.now() });
    return { ok: true };
  }

  again() {
    if (this.view?.phase !== 'over' || this.me === null) return;
    void this.net.set(`${roomPath(this.code)}/joinRequests/${this.net.uid}/again`, this.pub?.round ?? 0);
  }

  rematch(): Rematch | null {
    return this.view?.phase === 'over' ? rematchOf(this.pub, this.net.uid) : null;
  }

  rename(name: string) {
    void this.net.set(`${roomPath(this.code)}/joinRequests/${this.net.uid}`, { name: cleanName(name), at: Date.now() });
  }

  leave() {
    this.stops.forEach((s) => s());
    // 대기실이나 판이 끝난 뒤 나가면 자리를 비운다 (다음 판에 빠진다)
    if (this.status() === 'lobby' || this.view?.phase === 'over') void this.net.remove(`${roomPath(this.code)}/joinRequests/${this.net.uid}`).catch(() => {});
    try {
      localStorage.removeItem(guestKey);
    } catch {
      /* 무시 */
    }
    this.watchers.clear();
    this.stateListeners.clear();
  }

  private onPublic(raw: unknown) {
    const pub = raw as RoomPublic | null;
    const view = parse<GameState>(pub?.view);
    if (!acceptsRoom(pub, view)) {
      this.view = null;
      this.pub = this.pub ? { ...this.pub, status: 'closed', view: null } : null;
      this.watchers.forEach((fn) => fn());
      return;
    }
    this.pub = { ...pub, seats: Array.isArray(pub.seats) ? pub.seats : [] };
    this.view = view;
    if (this.view) {
      const s = this.state();
      this.stateListeners.forEach((fn) => fn(s));
    }
    this.watchers.forEach((fn) => fn());
  }

  private onPrivate(raw: unknown) {
    const data = raw as { reserved?: string } | null;
    this.myReserved = data?.reserved ? parse<string[]>(data.reserved) : null;
    if (this.view) {
      const s = this.state();
      this.stateListeners.forEach((fn) => fn(s));
    }
    this.watchers.forEach((fn) => fn());
  }
}
