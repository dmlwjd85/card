import { run, setup, type Call, type Pieces, type Scene, type Scenes } from './stage-core';
export type { Scene } from './stage-core';

// 효과 무대의 바깥쪽: 캔버스를 문서에 놓고 일꾼에게 그릴 것을 알린다. 글자와 흔들림은 문서 쪽에서 움직인다.
const urls = import.meta.glob<string>('./art/fx/*.webp', { eager: true, query: '?url', import: 'default' });
const wordUrls = import.meta.glob<string>('./art/fx/word/*.webp', { eager: true, query: '?url', import: 'default' });
const order = ['ember', 'star', 'ring', 'petal', 'powder', 'season', 'splat', 'crack', 'boom', 'bomb', 'rays', 'coin', 'flame', 'wind', 'broom'];
const absolute = (url: string) => new URL(url, location.href).href;

let canvas: HTMLCanvasElement | undefined;
let send: (call: Call) => void = run;
let warmed = false;

function place() {
  const el = document.createElement('canvas');
  el.className = 'stage';
  el.hidden = true;
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  return el;
}
const measure = (): Call => ({ op: 'view', view: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 } });
function open() {
  if (canvas) return;
  canvas = place();
  const show = (busy: boolean) => {
    const el = canvas!;
    el.hidden = !busy;
    // 설정이나 패 보기 창이 떠 있으면 그 창보다 위에 그린다.
    if (busy && document.querySelector('dialog[open]') && 'showPopover' in el) {
      el.popover = 'manual';
      el.hidePopover();
      el.showPopover();
    } else if (!busy && el.popover) el.popover = null;
  };
  try {
    if (!('transferControlToOffscreen' in canvas)) throw Error();
    const worker = new Worker(new URL('./stage.worker.ts', import.meta.url));
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: surface }, [surface]);
    worker.onmessage = (e: MessageEvent<boolean>) => show(e.data);
    // 일꾼이 뜨지 못하는 브라우저에서는 이 자리에서 그린다.
    worker.onerror = () => {
      worker.terminate();
      canvas!.remove();
      canvas = place();
      direct(show);
      warmed = false;
      warmStage();
    };
    send = (call) => worker.postMessage(call);
  } catch {
    if (!canvas.isConnected) canvas = place();
    direct(show);
  }
  send(measure());
  addEventListener('resize', () => send(measure()));
}
function direct(show: (busy: boolean) => void) {
  setup(canvas!, show);
  send = run;
  send(measure());
}
export function warmStage() {
  if (warmed) return;
  warmed = true;
  open();
  send({ op: 'load', list: order.map((name) => [name, absolute(urls[`./art/fx/${name}.webp`])]) });
}
export const warmFaces = (list: string[]) => canvas && send({ op: 'faces', urls: list.map(absolute) });
export function draw<K extends keyof Pieces>(name: K, ...args: Parameters<Pieces[K]>) {
  if (canvas && !document.hidden) send({ op: 'piece', name, args });
}
function play<K extends keyof Scenes>(name: K, ...args: Parameters<Scenes[K]>) {
  if (canvas && !document.hidden) send({ op: 'scene', name, args });
}
const words = new Map<string, HTMLImageElement>();
// 글자 그림은 그 차례가 시작될 때 미리 풀어 둔다.
export function warmWord(name: string) {
  let image = words.get(name);
  if (!image) {
    const url = wordUrls[`./art/fx/word/${name}.webp`];
    if (!url) return;
    image = new Image();
    image.src = url;
    words.set(name, image);
  }
  void image.decode().catch(() => {});
  return image;
}
export function clearStage() {
  if (canvas) send({ op: 'clear' });
  document.querySelectorAll('.word').forEach((el) => el.remove());
}

// ── 글자 ───────────────────────────────────────────────────────────
type Style = 'slam' | 'pop' | 'splat' | 'wobble' | 'wipe' | 'burn' | 'fall';
const px = (n: number) => n + 'px';
function word(name: string, x: number, y: number, style: Style, ms = 1000, delay = 0, scale = 1) {
  const source = warmWord(name);
  if (!source) return;
  const el = source.cloneNode() as HTMLImageElement;
  el.className = 'word';
  el.alt = '';
  el.setAttribute('aria-hidden', 'true');
  // 글자 높이를 화면에 맞추고, 긴 말은 폭에 맞춘다. 가장자리 밖으로 나가지 않게 당긴다.
  const ratio = (source.naturalWidth || 420) / (source.naturalHeight || 270);
  const height = Math.min(innerHeight * 0.34, innerWidth * 0.3, (innerWidth * 0.9) / ratio, 330) * scale;
  const width = height * ratio;
  const cx = Math.min(innerWidth - width / 2 - 6, Math.max(width / 2 + 6, x));
  const cy = Math.min(innerHeight - height / 2 - 6, Math.max(height / 2 + 6, y));
  el.style.width = px(width);
  el.style.left = px(cx - width / 2);
  el.style.top = px(cy - height / 2);
  const tail = Math.min(0.9, 1 - 190 / ms);
  const at = (t: number) => Math.min(tail - 0.02, t / ms);
  const end = [
    { transform: 'scale(1)', opacity: 1, offset: tail },
    { transform: 'scale(1.12)', opacity: 0 },
  ];
  const frames: Record<Style, Keyframe[]> = {
    slam: [
      { transform: 'scale(2.7) rotate(-9deg)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.4)' },
      { transform: 'scale(.90) rotate(-3deg)', opacity: 1, offset: at(115), easing: 'ease-out' },
      { transform: 'scale(1.07) rotate(-3deg)', offset: at(190) },
      { transform: 'scale(1) rotate(-3deg)', offset: at(270) },
      { transform: 'scale(1.03) rotate(-3deg)', opacity: 1, offset: tail },
      { transform: 'scale(1.2) rotate(-3deg)', opacity: 0 },
    ],
    pop: [
      { transform: 'scale(.2) rotate(14deg)', opacity: 0 },
      { transform: 'scale(1.22) rotate(-7deg)', opacity: 1, offset: at(130) },
      { transform: 'scale(.92) rotate(4deg)', offset: at(220) },
      { transform: 'scale(1) rotate(0deg)', offset: at(300) },
      ...end,
    ],
    splat: [
      { transform: 'scale(1.7,.3)', opacity: 0 },
      { transform: 'scale(1.32,.62)', opacity: 1, offset: at(80) },
      { transform: 'scale(.86,1.2)', offset: at(190) },
      { transform: 'scale(1.06,.95)', offset: at(290) },
      { transform: 'scale(1,1)', opacity: 1, offset: tail - 0.02 },
      { transform: 'translateY(9%) scale(1,1.16)', opacity: 0 },
    ],
    wobble: [
      { transform: 'scale(.5)', opacity: 0 },
      ...Array.from({ length: 9 }, (_, i) => ({
        transform: `translateX(${i % 2 ? 3.4 : -3.4}%) rotate(${i % 2 ? 4 : -4}deg) scale(${i ? 1.03 : 1.15})`,
        opacity: 1,
        offset: at(90 + i * 74),
      })),
      ...end,
    ],
    wipe: [
      { transform: 'translateX(-16%) skewX(-16deg)', opacity: 0, clipPath: 'inset(-9% 100% -9% -9%)' },
      { transform: 'translateX(2%) skewX(-6deg)', opacity: 1, clipPath: 'inset(-9% -9% -9% -9%)', offset: at(330) },
      { transform: 'none', opacity: 1, clipPath: 'inset(-9% -9% -9% -9%)', offset: tail },
      { transform: 'translateX(12%)', opacity: 0, clipPath: 'inset(-9% -9% -9% -9%)' },
    ],
    burn: [
      { transform: 'translateY(30%) scale(.6)', opacity: 0 },
      { transform: 'translateY(-5%) scale(1.18)', opacity: 1, offset: at(170) },
      { transform: 'translateY(0) scale(1)', offset: at(280) },
      { transform: 'translateY(-2%) scale(1.05)', opacity: 1, offset: tail },
      { transform: 'translateY(-14%) scale(1.16)', opacity: 0 },
    ],
    fall: [
      { transform: 'translateY(-34%) rotate(3deg)', opacity: 0, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: 'translateY(0) rotate(-2deg)', opacity: 1, offset: at(230) },
      { transform: 'translateY(-4%) rotate(1deg)', offset: at(330) },
      { transform: 'translateY(0) rotate(-6deg)', opacity: 1, offset: tail },
      { transform: 'translateY(26%) rotate(-15deg)', opacity: 0 },
    ],
  };
  (document.querySelector('dialog[open]') ?? document.body).append(el);
  el.animate(frames[style], { duration: ms, delay, fill: 'both' }).onfinish = () => el.remove();
}
// 판이 울린다. 옮기기만 하므로 다시 칠하지 않는다.
function quake(force: number, ms: number, delay = 0) {
  const power = force * Math.min(1.15, Math.max(0.5, least() / 720));
  const steps = Math.max(4, Math.round(ms / 42));
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const left = (1 - i / steps) ** 1.7 * (i === 0 || i === steps ? 0 : 1);
    const a = i * 2.4 + Math.random();
    return { transform: `translate3d(${Math.cos(a) * power * left}px,${Math.sin(a) * power * left}px,0)` };
  });
  for (const el of document.querySelectorAll<HTMLElement>('main > .game, .solo-layer')) el.animate(frames, { duration: ms, delay });
}


// ── 큰일 ───────────────────────────────────────────────────────────
const least = () => Math.min(innerWidth, innerHeight);
// 글자는 일이 벌어진 자리와 판 가운데 사이에 찍는다.
const beside = ({ at, mid }: Scene, up = 0.13): [number, number] => [at.x * 0.45 + mid.x * 0.55, at.y * 0.45 + mid.y * 0.55 - least() * up];

export const acts = {
  jjok(s: Scene) {
    play('jjok', s);
    word('jjok', ...beside(s), 'pop', 1000, 0, 0.86);
    quake(4, 200);
  },
  ttadak(s: Scene) {
    play('ttadak', s);
    word('ttadak', ...beside(s), 'slam', 1150, 20);
    quake(5, 90);
    quake(12, 380, 95);
  },
  ppuk(s: Scene) {
    play('ppuk', s);
    word('ppuk', ...beside(s, 0.2), 'splat', 1300, 60);
    quake(9, 300);
  },
  eat(s: Scene, name = 'eat') {
    play('eat', s);
    word(name, ...beside(s), 'pop', 1050, 0, 0.8);
  },
  bombDrop: (s: Scene, ms: number) => play('bombDrop', s, ms),
  bomb(s: Scene) {
    play('bomb', s);
    word('bomb', ...beside(s, 0.1), 'slam', 1300, 150, 1.16);
    quake(20, 620);
  },
  shake(s: Scene) {
    play('shake', s);
    word('shake', s.mid.x, s.mid.y, 'wobble', 1200);
    quake(7, 760);
  },
  sweep(s: Scene) {
    play('sweep', s);
    word('sweep', s.mid.x, s.mid.y, 'wipe', 1350, 210);
    quake(4, 480, 90);
  },
  go(s: Scene, name: string) {
    const level = Number(name.slice(2)) || 1;
    play('go', s, name);
    word(name, s.mid.x, s.mid.y, 'burn', 1350, 0, 1 + level * 0.05);
    quake(4 + level * 4, 300 + level * 90, 120);
  },
  stop(s: Scene) {
    play('stop', s);
    word('stop', s.mid.x, s.mid.y, 'slam', 1500, 0, 1.12);
    quake(13, 420, 110);
  },
  nagari(s: Scene) {
    play('nagari', s);
    word('nagari', s.mid.x, s.mid.y, 'fall', 1400);
  },
  joker(s: Scene) {
    play('joker', s);
    word('joker', ...beside(s, 0.16), 'pop', 950, 0, 0.94);
    quake(6, 240);
  },
  // 바로 돈을 받는 일. 글자는 판 위쪽에 찍어 날아가는 엽전을 가리지 않는다.
  bonus(s: Scene, name: string) {
    play('sell', s);
    word(name, s.mid.x, s.mid.y - least() * 0.12, 'slam', 1300, 0, 0.94);
    quake(8, 300, 110);
  },
  snatch(s: Scene, name: string) {
    play('stop', s);
    word(name, s.mid.x, s.mid.y, 'slam', 1800, 0, 1.12);
    quake(15, 520, 110);
  },
  sell(s: Scene) {
    play('sell', s);
    word('sell', s.mid.x, s.mid.y, 'pop', 1200, 0, 0.9);
  },
  bak(s: Scene, name: string, delay = 0) {
    word(name, s.mid.x, s.mid.y + least() * 0.24, 'slam', 1100, delay, 0.72);
    quake(7, 240, delay + 110);
  },
  set(s: Scene, name: string, delay = 0) {
    const big = name === 'ogwang' || name === 'sagwang';
    play('set', s, name, delay);
    word(name, s.mid.x, s.mid.y + least() * 0.2, 'slam', (big ? 2300 : 1650) - 320, delay + 320, big ? 1.1 : 0.92);
    quake(big ? 13 : 8, 380, delay + 430);
  },
};
