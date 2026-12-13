/**
 * 효과음·안내 음성. Web Audio 하나로 튼다(아이폰도 첫 터치 뒤에는 막히지 않게).
 * 효과음: public/sfx/*.mp3 (CC0 실제 녹음), 음성: public/voice/*.mp3
 */
const BASE = import.meta.env.BASE_URL ?? '/';
const KEY = 'gems-sound';

export type Sfx = 'pick' | 'take' | 'buy' | 'pay' | 'reserve' | 'discard' | 'noble' | 'turn' | 'last' | 'win' | 'error' | 'shuffle';
export type Voice = 'start' | 'my_turn' | 'noble' | 'last' | 'last_16' | 'last_21' | 'heavy' | 'big_shop' | 'win' | 'lose' | 'tv_end' | `noble-${number}` | `mk-${number}` | `${'tk' | 'rv' | 'bs' | 'bb'}-${number}` | `jd-${number}` | `court-${string}` | `dh-rank-${number}` | `dh-from-${number}` | 'dh-king' | 'dh-line' | 'dh-full' | 'dh-tax' | 'dh-pick' | 'dh-start' | 'dh-win' | 'dh-tv-end';

/** 장터 상인 대사 (일레븐랩스): mk-1~4·13~20 내 차례, 나머지 남의 차례 */
export const MARKET_LINES: Record<number, string> = {
  1: '어서 옵쇼~!',
  2: '나리, 골라 보시지요!',
  3: '자, 이번엔 나리 차례요!',
  4: '좋은 물건 막 들어왔습니다요~',
  5: '골라 골라~ 싸다 싸!',
  6: '구경은 공짜요, 공짜!',
  7: '자, 다음 손님!',
  8: '떨이요, 떨이~!',
  9: '흥정은 붙이고 싸움은 말리랬소!',
  10: '엿 사려~ 엿!',
  11: '오늘 장 좋습니다요~',
  12: '에누리는 없소이다!',
  13: '나리, 오늘은 청자 한 점 어떠십니까?',
  14: '귀한 홍삼 들어왔습니다요, 나리!',
  15: '나리 차례요~ 천천히 고르시지요.',
  16: '객주 나리, 물건 보러 오셨습니까?',
  17: '엽전 두둑하신 나리 오셨네!',
  18: '나리, 육의전 큰 가게 하나 들이시지요!',
  19: '자자, 나리 봇짐 좀 채워 보시지요!',
  20: '단골 나리 오셨다~ 자리 비켜라!',
  21: '강진 청자요, 비췻빛이 곱소~',
  22: '개성 홍삼이요, 기운이 펄펄~!',
  23: '안성 유기요, 안성맞춤이오!',
  24: '전주 한지요, 천 년을 가오~',
  25: '해주 먹이요, 향이 그윽하오!',
  26: '엽전 세는 소리 좋다~ 짤랑짤랑!',
  27: '육의전 물건은 값부터 다르오!',
  28: '객주에 짐 풀고 가시오~',
  29: '장터 구경 한번 하고 가시오~',
  30: '놋그릇 사려~ 놋그릇!',
  31: '홍삼 한 뿌리에 엽전 닷 냥이오!',
  32: '청자 깨질라, 살살 다루시오!',
  33: '한지 한 묶음 덤으로 드리리다~',
  34: '먹 갈 줄 아는 양반은 다 사 가오!',
  35: '보부상 행차요, 길 비키시오~',
  36: '찜해 두면 임자 있는 물건이오!',
  37: '자, 물건 떨어지기 전에 오시오!',
  38: '이 집 유기 광 좀 보소~',
  39: '흥정 잘하면 덤이 있소!',
  40: '귀한 분이 장에 납신다는 소문이 있소~',
  41: '큰손 오셨다! 객주가 들썩하오!',
  42: '어허, 그 값엔 못 주오!',
};
const mk = (ns: number[]): Voice[] => ns.map((n) => `mk-${n}` as Voice);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const MARKET_MINE: Voice[] = mk([...range(1, 4), ...range(13, 20)]);
export const MARKET_OTHER: Voice[] = mk([...range(5, 12), ...range(21, 42)]);

/**
 * 방금 한 일에 맞춘 물건 대사 (일레븐랩스). 색 번호 0~4 = 청자·홍삼·유기·한지·먹
 * tk 물산 가져갈 때 · rv 찜할 때 · bs 장터·객주 가게 들일 때 · bb 육의전 가게 들일 때
 */
export const ITEM_LINES: Record<string, string> = {
  'tk-0': '청자 챙기셨소? 눈이 높으시구려!',
  'tk-1': '홍삼 들고 가시오? 기운이 펄펄 나겠소!',
  'tk-2': '유기 챙기셨네~ 반짝반짝하오!',
  'tk-3': '한지 한 묶음 가져가시오~ 가볍기도 하지!',
  'tk-4': '먹 챙기셨소? 글 좀 쓰시는 양반이구려!',
  'rv-0': '청자 가게에 찜하셨구려~ 임자 생겼소!',
  'rv-1': '홍삼 가게에 찜하셨구려~ 딴 사람은 손대지 마시오!',
  'rv-2': '유기 가게에 찜하셨구려~ 꼭 들이셔야 하오!',
  'rv-3': '한지 가게에 찜하셨구려~ 약조는 지키셔야지!',
  'rv-4': '먹 가게에 찜하셨구려~ 못 들이면 손해요!',
  'bs-0': '청자 가게 문 열었소! 비췻빛이 곱구려!',
  'bs-1': '홍삼 가게 문 열었소! 손님 줄 서겠소!',
  'bs-2': '유기 가게 들이셨소! 놋그릇 소리 좋다~',
  'bs-3': '한지 가게 들이셨소! 종이 냄새 좋구려!',
  'bs-4': '먹 가게 들이셨소! 선비들 몰려오겠소!',
  'bb-0': '육의전 청자전이오! 임금님 상에 오를 물건이오!',
  'bb-1': '육의전 홍삼전이오! 팔도에서 으뜸이오!',
  'bb-2': '육의전 유기전이오! 대궐 그릇이 다 여기서 나오오!',
  'bb-3': '육의전 지전이오! 나랏일 문서가 다 이 종이요!',
  'bb-4': '육의전 먹전이오! 명필들이 다 찾는 먹이오!',
};

export const VOICE_LINES: Record<Voice, string> = {
  start: '자, 장이 섰습니다. 팔도 제일의 거상이 되어 보시지요.',
  my_turn: '나리, 차례이옵니다.',
  noble: '귀한 손님께서 찾아오셨습니다!',
  last: '명성 열다섯에 이른 이가 나왔습니다. 이번 바퀴가 마지막이옵니다.',
  last_16: '명성 열여섯에 이른 이가 나왔습니다. 이번 바퀴가 마지막이옵니다.',
  last_21: '명성 스물하나에 이른 이가 나왔습니다. 이번 바퀴가 마지막이옵니다.',
  heavy: '봇짐이 무겁사옵니다. 물산을 열 개로 덜어 내시지요.',
  big_shop: '육의전에 가게를 내셨습니다. 장안이 떠들썩하겠군요!',
  win: '경하드립니다! 조선 제일의 거상이 되셨습니다.',
  lose: '아쉽사옵니다. 다음 장날을 기약하시지요.',
  tv_end: '장이 파했습니다. 오늘의 거상을 모시겠습니다.',
  // 조선 대행수
  'dh-line': '줄을 대었소! 명성이 오르오!',
  'dh-full': '그 자리는 이미 다 찼소.',
  'dh-tax': '관아에서 세금을 걷어 가오!',
  'dh-pick': '육의전 추천이오! 이번 바퀴가 마지막이오!',
  'dh-king': '임금께서 부르시오! 이번 바퀴를 끝으로 대행수를 정하오!',
  'dh-start': '팔도 상인이 한양에 모였습니다. 육의전 대행수 자리를 노려 보시지요.',
  'dh-win': '경하드립니다! 육의전의 대행수가 되셨습니다.',
  'dh-tv-end': '장이 파했습니다. 오늘의 대행수를 모시겠습니다.',
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** 소리 갈래별 크기: 배경 음악 · 말소리 · 효과음 (0~1, 기기에 저장) */
export type VolKind = 'bgm' | 'voice' | 'sfx';
const VOL_KEY: Record<VolKind, string> = { bgm: 'gems-vol-bgm', voice: 'gems-vol-voice', sfx: 'gems-vol-sfx' };
const buses: Partial<Record<VolKind, GainNode>> = {};

export function volume(kind: VolKind): number {
  try {
    const v = Number(localStorage.getItem(VOL_KEY[kind]));
    return localStorage.getItem(VOL_KEY[kind]) === null || !Number.isFinite(v) ? 1 : Math.min(1, Math.max(0, v));
  } catch {
    return 1;
  }
}

export function setVolume(kind: VolKind, v: number) {
  const val = Math.min(1, Math.max(0, v));
  try {
    localStorage.setItem(VOL_KEY[kind], String(val));
  } catch {
    /* 사생활 보호 모드 */
  }
  const g = buses[kind];
  if (g && ctx) g.gain.setTargetAtTime(val, ctx.currentTime, 0.03);
}

function bus(kind: VolKind): GainNode | null {
  return buses[kind] ?? null;
}
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let duckUntil = 0;

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

const VOICE_KEY = 'gems-voice';

/** 말소리(대사)만 따로 켜고 끈다. 효과음·배경음은 그대로 */
export function voiceOn(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setVoiceOn(on: boolean) {
  try {
    localStorage.setItem(VOICE_KEY, on ? '1' : '0');
  } catch {
    /* 사생활 보호 모드 */
  }
  if (!on) stopVoice();
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* 사생활 보호 모드 */
  }
  if (!on) {
    stopVoice();
    stopBgm(0.3);
  } else if (bgmName) {
    const name = bgmName;
    bgmName = '';
    void playBgm(name);
  }
}

function context(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  for (const k of ['bgm', 'voice', 'sfx'] as VolKind[]) {
    const g = ctx.createGain();
    g.gain.value = volume(k);
    g.connect(master);
    buses[k] = g;
  }
  return ctx;
}

/** 화면이 안 보이는 중(잠금화면·앱 전환·탭 바꿈)인지 */
let pageHidden = false;
let unlocked = false;

/** 소리가 멈춰 있으면 깨운다. 화면이 안 보이는 동안에는 깨우지 않는다 */
function wake(c: AudioContext) {
  if (c.state !== 'running' && !pageHidden) void c.resume();
}

/**
 * 화면이 안 보이면 모든 소리(배경음악·효과음·음성)를 멈추고,
 * 다시 보이면 (소리가 켜져 있을 때만) 멈춘 자리부터 이어서 튼다.
 */
export function setPageHidden(hidden: boolean) {
  if (hidden === pageHidden) return;
  pageHidden = hidden;
  const c = ctx;
  if (!c) return;
  if (hidden) {
    if (c.state === 'running') void c.suspend();
  } else if (unlocked && soundOn()) {
    void c.resume();
  }
}

/** 화면 가림 감시를 건다 (한 번만) */
let watching = false;
export function watchPageVisibility() {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  const sync = () => setPageHidden(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => setPageHidden(true));
  window.addEventListener('pageshow', sync);
  sync();
}

/** 첫 터치 때 불러 소리를 풀어 둔다(아이폰 정책) */
export function unlockAudio() {
  const c = context();
  if (!c) return;
  unlocked = true;
  wake(c);
  // 빈 소리 한 번
  const b = c.createBuffer(1, 1, 22050);
  const s = c.createBufferSource();
  s.buffer = b;
  s.connect(c.destination);
  s.start(0);
}

function load(url: string): Promise<AudioBuffer | null> {
  const c = context();
  if (!c) return Promise.resolve(null);
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .catch(() => {
        // 없는 파일은 다시 받지 않는다(배경 음악·음성이 아직 없을 때 화면마다 요청하지 않게)
        return null;
      });
    buffers.set(url, p);
  }
  return p;
}

// ---------- 배경 음악 (public/bgm/*.mp3, 없으면 조용히 넘어간다) ----------
let bgmSource: AudioBufferSourceNode | null = null;
let bgmGain: GainNode | null = null;
let bgmName = '';
/** 불러오는 중인 곡 이름: 같은 곡을 또 부르면 두 번째는 그냥 넘긴다 */
let bgmLoading = '';
/** 곡을 바꾸거나 멈출 때마다 올라가는 번호: 늦게 도착한 옛 요청은 이 번호가 달라서 버려진다 */
let bgmTicket = 0;
const BGM_VOLUME = 0.32;

export async function playBgm(name: string) {
  // 이미 그 곡이 나오고 있거나 불러오는 중이면 또 틀지 않는다 (화면이 다시 그려질 때마다 불리기 때문)
  if (bgmName === name && (bgmSource || bgmLoading === name)) return;
  bgmName = name;
  stopBgm(0.8);
  if (!soundOn()) return;
  const c = context();
  if (!c || !master) return;
  const ticket = ++bgmTicket;
  bgmLoading = name;
  const buf = await load(`${BASE}bgm/${name}.mp3`);
  if (ticket !== bgmTicket) return; // 그 사이 다른 곡·정지 요청이 왔다
  bgmLoading = '';
  if (!buf || bgmName !== name || !soundOn()) return;
  const src = c.createBufferSource();
  const g = c.createGain();
  src.buffer = buf;
  src.loop = name !== 'finale'; // 끝 음악은 한 번만
  g.gain.setValueAtTime(0, c.currentTime);
  g.gain.linearRampToValueAtTime(BGM_VOLUME, c.currentTime + 1.5);
  src.connect(g).connect(bus('bgm') ?? master);
  src.start();
  bgmSource = src;
  bgmGain = g;
}

export function stopBgm(fade = 0.6) {
  bgmTicket += 1; // 불러오는 중이던 곡도 취소
  bgmLoading = '';
  const c = ctx;
  const src = bgmSource;
  const g = bgmGain;
  bgmSource = null;
  bgmGain = null;
  if (!c || !src || !g) return;
  g.gain.cancelScheduledValues(c.currentTime);
  g.gain.setValueAtTime(g.gain.value, c.currentTime);
  g.gain.linearRampToValueAtTime(0, c.currentTime + fade);
  try {
    src.stop(c.currentTime + fade + 0.05);
  } catch {
    /* 이미 멈춤 */
  }
}

// ---------- 짧은 장면 음악 (귀인 등장 등): 한 번만, 그동안 배경 음악은 거의 끈다 ----------
let stingSource: AudioBufferSourceNode | null = null;
let stingGain: GainNode | null = null;
const STING_VOLUME = 0.55;

export async function sting(name: string): Promise<number> {
  if (!soundOn() || pageHidden) return 0;
  const c = context();
  if (!c || !master) return 0;
  wake(c);
  const buf = await load(`${BASE}bgm/sting-${name}.mp3`);
  if (!buf) return 0;
  stopSting(0.2);
  const src = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = STING_VOLUME;
  src.buffer = buf;
  src.connect(g).connect(bus('bgm') ?? master);
  src.start();
  stingSource = src;
  stingGain = g;
  if (bgmGain) {
    const bg = bgmGain.gain;
    bg.cancelScheduledValues(c.currentTime);
    bg.setValueAtTime(bg.value, c.currentTime);
    bg.linearRampToValueAtTime(BGM_VOLUME * 0.08, c.currentTime + 0.4);
    bg.setValueAtTime(BGM_VOLUME * 0.08, c.currentTime + buf.duration);
    bg.linearRampToValueAtTime(BGM_VOLUME, c.currentTime + buf.duration + 1.5);
  }
  src.onended = () => {
    if (stingSource === src) {
      stingSource = null;
      stingGain = null;
    }
  };
  return buf.duration;
}

export function stopSting(fade = 0.5) {
  const c = ctx;
  const src = stingSource;
  const g = stingGain;
  stingSource = null;
  stingGain = null;
  if (!c || !src || !g) return;
  g.gain.cancelScheduledValues(c.currentTime);
  g.gain.setValueAtTime(g.gain.value, c.currentTime);
  g.gain.linearRampToValueAtTime(0, c.currentTime + fade);
  try {
    src.stop(c.currentTime + fade + 0.05);
  } catch {
    /* 이미 멈춤 */
  }
  if (bgmGain) {
    const bg = bgmGain.gain;
    bg.cancelScheduledValues(c.currentTime);
    bg.setValueAtTime(bg.value, c.currentTime);
    bg.linearRampToValueAtTime(BGM_VOLUME, c.currentTime + 1.2);
  }
}

/** 음성이 나오는 동안 배경 음악을 낮춘다 */
function duckBgm(seconds: number) {
  const c = ctx;
  if (!c || !bgmGain || stingSource) return;
  const g = bgmGain.gain;
  g.cancelScheduledValues(c.currentTime);
  g.setValueAtTime(g.value, c.currentTime);
  g.linearRampToValueAtTime(BGM_VOLUME * 0.35, c.currentTime + 0.25);
  g.setValueAtTime(BGM_VOLUME * 0.35, c.currentTime + seconds);
  g.linearRampToValueAtTime(BGM_VOLUME, c.currentTime + seconds + 0.8);
}

export function preloadSounds() {
  (['pick', 'take', 'buy', 'pay', 'reserve', 'turn', 'error'] as Sfx[]).forEach((n) => void load(`${BASE}sfx/${n}.mp3`));
}

/** 효과음. 음성이 나오는 동안은 조금 낮춘다 */
export async function sfx(name: Sfx, volume = 1, delay = 0) {
  if (!soundOn() || pageHidden) return;
  const c = context();
  if (!c || !master) return;
  wake(c);
  const buf = await load(`${BASE}sfx/${name}.mp3`);
  if (!buf) return;
  const src = c.createBufferSource();
  const g = c.createGain();
  g.gain.value = volume * (performance.now() < duckUntil ? 0.45 : 1);
  src.buffer = buf;
  src.connect(g).connect(bus('sfx') ?? master);
  src.start(c.currentTime + delay);
}


/**
 * 안내 음성은 한 번에 하나, 겹치지 않게 줄을 세운다.
 * - prio 0(장터 외침): 다른 음성이 나오는 중이면 그냥 건너뛴다
 * - prio 1(안내): 앞 음성이 끝난 뒤 이어서
 * - prio 2(귀인·측근 장면): 장터 외침은 살짝 줄여 끊고, 안내는 끝까지 기다린다
 */
export type VoicePrio = 0 | 1 | 2;
interface Spoken {
  src: AudioBufferSourceNode;
  gain: GainNode;
  prio: VoicePrio;
  end: number;
}
/** 틀고 있거나 줄 선 음성들 */
let spoken: Spoken[] = [];
const VOICE_GAP = 0.18;

/** 대사를 틀고 {길이, 시작까지 기다린 초}를 돌려준다(못 틀면 길이 0) */
export async function speak(name: Voice, delay = 0.15, prio: VoicePrio = 1): Promise<{ secs: number; wait: number }> {
  const none = { secs: 0, wait: 0 };
  if (!soundOn() || !voiceOn() || pageHidden) return none;
  const c = context();
  if (!c || !master) return none;
  wake(c);
  const buf = await load(`${BASE}voice/${name}.mp3`);
  if (!buf) return none;
  const now = c.currentTime;
  spoken = spoken.filter((v) => v.end > now);
  if (spoken.length && prio === 0) return none;
  // 장터 외침은 귀한 대사에 자리를 내준다
  if (prio > 0) {
    spoken.filter((v) => v.prio === 0).forEach((v) => fade(v, 0.12));
    spoken = spoken.filter((v) => v.prio > 0);
  }
  const after = spoken.reduce((t, v) => Math.max(t, v.end + VOICE_GAP), 0);
  const at = Math.max(now + delay, after);
  const src = c.createBufferSource();
  const gain = c.createGain();
  gain.gain.value = 1;
  src.buffer = buf;
  src.connect(gain).connect(bus('voice') ?? master);
  src.start(at);
  const item: Spoken = { src, gain, prio, end: at + buf.duration };
  spoken.push(item);
  const wait = at - now;
  duckUntil = performance.now() + (buf.duration + wait) * 1000;
  duckBgm(buf.duration + wait);
  src.onended = () => {
    spoken = spoken.filter((v) => v !== item);
  };
  return { secs: buf.duration, wait };
}

/** 안내 음성. 튼 길이(초)를 돌려준다(못 틀면 0) */
export async function voice(name: Voice, delay = 0.15, prio: VoicePrio = 1): Promise<number> {
  return (await speak(name, delay, prio)).secs;
}

/** 짧게 줄이며 끊는다 (뚝 끊기는 소리 없이) */
function fade(v: Spoken, secs: number) {
  const c = context();
  if (!c) return;
  try {
    v.gain.gain.setValueAtTime(v.gain.gain.value, c.currentTime);
    v.gain.gain.linearRampToValueAtTime(0, c.currentTime + secs);
    v.src.stop(c.currentTime + secs + 0.02);
  } catch {
    /* 아직 시작 전이거나 이미 끝남 */
    try {
      v.src.stop();
    } catch {
      /* 끝남 */
    }
  }
}

/** 나오는 음성·줄 선 음성을 모두 거둔다 */
export function stopVoice() {
  spoken.forEach((v) => fade(v, 0.08));
  spoken = [];
}

