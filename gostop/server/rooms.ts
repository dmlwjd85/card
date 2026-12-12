import { thinkTime } from '../src/opponent';
import type { Server } from 'node:http';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { PIN_SHA256 } from '../../shared/rooms-pin';
import { act } from '../src/engine';
import { automate, create, cleanName, expired, start, view, type Room, TTL } from '../src/room';

export function mount(server: Server, secret = process.env.GOSTOP_MASTER_PASSWORD) {
  const ws = new WebSocketServer({ server, path: '/bgw/gostop/ws', maxPayload: 2048 });
  type Live = Room & { clients: Map<string, WebSocket>; timer?: NodeJS.Timeout; idle?: NodeJS.Timeout };
  const rooms = new Map<string, Live>();
  const digest = (s: string) => createHash('sha256').update(s.normalize('NFC').trim()).digest();
  const password = secret?.trim() ? digest(secret) : Buffer.from(PIN_SHA256, 'hex');
  const send = (c: WebSocket, msg: object) => {
    if (c.readyState === WebSocket.OPEN) c.send(JSON.stringify(msg));
  };
  function close(r: Live) {
    clearTimeout(r.timer);
    clearTimeout(r.idle);
    rooms.delete(r.code);
    for (const c of r.clients.values()) {
      send(c, { closed: true });
      c.close();
    }
    r.clients.clear();
  }
  function touch(r: Live) {
    r.active = Date.now();
    clearTimeout(r.idle);
    r.idle = setTimeout(() => close(r), TTL);
  }
  function broadcast(r: Live) {
    const { clients, timer, idle, ...data } = r;
    for (const [id, c] of clients) send(c, { view: view(data, id, (k) => clients.has(k)) });
    const s = r.game;
    if (!r.timer && s && s.phase !== 'end' && s.players[s.turn].bot)
      r.timer = setTimeout(
        () => {
          r.timer = undefined;
          if (automate(r)) broadcast(r);
        },
        750 + thinkTime(s),
      );
  }
  const limits = new Map<string, number>();
  const waiting = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    limits.clear();
    for (const c of ws.clients) {
      if (waiting.has(c)) {
        c.terminate();
        continue;
      }
      waiting.add(c);
      c.ping();
    }
  }, 30000).unref();
  ws.on('close', () => {
    clearInterval(heartbeat);
    for (const r of rooms.values()) close(r);
  });
  function limited(key: string, max: number) {
    const n = 1 + (limits.get(key) ?? 0);
    limits.set(key, n);
    return n > max;
  }
  ws.on('connection', (c, req) => {
    c.on('pong', () => waiting.delete(c));
    let id = '',
      room: Live | undefined;
    const addr = req.socket.remoteAddress || '';
    const error = (message: string) => send(c, { error: message });
    function attach(r: Live) {
      room = r;
      const old = r.clients.get(id);
      if (old && old !== c) {
        send(old, { replaced: true });
        old.close();
      }
      r.clients.set(id, c);
      broadcast(r);
    }
    c.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (
          !msg ||
          typeof msg !== 'object' ||
          !/^[0-9a-f]{48}$/.test(msg.id) ||
          typeof msg.id !== 'string' ||
          (id && msg.id !== id)
        )
          return;
        id = msg.id;
        if (limited('event' + addr, 3000)) return error('잠시 후 다시 시도해 주세요');
        if (msg.type === 'master') {
          if (
            limited('master' + addr, 8) ||
            typeof msg.pin !== 'string' ||
            !timingSafeEqual(password, digest(msg.pin))
          )
            return error('비밀번호를 확인하거나 잠시 후 다시 시도해 주세요');
          send(c, {
            list: [...rooms.values()]
              .filter((r) => !expired(r))
              .map((r) => ({
                code: r.code,
                mode: r.mode,
                n: r.seats.filter((s) => s && !s.bot).length,
                total: r.seats.length,
                round: r.game?.round ?? 0,
                active: r.active,
              })),
          });
          return;
        }
        if (!room) {
          if (msg.type === 'create') {
            if (limited('create' + addr, 25) || rooms.size >= 2000)
              return error('잠시 후 다시 시도해 주세요');
            let code = '';
            do {
              code = String(randomInt(100000, 1000000));
            } while (rooms.has(code));
            const r = {
              ...create(code, id, msg.name, msg.mode, msg.n, msg.rules),
              clients: new Map<string, WebSocket>(),
            };
            rooms.set(code, r);
            touch(r);
            attach(r);
            return;
          }
          if (limited('find' + addr, 120)) return error('잠시 후 다시 시도해 주세요');
          const r = rooms.get(msg.code);
          if (!r || expired(r)) {
            send(c, { missing: true });
            return;
          }
          if (r.host === id || r.seats.some((s) => s?.uid === id)) {
            attach(r);
            return;
          }
          if (r.game) return error('이미 시작한 방이에요');
          if (msg.type === 'find') {
            send(c, { free: r.seats.map((s) => !s), mode: r.mode, code: r.code });
            return;
          }
          if (msg.type !== 'join') return;
          const name = cleanName(msg.name);
          if (!name) return error('이름을 입력해 주세요');
          if (!Number.isInteger(msg.i) || r.seats[msg.i] !== null) return error('다른 자리를 선택해 주세요');
          if (r.seats.some((s) => s?.name === name)) return error('이미 쓰고 있는 이름이에요');
          r.seats[msg.i] = { uid: id, name, bot: false };
          touch(r);
          attach(r);
          return;
        }
        if (room.clients.get(id) !== c || expired(room)) return;
        const me = room.seats.findIndex((s) => s?.uid === id);
        const host = room.host === id;
        if (msg.type === 'replace' && host) {
          const index = msg.index;
          if (!Number.isInteger(index)) return;
          const seat = room.seats[index];
          if (!seat || seat.bot || room.clients.has(seat.uid)) return error('연결된 자리는 교체할 수 없어요');
          if (room.game) {
            const ai = { uid: 'cpu' + index, bot: true, name: seat.name };
            Object.assign(room.game.players[index], ai);
            room.seats[index] = ai;
            room.game.rev++;
          } else room.seats[index] = null;
        } else if (msg.type === 'leave') {
          if (host) {
            close(room);
            return;
          }
          if (me < 0) return;
          if (room.game) {
            room.game.rev++;
            room.game.players[me].bot = true;
            room.game.players[me].uid = 'cpu' + me;
            room.seats[me] = { name: room.game.players[me].name, bot: true, uid: 'cpu' + me };
          } else room.seats[me] = null;
          room.clients.delete(id);
          send(c, { closed: true });
          c.close();
        } else if (msg.type === 'start' && host) {
          if (!start(room)) return error('한 명 이상 입장해야 해요');
        } else if (msg.type === 'act' && room.game && typeof msg.move === 'string') {
          if (!act(room.game, me, msg.rev, msg.move)) return error('현재 차례와 패를 확인해 주세요');
        } else if (msg.type !== 'active') return;
        touch(room);
        broadcast(room);
      } catch {
        error('요청을 확인해 주세요');
      }
    });
    c.on('close', () => {
      if (room?.clients.get(id) === c) {
        room.clients.delete(id);
        broadcast(room);
      }
    });
    c.on('error', () => c.terminate());
  });
  return ws;
}
