// 효과 무대의 알맹이: 구운 그림을 캔버스에 붙여 그린다. 문서(DOM)를 쓰지 않아 일꾼(Worker) 안에서도 돈다.
// 일꾼에서 그리면 화면을 짜느라 바쁜 순간에도 효과가 끊기지 않고, 손가락 반응도 늦추지 않는다.
type Sprite = ImageBitmap | HTMLImageElement;
type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Surface = HTMLCanvasElement | OffscreenCanvas;
type Draw = (g: Pen, k: number, ms: number) => void;
type Item = { from: number; dur: number; draw: Draw };

let canvas: Surface | undefined;
let pen: Pen | null = null;
let tell: (busy: boolean) => void = () => {};
let view = { w: 1280, h: 752, dpr: 1 };
const sprites = new Map<string, Sprite>();
const tinted = new Map<string, Surface>();
let items: Item[] = [];
let raf = 0;
let last = 0;
let slow = 0;
// 느린 기기에서는 캔버스 칸 수와 알갱이 수를 스스로 줄인다.
const memory = (navigator as { deviceMemory?: number }).deviceMemory;
let budget = memory && memory <= 4 ? 0.95e6 : 1.7e6;
let rich = 1;

export function setup(surface: Surface, report: typeof tell) {
  canvas = surface;
  tell = report;
  pen = surface.getContext('2d') as Pen | null;
}
export function resize(next: typeof view) {
  view = next;
}
export async function loadSprite(url: string): Promise<Sprite | undefined> {
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const blob = await response.blob();
    if (typeof createImageBitmap === 'function') return await createImageBitmap(blob);
    const image = new Image();
    image.src = URL.createObjectURL(blob);
    await image.decode();
    return image;
  } catch {
    return;
  }
}
// 자주 쓰는 것부터 하나씩 푼다.
export async function load(list: [name: string, url: string][]) {
  for (const [name, url] of list) {
    if (sprites.has(name)) continue;
    const sprite = await loadSprite(url);
    if (sprite) sprites.set(name, sprite);
  }
}
const faces = new Map<string, Promise<Sprite | undefined>>();
// 족보에 나올 패 그림은 그 차례가 시작될 때 풀어 두고, 몇 장만 남긴다.
export function loadFaces(urls: string[]) {
  for (const url of urls) {
    const found = faces.get(url) ?? loadSprite(url);
    faces.delete(url);
    faces.set(url, found);
  }
  while (faces.size > 10) faces.delete(faces.keys().next().value!);
}

function open() {
  if (!canvas) return;
  const ratio = Math.min(view.dpr, Math.sqrt(budget / (view.w * view.h)));
  const w = Math.round(view.w * ratio);
  const h = Math.round(view.h * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  tell(true);
}
function tick() {
  raf = 0;
  if (!canvas || !pen) return;
  const now = performance.now();
  if (last && now - last > 34) slow++;
  else if (slow) slow -= 0.25;
  last = now;
  if (slow > 14 && rich > 0.5) {
    rich = 0.5;
    budget = Math.min(budget, 0.7e6);
    slow = 0;
  }
  const scale = canvas.width / view.w;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, canvas.width, canvas.height);
  items = items.filter((item) => now < item.from + item.dur);
  for (const item of items) {
    const ms = now - item.from;
    if (ms < 0) continue;
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.globalAlpha = 1;
    pen.globalCompositeOperation = 'source-over';
    item.draw(pen, ms / item.dur, ms);
  }
  if (items.length) raf = requestAnimationFrame(tick);
  else {
    last = 0;
    tell(false);
  }
}
function add(dur: number, draw: Draw, delay = 0) {
  if (!items.length) open();
  items.push({ from: performance.now() + delay, dur, draw });
  if (!raf) raf = requestAnimationFrame(tick);
}
export function clear() {
  items = [];
}

// ── 붓 ─────────────────────────────────────────────────────────────
const out = (k: number, p = 3) => 1 - (1 - Math.min(1, Math.max(0, k))) ** p;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
type Put = { w: number; h?: number; turn?: number; alpha?: number; glow?: boolean; flip?: number };
function stamp(g: Pen, image: CanvasImageSource, cut: number[], x: number, y: number, put: Put) {
  const { w, h = w, turn = 0, alpha = 1, glow, flip = 1 } = put;
  if (alpha <= 0.004 || w <= 0) return;
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  if (glow) g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  if (turn) g.rotate(turn);
  if (flip !== 1) g.scale(flip, 1);
  g.drawImage(image, cut[0], cut[1], cut[2], cut[3], -w / 2, -h / 2, w, h);
  g.restore();
}
function whole(name: string) {
  const image = sprites.get(name);
  return image && { image, cut: [0, 0, image.width, image.height] };
}
function cell(name: string, i: number, cols: number, rows: number) {
  const image = sprites.get(name);
  if (!image) return;
  const w = image.width / cols;
  const h = image.height / rows;
  return { image, cut: [(i % cols) * w, Math.floor(i / cols) * h, w, h] };
}
// 색을 입힌 작은 사본. 한 번 만들어 두고 다시 쓴다.
function dyed(name: string, tint: string, size: number) {
  const key = name + tint;
  let copy = tinted.get(key);
  const image = sprites.get(name);
  if (!copy && image) {
    copy = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : document.createElement('canvas');
    copy.width = copy.height = size;
    const g = copy.getContext('2d') as Pen;
    g.drawImage(image, 0, 0, size, size);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.72;
    g.fillStyle = tint;
    g.fillRect(0, 0, size, size);
    tinted.set(key, copy);
  }
  return copy;
}
const many = (n: number) => Math.max(3, Math.round(n * rich));

// ── 조각 ───────────────────────────────────────────────────────────
function ring(x: number, y: number, size: number, ms = 420, delay = 0, tint?: string) {
  const turn = Math.random() * 6;
  add(
    ms,
    (g, k) => {
      const image = tint ? dyed('ring', tint, 192) : sprites.get('ring');
      if (image)
        stamp(g, image, [0, 0, image.width, image.height], x, y, { w: size * (0.18 + 0.82 * out(k)), alpha: (1 - k) ** 1.3, turn, glow: true });
    },
    delay,
  );
}
function star(x: number, y: number, size: number, ms = 220, delay = 0, tint?: string) {
  const turn = Math.random() * 6;
  add(
    ms,
    (g, k) => {
      const image = tint ? dyed('star', tint, 192) : sprites.get('star');
      if (image)
        stamp(g, image, [0, 0, image.width, image.height], x, y, { w: size * (0.45 + 0.7 * out(k, 4)), alpha: 1 - smooth(0.35, 1, k), turn: turn + k * 0.25, glow: true });
    },
    delay,
  );
}
function embers(x: number, y: number, count: number, reach: number, ms = 620, delay = 0, tint?: string, fall = 0) {
  const bits = Array.from({ length: many(count) }, () => {
    const a = Math.random() * Math.PI * 2;
    const r = reach * (0.3 + 0.7 * Math.random() ** 0.7);
    return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, s: 0.5 + Math.random(), life: 0.55 + Math.random() * 0.45 };
  });
  const size = Math.max(9, Math.min(view.w, view.h) * 0.022);
  add(
    ms,
    (g, k) => {
      const image = tint ? dyed('ember', tint, 48) : sprites.get('ember');
      if (!image) return;
      g.globalCompositeOperation = 'lighter';
      for (const b of bits) {
        const t = k / b.life;
        if (t >= 1) continue;
        const e = out(t, 2.6);
        const w = size * b.s * (1 - t * 0.6);
        g.globalAlpha = 1 - t * t;
        g.drawImage(image, x + b.dx * e - w / 2, y + b.dy * e + fall * t * t - w / 2, w, w);
      }
    },
    delay,
  );
}
function petals(x: number, y: number, kinds: number[], count: number, reach: number, ms = 1000, delay = 0, drift = 0) {
  const size = Math.max(16, Math.min(view.w, view.h) * 0.045);
  const bits = Array.from({ length: many(count) }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = reach * (0.25 + 0.75 * Math.random());
    return {
      kind: kinds[i % kinds.length],
      dx: Math.cos(a) * r,
      dy: Math.sin(a) * r * 0.8,
      s: size * (0.6 + Math.random() * 0.8),
      a0: Math.random() * 6,
      spin: (Math.random() - 0.5) * 9,
      tumble: 4 + Math.random() * 7,
      life: 0.7 + Math.random() * 0.3,
    };
  });
  add(
    ms,
    (g, k) => {
      for (const b of bits) {
        const t = k / b.life;
        if (t >= 1) continue;
        const c = cell('petal', b.kind, 6, 1);
        if (!c) return;
        const e = out(t, 2.4);
        stamp(g, c.image, c.cut, x + b.dx * e + drift * t, y + b.dy * e + reach * 0.35 * t * t, {
          w: b.s,
          turn: b.a0 + b.spin * t,
          flip: Math.cos(b.a0 + b.tumble * t),
          alpha: 1 - smooth(0.68, 1, t),
        });
      }
    },
    delay,
  );
}
function powder(x: number, y: number, size: number, strong: boolean, delay = 0) {
  for (let i = 0; i < (strong ? 2 : 1); i++) {
    const turn = Math.random() * 6 + i * 2.4;
    const top = strong ? (i ? 0.5 : 0.85) : 0.6;
    add(
      i ? 540 : strong ? 400 : 320,
      (g, k) => {
        const c = whole('powder');
        if (c) stamp(g, c.image, c.cut, x, y, { w: size * (0.4 + 0.8 * out(k, 2.4)), alpha: top * Math.min(1, k * 9) * (1 - k) ** 1.2, turn });
      },
      delay + i * 36,
    );
  }
}
function season(m: number, x: number, y: number, size: number, twist: number, ms: number, delay = 0) {
  add(
    ms,
    (g, k) => {
      const c = cell('season', m - 1, 4, 3);
      if (!c) return;
      const grow = k < 0.24 ? 0.55 + (0.4 * k) / 0.24 : k < 0.64 ? 0.95 + (0.09 * (k - 0.24)) / 0.4 : 1.04 + (0.24 * (k - 0.64)) / 0.36;
      const spin = ((k < 0.64 ? -(1 - k / 0.64) : ((k - 0.64) / 0.36) * 0.45) * twist * Math.PI) / 180;
      stamp(g, c.image, c.cut, x, y, { w: size * grow, turn: spin, alpha: k < 0.24 ? k / 0.24 : 1 - smooth(0.64, 1, k) });
    },
    delay,
  );
}
function flash(color: string, top: number, ms: number, delay = 0) {
  add(
    ms,
    (g, k) => {
      g.globalAlpha = top * (1 - k) ** 1.6;
      g.fillStyle = color;
      g.fillRect(0, 0, view.w, view.h);
    },
    delay,
  );
}
function rays(x: number, y: number, size: number, ms: number, delay = 0, top = 0.8) {
  add(
    ms,
    (g, k, t) => {
      const c = whole('rays');
      if (!c) return;
      const alpha = top * Math.min(1, k * 8) * (1 - smooth(0.72, 1, k));
      const w = size * (0.6 + 0.4 * out(k * 3));
      stamp(g, c.image, c.cut, x, y, { w, alpha, turn: t * 0.0005 });
      stamp(g, c.image, c.cut, x, y, { w: w * 0.86, alpha: alpha * 0.55, turn: 1 - t * 0.0007, glow: true });
    },
    delay,
  );
}
function crack(x: number, y: number, size: number, ms: number, delay = 0) {
  const turn = Math.random() * 6;
  add(
    ms,
    (g, k, t) => {
      const c = whole('crack');
      if (c) stamp(g, c.image, c.cut, x, y, { w: size * (0.55 + 0.45 * out(t / 110)), alpha: 1 - smooth(0.45, 1, k), turn });
    },
    delay,
  );
}
type Point = { x: number; y: number };
// 엽전이 한 사람에게서 다른 사람에게로 포물선을 그리며 날아간다.
function coins(from: Point, to: Point, count: number, delay = 0) {
  const size = Math.max(22, Math.min(view.w, view.h) * 0.055);
  const lift = Math.min(view.w, view.h) * 0.22;
  for (let i = 0; i < many(count); i++) {
    const ox = (Math.random() - 0.5) * size * 2.2;
    const oy = (Math.random() - 0.5) * size * 1.6;
    const phase = Math.random() * 12;
    add(
      640,
      (g, k) => {
        const c = cell('coin', Math.floor(phase + k * 26) % 12, 12, 1);
        if (!c) return;
        const e = k * k * (3 - 2 * k);
        stamp(g, c.image, c.cut, from.x + (to.x - from.x) * e + ox * Math.sin(Math.PI * k) * 1.6, from.y + (to.y - from.y) * e - Math.sin(Math.PI * k) * lift + oy * (1 - e), {
          w: size * (0.8 + 0.5 * Math.sin(Math.PI * k)),
          alpha: Math.min(1, k * 12, (1 - k) * 9),
        });
      },
      delay + i * 42,
    );
  }
}

// ── 큰일 ───────────────────────────────────────────────────────────
export type Scene = {
  at: Point & { w: number }; // 일이 벌어진 바닥 자리
  mid: Point; // 판 가운데
  actor: Point; // 그 사람 이름표
  tint?: string;
  month?: number;
  felt?: { left: number; top: number; right: number; bottom: number }; // 판의 네 모서리
  faces?: string[]; // 족보 패 그림의 주소
};
const least = () => Math.min(view.w, view.h);

const scenes = {
  jjok(s: Scene) {
    const { at } = s;
    star(at.x, at.y, at.w * 3.2, 260, 0, '#ff9cc4');
    ring(at.x, at.y, at.w * 4.4, 460, 0, '#ffb4d0');
    petals(at.x, at.y, [0, 1, 1], 16, at.w * 2.7, 1000);
  },
  ttadak(s: Scene) {
    const { at } = s;
    const side = at.w * 0.62;
    star(at.x - side, at.y - side * 0.4, at.w * 3, 200);
    crack(at.x, at.y, at.w * 6.6, 1050, 70);
    star(at.x + side * 0.5, at.y + side * 0.3, at.w * 5.6, 280, 95);
    ring(at.x, at.y, at.w * 7, 520, 95);
    embers(at.x, at.y, 30, at.w * 3.9, 760, 95, undefined, at.w);
    flash('#fff1c4', 0.34, 130, 95);
  },
  ppuk(s: Scene) {
    const { at } = s;
    const size = at.w * 6.4;
    add(1500, (g, k, ms) => {
      const c = cell('splat', Math.min(5, Math.floor(ms / 42)), 3, 2);
      if (!c) return;
      const slide = smooth(0.55, 1, k);
      stamp(g, c.image, c.cut, at.x, at.y + slide * at.w * 0.5, { w: size, h: size * (1 + slide * 0.16), alpha: 1 - smooth(0.62, 1, k) });
    });
    add(1100, (g, k) => {
      g.globalAlpha = 0.34 * Math.min(1, k * 7) * (1 - smooth(0.6, 1, k));
      g.fillStyle = '#12051f';
      g.fillRect(0, 0, view.w, view.h);
    });
  },
  eat(s: Scene) {
    const { at, actor } = s;
    rays(at.x, at.y, at.w * 8, 900, 0, 0.6);
    star(at.x, at.y, at.w * 4, 240);
    embers(at.x, at.y, 18, at.w * 3.4, 640);
    coins(at, actor, 9, 60);
  },
  // 세 장이 날아가는 동안 폭탄도 함께 떨어진다. at.x·y에 ms 뒤 닿는다.
  bombDrop(s: Scene, ms: number) {
    const { at, actor } = s;
    add(ms, (g, k, t) => {
      const c = whole('bomb');
      const e = whole('ember');
      if (!c || !e) return;
      const x = actor.x + (at.x - actor.x) * k;
      const y = actor.y + (at.y - actor.y) * k - Math.sin(Math.PI * k) * least() * 0.26;
      const w = at.w * (1.2 + 1.1 * Math.sin(Math.PI * k));
      const turn = k * 5.2;
      stamp(g, c.image, c.cut, x, y, { w, turn, alpha: Math.min(1, k * 9) });
      const fx = x + Math.cos(turn - 0.62) * w * 0.5;
      const fy = y + Math.sin(turn - 0.62) * w * 0.5;
      stamp(g, e.image, e.cut, fx, fy, { w: w * (0.42 + 0.14 * Math.sin(t * 0.09)), glow: true });
    });
  },
  bomb(s: Scene) {
    const { at } = s;
    const size = Math.min(at.w * 9.5, least() * 1.15);
    flash('#fff4d6', 0.92, 190);
    crack(at.x, at.y, size * 0.9, 1500);
    ring(at.x, at.y, size * 1.5, 620);
    add(900, (g, _k, ms) => {
      const c = cell('boom', Math.min(15, Math.floor(ms / 56)), 4, 4);
      if (c) stamp(g, c.image, c.cut, at.x, at.y - Math.min(1, ms / 900) * at.w * 0.4, { w: size });
    });
    embers(at.x, at.y, 44, size * 0.72, 1100, 20, undefined, least() * 0.26);
  },
  shake(s: Scene) {
    const { mid } = s;
    season(s.month ?? 1, mid.x, mid.y, least() * 0.95, 60, 1250);
    petals(mid.x, mid.y, [5, 3, 1], 18, least() * 0.5, 1200, 60);
  },
  sweep(s: Scene) {
    const { mid } = s;
    const span = Math.min(view.w * 0.8, least() * 1.25);
    const tall = least() * 0.62;
    add(780, (g, k) => {
      const wind = whole('wind');
      const c = whole('broom');
      const e = k * k * (3 - 2 * k);
      const x = mid.x - span / 2 + span * e;
      if (wind) stamp(g, wind.image, wind.cut, x - span * 0.32, mid.y + tall * 0.08, { w: span * 0.78, h: tall * 0.66, alpha: Math.min(1, k * 5) * (1 - smooth(0.75, 1, k)) });
      // 비는 손잡이 위쪽을 축으로 두 번 쓴다.
      if (c) {
        g.save();
        g.translate(x, mid.y - tall * 0.62);
        g.rotate(-0.42 + 0.84 * (0.5 - 0.5 * Math.cos(k * Math.PI * 3)));
        stamp(g, c.image, c.cut, 0, tall * 0.5, { w: (tall * c.cut[2]) / c.cut[3], h: tall, alpha: Math.min(1, k * 9, (1 - k) * 7) });
        g.restore();
      }
    });
    for (let i = 0; i < 4; i++) {
      const x = mid.x - span / 2 + span * (0.2 + i * 0.22);
      powder(x, mid.y + tall * 0.24, tall * 0.62, false, 130 + i * 130);
      petals(x, mid.y + tall * 0.1, [1, 3, 5, 0], 6, tall * 0.45, 900, 130 + i * 130, span * 0.24);
    }
  },
  go(s: Scene, name: string) {
    const { mid } = s;
    const level = Number(name.slice(2)) || 1;
    // 불길은 판 아래쪽에서만 솟는다. 손패를 가리면 다음 사람이 기다려야 한다.
    const felt = s.felt ?? { left: 0, top: 0, right: view.w, bottom: view.h };
    const wide = felt.right - felt.left;
    const tall = (felt.bottom - felt.top) * [0, 0.42, 0.56, 0.74, 0.86][level];
    const count = Math.min(16, Math.ceil(wide / (tall * 0.5)));
    const seeds = Array.from({ length: count }, () => Math.random());
    add(1350, (g, k, ms) => {
      const alpha = Math.min(1, k * 7) * (1 - smooth(0.7, 1, k));
      const rise = 0.4 + 0.6 * out(k * 3);
      g.save();
      g.beginPath();
      g.rect(felt.left, felt.top, wide, felt.bottom - felt.top);
      g.clip();
      seeds.forEach((seed, i) => {
        const c = cell('flame', Math.floor(ms / 62 + seed * 8) % 8, 4, 2);
        if (!c) return;
        const h = tall * rise * (0.8 + seed * 0.45);
        stamp(g, c.image, c.cut, felt.left + (wide * (i + 0.5)) / count, felt.bottom - h * 0.22, { w: tall * 0.95, h, alpha: alpha * 0.9, flip: i % 2 ? 1 : -1 });
      });
      g.restore();
    });
    embers(mid.x, felt.bottom, 14 + level * 10, (felt.bottom - felt.top) * 0.95, 1300, 60);
    if (level > 1) rays(mid.x, mid.y, least() * 1.3, 1200, 0, 0.5);
  },
  stop(s: Scene) {
    const { mid } = s;
    ring(mid.x, mid.y, least() * 1.5, 560, 110);
    star(mid.x, mid.y, least() * 0.9, 260, 110);
    rays(mid.x, mid.y, least() * 1.5, 1500, 110);
    powder(mid.x, mid.y, least() * 0.95, true, 110);
    embers(mid.x, mid.y, 34, least() * 0.62, 1100, 110, undefined, least() * 0.12);
  },
  nagari(s: Scene) {
    const { mid } = s;
    powder(mid.x, mid.y + least() * 0.12, least() * 0.8, false, 230);
  },
  // 조커: 엽전과 불티가 솟구치고 그 사람에게 피가 쏟아진다.
  joker(s: Scene) {
    const { at, actor } = s;
    rays(at.x, at.y, at.w * 8.5, 950, 0, 0.75);
    star(at.x, at.y, at.w * 4.4, 260, 0, '#ffcf5e');
    ring(at.x, at.y, at.w * 5.6, 480, 0, '#c79bff');
    embers(at.x, at.y, 26, at.w * 3.6, 820, 0, '#ffcf5e');
    petals(at.x, at.y, [3, 1, 2], 14, at.w * 2.9, 1000);
    coins(at, actor, 7, 120);
  },
  sell(s: Scene) {
    const { mid } = s;
    rays(mid.x, mid.y, least(), 1100, 0, 0.6);
    embers(mid.x, mid.y, 16, least() * 0.4, 800);
  },
  // 족보: 그 패들이 이름표에서 솟아 부채로 펼쳐진다.
  set(s: Scene, name: string, delay = 0) {
    const { mid, actor } = s;
    // 패 그림은 다 풀린 것부터 나타난다.
    const hand: (Sprite | undefined)[] = [];
    const list = s.faces ?? [];
    loadFaces(list);
    list.forEach((url, i) => void faces.get(url)?.then((image) => (hand[i] = image)));
    const big = name === 'ogwang' || name === 'sagwang';
    const ms = big ? 2300 : 1650;
    const look: Record<string, [kinds: number[], tint?: string]> = {
      godori: [[5, 1], '#b8f28a'],
      hongdan: [[4, 0], '#ff7a62'],
      cheongdan: [[2], '#7ab8ff'],
      chodan: [[5], '#a6f090'],
    };
    const [kinds, tint] = look[name] ?? [[3, 1]];
    rays(mid.x, mid.y, least() * (big ? 1.7 : 1.35), ms, delay, big ? 0.95 : 0.7);
    const w = Math.min((view.w * 0.62) / Math.max(3, list.length), least() * 0.21);
    add(
      ms,
      (g, k, t) => {
        hand.forEach((face, i) => {
          const e = out((t - i * 70) / 330, 3.4);
          if (e <= 0 || !face) return;
          const off = i - (list.length - 1) / 2;
          const leave = smooth(0.82, 1, k);
          const x = actor.x + (mid.x + off * w * 0.86 - actor.x) * e;
          const y = actor.y + (mid.y - least() * 0.13 + off * off * w * 0.07 - actor.y) * e - Math.sin(Math.PI * e) * w * 0.4;
          g.save();
          g.globalAlpha = 1 - leave;
          g.translate(x, y);
          g.rotate(off * 0.13 * e + Math.sin(t * 0.004 + i) * 0.02);
          const halo = dyed('ember', tint ?? '#ffd873', 48);
          if (halo) {
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = 0.55 * (1 - leave);
            g.drawImage(halo, -w * 1.15, -w * 1.55, w * 2.3, w * 3.1);
            g.globalCompositeOperation = 'source-over';
            g.globalAlpha = 1 - leave;
          }
          g.drawImage(face, -w / 2, -w * 0.8, w, w * 1.6);
          g.restore();
        });
      },
      delay,
    );
    petals(mid.x, mid.y, kinds, big ? 34 : 20, least() * 0.62, ms * 0.85, delay + 320);
    embers(mid.x, mid.y, big ? 44 : 20, least() * 0.6, 1100, delay + 320, tint);
    if (big) for (let i = 0; i < 4; i++) {
      const x = mid.x + (i % 2 ? 1 : -1) * least() * (0.3 + 0.12 * i);
      const y = mid.y - least() * (0.1 + 0.07 * (i % 3));
      star(x, y, least() * 0.5, 320, delay + 520 + i * 240);
      embers(x, y, 22, least() * 0.3, 900, delay + 520 + i * 240, undefined, least() * 0.12);
    }
  },
};

// ── 바깥에서 부르는 이름 ───────────────────────────────────────────
const pieces = { ring, star, embers, petals, powder, season, coins };
export type Pieces = typeof pieces;
export type Scenes = typeof scenes;
export type Call =
  | { op: 'piece'; name: keyof Pieces; args: unknown[] }
  | { op: 'scene'; name: keyof Scenes; args: unknown[] }
  | { op: 'load'; list: [string, string][] }
  | { op: 'faces'; urls: string[] }
  | { op: 'view'; view: typeof view }
  | { op: 'clear' };
export function run(call: Call) {
  switch (call.op) {
    case 'piece':
      return (pieces[call.name] as (...args: unknown[]) => void)(...call.args);
    case 'scene':
      return (scenes[call.name] as (...args: unknown[]) => void)(...call.args);
    case 'load':
      return void load(call.list);
    case 'faces':
      return loadFaces(call.urls);
    case 'view':
      return resize(call.view);
    case 'clear':
      return clear();
  }
}
