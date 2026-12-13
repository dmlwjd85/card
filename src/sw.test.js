// public/sw.js 를 가짜 브라우저 환경에서 돌려 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://dmlwjd85.github.io';

function boot({ existing = {}, online = true } = {}) {
  const stores = new Map(Object.entries(existing).map(([name, entries]) => [name, new Map(Object.entries(entries))]));
  const keyOf = (k) => (typeof k === 'string' ? k : k.url);
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { match: async (k) => store.get(keyOf(k)), put: async (k, res) => void store.set(keyOf(k), res) };
    },
  };
  const net = { online, calls: [], etag: '"a"' };
  const fetch = async (req) => {
    net.calls.push(req.url);
    if (!net.online) throw new TypeError('offline');
    return new Response('net:' + req.url, { status: req.url.includes('missing') ? 404 : 200, headers: req.url.includes('tagged') ? { etag: net.etag } : {} });
  };
  // Response.type 은 가짜 환경에서 'default' 이므로 같은 주소 응답처럼 'basic' 으로 보이게 한다.
  class BasicResponse extends Response {
    get type() { return 'basic'; }
    clone() { return new BasicResponse(this.body ? 'copy' : null, { status: this.status, headers: this.headers }); }
  }
  const handlers = {};
  const self = {
    location: new URL(ORIGIN + '/card/sw.js'),
    registration: { scope: ORIGIN + '/card/' },
    clients: { claimed: false, claim: async () => { self.clients.claimed = true; } },
    skipped: false,
    skipWaiting: () => { self.skipped = true; },
    addEventListener: (type, fn) => { handlers[type] = fn; },
  };
  vm.runInNewContext(source, {
    self,
    caches,
    URL,
    Promise,
    fetch: async (req) => { const r = await fetch(req); return new BasicResponse(await r.text(), { status: r.status, headers: r.headers }); },
  });
  const request = (path, init = {}) => {
    const req = new Request(path.startsWith('http') ? path : ORIGIN + path, { method: init.method || 'GET', headers: init.headers });
    if (init.mode) Object.defineProperty(req, 'mode', { value: init.mode });
    return req;
  };
  // fetch 이벤트를 보내고, 서비스 워커가 맡았으면 그 응답을, 맡지 않았으면 undefined 를 돌려준다.
  const dispatch = async (path, init) => {
    let answer;
    handlers.fetch({ request: request(path, init), respondWith: (p) => { answer = p; }, waitUntil: () => {} });
    return answer;
  };
  const activate = async () => { let p; handlers.activate({ waitUntil: (x) => { p = x; } }); await p; };
  return { self, stores, net, handlers, dispatch, activate };
}

const settle = () => new Promise((r) => setTimeout(r, 5));

test('설치되면 기다리지 않고, 켜질 때 이 사이트의 옛 저장소만 지운다', async () => {
  const sw = boot({ existing: { 'card-lounge-old': {}, 'card-lounge-dev': {}, 'bgw-cache-v3': {}, 'other-site': {} } });
  sw.handlers.install({});
  assert.equal(sw.self.skipped, true);
  await sw.activate();
  assert.deepEqual([...sw.stores.keys()].sort(), ['bgw-cache-v3', 'card-lounge-dev', 'other-site']);
  assert.equal(sw.self.clients.claimed, true);
});

test('맡지 않는 요청: 바깥 주소, /card/ 밖, 보내기 요청, 소리 부분 요청, 버전 확인', async () => {
  const sw = boot();
  assert.equal(await sw.dispatch('https://firebaseio.com/rooms.json'), undefined);
  assert.equal(await sw.dispatch('/bgw/index.html'), undefined);
  assert.equal(await sw.dispatch('/card/x', { method: 'POST' }), undefined);
  assert.equal(await sw.dispatch('/card/geosang/voice/start.mp3', { headers: { range: 'bytes=0-' } }), undefined);
  assert.equal(await sw.dispatch('/card/version.json?t=1'), undefined);
  assert.deepEqual(sw.net.calls, []);
});

test('화면 파일은 인터넷 먼저, 끊기면 저장본', async () => {
  const sw = boot();
  const first = await sw.dispatch('/card/gostop/?room=12345', { mode: 'navigate' });
  assert.equal(first.status, 200);
  await settle();
  assert.ok(sw.stores.get('card-lounge-dev').has(ORIGIN + '/card/gostop/'), '?값을 떼고 저장한다');
  sw.net.online = false;
  const offline = await sw.dispatch('/card/gostop/?room=99999', { mode: 'navigate' });
  assert.equal(offline.status, 200);
  await assert.rejects(sw.dispatch('/card/never-seen/', { mode: 'navigate' }));
});

test('인터넷이 되면 저장본이 있어도 새로 받는다', async () => {
  const sw = boot();
  await sw.dispatch('/card/hub/hak.webp');
  await sw.dispatch('/card/hub/hak.webp');
  assert.equal(sw.net.calls.length, 2);
});

test('이름에 해시가 붙은 파일은 저장본 먼저', async () => {
  const sw = boot();
  await sw.dispatch('/card/assets/index-B1x2y3Z4.js');
  await settle();
  await sw.dispatch('/card/assets/index-B1x2y3Z4.js');
  await sw.dispatch('/card/gostop/assets/main-Dk3_a-9Q.css');
  assert.deepEqual(sw.net.calls, [ORIGIN + '/card/assets/index-B1x2y3Z4.js', ORIGIN + '/card/gostop/assets/main-Dk3_a-9Q.css']);
});

test('없는 파일(404)은 저장하지 않는다', async () => {
  const sw = boot();
  const res = await sw.dispatch('/card/assets/missing-B1x2y3Z4.js');
  assert.equal(res.status, 404);
  await settle();
  assert.equal(sw.stores.get('card-lounge-dev')?.size ?? 0, 0);
});

test('내용이 그대로인 파일(ETag 같음)은 다시 저장하지 않고, 바뀌면 새로 저장한다', async () => {
  const sw = boot();
  const url = ORIGIN + '/card/geosang/art/tagged.webp';
  await sw.dispatch('/card/geosang/art/tagged.webp');
  await settle();
  const first = sw.stores.get('card-lounge-dev').get(url);
  await sw.dispatch('/card/geosang/art/tagged.webp');
  await settle();
  assert.equal(sw.stores.get('card-lounge-dev').get(url), first);
  sw.net.etag = '"b"';
  await sw.dispatch('/card/geosang/art/tagged.webp');
  await settle();
  assert.notEqual(sw.stores.get('card-lounge-dev').get(url), first);
});
