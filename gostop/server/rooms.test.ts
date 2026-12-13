import { expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { mount } from './rooms';
import { defaults, moves } from '../src/engine';
import { TTL } from '../src/room';

it('실제 소켓에서 마스터 인증을 확인하고 마지막 조작 후 20분에 오프라인 방도 지운다', async () => {
  const server = createServer();
  const ws = mount(server, 'test-only');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('port');
  const url = 'ws://127.0.0.1:' + address.port + '/card/gostop/ws';
  const admin = new WebSocket(url),
    host = new WebSocket(url);
  async function request(c: WebSocket, data: object) {
    const result = once(c, 'message');
    c.send(JSON.stringify({ ...data, id: (c === host ? 'a' : 'b').repeat(48) }));
    return JSON.parse((await result)[0].toString());
  }
  try {
    await Promise.all([once(host, 'open'), once(admin, 'open')]);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { view } = await request(host, {
      type: 'create',
      mode: 'normal',
      name: '방장',
      n: 2,
      rules: defaults,
    });
    const code = view.code;
    expect(view.host).toBe(true);
    const wrong = await request(admin, { type: 'master', pin: 'wrong' });
    expect(wrong.error).toBeTruthy();
    expect(wrong.list).toBeUndefined();
    const auth = { type: 'master', pin: 'test-only' };
    expect((await request(admin, auth)).list[0].code).toBe(code);
    vi.advanceTimersByTime(59000);
    await request(host, { type: 'active' });
    host.close();
    await once(host, 'close');
    vi.advanceTimersByTime(TTL - 1);
    expect((await request(admin, auth)).list).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect((await request(admin, auth)).list).toEqual([]);
    expect((await request(admin, { type: 'find', code })).missing).toBe(true);
  } finally {
    vi.useRealTimers();
    host.terminate();
    admin.terminate();
    ws.close();
    server.close();
  }
});

it('실제 두 기기의 차례와 남은 연출 시간을 맞추고 중복 입력과 조회에 의한 연장을 막는다', async () => {
  const server = createServer();
  const ws = mount(server, 'test-only');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('port');
  const url = 'ws://127.0.0.1:' + address.port + '/card/gostop/ws';
  const a = new WebSocket(url),
    b = new WebSocket(url);
  async function request(c: WebSocket, data: object) {
    const pending = once(c, 'message');
    c.send(JSON.stringify({ ...data, id: (c === a ? 'a' : 'b').repeat(48) }));
    return JSON.parse((await pending)[0].toString());
  }
  async function both(c: WebSocket, data: object) {
    const other = once(c === a ? b : a, 'message');
    const one = await request(c, data);
    const two = JSON.parse((await other)[0].toString());
    return c === a ? [one.view, two.view] : [two.view, one.view];
  }
  try {
    await Promise.all([once(a, 'open'), once(b, 'open')]);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    const { view } = await request(a, { type: 'create', mode: 'normal', n: 2, rules: defaults, name: '가' });
    await both(b, { type: 'join', code: view.code, i: 1, name: '나' });
    const [first] = await both(a, { type: 'start' });
    const move = { type: 'act', move: 'play' + first.game.players[0].hand[0], rev: first.game.rev };
    const frames = await both(a, move);
    const [host, guest] = frames;
    expect(host.pause).toBeGreaterThan(0);
    expect(guest.pause).toBe(host.pause);
    expect(guest.game.players[0].hand).toEqual([]);
    expect(host.game.players[1].hand).toEqual([]);
    vi.advanceTimersByTime(100);
    const { view: sync } = await request(a, { type: 'sync' });
    expect(sync.active).toBe(host.active);
    expect(sync.pause).toBe(host.pause - 100);
    const turn = host.game.turn;
    const next = { type: 'act', rev: host.game.rev, move: moves(frames[turn].game)[0] };
    const actor = [a, b][turn];
    expect((await request(actor, next)).error).toBeTruthy();
    expect((await request(a, move)).error).toBeTruthy();
    vi.advanceTimersByTime(sync.pause);
    const [after] = await both(actor, next);
    expect(after.game.rev).toBe(first.game.rev + 2);
    await request(a, { type: 'leave' });
  } finally {
    vi.useRealTimers();
    a.terminate();
    b.terminate();
    ws.close();
    server.close();
  }
});
