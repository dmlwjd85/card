// 버튼 연결(app-tools.js)을 아주 작은 가짜 화면으로 돌려 본다. 진짜 브라우저 확인을 대신하지는 못한다.
import test from 'node:test';
import assert from 'node:assert/strict';

const wait = (ms = 15) => new Promise((r) => setTimeout(r, ms));
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

class Target {
  #on = {};
  addEventListener(type, fn) { (this.#on[type] ||= []).push(fn); }
  emit(type, event = {}) { for (const fn of this.#on[type] || []) fn(event); return event; }
}
class El extends Target {
  textContent = '';
  hidden = false;
  disabled = false;
  children = [];
  attrs = new Set();
  #classes = new Set();
  classList = { toggle: (c, on) => (on ? this.#classes.add(c) : this.#classes.delete(c)), contains: (c) => this.#classes.has(c) };
  replaceChildren(...kids) { this.children = kids; }
  setAttribute(name) { this.attrs.add(name); }
  click() { this.emit('click'); }
}

// 가짜 화면을 차리고 initAppTools 를 부른다.
async function open({ ua = UA.android, version = 'abc1234', latest = { version: 'abc1234' }, standalone = false, online = true, justUpdated = false } = {}) {
  const ids = ['btn-install', 'btn-update', 'tool-msg', 'app-ver', 'install-help', 'install-help-title', 'install-help-steps'];
  const els = Object.fromEntries(ids.map((id) => [id, new El()]));
  const metas = { 'app-version': version, 'app-built': '2026-12-13T14:10:00Z' };
  const log = { fetches: [], reloads: 0, deleted: [], swUpdates: 0 };
  const net = { latest, online };
  const session = new Map(justUpdated ? [['card-lounge-updated', '1']] : []);
  const doc = Object.assign(new Target(), {
    visibilityState: 'visible',
    getElementById: (id) => els[id],
    querySelector: (sel) => { const name = sel.match(/name="([^"]+)"/)?.[1]; return name in metas ? { content: metas[name] } : null; },
    createElement: () => new El(),
  });
  const win = Object.assign(new Target(), { matchMedia: () => ({ matches: standalone }) });
  const globals = {
    document: doc,
    window: win,
    navigator: { userAgent: ua, maxTouchPoints: 5, serviceWorker: { getRegistration: async () => ({ update: async () => { log.swUpdates++; } }) } },
    location: { reload: () => { log.reloads++; } },
    sessionStorage: { getItem: (k) => session.get(k) ?? null, setItem: (k, v) => void session.set(k, v), removeItem: (k) => void session.delete(k) },
    caches: { keys: async () => ['card-lounge-old', 'bgw-cache'], delete: async (k) => void log.deleted.push(k) },
    fetch: async (url, init) => {
      log.fetches.push([String(url).replace(/\?t=\d+$/, ''), init?.cache]);
      if (!net.online) throw new TypeError('offline');
      return { ok: true, json: async () => net.latest };
    },
  };
  for (const [k, v] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const { initAppTools } = await import('./app-tools.js');
  initAppTools({ base: '/card/', pagePaths: ['/card/gostop/', '/card/geosang/'] });
  await wait();
  return { els, log, net, win, doc, session, msg: () => els['tool-msg'].textContent };
}

test('최신일 때: 두 버튼이 보이고, 업데이트를 누르면 이미 최신이라고 알려 준다', async () => {
  const p = await open();
  assert.equal(p.els['btn-install'].hidden, false);
  assert.match(p.els['app-ver'].textContent, /^버전 \d+월 \d+일 \d\d:\d\d$/);
  assert.equal(p.msg(), '');
  p.els['btn-update'].click();
  await wait();
  assert.match(p.msg(), /이미 최신 버전입니다/);
  assert.equal(p.log.reloads, 0);
  assert.equal(p.els['btn-update'].disabled, false);
});

test('새 버전이 있을 때: 열자마자 표시하고, 누르면 이 사이트 저장본만 비우고 화면을 새로 받아 다시 연다', async () => {
  const p = await open({ latest: { version: 'def5678' } });
  assert.equal(p.els['btn-update'].classList.contains('has-new'), true);
  assert.match(p.msg(), /새 버전이 나왔습니다/);
  assert.equal(p.log.reloads, 0, '누르기 전에는 바꾸지 않는다');
  p.els['btn-update'].click();
  await wait(40);
  assert.equal(p.log.reloads, 1);
  assert.equal(p.log.swUpdates, 1);
  assert.deepEqual(p.log.deleted, ['card-lounge-old']);
  assert.deepEqual(p.log.fetches.filter((f) => f[1] === 'reload').map((f) => f[0]), ['/card/', '/card/gostop/', '/card/geosang/']);
  assert.equal(p.session.get('card-lounge-updated'), '1');
});

test('업데이트로 다시 열린 뒤에는 결과를 알려 준다', async () => {
  let p = await open({ justUpdated: true });
  assert.equal(p.msg(), '최신 버전으로 바꿨습니다.');
  assert.equal(p.session.has('card-lounge-updated'), false);
  p = await open({ justUpdated: true, latest: { version: 'zzz9999' } });
  assert.match(p.msg(), /아직 도착하지 않았습니다/);
});

test('인터넷이 끊겼을 때: 조용히 있다가, 누르면 확인할 수 없다고 알려 준다', async () => {
  const p = await open({ online: false });
  assert.equal(p.msg(), '');
  p.els['btn-update'].click();
  await wait();
  assert.match(p.msg(), /지금은 확인할 수 없습니다/);
  assert.equal(p.els['btn-update'].disabled, false);
});

test('브라우저가 설치 창을 주면 버튼을 눌렀을 때 그 창을 띄운다', async () => {
  const p = await open();
  let prompted = 0;
  let prevented = false;
  p.win.emit('beforeinstallprompt', { preventDefault: () => { prevented = true; }, prompt: () => { prompted++; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.equal(prevented, true);
  p.els['btn-install'].click();
  await wait();
  assert.equal(prompted, 1);
  assert.equal(p.els['install-help'].attrs.has('open'), false);
  assert.match(p.msg(), /설치하는 중입니다/);
  p.win.emit('appinstalled');
  assert.equal(p.els['btn-install'].hidden, true);
  assert.match(p.msg(), /설치했습니다/);
});

test('설치 창을 닫으면 알려 주고, 다시 누르면 설치 방법을 보여 준다', async () => {
  const p = await open();
  p.win.emit('beforeinstallprompt', { preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  p.els['btn-install'].click();
  await wait();
  assert.match(p.msg(), /설치를 취소했습니다/);
  p.els['btn-install'].click();
  await wait();
  assert.equal(p.els['install-help'].attrs.has('open'), true);
  assert.equal(p.els['install-help-title'].textContent, '안드로이드에 설치하기');
});

test('아이폰 Safari 는 설치 창이 없으므로 설치 방법을 보여 준다', async () => {
  const p = await open({ ua: UA.iphone });
  p.els['btn-install'].click();
  await wait();
  assert.equal(p.els['install-help'].attrs.has('open'), true);
  assert.equal(p.els['install-help-title'].textContent, '아이폰·아이패드에 설치하기');
  assert.equal(p.els['install-help-steps'].children.length, 3);
});

test('이미 앱으로 열었으면 설치 버튼을 숨기고 업데이트 버튼만 둔다', async () => {
  const p = await open({ standalone: true });
  assert.equal(p.els['btn-install'].hidden, true);
  assert.equal(p.els['btn-update'].hidden, false);
});

test('화면에 들어가는 버튼 글자는 "앱으로 설치"와 "업데이트"이다', async () => {
  const { toolsHtml } = await import('./app-tools.js');
  assert.match(toolsHtml, />앱으로 설치</);
  assert.match(toolsHtml, />업데이트</);
});

test('설치 창을 띄웠는데 답이 오지 않으면(창이 안 보이는 환경) 알려 주고, 다시 누르면 설치 방법을 보여 준다', async () => {
  const p = await open();
  let prompted = 0;
  p.win.emit('beforeinstallprompt', { preventDefault() {}, prompt: () => { prompted++; }, userChoice: new Promise(() => {}) });
  p.els['btn-install'].click();
  await wait();
  assert.equal(prompted, 1);
  assert.match(p.msg(), /창이 보이지 않으면 버튼을 한 번 더/);
  // 브라우저가 설치 창 기회를 다시 주더라도, 기다리는 중의 두 번째 누름은 안내를 보여 준다.
  p.win.emit('beforeinstallprompt', { preventDefault() {}, prompt: () => { prompted++; }, userChoice: new Promise(() => {}) });
  p.els['btn-install'].click();
  await wait();
  assert.equal(prompted, 1);
  assert.equal(p.els['install-help'].attrs.has('open'), true);
});

test('설치 창을 띄우다 실패하면 바로 설치 방법을 보여 준다', async () => {
  const p = await open();
  p.win.emit('beforeinstallprompt', { preventDefault() {}, prompt: () => { throw new Error('막힘'); }, userChoice: new Promise(() => {}) });
  p.els['btn-install'].click();
  await wait();
  assert.equal(p.els['install-help'].attrs.has('open'), true);
});
