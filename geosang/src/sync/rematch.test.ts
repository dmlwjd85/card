import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../game/engine';
import type { Net } from './net';
import { GuestRoom, HostRoom } from './room';

/** 시험용: 한 저장소를 여러 기기(uid)가 나눠 쓴다 */
class Store {
  data: Record<string, unknown> = {};
  subs = new Set<() => void>();
  read(path: string) {
    let cur: unknown = this.data;
    for (const k of path.split('/').filter(Boolean)) {
      if (!cur || typeof cur !== 'object') return null;
      cur = (cur as Record<string, unknown>)[k];
    }
    return cur === undefined ? null : JSON.parse(JSON.stringify(cur));
  }
  write(path: string, value: unknown) {
    const keys = path.split('/').filter(Boolean);
    let cur = this.data as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) {
      if (!cur[k] || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1];
    if (value === null || value === undefined) delete cur[last];
    else cur[last] = JSON.parse(JSON.stringify(value));
    this.subs.forEach((fn) => fn());
  }
  net(uid: string): Net {
    return {
      uid,
      set: async (p, v) => this.write(p, v),
      remove: async (p) => this.write(p, null),
      get: async (p) => this.read(p),
      on: (p, cb) => {
        let last = '\u0000';
        const check = () => {
          const v = JSON.stringify(this.read(p));
          if (v === last) return;
          last = v;
          cb(JSON.parse(v));
        };
        this.subs.add(check);
        check();
        return () => this.subs.delete(check);
      },
    };
  }
}

async function overRoom() {
  const store = new Store();
  const seats = [
    { uid: 'host', name: '방장', bot: false },
    { uid: 'g1', name: '하나', bot: false },
    { uid: 'bot', name: '토리', bot: true, level: 1 as const },
  ];
  const state = createGame(
    seats.map((s) => ({ id: s.uid, name: s.name, bot: s.bot, level: s.level })),
    7,
  );
  state.phase = 'over';
  state.winners = [0];
  store.write('rooms/12345/hostUid', 'host');
  store.write('rooms/12345/joinRequests/g1', { name: '하나', at: 1 });
  store.write('rooms/12345/secret', JSON.stringify(state));
  store.write('rooms/12345/public', { game: 'gems', status: 'play', mode: 'phones', seats, view: JSON.stringify(state), at: 1, round: 1 });
  const host = (await HostRoom.resume(store.net('host'), '12345'))!;
  const guest = await GuestRoom.join(store.net('g1'), '12345', '하나');
  await Promise.resolve();
  return { store, host, guest };
}

describe('같은 방에서 한 판 더', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('모두 누르면 같은 자리로 새 판이 시작된다', async () => {
    const { host, guest } = await overRoom();
    expect(guest.rematch()).toEqual({ ready: [], waiting: ['방장', '하나'], mine: false });
    guest.again();
    await Promise.resolve();
    expect(host.rematch()?.ready).toEqual(['하나']);
    expect(guest.rematch()?.mine).toBe(true);
    host.again();
    await Promise.resolve();
    expect(host.state().phase).toBe('play');
    expect(guest.state().phase).toBe('play');
    expect(host.seats().map((s) => s.uid)).toEqual(['host', 'g1', 'bot']);
    expect(host.rematch()).toBeNull();
  });

  it('끝난 뒤 나간 사람은 빼고, 방장이 기다리지 않고 시작할 수 있다', async () => {
    const { host, guest } = await overRoom();
    guest.leave();
    await Promise.resolve();
    host.again();
    await Promise.resolve();
    expect(host.state().phase).toBe('play');
    expect(host.seats().map((s) => s.uid)).toEqual(['host', 'bot']);
  });
});

describe('앱과 초대 웹의 방 구분', () => {
  it('새 방에 종류를 저장하고 같은 게임에서만 방 번호를 받는다', async () => {
    const store = new Store();
    const host = await HostRoom.create(store.net('owner'), 'phones', '방장');
    const path = `rooms/${host.code}/public`;
    expect(store.read(path + '/variant')).toBe('geosang');
    const guest = await GuestRoom.join(store.net('friend'), host.code, '친구');
    store.write(path + '/variant', 'daehaengsu');
    expect(guest.status()).toBe('closed');
    await expect(GuestRoom.join(store.net('other'), host.code, '다른')).rejects.toThrow('방 번호');
    expect(store.read(`rooms/${host.code}/joinRequests/other`)).toBeNull();
    expect(await HostRoom.resume(store.net('owner'), host.code)).toBeNull();
  });

  it('표시가 없는 예전 대행수 판은 거상에서 복구하지 않는다', async () => {
    const store = new Store();
    store.write('rooms/12345/hostUid', 'owner');
    store.write('rooms/12345/public', {
      game: 'gems', status: 'play', mode: 'phones', seats: [], view: JSON.stringify({ variant: 'daehaengsu' }),
    });
    expect(await HostRoom.resume(store.net('owner'), '12345')).toBeNull();
    await expect(GuestRoom.join(store.net('friend'), '12345', '친구')).rejects.toThrow('방 번호');
  });
});
