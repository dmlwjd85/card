import { group, isJoker, kind, month } from './cards';
import type { Game } from './engine';
import { happenings, type Happening } from './events';
import { faceUrl, type Skin } from './skins';
import { sfx } from './sound';
import { acts, draw, warmFaces, warmWord, type Scene } from './stage';

export const effects = {
  auto: { name: '패별 자동', tint: undefined, count: 14 },
  silk: { name: '금빛 잔향', tint: '#ffdf8a', count: 14 },
  fire: { name: '불꽃놀이', tint: '#ff7a2e', count: 26 },
  calm: { name: '차분하게', tint: undefined, count: 0 },
};
export type Effect = keyof typeof effects;

// ── 소리 ───────────────────────────────────────────────────────────
// at은 지금부터 몇 ms 뒤에 들려야 하는가. 패가 바닥에 닿는 때를 미리 걸어 두면 화면과 어긋나지 않는다.
type Stop = { stop: (fade?: number) => void } | undefined;
export function hit(pan = 0, strong = false, at = 0): Stop {
  return sfx(strong ? 'smack' : 'slap', { pan, at });
}
// 월마다 다른 음높이. 광은 종소리 화음, 열끗은 종, 띠는 비단 스치는 소리, 피는 나무 소리.
const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
export function cardHit(id: number, pan = 0, strong = false, at = 0): Stop[] {
  if (isJoker(id)) return [sfx('joker', { pan, at })];
  const rate = 2 ** ((scale[month(id) - 1] - 12) / 12);
  const list: Stop[] = [hit(pan, strong, at)];
  const rank = group(id);
  if (rank === 0) [1, 1.25, 1.5].forEach((r, i) => list.push(sfx('bell', { pan, at: at + 18 + i * 52, rate: rate * r, gain: 0.8 })));
  else if (rank === 1) list.push(sfx('bell', { pan, at: at + 14, rate, gain: 0.75 }));
  else if (rank === 2) list.push(sfx('silk', { pan, at, rate: 0.85 + rate * 0.2, gain: 0.9 }));
  else list.push(sfx('wood', { pan, at, rate: 0.72 + rate * 0.3, gain: 0.5 }));
  return list;
}

// ── 패 한 장의 빛깔 ────────────────────────────────────────────────
export function cardEffect(id: number) {
  const rank = kind(id);
  const tint =
    { 광: '#ffdc6b', 열끗: '#9affea', 홍단: '#ff5442', 청단: '#55b5ff', 초단: '#99fa86', 띠: '#ffa0cd', 쌍피: '#e1b4ff', 쓰리피: '#ffb35c', 피: '#ffe5bc' }[rank] ?? '#ffffff';
  return {
    rank,
    tint,
    tile: month(id),
    twist: [44, -34, 24, -18][group(id)],
    power: isJoker(id) ? 1.15 : rank === '쌍피' ? 1.08 : [1.15, 1.05, 1, 0.94][group(id)],
  };
}
const blossoms = [[5], [0], [1], [2], [2, 5], [0, 4], [4, 5], [3], [3], [4], [2], [2, 5]];
export function bloom(id: number, x: number, y: number, width: number, duration: number, delay = 0) {
  const { tile, twist, power, tint } = cardEffect(id);
  // 조커는 어느 철도 아니다. 꽃 대신 금빛 고리와 불티가 돈다.
  if (isJoker(id)) {
    draw('ring', x, y, width * 3.4, duration, delay, tint);
    draw('embers', x, y, 18, width * 2, duration * 1.2, delay, tint);
    return;
  }
  const size = Math.min(width * 2.93 * power, innerWidth * 0.91, innerHeight * 0.93);
  draw('season', tile, x, y, size, twist, duration, delay);
}
// 패가 바닥에 붙는 순간. 짝이 맞으면 빛이 터지고 그 달의 꽃잎이 튄다.
export function clack(key: Effect, id: number, x: number, y: number, width: number, matched: boolean) {
  const e = effects[key];
  if (!e.count) return;
  draw('powder', x, y, Math.max(86, width * (matched ? 4.4 : 3.15)), matched);
  if (!matched) return;
  const tint = e.tint ?? cardEffect(id).tint;
  draw('star', x, y, width * 2.7, 200, 0, tint);
  draw('ring', x, y, width * 3.5, 400, 0, tint);
  draw('embers', x, y, e.count, width * 2.1, 560, 0, tint);
  if (key === 'auto') draw('petals', x, y, blossoms[month(id) - 1] ?? [3, 1], 7, width * 2, 820);
}
export function sampleEffect(key: Effect) {
  const x = innerWidth / 2;
  const y = innerHeight / 2;
  clack(key, 8, x, y, Math.min(innerWidth, innerHeight) * 0.16, true);
}

// ── 큰일 ───────────────────────────────────────────────────────────
export function sceneOf(root: ParentNode, seat: number, at?: { x: number; y: number; w: number }): Scene {
  const pile = root.querySelector('.center .pile')?.getBoundingClientRect();
  const plate = root.querySelector('.seat' + seat + ' .name')?.getBoundingClientRect();
  const mid = pile ? { x: pile.left + pile.width / 2, y: pile.top + pile.height / 2 } : { x: innerWidth / 2, y: innerHeight * 0.42 };
  const actor = plate ? { x: plate.left + plate.width / 2, y: plate.top + plate.height / 2 } : mid;
  const felt = root.querySelector('.felt')?.getBoundingClientRect();
  return { at: at ?? { ...mid, w: pile?.width ?? 60 }, mid, actor, felt };
}
const faces = (h: Happening, skin: Skin) => (h.cards ?? []).map((c) => new URL(faceUrl(c, skin), location.href).href);
// 곧 쓸 글자와 족보 패 그림을 패가 날아가는 동안 풀어 둔다.
export function readyWords(list: Happening[], skin: Skin) {
  for (const h of list) {
    warmWord(h.word);
    if (h.cards) warmFaces(faces(h, skin));
  }
}
// 판에서 바로 터지는 일들. 소리는 닿는 때에 맞춰 미리 걸고, 그림은 그 순간에 그린다.
export function strikeSound(h: Happening, pan: number, at: number): Stop[] {
  const to = { pan: pan * 0.4, at };
  switch (h.kind) {
    case 'bomb':
      return [sfx('fuse', { ...to, at: 0 }), sfx('bomb', to)];
    case 'jjok':
      return [sfx('jjok', to)];
    case 'ttadak':
      return [sfx('tta', to), sfx('dak', { ...to, at: at + 95 })];
    case 'ppuk':
      return [sfx('ppuk', to), sfx('womp', { at: at + 420, gain: 0.9 })];
    case 'eat':
    case 'jappuk':
      return [sfx('eat', to)];
    case 'sweep':
      return [sfx('sweep', { at })];
    case 'joker':
      return [sfx('joker', to)];
    default:
      return [];
  }
}
export function strike(h: Happening, scene: Scene, key: Effect) {
  if (key === 'calm') return;
  if (h.kind === 'eat' || h.kind === 'jappuk') acts.eat(scene, h.word);
  else if (h.kind === 'joker' || h.kind === 'bomb' || h.kind === 'jjok' || h.kind === 'ttadak' || h.kind === 'ppuk' || h.kind === 'sweep')
    acts[h.kind](scene);
}

// 차례가 끝나며 벌어지는 일들: 족보, 고, 스톱. 여럿이면 차례로 보여 준다. 걸린 시간을 돌려준다.
export function finale(prev: Game, s: Game, key: Effect, angles: number[], skin: Skin) {
  const list = happenings(prev, s)
    .filter((h) => h.moment === 'end')
    .map((h) => ({ ...h, at: 0 }));
  if (!list.length) return { list, ms: 0 };
  const scene = sceneOf(document, angles[prev.turn]);
  const calm = key === 'calm';
  let at = 0;
  let baks = 0;
  for (const h of list) {
    const delay = (h.at = at);
    if (h.kind === 'set') {
      const big = h.word === 'ogwang' || h.word === 'sagwang';
      sfx(big || h.word.endsWith('gwang') ? 'gwang' : 'set', { at: delay });
      if (big) sfx('clap', { at: delay + 500 });
      if (!calm) acts.set({ ...scene, faces: faces(h, skin) }, h.word, delay);
      at += big ? 1900 : 1250;
    } else if (h.kind === 'go') {
      sfx(h.word === 'go4' ? 'go3' : h.word, { at: delay });
      if (!calm) window.setTimeout(() => acts.go(scene, h.word), delay);
      at += 1100;
    } else if (h.kind === 'bonus') {
      sfx('set', { at: delay });
      if (!calm) window.setTimeout(() => acts.bonus(scene, h.word), delay);
      if (!calm) coins(s, angles, prev.turn, 9, delay + 420);
      at += 1250;
    } else if (h.kind === 'snatch') {
      sfx('gwang', { at: delay });
      sfx('clap', { at: delay + 520 });
      if (!calm) window.setTimeout(() => acts.snatch(scene, h.word), delay);
      at += 1400;
    } else if (h.kind === 'stop') {
      sfx('stop', { at: delay + 60 });
      sfx('clap', { at: delay + 420 });
      if (!calm) window.setTimeout(() => acts.stop(scene), delay);
      at += 900;
    } else if (h.kind === 'bak') {
      sfx('smack', { at: at + baks * 420 + 90, gain: 1.1 });
      if (!calm) acts.bak(scene, h.word, at + baks * 420);
      baks++;
    } else if (h.kind === 'shake') {
      sfx('shake', { at: delay });
      if (!calm) acts.shake({ ...scene, month: h.month });
      at += 900;
    } else if (h.kind === 'nagari') {
      sfx('fail', { at: delay + 160 });
      if (!calm) acts.nagari(scene);
      at += 900;
    } else if (h.kind === 'sell') {
      sfx('set', { at: delay });
      if (!calm) acts.sell(scene);
      at += 700;
    }
  }
  if (!calm) pay(prev, s, angles, s.phase === 'end' ? at - 350 : 250);
  return { list, ms: at + baks * 420 };
}
// 진 사람에게서 이긴 사람에게로, 광을 산 사람에게서 판 사람에게로 엽전이 날아간다.
function pay(prev: Game, s: Game, angles: number[], delay: number) {
  const sold = s.seller >= 0 && prev.phase === 'sell' && s.sold.length > 0;
  const won = s.phase === 'end' && s.winner >= 0;
  if (!sold && !won) return;
  coins(s, angles, won ? s.winner : s.seller, won ? 11 : 7, delay);
}
// 광을 판 사람은 받을 때만 나온다.
function coins(s: Game, angles: number[], payee: number, count: number, delay: number) {
  const plate = (i: number) => {
    const r = document.querySelector('.seat' + angles[i] + ' .name')?.getBoundingClientRect();
    return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const to = plate(payee);
  if (!to) return;
  s.players.forEach((_, i) => {
    if (i === payee || i === s.seller) return;
    const from = plate(i);
    if (from) draw('coins', from, to, count, delay);
  });
  sfx('coin', { at: delay + 380 });
  sfx('coin', { at: delay + 640, rate: 1.08 });
}
