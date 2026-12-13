// 첫 화면의 "앱으로 설치"와 "업데이트" 버튼. 판단은 app-logic.js 에, 화면 다루기는 여기에 둔다.
import { compareVersion, detectPlatform, formatBuilt, installGuide } from './app-logic.js';

const CACHE_PREFIX = 'card-lounge-'; // public/sw.js 의 PREFIX 와 같아야 한다.
const UPDATED_FLAG = 'card-lounge-updated';
const RECHECK_MS = 5 * 60 * 1000;

// 제목 아래에 들어가는 버튼 줄
export const toolsHtml = `
  <div class="apptools">
    <button type="button" class="tool" id="btn-install">앱으로 설치</button>
    <button type="button" class="tool" id="btn-update">업데이트</button>
  </div>
  <p class="toolmsg" id="tool-msg" role="status" aria-live="polite"></p>`;

// 설치 창을 바로 띄울 수 없는 브라우저용 안내 창
export const helpHtml = `
  <dialog class="help" id="install-help" aria-labelledby="install-help-title">
    <h2 id="install-help-title"></h2>
    <ol id="install-help-steps"></ol>
    <form method="dialog"><button type="submit" class="tool">닫기</button></form>
  </dialog>`;

const $ = (id) => document.getElementById(id);
const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content || '';
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

// base: 사이트 기본 경로(/card/). pagePaths: 업데이트할 때 함께 새로 받을 화면 주소들(각 게임 첫 화면).
export function initAppTools({ base, pagePaths = [] }) {
  const installBtn = $('btn-install');
  const updateBtn = $('btn-update');
  const msg = $('tool-msg');
  const say = (text) => { msg.textContent = text; };
  const myVersion = meta('app-version');
  const built = formatBuilt(meta('app-built'));
  if (built && $('app-ver')) {
    $('app-ver').textContent = `버전 ${built}`;
    $('app-ver').hidden = false;
  }

  // ── 앱으로 설치 ──
  let promptEvent = null;
  if (isStandalone()) installBtn.hidden = true; // 이미 앱으로 열었으면 설치 버튼은 필요 없다.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // 브라우저가 알아서 띄우는 작은 알림 대신 버튼을 눌렀을 때 띄운다.
    promptEvent = e;
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    installBtn.hidden = true;
    say('설치했습니다. 홈 화면의 "카드게임 라운지" 아이콘으로 열 수 있습니다.');
  });
  const showGuide = () => {
    const guide = installGuide(detectPlatform(navigator.userAgent, navigator.maxTouchPoints));
    $('install-help-title').textContent = guide.title;
    $('install-help-steps').replaceChildren(
      ...guide.steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })),
    );
    const dialog = $('install-help');
    if (dialog.open) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  };
  // 설치 창을 띄워 놓고 답을 기다리는 동안 true. 창이 안 보이는 환경에서 버튼이 먹통처럼 보이지 않게,
  // 기다리는 중에 다시 누르면 설치 방법 안내를 보여 준다.
  let waitingChoice = false;
  installBtn.addEventListener('click', () => {
    if (!promptEvent || waitingChoice) {
      waitingChoice = false;
      showGuide();
      return;
    }
    const e = promptEvent;
    promptEvent = null; // 설치 창은 한 번만 띄울 수 있다.
    waitingChoice = true;
    say('설치 창을 띄웠습니다. 창이 보이지 않으면 버튼을 한 번 더 눌러 주세요.');
    Promise.resolve()
      .then(() => e.prompt())
      .then(() => e.userChoice)
      .then((choice) => {
        waitingChoice = false;
        say(choice?.outcome === 'accepted'
          ? '설치하는 중입니다. 잠시 뒤 홈 화면에 아이콘이 생깁니다.'
          : '설치를 취소했습니다. 버튼을 다시 누르면 설치 방법을 볼 수 있습니다.');
      })
      .catch(() => {
        // 설치 창을 띄우지 못하면 설치 방법 안내로 넘어간다.
        waitingChoice = false;
        showGuide();
      });
  });

  // ── 업데이트 ──
  const fetchLatest = async () => {
    const res = await fetch(`${base}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`version.json ${res.status}`);
    return res.json();
  };

  const applyUpdate = async () => {
    // 1) 서비스 워커를 새 버전으로 2) 이 사이트의 저장본을 비우고 3) 화면 파일을 새로 받은 뒤 4) 다시 연다.
    try {
      const reg = await navigator.serviceWorker?.getRegistration(base);
      await reg?.update();
    } catch { /* 서비스 워커가 없어도 계속한다. */ }
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k)));
    } catch { /* 저장소를 못 쓰는 브라우저도 계속한다. */ }
    await Promise.all([base, ...pagePaths].map((u) => fetch(u, { cache: 'reload' }).catch(() => {})));
    try { sessionStorage.setItem(UPDATED_FLAG, '1'); } catch { /* 표시를 못 남겨도 계속한다. */ }
    location.reload();
  };

  const markNew = (on) => updateBtn.classList.toggle('has-new', on);

  updateBtn.addEventListener('click', async () => {
    updateBtn.disabled = true;
    say('새 버전이 있는지 확인하는 중…');
    try {
      const state = compareVersion(myVersion, await fetchLatest());
      if (state === 'new') {
        say('새 버전을 받는 중…');
        await applyUpdate();
        return;
      }
      markNew(false);
      say(state === 'same'
        ? `이미 최신 버전입니다.${built ? ` (${built} 판)` : ''}`
        : '버전 정보를 확인할 수 없습니다. 잠시 뒤에 다시 눌러 주세요.');
    } catch {
      say('지금은 확인할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.');
    }
    updateBtn.disabled = false;
  });

  // 열었을 때와 다시 돌아왔을 때 조용히 확인해서, 새 버전이 있으면 버튼에 표시만 한다. 바꾸는 것은 눌렀을 때만.
  let lastCheck = 0;
  const quietCheck = async () => {
    if (Date.now() - lastCheck < RECHECK_MS) return;
    lastCheck = Date.now();
    let justUpdated = false;
    try {
      justUpdated = sessionStorage.getItem(UPDATED_FLAG) === '1';
      sessionStorage.removeItem(UPDATED_FLAG);
    } catch { /* 표시를 못 읽으면 건너뛴다. */ }
    try {
      const state = compareVersion(myVersion, await fetchLatest());
      markNew(state === 'new');
      if (justUpdated && state === 'same') {
        say('최신 버전으로 바꿨습니다.');
      } else if (justUpdated && state === 'new') {
        say('새 버전이 아직 도착하지 않았습니다. 1~2분 뒤에 "업데이트"를 다시 눌러 주세요.');
      } else if (state === 'new') {
        say('새 버전이 나왔습니다. "업데이트"를 누르면 바로 바뀝니다.');
      }
    } catch { /* 인터넷이 끊겼으면 조용히 넘어간다. */ }
  };
  quietCheck();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') quietCheck();
  });
}
