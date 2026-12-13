import { musicMaster } from './music';
import { group, kind, month } from './cards';
import type { Game } from './engine';

export const effects = {
  auto: { name: '패별 자동', colors: ['#fff6db', '#ffcf61', '#ff9b48'], count: 24 },
  silk: { name: '금빛 잔향', colors: ['#ffdf8a', '#fff7d9', '#ff9438'], count: 18 },
  fire: { name: '불꽃놀이', colors: ['#ff472b', '#ffab4b', '#ffeb98'], count: 36 },
  calm: { name: '차분하게', colors: [], count: 0 },
};
export type Effect = keyof typeof effects;
let audio: AudioContext | undefined;
let sound = true;
let slap: AudioBuffer | undefined;
let flick: AudioBuffer | undefined;
export function unlock(enabled: boolean) {
  sound = enabled;
  if (!enabled) {
    musicMaster(audio, false);
    if (audio?.state === 'running') void audio.suspend();
    return;
  }
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  musicMaster(audio, true);
  if (audio.state === 'suspended') void audio.resume();
}
// 짧은 타격 노이즈와 울림을 분리해 입력 직후 재생한다.
export function hit(pan = 0, strong = false, delay = 0) {
  if (!sound || !audio) return;
  const a = audio,
    t = a.currentTime + delay;
  const out = a.createStereoPanner();
  out.pan.value = pan;
  out.connect(a.destination);
  if (!slap) {
    const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.09), a.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] =
        (Math.random() * 2 - 1) *
        (0.42 * Math.exp(-i / (data.length * 0.14)) +
          0.15 * Math.exp(-Math.abs(i / data.length - 0.25) * 27));
    slap = b;
  }
  const noise = a.createBufferSource();
  noise.buffer = slap;
  noise.playbackRate.value = 0.96 + Math.random() * 0.08;
  noise.connect(out);
  noise.start(t);
  if (strong) {
    const tap = a.createBufferSource(),
      gain = a.createGain();
    tap.buffer = slap;
    tap.playbackRate.value = 1.6;
    gain.gain.value = 0.46;
    tap.connect(gain).connect(out);
    tap.start(t + 0.026);
  }
  for (const freq of strong ? [146, 293, 440, 587] : [210, 510]) {
    const o = a.createOscillator(),
      g = a.createGain();
    o.connect(g);
    g.connect(out);
    o.frequency.setValueAtTime(freq, t);
    if (!strong) o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + 0.08);
    g.gain.setValueAtTime(strong ? 0.12 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (strong ? 0.75 : 0.135));
    o.start(t);
    o.stop(t + 0.8);
  }
}
function overlay(css: string, html = '') {
  const el = document.createElement('div');
  el.className = 'fx ' + css;
  el.innerHTML = html;
  el.setAttribute('aria-hidden', 'true');
  (document.querySelector('dialog[open]') ?? document.body).append(el);
  return el;
}
function animate(el: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
  el.animate(frames, { duration, delay, fill: 'both', easing: 'cubic-bezier(.16,.72,.36,1)' }).onfinish =
    () => el.remove();
}
// The atlas has four columns and three optically spaced rows. Keep the
// month artwork separate from the rank, which sets the light and motion.
export function cardEffect(id: number) {
  const m = month(id) - 1;
  const rank = kind(id);
  const tint =
    {
      광: '#ffdc6b',
      열끗: '#9affea',
      홍단: '#ff5442',
      청단: '#55b5ff',
      초단: '#99fa86',
      띠: '#ffa0cd',
      쌍피: '#e1b4ff',
      피: '#ffe5bc',
    }[rank] ?? '#fff';
  return {
    rank,
    tint,
    position: ((m % 4) * 100) / 3 + '% ' + [0, 47.1, 95][Math.floor(m / 4)] + '%',
    twist: [44, -34, 24, -18][group(id)],
    power: rank === '쌍피' ? 1.08 : [1.15, 1.05, 1, 0.94][group(id)],
  };
}
export function bloom(
  id: number,
  x: number,
  y: number,
  width: number,
  duration: number,
  delay = 0,
  signal?: AbortSignal,
) {
  if (signal?.aborted) return;
  const { rank, position, twist, power } = cardEffect(id);
  const el = overlay('season');
  el.dataset.month = String(month(id));
  el.dataset.rank = rank;
  el.style.backgroundPosition = position;
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.width = Math.min(width * 2.93 * power, innerWidth * 0.91, innerHeight * 0.93) + 'px';
  const anim = el.animate(
    [
      { transform: 'rotate(' + -twist + 'deg) scale(.55)', opacity: 0 },
      { transform: 'rotate(' + -twist * 0.36 + 'deg) scale(.95)', opacity: 1, offset: 0.24 },
      { transform: 'rotate(0deg) scale(1.04)', opacity: 1, offset: 0.64 },
      { transform: 'rotate(' + twist * 0.45 + 'deg) scale(1.28)', opacity: 0 },
    ],
    { duration, delay, fill: 'both', easing: 'linear' },
  );
  const clear = () => {
    signal?.removeEventListener('abort', clear);
    el.remove();
  };
  anim.onfinish = clear;
  signal?.addEventListener('abort', clear, { once: true });
}
// Slap throws a quick sheet of dust outwards, then a slower plume lifts
// off the felt. The two passes have different angles and lifetimes.
export function dust(x: number, y: number, width: number, matched: boolean) {
  const angle = Math.random() * 180;
  const size = Math.max(86, width * (matched ? 4.4 : 3.15));
  for (let i = 0; i < (matched ? 2 : 1); i++) {
    const puff = overlay('powder');
    puff.style.left = x + 'px';
    puff.style.top = y + 'px';
    puff.style.width = size + 'px';
    puff.style.rotate = angle + i * 137 + 'deg';
    const density = matched ? (i ? 0.58 : 0.98) : 0.69;
    const frames = [
      { transform: 'scale(.39,.47)', opacity: 0 },
      { transform: 'scale(.73,.82)', opacity: density, offset: 0.12 },
      { transform: 'scale(1,.96)', opacity: density * 0.68, offset: 0.38 },
      { transform: 'scale(1.28,1.14)', opacity: 0 },
    ];
    const motion = puff.animate(frames, {
      duration: i ? 560 : matched ? 385 : 310,
      delay: i * 37,
      fill: 'both',
    });
    motion.onfinish = () => puff.remove();
  }
}
export function burst(
  key: Effect,
  x = innerWidth / 2,
  y = innerHeight / 2,
  delay = 0,
  big = false,
  id?: number,
) {
  const e = effects[key];
  if (!e.count) return;
  const style = key === 'auto' && id != null ? cardEffect(id) : undefined;
  const colors = style ? [style.tint, '#fff7d9', style.tint] : e.colors;
  const ring = overlay('ring');
  if (style) {
    ring.style.borderColor = style.tint;
    ring.style.boxShadow = '0 0 26px ' + style.tint;
  }
  ring.style.left = x + 'px';
  ring.style.top = y + 'px';
  animate(
    ring,
    [
      { scale: '.1', opacity: 1 },
      { scale: big ? '3' : '1.3', opacity: 0 },
    ],
    390,
    delay,
  );
  for (let i = 0; i < (big ? e.count * 2 : e.count); i++) {
    const p = overlay('spark');
    p.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + colors[i % colors.length];
    const theta = Math.random() * Math.PI * 2,
      r = (0.3 + Math.random()) * (big ? 220 : 100);
    animate(
      p,
      [
        { opacity: 1 },
        {
          transform: 'translate(' + Math.cos(theta) * r + 'px,' + Math.sin(theta) * r + 'px) rotate(200deg)',
          opacity: 0,
        },
      ],
      400 + Math.random() * 320,
      delay,
    );
  }
}
export function transition(prev: Game, s: Game, key: Effect, seat: number) {
  if (prev.rev + 1 !== s.rev || prev.round !== s.round) return;
  const special = s.notes.length > 0;
  const pan = [0, -0.8, 0, 0.8][seat];
  if (special) hit(pan, true);
  const center = document.querySelector('.center .pile')?.getBoundingClientRect();
  if (!center || key === 'calm') return;
  const x = center.left + center.width / 2,
    y = center.top + center.height / 2;
  if (special) burst(key, x, y, 20, true);
  if (special) {
    const stamp = overlay('stamp');
    stamp.textContent = s.notes.join(' · ');
    stamp.style.maxWidth = '94vw';
    stamp.style.fontSize = 'min(10vh,' + 84 / (2 + stamp.textContent.length) + 'vw,120px)';
    stamp.style.left = x + 'px';
    stamp.style.top = y + 'px';
    animate(
      stamp,
      [
        { scale: '2', opacity: 0 },
        { scale: '.92', opacity: 1, offset: 0.18 },
        { scale: '1', opacity: 1, offset: 0.73 },
        { scale: '1.15', opacity: 0 },
      ],
      810,
      0,
    );
  }
  if ((s.seller >= 0 && prev.phase === 'sell' && s.sold.length) || (s.phase === 'end' && s.winner >= 0)) {
    const names = document.querySelectorAll('.name');
    const payee = s.phase === 'end' ? s.winner : s.seller;
    const to = names[payee].getBoundingClientRect();
    names.forEach((name, i) => {
      if (i === payee || (s.phase === 'end' && i === s.seller)) return;
      const from = name.getBoundingClientRect();
      for (let j = 0; j < 6; j++) {
        const coin = overlay('coin', '花');
        animate(
          coin,
          [
            { transform: 'translate(' + from.x + 'px,' + from.y + 'px)' },
            { transform: 'translate(' + x + 'px,' + (y - 50 + j * 9) + 'px) rotateY(540deg)' },
            { transform: 'translate(' + to.x + 'px,' + to.y + 'px)' },
          ],
          620,
          j * 46,
        );
      }
    });
    hit(-0.4, true, 0.28);
    hit(0.4, true, 0.45);
  }
}

// 장마다 다른 오음계 음높이와 잔향. 광은 긴 화음, 띠는 연속 발현, 피는 짧은 나무 소리.
export function cardHit(id: number, pan = 0, strong = false, delay = 0) {
  hit(pan, strong, delay);
  if (!sound || !audio) return;
  const a = audio;
  const out = a.createStereoPanner();
  out.pan.value = pan;
  out.connect(a.destination);
  const start = a.currentTime + delay;
  const base = [196, 220, 247, 293.66, 329.63, 392, 440, 494, 587.33, 659.26, 784, 880][month(id) - 1];
  const tone = base * [1, 1.5, 0.75, 0.5][id % 4];
  const notes = [[1, 1.5, 2, 3], [1, 1.5], [1, 2], [1]][group(id)];
  notes.forEach((ratio, i) => {
    const osc = a.createOscillator(),
      g = a.createGain();
    const t = start + i * 0.046;
    osc.type = group(id) === 3 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(tone * ratio * 1.035, t);
    osc.frequency.exponentialRampToValueAtTime(tone * ratio, t + 0.04);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.105 / (i + 1), t + 0.005);
    const duration = [0.66, 0.34, 0.25, 0.13][group(id)];
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + duration);
  });
}
export function rustle(delay = 0, rate = 1) {
  if (!sound || !audio) return;
  const a = audio,
    t = a.currentTime + delay;
  if (!flick) {
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * 0.155), a.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() - 0.5) * 0.2 * Math.sin((Math.PI * i) / data.length) ** 2;
    flick = buf;
  }
  const src = a.createBufferSource(),
    filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(4600, t);
  filter.frequency.exponentialRampToValueAtTime(950, t + 0.15);
  src.buffer = flick;
  src.playbackRate.value = rate;
  src.connect(filter).connect(a.destination);
  src.start(t);
}
