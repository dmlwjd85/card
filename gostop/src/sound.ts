import sfxUrl from './sound/sfx.bin?url';
import { openPack, type Pack } from './pack';
import { musicMaster } from './music';

// 모든 소리는 미리 풀어 둔 조각을 소리 장치에 바로 건다. <audio> 태그는 느린 기기에서 0.2~0.5초 늦게 난다.
let audio: AudioContext | undefined;
let sound = true;
let fx: GainNode | undefined;
let talk: GainNode | undefined;
let pack: Pack | undefined;
let opening: Promise<void> | undefined;
const ready = new Map<string, AudioBuffer>();
const onset = new WeakMap<AudioBuffer, number>();

export function unlock(enabled: boolean) {
  sound = enabled;
  if (!enabled) {
    musicMaster(audio, false);
    if (audio?.state === 'running') void audio.suspend();
    return;
  }
  if (!window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext({ latencyHint: 'interactive' });
    fx = audio.createGain();
    talk = audio.createGain();
    fx.gain.value = 0.9;
    fx.connect(audio.destination);
    talk.connect(audio.destination);
    void openSounds();
  }
  musicMaster(audio, true);
  if (audio.state !== 'running') void audio.resume();
}
export const audible = () => sound && audio?.state === 'running';

// mp3 앞에는 늘 짧은 빈 곳이 붙는다. 소리가 시작되는 자리를 재 두고 거기서부터 튼다.
export function startOf(data: Float32Array, rate: number) {
  let top = 0;
  for (let i = 0; i < data.length; i += 7) top = Math.max(top, Math.abs(data[i]));
  const edge = top * 0.02;
  const limit = Math.min(data.length, Math.floor(rate * 0.35));
  let i = 0;
  while (i < limit && Math.abs(data[i]) < edge) i++;
  return Math.max(0, i / rate - 0.002);
}
// 24kHz로 녹음한 말은 24kHz 그대로 푼다. 장치에 맞춰 48kHz로 늘리면 메모리만 두 배로 든다.
let booth: OfflineAudioContext | undefined;
export async function decode(bytes: ArrayBuffer, narrow = false) {
  if (!audio) return;
  try {
    if (narrow && globalThis.OfflineAudioContext) booth ??= new OfflineAudioContext(1, 1, 24000);
    const buffer = await ((narrow && booth) || audio).decodeAudioData(bytes);
    onset.set(buffer, startOf(buffer.getChannelData(0), buffer.sampleRate));
    return buffer;
  } catch {
    return;
  }
}
export function openSounds() {
  return (opening ??= (async () => {
    try {
      const response = await fetch(sfxUrl);
      if (!response.ok) throw Error('소리 묶음을 받지 못했습니다.');
      pack = openPack(await response.arrayBuffer());
      // 하나씩 차례로 푼다. 한꺼번에 풀면 느린 기기의 첫 화면이 멈칫한다.
      for (const name of pack.names) {
        const buffer = await decode(pack.bytes(name)!);
        if (buffer) ready.set(name, buffer);
      }
    } catch {
      opening = undefined;
    }
  })());
}

// 소리를 걸고 나서 스피커에서 날 때까지 걸리는 시간. 그림이 닿는 때에 맞추려고 그만큼 일찍 건다.
export function lag() {
  if (!audio) return 0;
  const ms = ((audio.baseLatency || 0) + (audio.outputLatency || 0)) * 1000;
  return Math.min(180, Number.isFinite(ms) ? ms : 0);
}
export type Shot = { at?: number; pan?: number; gain?: number; rate?: number; voice?: boolean };
export type Playing = { stop: (fade?: number) => void; ends: number; level: (value: number) => void };

// at은 "지금부터 몇 ms 뒤에 들려야 하는가"
export function fire(buffer: AudioBuffer, { at = 0, pan = 0, gain = 1, rate = 1, voice }: Shot = {}): Playing | undefined {
  if (!sound || !audio || !fx || !talk) return;
  const start = audio.currentTime + Math.max(0, at - lag()) / 1000;
  const source = audio.createBufferSource();
  const volume = audio.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  volume.gain.value = gain;
  let out: AudioNode = volume;
  if (pan && audio.createStereoPanner) {
    const side = audio.createStereoPanner();
    side.pan.value = Math.max(-1, Math.min(1, pan));
    volume.connect(side);
    out = side;
  }
  source.connect(volume);
  out.connect(voice ? talk : fx);
  source.onended = () => out.disconnect();
  const skip = onset.get(buffer) ?? 0;
  source.start(start, skip);
  const ctx = audio;
  return {
    ends: Math.max(0, at) + ((buffer.duration - skip) / rate) * 1000,
    level: (value) => volume.gain.setTargetAtTime(value, ctx.currentTime, 0.04),
    stop(fade = 0.03) {
      const now = ctx.currentTime;
      try {
        if (now >= start) volume.gain.setTargetAtTime(0, now, fade / 3);
        source.stop(now >= start ? now + fade : 0);
      } catch {
        // 이미 끝난 소리
      }
    },
  };
}

const turn = new Map<string, number>();
const variants = new Map<string, number>();
// 이름 뒤에 번호가 붙은 소리는 돌아가며 튼다. 같은 소리가 되풀이되면 기계처럼 들린다.
export function sfx(name: string, shot?: Shot) {
  if (!sound || !audio) return;
  let buffer = ready.get(name);
  if (!buffer) {
    let count = variants.get(name);
    if (!count) {
      count = 0;
      while (ready.has(name + count)) count++;
      if (!count) return;
      variants.set(name, count);
    }
    const next = ((turn.get(name) ?? -1) + 1) % count;
    turn.set(name, next);
    buffer = ready.get(name + next);
  }
  return buffer && fire(buffer, shot);
}
