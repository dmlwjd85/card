import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  getDatabase,
  get,
  ref,
  set,
  update,
  onValue,
  onDisconnect,
  runTransaction,
  type Database,
} from 'firebase/database';
import { firebaseConfig } from '../../mafia/src/firebase-config';
import { PIN_SHA256 } from '../../shared/rooms-pin';
import { act, type Rules } from './engine';
import { thinkTime } from './opponent';
import {
  create,
  start,
  automate,
  cleanName,
  expired,
  nextBot,
  TTL,
  view,
  type Room,
  type Mode,
  type Summary,
  type View,
} from './room';
import { turnDuration } from './turn';

type Request = {
  session?: string;
  type: string;
  name?: string;
  code?: string;
  mode: Mode;
  n: number;
  rules: Rules;
  i: number;
  rev: number;
  move: string;
  index: number;
  pin: string;
};
type Match = { room: Room; readyAt: number; channel: string };
type Directory = {
  code: string;
  phase: string;
  day: number;
  humans: number;
  alive: number;
  activeAt: number;
};
type PublicRoom = {
  channel: string;
  mode: Mode;
  free: boolean[];
  active: number;
  started: boolean;
  owner: string;
};
type Packet = {
  replyTo?: string;
  view?: View;
  readyAt?: number;
  error?: string;
  closed?: boolean;
  missing?: boolean;
  list?: Summary[];
  free?: boolean[];
  mode?: Mode;
  code?: string;
  replaced?: boolean;
};
const key = (code: string) => 'gs-' + code;
const base = (code: string) => 'mafiaRooms/' + key(code);
const listing = (code: string) => 'mafiaLobby/' + key(code);
const nonce = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const valid = (code: unknown): code is string => typeof code === 'string' && /^[1-9]\d{5}$/.test(code);
const parse = <T>(raw: unknown): T | undefined => {
  if (typeof raw !== 'string') return;
  try {
    return JSON.parse(raw);
  } catch {
    return;
  }
};
let boot: Promise<{ db: Database; uid: string }> | undefined;
let offset = 0;
const now = () => Date.now() + offset;
async function login() {
  const app = initializeApp(firebaseConfig, 'bgw-gostop');
  const auth = getAuth(app);
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  const db = getDatabase(app);
  onValue(ref(db, '.info/serverTimeOffset'), (s) => (offset = Number(s.val()) || 0));
  return { db, uid: user.uid };
}
export function connect() {
  return (boot ??= login().catch((e) => {
    boot = undefined;
    throw e;
  }));
}

// 마피아의 4자리 방과 별개인 gs- 접두사만 다룬다. 정리 권한은 DB 규칙이 검사한다.
async function directory(db: Database) {
  const snapshot = await get(ref(db, 'mafiaLobby'));
  const rows: Summary[] = [];
  snapshot.forEach((s) => {
    const d = s.val() as Directory;
    if (!s.key?.match(/^gs-[1-9]\d{5}$/) || d?.code !== s.key) return;
    const code = s.key.slice(3);
    if (now() - d.activeAt >= TTL) {
      void update(ref(db), { [listing(code)]: null, [base(code)]: null }).catch(() => {});
      return;
    }
    if (![d.alive, d.humans, d.day, d.activeAt].every(Number.isFinite)) return;
    rows.push({
      code,
      mode: d.phase === 'gs-table' ? 'table' : 'normal',
      n: d.humans,
      total: d.alive,
      round: d.day,
      active: d.activeAt,
    });
  });
  return rows;
}
async function checkPin(pin: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pin.normalize('NFC').trim()));
  return [...new Uint8Array(bytes)].map((v) => v.toString(16).padStart(2, '0')).join('') === PIN_SHA256;
}

// GitHub Pages에서는 방장이 한 번만 판정하고, 개인별로 가린 화면을 한 번에 전송한다.
// 공용 정보에는 좌석의 빈자리 여부만 둔다. 참가자의 신원은 Firebase가 인증한 경로에서 읽는다.
export class Online {
  readyState: number = WebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  private db!: Database;
  private uid = '';
  private code = '';
  private channel = '';
  private owner = nonce();
  private match?: Match;
  private online = new Set<string>();
  private stops: Array<() => void> = [];
  private botTimer = 0;
  private idle = 0;
  private timeout = 0;
  private joined = false;
  private connecting = false;
  private seen = new Set<string>();
  private path = (key: string) => ref(this.db, key);
  constructor() {
    void connect().then(
      ({ db, uid }) => {
        if (this.readyState !== 0) return;
        this.db = db;
        this.uid = uid;
        this.readyState = 1;
        this.onopen?.();
        void directory(db).catch(() => {});
      },
      () => this.close(),
    );
  }
  private deliver(msg: Packet) {
    if (!this.match && msg.view) {
      const v = msg.view;
      if (
        v.code !== this.code ||
        v.host !== false ||
        !Number.isInteger(v.me) ||
        !v.seats?.[v.me] ||
        ![2, 3, 4].includes(v.seats.length) ||
        v.seats.some((s) => s && (!s.name || cleanName(s.name) !== s.name)) ||
        /[<>&\\]/.test(JSON.stringify(v)) ||
        v.game?.players?.some((p, i) => i !== v.me && p.hand.length) ||
        v.game?.deck?.some((id) => id !== -1)
      ) {
        this.onmessage?.({ data: JSON.stringify({ error: '방 정보를 확인할 수 없어요.' }) });
        return;
      }
    }
    if (this.readyState !== 1) return;
    clearTimeout(this.timeout);
    if (msg.view) {
      this.joined = true;
      msg.view.pause = Math.max(0, (msg.readyAt || 0) - now());
    }
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  private fail = () => {
    this.connecting = false;
    this.deliver({ error: '연결을 확인하고 다시 시도해 주세요.' });
  };
  private later() {
    clearTimeout(this.timeout);
    this.timeout = window.setTimeout(() => {
      this.connecting = false;
      this.deliver({ error: '방장 기기에서 고스톱을 열어 주세요.' });
    }, 11000);
  }
  send(raw: string) {
    void this.route(JSON.parse(raw)).catch(this.fail);
  }
  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    for (const stop of this.stops.splice(0)) stop();
    if (!this.match && this.channel)
      void set(this.path(this.channel + '/joinRequests/' + this.uid), null).catch(() => {});
    clearTimeout(this.botTimer);
    clearTimeout(this.idle);
    clearTimeout(this.timeout);
    this.onclose?.();
  }
  private async route(m: Request) {
    if (m.type === 'master') {
      if (!(await checkPin(m.pin))) return this.deliver({ error: '비밀번호를 확인해 주세요' });
      return this.deliver({ list: await directory(this.db) });
    }
    if (this.match) {
      if (m.type === 'leave') return this.end();
      if (m.type === 'sync') return this.local();
      return this.apply(this.uid, m);
    }
    if (this.joined) {
      if (m.type === 'sync') {
        const s = await get(this.path(base(this.code) + '/players/' + this.uid));
        const packet = parse<Packet>(s.val());
        return this.deliver(
          packet?.view ? { view: packet.view, readyAt: packet.readyAt } : { missing: true },
        );
      }
      return this.post(m);
    }
    if (this.connecting) return;
    this.connecting = true;
    try {
      for (const stop of this.stops.splice(0)) stop();
      clearTimeout(this.idle);
      if (m.type === 'create') {
        for (let i = 0; i < 8; i++) {
          const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
          const room = create(code, this.uid, m.name ?? '', m.mode, m.n, m.rules);
          const claim = await runTransaction(this.path(base(code) + '/hostUid'), (cur) =>
            cur == null ? this.uid : undefined,
          );
          if (!claim.committed) continue;
          room.active = now();
          const channel = 'rooms/gs-' + nonce();
          try {
            return await this.host({ room, readyAt: 0, channel });
          } catch (e) {
            await set(this.path(base(code)), null).catch(() => {});
            throw e;
          }
        }
        return this.fail();
      }
      if (!valid(m.code)) return this.deliver({ missing: true });
      const code = m.code;
      const p = base(code);
      const [pub, owner] = await Promise.all([get(this.path(p + '/public')), get(this.path(p + '/hostUid'))]);
      const inf = parse<PublicRoom>(pub.val());
      if (!inf || !/^rooms\/gs-[a-f0-9]{24}$/.test(inf.channel) || now() - inf.active >= TTL)
        return this.deliver({ missing: true });
      if (owner.val() === this.uid) {
        const match = parse<Match>((await get(this.path(p + '/secret'))).val());
        if (!match || match.room.host !== this.uid || match.room.code !== code || expired(match.room, now()))
          return this.deliver({ missing: true });
        return await this.host(match);
      }
      if (m.type === 'find') {
        const last = parse<Packet>((await get(this.path(p + '/players/' + this.uid))).val());
        if (!last?.view) {
          if (inf.started) return this.deliver({ error: '이미 시작한 방이에요' });
          return this.deliver({ free: inf.free, mode: inf.mode, code });
        }
      }
      if (m.type !== 'join' && m.type !== 'find') return;
      this.owner = nonce();
      this.code = code;
      this.channel = inf.channel;
      const presence = this.channel + '/joinRequests/' + this.uid;
      const inbox = this.channel + '/actions/' + this.uid;
      this.watchConnection(async () => {
        await Promise.all([
          onDisconnect(this.path(presence)).remove(),
          onDisconnect(this.path(inbox)).remove(),
        ]);
        if (this.readyState === 1) await set(this.path(presence), this.owner);
      });
      this.stops.push(
        onValue(
          this.path(p + '/players/' + this.uid),
          (s) => {
            const packet = parse<Packet>(s.val());
            if (packet?.view) {
              if (packet.error && !this.joined) delete packet.error;
              this.deliver(packet);
            } else if (packet?.error && packet.replyTo === this.owner) this.deliver(packet);
            else if (packet?.closed && this.joined) this.deliver(packet);
            else if (this.joined) this.deliver({ closed: true });
          },
          this.fail,
        ),
      );
      this.stops.push(
        onValue(
          this.path(p + '/public'),
          (s) => {
            const meta = parse<PublicRoom>(s.val());
            if (!meta || meta.channel !== this.channel) return this.deliver({ closed: true });
            this.deadline(meta.active);
          },
          this.fail,
        ),
      );
      if (m.type === 'join') {
        this.later();
        await this.post(m);
      }
    } finally {
      this.connecting = false;
    }
  }
  private async post(m: Request) {
    const msg = {
      session: this.owner,
      type: m.type,
      name: m.name ?? '',
      i: m.i ?? -1,
      rev: m.rev ?? 0,
      move: m.move ?? '',
      at: now(),
    };
    const path = this.channel + '/actions/' + this.uid + '/' + nonce();
    await set(this.path(path), msg);
  }
  private watchConnection(online: () => Promise<void>) {
    let wasOnline = false;
    this.stops.push(
      onValue(this.path('.info/connected'), (s) => {
        if (s.val() === true) {
          wasOnline = true;
          void online().catch(this.fail);
        } else if (wasOnline) this.close();
      }),
    );
  }
  private async host(match: Match) {
    const { room, channel } = match;
    this.code = room.code;
    this.channel = channel;
    const path = base(this.code);
    await set(this.path(channel + '/hostUid'), this.uid);
    // 복구 시 최신 접속 상태를 먼저 받는다. 참가자가 한꺼번에 끊겨 보이는 중간 판을 보내지 않는다.
    const [, present] = await Promise.all([
      onDisconnect(this.path(channel + '/hostUid')).remove(),
      get(this.path(channel + '/joinRequests')),
    ]);
    this.match = match;
    this.online = new Set([this.uid, ...Object.keys(present.val() ?? {})]);
    await this.publish();
    if (this.readyState !== 1) return;
    this.watchConnection(async () => {});
    this.stops.push(
      onValue(
        this.path(path + '/public'),
        (s) => {
          const pub = parse<PublicRoom>(s.val());
          if (pub?.owner !== this.owner) this.deliver(pub ? { replaced: true } : { closed: true });
        },
        this.fail,
      ),
    );
    this.stops.push(
      onValue(
        this.path(channel + '/joinRequests'),
        (s) => {
          const active = new Set([this.uid, ...Object.keys(s.val() ?? {})]);
          if (active.size === this.online.size && [...active].every((id) => this.online.has(id))) return;
          this.online = active;
          void this.publish().catch(this.fail);
        },
        this.fail,
      ),
    );
    this.stops.push(
      onValue(
        this.path(channel + '/actions'),
        (s) => {
          s.forEach((user) => {
            const uid = user.key!;
            user.forEach((child) => {
              const id = uid + '/' + child.key;
              if (this.seen.has(id)) return;
              this.seen.add(id);
              const command = child.val();
              const validTime = Number.isFinite(command?.at) && Math.abs(now() - command.at) < 30000;
              const op = validTime ? this.apply(uid, command) : Promise.resolve();
              void op
                .then(() => set(child.ref, null))
                .then(() => this.seen.delete(id))
                .catch(this.fail);
            });
          });
        },
        this.fail,
      ),
    );
  }
  private reply(uid: string, packet: Packet) {
    if (uid === this.uid) return this.deliver(packet);
    return set(this.path(base(this.code) + '/players/' + uid), JSON.stringify(packet));
  }
  private async apply(uid: string, m: Request) {
    const match = this.match!;
    const r = match.room;
    if (this.readyState !== 1) return;
    if (expired(r, now())) return this.end();
    const me = r.seats.findIndex((s) => s?.uid === uid);
    const host = uid === this.uid;
    const error = (error: string) => this.reply(uid, { ...this.packet(uid), error });
    if (m.type === 'join') {
      if (typeof m.session !== 'string' || !/^[0-9a-f]{24}$/.test(m.session)) return;
      if (me >= 0) return this.reply(uid, this.packet(uid));
      if (r.game) return this.reply(uid, { replyTo: m.session, error: '이미 시작한 방이에요' });
      const name = cleanName(m.name);
      if (!name || r.seats.some((s) => s?.name === name))
        return this.reply(uid, { replyTo: m.session, error: '다른 이름을 입력해 주세요' });
      if (!Number.isInteger(m.i) || r.seats[m.i] !== null)
        return this.reply(uid, { replyTo: m.session, error: '다른 자리를 선택해 주세요' });
      r.seats[m.i] = { uid, name, bot: false };
    } else if (!host && me < 0) return;
    else if ((m.type === 'replace' && host) || (!host && m.type === 'leave')) {
      const index = host ? m.index : me;
      const seat = r.seats[index];
      if (!Number.isInteger(index) || !seat || seat.bot || (host && this.online.has(seat.uid)))
        return error('자리를 확인해 주세요');
      if (r.game) {
        const ai = { uid: 'cpu' + index, name: seat.name, bot: true, style: nextBot(r) };
        Object.assign(r.game.players[index], ai);
        r.seats[index] = ai;
        r.game.rev++;
        r.game.notes = [];
      } else r.seats[index] = null;
      void this.reply(seat.uid, { closed: true })?.catch(this.fail);
    } else if (m.type === 'start' && host) {
      if (now() < match.readyAt || !start(r)) return error('한 명 이상 입장해야 해요');
    } else if (m.type === 'act' && r.game && typeof m.move === 'string') {
      if (now() < match.readyAt) return error('패를 정리하고 있어요');
      const before = structuredClone(r.game);
      if (!act(r.game, me, m.rev, m.move)) return error('현재 차례와 패를 확인해 주세요');
      match.readyAt = now() + turnDuration(before, r.game);
    } else if (m.type !== 'active') return;
    r.active = now();
    await this.publish();
  }
  private packet(uid: string): Packet {
    const { room, readyAt } = this.match!;
    return { view: view(room, uid, (k) => this.online.has(k)), readyAt };
  }
  private local() {
    this.deliver(this.packet(this.uid));
  }
  private deadline(active: number) {
    clearTimeout(this.idle);
    this.idle = window.setTimeout(
      () => {
        if (this.match) void this.end().catch(this.fail);
        else {
          void directory(this.db).catch(() => {});
          this.deliver({ closed: true });
        }
      },
      Math.max(1, active + TTL - now() + 5),
    );
  }
  private async publish() {
    if (this.readyState !== 1 || !this.match) return;
    const { room: r, readyAt, channel } = this.match;
    const path = base(r.code);
    const humans = r.seats.filter((s) => s && !s.bot);
    const meta: PublicRoom = {
      owner: this.owner,
      channel,
      mode: r.mode,
      started: !!r.game,
      free: r.seats.map((s) => !s),
      active: r.active,
    };
    const patch: Record<string, unknown> = {
      [path + '/public']: JSON.stringify(meta),
      [path + '/secret']: JSON.stringify(this.match),
      [listing(r.code)]: {
        code: key(r.code),
        phase: 'gs-' + r.mode,
        day: r.game?.round ?? 0,
        humans: humans.length,
        alive: r.seats.length,
        activeAt: r.active,
      },
    };
    for (const s of humans)
      if (s && s.uid !== this.uid) patch[path + '/players/' + s.uid] = JSON.stringify(this.packet(s.uid));
    const done = update(ref(this.db), patch);
    this.deadline(r.active);
    this.local();
    const g = r.game;
    if (!this.botTimer && g && g.phase !== 'end' && g.players[g.turn].bot) {
      this.botTimer = window.setTimeout(
        () => {
          this.botTimer = 0;
          if (expired(r, now())) return;
          const before = structuredClone(g);
          if (automate(r)) {
            this.match!.readyAt = now() + turnDuration(before, g);
            void this.publish().catch(this.fail);
          }
        },
        Math.max(0, readyAt - now()) + thinkTime(g),
      );
    }
    await done;
  }
  private async end() {
    const paths: Record<string, null> = {
      [listing(this.code)]: null,
      [base(this.code)]: null,
      [this.channel + '/hostUid']: null,
    };
    for (const uid of this.online)
      if (uid !== this.uid) {
        paths[this.channel + '/actions/' + uid] = null;
        paths[this.channel + '/joinRequests/' + uid] = null;
      }
    const pending = update(ref(this.db), paths);
    this.deliver({ closed: true });
    await pending;
  }
}
