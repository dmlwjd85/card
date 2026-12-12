import { expect, it, vi } from 'vitest';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { mount } from './rooms';
import { defaults } from '../src/engine';
import { TTL } from '../src/room';

it('실제 소켓에서 마스터 인증을 확인하고 마지막 조작 후 20분에 오프라인 방도 지운다', async () => {
  const server = createServer();
  const ws = mount(server, 'test-only');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('port');
  const url = 'ws://127.0.0.1:' + address.port + '/bgw/gostop/ws';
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
