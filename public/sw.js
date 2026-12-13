// 카드게임 라운지 서비스 워커: 앱으로 설치했을 때 인터넷이 끊겨도 이미 본 화면이 열리게 한다.
// 범위는 /card/ 안쪽뿐이다. 같은 주소(dmlwjd85.github.io)의 다른 사이트(보드게임월드 등)는 건드리지 않는다.
const VERSION = 'dev'; // 배포할 때 scripts/stamp-version.mjs 가 이 값을 실제 버전으로 바꾼다.
const PREFIX = 'card-lounge-';
const CACHE = PREFIX + VERSION;
// Vite가 내용에 따라 이름을 붙인 파일(assets/이름-해시.확장자)은 내용이 바뀌면 이름도 바뀌므로 저장본을 먼저 쓴다.
const HASHED = /\/assets\/[^/]+-[\w-]{8,}\.\w+$/;
const scopePath = () => new URL(self.registration.scope).pathname;

self.addEventListener('install', () => {
  // 새 버전은 기다리지 않고 바로 일하게 한다. (화면 파일은 항상 인터넷에서 먼저 받으므로 섞일 걱정이 없다.)
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // 이 사이트가 만든 옛 저장소만 지운다. 다른 사이트의 저장소는 그대로 둔다.
      await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

const storable = (res) => res && res.status === 200 && res.type === 'basic' && !res.redirected;

// 화면을 여는 요청은 주소 뒤의 ?값(초대 방 번호 등)을 떼고 저장해서 쌓이지 않게 한다.
const keyOf = (req) => {
  if (req.mode !== 'navigate') return req;
  const url = new URL(req.url);
  return url.origin + url.pathname;
};

async function save(req, res) {
  try {
    const cache = await caches.open(CACHE);
    const key = keyOf(req);
    // 내용이 그대로면(ETag 같음) 다시 쓰지 않는다. 큰 그림·소리 파일을 올 때마다 새로 쓰지 않기 위해서다.
    const tag = res.headers.get('etag');
    if (tag) {
      const old = await cache.match(key);
      if (old && old.headers.get('etag') === tag) return;
    }
    await cache.put(key, res);
  } catch {
    // 저장 공간이 모자라면 저장만 건너뛴다. 화면은 그대로 보인다.
  }
}

// 인터넷 먼저: 연결되어 있으면 서비스 워커가 없을 때와 똑같이 받고, 끊겼을 때만 저장본을 쓴다.
async function networkFirst(req, keepAlive) {
  try {
    const res = await fetch(req);
    if (storable(res)) keepAlive(save(req, res.clone()));
    return res;
  } catch (err) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(keyOf(req));
    if (hit) return hit;
    throw err;
  }
}

// 저장본 먼저: 이름에 해시가 붙은 파일에만 쓴다.
async function cacheFirst(req, keepAlive) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (storable(res)) keepAlive(save(req, res.clone()));
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 온라인 방(Firebase) 등 바깥 주소는 손대지 않는다.
  if (!url.pathname.startsWith(scopePath())) return;
  if (req.headers.has('range')) return; // 소리 파일의 부분 요청은 브라우저에 맡긴다.
  if (url.pathname.endsWith('/version.json')) return; // 버전 확인은 항상 인터넷에서 새로 받는다.
  const keepAlive = (p) => event.waitUntil(p); // 저장이 끝날 때까지 서비스 워커가 꺼지지 않게 한다.
  event.respondWith(HASHED.test(url.pathname) ? cacheFirst(req, keepAlive) : networkFirst(req, keepAlive));
});
