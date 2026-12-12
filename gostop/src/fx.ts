import { month } from './cards';
import type { Game } from './engine';
import { card, type Skin } from './skins';

export const effects = {
  silk: { name: '금빛 잔향', colors: ['#ffdf8a', '#fff7d9', '#ff9438'], count: 18, force: 3 },
  fire: { name: '불꽃놀이', colors: ['#ff472b', '#ffab4b', '#ffeb98'], count: 36, force: 6 },
  calm: { name: '차분하게', colors: [], count: 0, force: 0 },
};
export type Effect = keyof typeof effects;
let audio: AudioContext | undefined;
let sound = true;
export function unlock(enabled: boolean) {
  sound = enabled;
  if (!enabled || !window.AudioContext) return;
  audio ??= new AudioContext();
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
  const b = a.createBuffer(1, Math.floor(a.sampleRate * 0.09), a.sampleRate),
    data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++)
    data[i] =
      (Math.random() * 2 - 1) *
      (0.42 * Math.exp(-i / (data.length * 0.14)) + 0.15 * Math.exp(-Math.abs(i / data.length - 0.25) * 27));
  const noise = a.createBufferSource();
  noise.buffer = b;
  noise.connect(out);
  noise.start(t);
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
  document.body.append(el);
  return el;
}
function animate(el: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
  el.animate(frames, { duration, delay, fill: 'both', easing: 'cubic-bezier(.16,.72,.36,1)' }).onfinish =
    () => el.remove();
}
export function burst(key: Effect, x = innerWidth / 2, y = innerHeight / 2, delay = 0, big = false) {
  const e = effects[key];
  if (!e.force || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ring = overlay('ring');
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
    p.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + e.colors[i % e.colors.length];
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
  const panel = document.querySelector('.felt');
  panel?.animate(
    [
      { translate: '0 0' },
      { translate: e.force + 'px -2px' },
      { translate: '-2px 2px' },
      { translate: '0 0' },
    ],
    { duration: 120, delay },
  );
}
export function transition(
  prev: Game,
  s: Game,
  skin: Skin,
  key: Effect,
  seat: number,
  previous: Map<number, DOMRect>,
  animated = false,
) {
  if (prev.rev === s.rev || prev.round !== s.round) return;
  const special = s.notes.length > 0;
  const fly =
    (prev.phase === 'play' && s.played.some((c) => !prev.played.includes(c))) ||
    (prev.phase === 'pick' && prev.drawn === -1);
  const center = document.querySelector('.pile')?.getBoundingClientRect();
  const pan = [0, -0.8, 0, 0.8][seat];
  if (!animated && (fly || (prev.phase === 'play' && !s.played.length))) {
    hit(pan, false, 0.15);
    if (s.drawn >= 0) hit(0, special, 0.37);
  } else if (special) hit(pan, true);
  if (!center || key === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rotation = document.querySelector('.normal') ? 0 : seat * 90;
  const x = center.left + center.width / 2,
    y = center.top + center.height / 2;
  const cards = animated
    ? []
    : [
        ...(fly && prev.phase === 'play' ? s.played : []),
        ...(s.drawn >= 0 && prev.drawn !== s.drawn ? [s.drawn] : []),
      ];
  for (const id of cards) {
    const drawn = id === s.drawn;
    const target = document.querySelector<HTMLElement>('.felt [data-id="' + id + '"]');
    const rect = target?.getBoundingClientRect();
    const sx = drawn ? x : [x, 0, x, innerWidth][seat],
      sy = drawn ? y : [innerHeight, y, 0, y][seat];
    const tx = rect ? rect.left + rect.width / 2 : x,
      ty = rect ? rect.top + rect.height / 2 : y;
    const floor = target?.closest('.floor');
    const match = prev.floor.find((c) => month(c) === month(id));
    const spot = match === undefined ? undefined : previous.get(match);
    const mx = spot ? spot.left + spot.width / 2 : floor ? tx : x + center.width * (drawn ? 1.2 : -1.2),
      my = spot ? spot.top + spot.height / 2 : floor ? ty : y;
    const el = overlay('flight', card(id, skin));
    el.style.width = center.width + 'px';
    const frame = (a: number, b: number, deg: number, k: number) => ({
      transform:
        'translate(' + a + 'px,' + b + 'px) translate(-50%,-50%) rotate(' + deg + 'deg) scale(' + k + ')',
    });
    const delay = drawn ? 220 : 0;
    if (drawn)
      el.firstElementChild?.animate(
        [
          { transform: 'perspective(400px) rotateY(105deg)' },
          { transform: 'perspective(400px) rotateY(0deg)' },
        ],
        { delay, duration: 155, fill: 'backwards' },
      );
    animate(
      el,
      [
        { ...frame(sx, sy, drawn ? 0 : rotation, 1), opacity: 1, easing: 'ease-in' },
        { ...frame(mx, my, 4, 1.08), offset: 0.33 },
        { ...frame(mx, my, 0, 1), offset: 0.6 },
        {
          ...frame(
            tx,
            ty,
            floor ? 0 : rotation,
            (rect ? (!floor && rotation % 180 ? rect.height : rect.width) : center.width) / center.width,
          ),
          opacity: 1,
        },
      ],
      490,
      delay,
    );
    target?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + 490 });
    burst(key, mx, my, delay + 155, special);
  }
  // 바닥패를 이전 위치에 남겼다가 손패와 함께 자리로 보낸다.
  const normal = !!document.querySelector('.normal');
  for (const id of animated ? [] : prev.floor) {
    if (s.floor.includes(id)) continue;
    const from = previous.get(id);
    const target = document.querySelector<HTMLElement>('.won [data-id="' + id + '"]');
    if (!from || !target) continue;
    const to = target.getBoundingClientRect(),
      el = overlay('flight', card(id, skin));
    el.style.width = from.width + 'px';
    el.style.zIndex = '4';
    const k = (!normal && seat % 2 ? to.height : to.width) / from.width;
    const dest =
      'translate(' +
      (to.left + to.width / 2) +
      'px,' +
      (to.top + to.height / 2) +
      'px) translate(-50%,-50%) rotate(' +
      (normal ? 0 : seat * 90) +
      'deg) scale(' +
      k +
      ')';
    animate(
      el,
      [{ transform: 'translate(' + from.left + 'px,' + from.top + 'px)' }, { transform: dest }],
      240,
      425,
    );
    target.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 660 });
  }
  if (special && !cards.length) burst(key, x, y, 20, true);
  if (special) {
    const stamp = overlay('stamp');
    stamp.textContent = s.notes[0];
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
      cards.length ? 300 : 0,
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
