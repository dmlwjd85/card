import { month } from './cards';
import type { Game } from './engine';
import { burst, hit, type Effect } from './fx';
import { card, type Skin } from './skins';

// 선택 대기 중에도 앞서 내려놓은 패와 이미 맞춘 쌍은 판 위에 둔다.
export function visibleFloor(s: Game) {
  if (s.phase !== 'pick') return s.floor;
  return [...s.floor, ...s.pending, ...(s.drawn < 0 ? s.played : [s.drawn])];
}

export function sequence(before: Game, after: Game) {
  if (before.round !== after.round || before.rev === after.rev) return;
  const play = before.phase === 'play' && before.deck.length !== after.deck.length;
  const picking = before.phase === 'pick';
  if (!play && !picking && !(before.phase === 'play' && after.phase === 'pick')) return;
  const thrown = picking ? [] : after.played;
  const draw = before.deck.length > after.deck.length ? after.drawn : -1;
  const won = after.players[before.turn].won.filter((c) => !before.players[before.turn].won.includes(c));
  return { thrown, draw, won };
}

type Point = { x: number; y: number; w: number };
function center(el: Element): Point {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
}
const frame = (p: Point, w: number, angle = 0, scale = 1) => ({
  transform: `translate(${p.x}px,${p.y}px) translate(-50%,-50%) rotate(${angle}deg) scale(${(p.w / w) * scale})`,
});
function move(el: HTMLElement, frames: Keyframe[], duration: number, delay = 0) {
  return el.animate(frames, { duration, delay, fill: 'both', easing: 'linear' }).finished;
}
const locate = (root: Element, c: number) => root.querySelector<HTMLElement>('[data-id="' + c + '"]');

// 두 번째 판은 도착 좌표만 측정한다. 움직임이 끝날 때까지 첫 판의 차례·점수·패를 유지한다.
export async function perform(
  root: HTMLElement,
  finalHTML: string,
  before: Game,
  steps: NonNullable<ReturnType<typeof sequence>>,
  skin: Skin,
  effect: Effect,
) {
  const { thrown, draw, won } = steps;
  const end = document.createElement('div');
  end.className = 'solo-layout';
  end.innerHTML = finalHTML;
  const layer = document.createElement('div');
  layer.className = 'solo-layer';
  layer.setAttribute('aria-hidden', 'true');
  root.append(end, layer);
  const board = root.querySelector<HTMLElement>('.game')!;
  const pile = board.querySelector<HTMLElement>('.pile')!;
  const deck = center(pile),
    w = deck.w;
  const actor = center(board.querySelector('.turn .name')!);
  const pan = Math.max(-0.8, Math.min(0.8, ((actor.x - deck.x) / innerWidth) * 2));
  const pieces = new Map<number, { el: HTMLElement; point: Point }>();
  function piece(c: number, point: Point, back = false) {
    const el = document.createElement('div');
    el.className = 'solo-piece';
    el.style.width = w + 'px';
    el.innerHTML =
      card(c, skin) + (back ? '<div class="pile reverse" style="--depth:1px;--w:' + w + 'px"></div>' : '');
    layer.append(el);
    const original = locate(board, c);
    if (original) (original.closest<HTMLElement>('.held') ?? original).style.visibility = 'hidden';
    pieces.set(c, { el, point });
    return el;
  }
  function landing(c: number, index = 0): Point {
    const match =
      before.floor.find((f) => month(f) === month(c) && won.includes(f)) ??
      before.floor.find((f) => month(f) === month(c));
    const base =
      match === undefined
        ? pieces.get(thrown.find((f) => month(f) === month(c))!)?.point
        : center(locate(board, match)!);
    if (base) return { x: base.x + w * (0.15 + index * 0.08), y: base.y - w * 0.12, w };
    // 다음 배치가 아직 판 위에 있는 다른 월과 겹치면 빈 곳에 먼저 내려놓는다.
    const dest = locate(end, c);
    const wanted = dest?.closest('.floor') ? center(dest) : { x: deck.x - w * 1.15, y: deck.y, w };
    const occupied = [
      deck,
      ...Array.from(board.querySelectorAll('.floor .card'), center),
      ...Array.from(pieces.values(), (p) => p.point),
    ];
    const space = board.querySelector('.felt')!.getBoundingClientRect();
    const candidates = [wanted];
    for (const sign of [-1, 1]) {
      for (let i = 1; i <= 5; i++)
        for (const row of [-1, 1]) {
          const x = deck.x + sign * i * w * 1.15,
            y = deck.y + row * w * 0.92;
          if (x > space.left + w * 0.55 && x < space.right - w * 0.55) candidates.push({ x, y, w });
        }
    }
    const cost = (p: Point) =>
      Math.hypot(p.x - wanted.x, p.y - wanted.y) +
      occupied.reduce((total, q) => {
        const overlapX = Math.max(0, (p.w + q.w) * 0.52 - Math.abs(p.x - q.x));
        const overlapY = Math.max(0, (p.w + q.w) * 0.82 - Math.abs(p.y - q.y));
        return total + (overlapX * overlapY * 20) / w;
      }, 0);
    return candidates.sort((a, b) => cost(a) - cost(b))[0];
  }
  function align() {
    const moves: Promise<Animation>[] = [];
    for (const target of end.querySelectorAll<HTMLElement>('.felt .card, .hand .card')) {
      const id = Number(target.dataset.id);
      if (won.includes(id)) continue;
      const placed = pieces.get(id);
      const original = locate(board, id);
      if (!placed && !original) continue;
      if (target.closest('.hand') && !original?.closest('.hand')) continue;
      const to = center(target),
        from = placed?.point ?? center(original!);
      if (Math.hypot(to.x - from.x, to.y - from.y) < 1 && Math.abs(to.w - from.w) < 1) continue;
      const el = placed?.el ?? piece(id, from);
      moves.push(move(el, [{ ...frame(from, w), easing: 'ease-in-out' }, frame(to, w)], 210));
    }
    return Promise.all(moves);
  }
  function impact(at: Point, matched: boolean) {
    hit((at.x - deck.x) / innerWidth, matched);
    burst(effect, at.x, at.y);
    if (before.turn === 0 && matched) navigator.vibrate?.(20);
  }
  try {
    const bar = board.querySelector<HTMLElement>('.bar')!;
    if (thrown.length) {
      layer.dataset.stage = 'throw';
      bar.textContent = before.players[before.turn].name + ' · ' + month(thrown[0]) + '월';
      await Promise.all(
        thrown.map(async (c, i) => {
          const at = landing(c, i);
          const held = locate(board, c);
          const origin = held ? center(held) : { ...actor, w: w * 0.74 };
          const el = piece(c, at);
          await move(
            el,
            [
              { ...frame(origin, w), easing: 'ease-out' },
              {
                ...frame(
                  { x: origin.x * 0.62 + at.x * 0.38, y: origin.y * 0.62 + at.y * 0.38 - w * 0.46, w },
                  w,
                  -10,
                  1.32,
                ),
                offset: 0.46,
                easing: 'ease-in',
              },
              { ...frame(at, w, 3, 0.97) },
            ],
            260,
            i * 38,
          );
          const matched = before.floor.some((f) => month(f) === month(c));
          if (!i) {
            layer.dataset.stage = 'impact';
            impact(at, matched);
          }
          await move(el, [frame(at, w, 3, 0.97), frame(at, w, -2, 1.055), frame(at, w)], 105);
        }),
      );
    }
    if (draw >= 0) {
      layer.dataset.stage = 'flip';
      bar.textContent = '더미 뒤집기';
      const at = landing(draw);
      const el = piece(draw, at, true);
      const count = pile.querySelector('i')!;
      count.textContent = String(before.deck.length - 1);
      if (before.deck.length === 1) pile.style.visibility = 'hidden';
      const up = { ...deck, y: deck.y - w * 0.35 };
      const face = el.querySelector<HTMLElement>('.card')!;
      const back = el.querySelector<HTMLElement>('.reverse')!;
      void move(back, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], 245);
      void move(face, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }], 245);
      await move(el, [{ ...frame(deck, w), easing: 'ease-out' }, frame(up, w, -5, 1.38)], 245);
      layer.dataset.stage = 'reveal';
      await move(el, [{ ...frame(up, w, -5, 1.38), offset: 0.32, easing: 'ease-in' }, frame(at, w, 2)], 245);
      impact(at, won.includes(draw));
      await move(el, [frame(at, w, 2), frame(at, w, 0, 1.045), frame(at, w)], 100);
    }
    if (won.length) {
      layer.dataset.stage = 'gather';
      bar.textContent = before.players[before.turn].name + ' · ' + won.length + '장 획득';
      const bundle = { x: deck.x * 0.5 + actor.x * 0.5, y: deck.y * 0.5 + actor.y * 0.5, w: w * 0.94 };
      const collected = won.map((c, i) => {
        const from = pieces.get(c)?.point ?? center(locate(board, c)!);
        const el = pieces.get(c)?.el ?? piece(c, from);
        const offset = i - (won.length - 1) / 2;
        return {
          el,
          from,
          mid: { ...bundle, x: bundle.x + w * 0.35 * offset },
          angle: offset * 7,
          to: center(locate(end, c)!),
        };
      });
      await Promise.all(
        collected.map(({ el, from, mid, angle }, i) =>
          move(
            el,
            [{ ...frame(from, w), easing: 'ease-in-out' }, frame(mid, w, angle)],
            255,
            Math.min(i, 4) * 18,
          ),
        ),
      );
      hit(pan, false);
      layer.dataset.stage = 'sort';
      const aligning = align();
      await Promise.all(
        collected.map(({ el, mid, angle, to }, i) =>
          move(
            el,
            [{ ...frame(mid, w, angle), offset: 0.18, easing: 'cubic-bezier(.28,.06,.18,1)' }, frame(to, w)],
            305,
            Math.min(i, 4) * 20,
          ),
        ),
      );
      await aligning;
    } else await align();
  } finally {
    layer.remove();
    end.remove();
  }
}
