import theme from './music/moonlit.mp3';

// 효과음과 같은 오디오 컨텍스트를 사용한다. 패를 낼 때마다 화면이 갱신돼도 루프는 유지한다.
let context: AudioContext | undefined;
let channel: GainNode | undefined;
let source: AudioBufferSourceNode | undefined;
let buffer: AudioBuffer | undefined;
let loading = false;
let offset = 0;
let started = 0;
let master = false;
let atTable = false;
let preview = false;
let speaking = false;
let hidden = false;
const saved = Number(globalThis.localStorage?.getItem('gs-music') ?? 35);
let volume = Number.isFinite(saved) && saved >= 0 && saved <= 100 ? saved : 35;

export function musicSettings() {
  return `<div class="music"><label for="music-volume">배경음악 <span>${volume}%</span></label>
    <input id="music-volume" type="range" min="0" max="100" step="5" value="${volume}" aria-label="배경음악 음량">
    <div class="music-track"><small>달빛 한 판 · 1분 20초</small>
    ${atTable ? '' : `<button type="button" data-cmd="music-preview">${preview ? '정지' : '곡 듣기'}</button>`}
    <a href="${theme}" download="달빛 한 판.mp3">MP3 저장</a></div></div>`;
}

// 80초 곡을 다 풀면 30MB다. 메모리가 4GB 이하인 기기에서는 절반 촘촘함으로 풀어 15MB만 쓴다.
function studio(ctx: AudioContext): BaseAudioContext {
  const memory = (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory;
  return memory && memory <= 4 && globalThis.OfflineAudioContext ? new OfflineAudioContext(2, 1, 24000) : ctx;
}
function mix() {
  if (!context || !channel) return;
  const now = context.currentTime;
  const active = master && !hidden && volume > 0 && (atTable || preview);
  if (!active) {
    if (source) {
      offset = (offset + now - started) % source.buffer!.duration;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    channel.gain.cancelScheduledValues(now);
    channel.gain.setValueAtTime(0, now);
    return;
  }
  if (!buffer) {
    if (loading) return;
    const ctx = context;
    loading = true;
    void fetch(theme)
      .then((response) => {
        if (!response.ok) throw Error('배경음악을 불러올 수 없습니다.');
        return response.arrayBuffer();
      })
      .then((bytes) => studio(ctx).decodeAudioData(bytes))
      .then((decoded) => {
        buffer = decoded;
        mix();
      })
      .catch(() => {
        /* 음원 로딩 실패 시에도 게임은 계속된다. */
      })
      .finally(() => {
        loading = false;
      });
    return;
  }
  if (!source) {
    source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(channel);
    started = now;
    source.start(now, offset);
  }
  channel.gain.setTargetAtTime((volume / 100) * (speaking ? 0.28 : 1), now, speaking ? 0.04 : 0.22);
}

export function musicMaster(ctx: AudioContext | undefined, on: boolean) {
  if (ctx && !context) {
    context = ctx;
    channel = ctx.createGain();
    channel.gain.value = 0;
    channel.connect(ctx.destination);
    hidden = document.hidden;
    document.addEventListener('visibilitychange', () => {
      hidden = document.hidden;
      mix();
    });
  }
  if (master === on) return;
  master = on;
  if (!on) preview = false;
  mix();
}
export function gameMusic(active: boolean) {
  atTable = active;
  preview = false;
  mix();
}
export function musicVolume(value: number) {
  volume = Math.min(100, Math.max(0, value));
  localStorage.setItem('gs-music', String(volume));
  preview = master && !atTable && volume > 0;
  mix();
}
export function toggleMusicPreview() {
  preview = !preview;
  mix();
}
export function endMusicPreview() {
  preview = false;
  mix();
}
export function duckMusic(value: boolean) {
  if (speaking === value) return;
  speaking = value;
  mix();
}
