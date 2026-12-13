import { NOBLE_LORE, NOBLE_NAMES, nobleFull, nobleIndex } from '../art';
import { sfx, speak, sting, stopSting, stopVoice, voice, type Voice } from '../audio';
import { court } from '../game/daehaengsu';

const BASE = import.meta.env.BASE_URL ?? '/';

/**
 * 귀인 등장 장면. 판 화면(morphdom) 바깥 body에 따로 띄우고, 눌러서 넘길 수 있다.
 * 둘이 겹치면 줄을 세워 하나씩.
 */
interface Scene {
  noble: string;
  owner: string;
  mine: boolean;
}

/** 화면에 그릴 것 (귀인·측근 같은 틀) */
interface Shot {
  img: string;
  name: string;
  seal: string;
  title: string;
  line: string;
  voice: Voice;
  herald: string;
  verb: string;
  fame: number;
  owner: string;
  mine: boolean;
  /** 여정 장면(첫 장면·신분 오름): 방문 줄 대신 이 글 한 줄 */
  story?: string;
}

const queue: Shot[] = [];
let playing = false;

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);

export function nobleScene(scene: Scene) {
  const n = nobleIndex(scene.noble);
  if (n < 0) return;
  const lore = NOBLE_LORE[n];
  queue.push({
    img: nobleFull(scene.noble),
    name: NOBLE_NAMES[n],
    seal: lore.seal,
    title: lore.title,
    line: lore.line,
    voice: `noble-${n}`,
    herald: '귀인 납시오',
    verb: '방문',
    fame: 3,
    owner: scene.owner,
    mine: scene.mine,
  });
  void warm(queue[queue.length - 1].img);
  if (!playing) next();
}

/**
 * 조선 대행수 측근 대사 (일레븐랩스). 귀인 그림과 겹치는 측근은 그 귀인 목소리를 그대로,
 * 자리와 말이 맞지 않던 측근은 court-<id>.mp3 로 새로 녹음했다.
 */
export const COURT_LORE: Record<string, { seal: string; title: string; line: string; voice: Voice }> = {
  seja: { seal: '世', title: '조선의 내일', line: NOBLE_LORE[9].line, voice: 'noble-9' },
  jejo: { seal: '宮', title: '수라간의 안주인', line: NOBLE_LORE[6].line, voice: 'noble-6' },
  byeong: { seal: '兵', title: '팔도 군사의 우두머리', line: NOBLE_LORE[8].line, voice: 'noble-8' },
  daebi: { seal: '慈', title: '궐의 큰 어른', line: '이 궐의 큰 어른으로서 이르노니, 그대의 정성은 내 오래 기억하겠소.', voice: 'court-daebi' },
  doseung: { seal: '承', title: '전하의 붓', line: '전하께 올릴 장계에 그대의 이름을 먼저 적겠소. 이 도승지가 약조하오.', voice: 'court-doseung' },
  yejo: { seal: '禮', title: '나라의 잔치를 여는 손', line: '예를 아는 상인이로군. 나라의 잔치마다 그대의 물산을 쓰리다.', voice: 'court-yejo' },
  hojo: { seal: '戶', title: '나라 곳간의 열쇠', line: '나라 곳간을 맡은 몸이오. 셈이 이리 바른 장부는 처음 보는구려.', voice: 'court-hojo' },
  sangseon: { seal: '內', title: '궐 안의 귀', line: '궐 안의 소문은 이 상선의 귀를 먼저 지나지요. 다음 장날 소식, 슬쩍 일러 드리리다.', voice: 'court-sangseon' },
  yeong: { seal: '領', title: '백관의 으뜸', line: NOBLE_LORE[5].line, voice: 'noble-5' },
  jwa: { seal: '左', title: '팔도를 살핀 눈', line: '팔도를 두루 살펴 왔소. 그대만 한 상단은 없더이다. 이 좌의정이 힘을 보태리다.', voice: 'court-jwa' },
  u: { seal: '右', title: '조정의 저울', line: '허허허! 장부가 반듯하니 사람도 반듯하구려. 이 우의정, 조정에서 그대의 편에 서겠소.', voice: 'noble-10' },
  jungjeon: { seal: '坤', title: '나라의 어머니', line: '그대의 이름이 궁궐 담장을 넘어왔습니다. 이 나라의 살림, 그대에게 맡겨도 되겠지요?', voice: 'noble-11' },
};

/** 측근에게 줄을 댔을 때 */
export function courtScene(id: string, owner: string, mine: boolean, fame: number) {
  const c = court(id);
  const lore = COURT_LORE[id];
  if (!lore) return;
  queue.push({
    img: `${BASE}art/noble-full-${c.portrait}.webp`,
    name: c.title,
    seal: lore.seal,
    title: lore.title,
    line: lore.line,
    voice: lore.voice,
    herald: '줄을 대었소',
    verb: '줄대기',
    fame,
    owner,
    mine,
  });
  void warm(queue[queue.length - 1].img);
  if (!playing) next();
}

/** 여정 장면: 판을 여는 첫 장면, 신분이 오르는 장면 */
export function storyScene(o: { img: string; herald: string; name: string; seal: string; title: string; line: string; story: string; voice: Voice }) {
  queue.push({ ...o, verb: '여정', fame: 0, owner: '', mine: true });
  void warm(queue[queue.length - 1].img);
  if (!playing) next();
}

/** 귀인·측근 장면이 나오는 중인지 (그동안 AI 차례를 멈춘다) */
export function scenePlaying(): boolean {
  return playing || queue.length > 0;
}

/** 판을 나가면 남은 장면을 치운다 */
export function clearScenes() {
  queue.length = 0;
  document.querySelectorAll('.ns').forEach((el) => el.remove());
  stopSting(0.3);
  playing = false;
}

/**
 * 장면 그림을 미리 받아서 풀어 둔다. 그림이 준비된 뒤에 장면을 열어야, 느린 기기에서
 * 소리와 글만 지나가고 그림은 끝날 때쯤에야 뜨는 일이 없다. 너무 오래 걸리면(1.8초) 그냥 연다.
 */
const warmed = new Map<string, Promise<void>>();
export function warm(src: string): Promise<void> {
  let job = warmed.get(src);
  if (!job) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    job = (typeof img.decode === 'function' ? img.decode() : Promise.resolve()).catch(() => undefined);
    warmed.set(src, job);
  }
  return job;
}

function next() {
  const scene = queue.shift();
  if (!scene) {
    playing = false;
    return;
  }
  playing = true;
  void Promise.race([warm(scene.img), new Promise((r) => setTimeout(r, 1800))]).then(() => {
    // 기다리는 사이 판을 나갔으면(clearScenes) 열지 않는다
    if (playing) show(scene);
  });
}

function dust(): string {
  return Array.from({ length: 8 }, (_, i) => {
    const x = (i * 37) % 100;
    const d = ((i * 53) % 30) / 10;
    const s = 3 + ((i * 7) % 5);
    return `<i style="--x:${x}%;--d:${d}s;--s:${s}px"></i>`;
  }).join('');
}

/** 대사를 한 문장에 한 줄로. 긴 문장은 쉼표에서 한 번 더 끊는다 */
export function lineBreaks(line: string, max = 18): string {
  return line
    .split(/(?<=[.!?…])\s+/)
    .flatMap((s) => {
      if ([...s].length <= max || !s.includes(', ')) return [s];
      // 가운데에 가장 가까운 쉼표에서 끊기
      const mid = s.length / 2;
      let best = -1;
      for (let i = s.indexOf(', '); i >= 0; i = s.indexOf(', ', i + 1)) {
        if (best < 0 || Math.abs(i - mid) < Math.abs(best - mid)) best = i;
      }
      return [s.slice(0, best + 1), s.slice(best + 2)];
    })
    .join('\n');
}

function show(scene: Shot) {
  const lore = scene;
  const text = lineBreaks(lore.line);
  const name = scene.name;
  const court = scene.verb === '줄대기';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = `ns${scene.mine ? ' mine' : ''}${scene.story ? ' story' : ''}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `${name} 등장`);
  el.innerHTML = `
    <div class="ns-glow"></div>
    <div class="ns-rays"></div>
    <img class="ns-fig" src="${scene.img}" alt="" />
    <div class="ns-dust" aria-hidden="true">${dust()}</div>
    <div class="ns-bar top"></div><div class="ns-bar bottom"></div>
    <div class="ns-text">
      <p class="ns-herald">${scene.herald}</p>
      <div class="ns-namerow"><h2 class="ns-name">${esc(name)}</h2><span class="ns-seal" aria-hidden="true">${lore.seal}</span></div>
      <p class="ns-title">${esc(lore.title)}</p>
      ${
        scene.story
          ? `<p class="ns-owner ns-story"><b>${esc(scene.story)}</b></p>`
          : `      <div class="ns-visit" aria-label="${court ? `${scene.mine ? '내' : esc(scene.owner)}가 ${esc(name)}에게 줄을 댐` : `${esc(name)}이(가) ${scene.mine ? '나' : esc(scene.owner)}를 방문`}">
        <span class="ns-visit-label">${scene.verb}</span>
        ${
          court
            ? `<span class="ns-from">${scene.mine ? '나의 상단' : `${esc(scene.owner)}의 상단`}</span><span class="ns-arrow" aria-hidden="true">▶</span><span class="ns-to">${esc(name)}</span>`
            : `<span class="ns-from">${esc(name)}</span><span class="ns-arrow" aria-hidden="true">▶</span><span class="ns-to">${scene.mine ? '나의 상단' : `${esc(scene.owner)}의 상단`}</span>`
        }
      </div>
      <p class="ns-owner">${court ? (scene.mine ? '내가 줄을 댄 측근이에요' : `${esc(scene.owner)}가 줄을 댔어요`) : scene.mine ? '내가 영입한 귀인이에요' : `${esc(scene.owner)}에게 찾아왔어요`} <b>명성 +${scene.fame}</b></p>`
      }
    </div>
    <div class="ns-line"><p></p></div>
    <p class="ns-skip">눌러서 넘기기</p>`;
  document.body.appendChild(el);

  const lineEl = el.querySelector<HTMLParagraphElement>('.ns-line p')!;
  let typing: ReturnType<typeof setInterval> | null = null;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;
  let done = false;

  const finish = () => {
    if (done) return;
    done = true;
    if (typing) clearInterval(typing);
    if (closeTimer) clearTimeout(closeTimer);
    lineEl.textContent = text;
    stopSting(1.2);
    el.classList.add('out');
    setTimeout(() => {
      el.remove();
      next();
    }, reduce ? 0 : 450);
  };
  el.addEventListener('click', () => {
    stopVoice();
    finish();
  });

  void sfx('noble', 0.6);
  void sting('noble');
  // 낙관이 찍히고 초상이 들어온 뒤 대사
  if (court) void voice('dh-line', 0.1, 2);
  const lineAt = reduce ? 0 : court ? 2300 : scene.story ? 900 : 1300;
  setTimeout(async () => {
    if (done) return;
    // 앞 대사가 끝날 때까지 기다렸다면 그만큼 늦게 글자를 친다 (소리와 글자를 맞춘다)
    const { secs, wait } = await speak(scene.voice, 0, 2);
    if (wait > 0.05) await new Promise((r) => setTimeout(r, wait * 1000));
    if (done) return;
    const span = (secs || Math.max(2.6, lore.line.length * 0.09)) * 1000;
    if (reduce) lineEl.textContent = text;
    else {
      const chars = [...text];
      let i = 0;
      const step = Math.max(22, (span * 0.85) / chars.length);
      typing = setInterval(() => {
        i += 1;
        lineEl.textContent = chars.slice(0, i).join('');
        if (i >= chars.length && typing) clearInterval(typing);
      }, step);
    }
    closeTimer = setTimeout(finish, span + 1100);
  }, lineAt);
}
