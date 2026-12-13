import { speakCard } from './voice';
import { month } from './cards';
import type { Game } from './engine';
import { bloom, cardEffect, dust, burst, hit, cardHit, rustle, type Effect } from './fx';
import { card, type Skin } from './skins';

import { tempo, type Steps } from './turn';
export { sequence } from './turn';

type Point = { x: number; y: number; w: number; angle?: number };
function center(el: Element): Point {
  const r = el.getBoundingClientRect();
  const angle = Number(el.closest<HTMLElement>('.table .seat')?.dataset.angle ?? 0);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: angle % 180 ? r.height : r.width, angle };
}
// Render the moving artwork at its peak size so the lacquer details stay sharp.
const rasterScale = 2.4;
const frame = (p: Point, w: number, angle = p.angle ?? 0, scale = 1) => ({
  transform: `translate(${p.x}px,${p.y}px) translate(-50%,-50%) rotate(${angle}deg) scale(${(p.w / (w * rasterScale)) * scale})`,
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
  steps: Steps,
  skin: Skin,
  effect: Effect,
  mine: boolean,
  signal: AbortSignal,
  wait: Promise<void>,
) {
  const { thrown, draw, won } = steps;
  const end = document.createElement('div');
  end.className = 'solo-layout';
  end.innerHTML = finalHTML;
  const layer = document.createElement('div');
  layer.className = 'solo-layer';
  layer.setAttribute('aria-hidden', 'true');
  end.inert = true;
  root.append(end, layer);
  const cancel = () => layer.getAnimations({ subtree: true }).forEach((a) => a.finish());
  signal.addEventListener('abort', cancel, { once: true });
  const board = root.querySelector<HTMLElement>('.game')!;
  const pile = board.querySelector<HTMLElement>('.pile')!;
  const deck = center(pile),
    w = deck.w;
  const focus = document.createElement('div');
  focus.className = 'flight-focus';
  layer.append(focus);
  const actor = center(board.querySelector('.turn .name')!);
  const coordinates = new Map<number, Point>();
  for (const el of end.querySelectorAll<HTMLElement>('.won .card,.hand .card'))
    coordinates.set(Number(el.dataset.id), center(el));
  const pan = Math.max(-0.8, Math.min(0.8, ((actor.x - deck.x) / innerWidth) * 2));
  const pieces = new Map<number, { el: HTMLElement; point: Point }>();
  function piece(c: number, point: Point, back = false) {
    const el = document.createElement('div');
    el.className = 'solo-piece';
    el.style.width = w * rasterScale + 'px';
    el.innerHTML =
      card(c, skin) +
      (back ? '<div class="pile reverse" style="--depth:1px;--w:' + w * rasterScale + 'px"></div>' : '');
    layer.append(el);
    const original = locate(board, c);
    if (original) (original.closest<HTMLElement>('.held') ?? original).style.visibility = 'hidden';
    pieces.set(c, { el, point });
    return el;
  }
  function landing(c: number) {
    return center(end.querySelector('[data-place="' + c + '"]')!);
  }
  function align() {
    const moves: Promise<Animation>[] = [];
    for (const target of end.querySelectorAll<HTMLElement>('.won .card, .hand .card')) {
      const id = Number(target.dataset.id);
      if (won.includes(id)) continue;
      const placed = pieces.get(id);
      const original = locate(board, id);
      if (!placed && !original) continue;
      if (target.closest('.hand') && !original?.closest('.hand')) continue;
      const to = coordinates.get(id)!,
        from = placed?.point ?? center(original!);
      if (Math.hypot(to.x - from.x, to.y - from.y) < 1 && Math.abs(to.w - from.w) < 1) continue;
      const el = placed?.el ?? piece(id, from);
      moves.push(move(el, [{ ...frame(from, w), easing: 'ease-in-out' }, frame(to, w)], tempo.align));
    }
    return Promise.all(moves);
  }
  // Keep the card and its own monthly illustration together at the crest
  // of the throw. The actual landing slot never moves.
  function crest(id: number, x: number, y: number, scale: number): Point {
    const width = Math.min(w * scale * cardEffect(id).power, innerWidth * 0.27, innerHeight * 0.27);
    const inset = width * 1.26;
    return {
      x: Math.min(innerWidth - inset, Math.max(inset, x)),
      y: Math.min(innerHeight - inset, Math.max(inset, y)),
      w: width,
    };
  }
  function shine(id: number, el: HTMLElement, peak: Point, delay: number, duration: number, halo = true) {
    if (effect === 'calm') return;
    el.classList.add('lit');
    el.style.setProperty('--glow', cardEffect(id).tint);
    el.style.setProperty('--glint', duration * 0.78 + 'ms');
    el.style.setProperty('--delay', delay + 'ms');
    if (!halo) return;
    void move(
      focus,
      [{ opacity: 0 }, { opacity: 0.44, offset: 0.26 }, { opacity: 0.38, offset: 0.63 }, { opacity: 0 }],
      duration,
      delay,
    );
    bloom(id, peak.x, peak.y, peak.w, duration, delay, signal);
  }
  function impact(id: number, at: Point, matched: boolean) {
    cardHit(id, (at.x - deck.x) / innerWidth, matched);
    if (effect !== 'calm') dust(at.x, at.y, at.w, matched);
    if (matched) {
      burst(effect, at.x, at.y, 0, false, id);
      if (mine) navigator.vibrate?.([21, 32, 11]);
      if (effect !== 'calm') {
        const under = before.floor.find((f) => month(f) === month(id));
        const tile = under == null ? undefined : locate(board, under);
        tile?.animate(
          [{ scale: 1 }, { scale: 0.96, filter: 'brightness(1.45)', offset: 0.24 }, { scale: 1 }],
          { duration: 164 },
        );
      }
    } else if (mine) navigator.vibrate?.(9);
  }
  try {
    const bar = board.querySelector<HTMLElement>('.bar') ?? board.querySelector<HTMLElement>('.gameTop b')!;
    const ai = before.players[before.turn].bot;
    board.classList.remove('thinking');
    if (ai) board.querySelector('.gameTop b')!.textContent = before.players[before.turn].name + ' · 차례';
    if (thrown.length) {
      layer.dataset.stage = 'throw';
      speakCard(thrown[0]);
      rustle();
      bar.textContent = before.players[before.turn].name + ' · ' + month(thrown[0]) + '월';
      await Promise.all(
        thrown.map(async (c, i) => {
          const at = landing(c);
          const held = locate(board, c);
          const origin = held ? center(held) : { ...actor, w: w * 0.74 };
          const el = piece(c, at, !held);
          const duration = ai ? tempo.botThrow : tempo.throw;
          const delay = i * tempo.stagger;
          if (!held) {
            void move(
              el.querySelector<HTMLElement>('.reverse')!,
              [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }],
              duration * 0.47,
              delay,
            );
            void move(
              el.querySelector<HTMLElement>('.card')!,
              [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(0deg)' }],
              duration * 0.47,
              delay,
            );
          }
          const spin = origin.x > at.x ? 1 : -1;
          // 손에서 멀어질 때 그림자가 벌어지고 착지할 때 바닥에 붙는다.
          const peak = crest(
            c,
            origin.x * 0.38 + at.x * 0.62,
            origin.y * 0.38 + at.y * 0.62 - w * 0.43,
            thrown.length > 1 ? 1.45 : 1.91,
          );
          if (thrown.length > 1) peak.x += (i - (thrown.length - 1) / 2) * peak.w * 0.56;
          shine(c, el, peak, delay + duration * 0.19, duration * 0.85, i === Math.floor(thrown.length / 2));
          void move(
            el,
            [
              { filter: 'drop-shadow(0 3px 3px #0006)' },
              { filter: 'drop-shadow(0 19px 11px #0007)', offset: 0.46 },
              { filter: 'drop-shadow(0 1px 1px #0005)' },
            ],
            duration,
            delay,
          );
          await move(
            el,
            [
              { ...frame(origin, w), easing: 'cubic-bezier(.12,.54,.42,.96)' },
              { ...frame(peak, w, spin * 9), offset: 0.43, easing: 'ease-out' },
              { ...frame(peak, w, spin * 3, 1.035), offset: 0.61, easing: 'cubic-bezier(.45,.01,.83,.4)' },
              { ...frame(at, w, spin * 2, 0.91) },
            ],
            duration,
            delay,
          );
          if (signal.aborted) return;
          const matched = before.floor.some((f) => month(f) === month(c));
          if (!i) {
            layer.dataset.stage = 'impact';
            impact(c, at, matched);
          } else cardHit(c, pan);
          await move(
            el,
            [frame(at, w, spin * 2, 0.91), frame(at, w, -spin * 1.6, 1.075), frame(at, w)],
            tempo.bounce,
          );
        }),
      );
    }
    if (signal.aborted) return;
    if (draw >= 0) {
      layer.dataset.stage = 'flip';
      rustle(0, 0.74);
      rustle(tempo.flip * 0.00069, 1.3);
      bar.textContent = '더미 뒤집기';
      const at = landing(draw);
      const el = piece(draw, at, true);
      const count = pile.querySelector('i')!;
      count.textContent = String(before.deck.length - 1);
      pile.style.setProperty('--depth', Math.ceil((before.deck.length - 1) / 3) + 'px');
      if (before.deck.length === 1) pile.style.visibility = 'hidden';
      const up = crest(draw, deck.x, deck.y - w * 0.22, 2.18);
      // Lift the back, balance on its edge, then snap through the last
      // quarter-turn. No month or rank is visible until the front turns up.
      const face = el.querySelector<HTMLElement>('.card')!;
      const back = el.querySelector<HTMLElement>('.reverse')!;
      const tilt = (turn: number) => [
        { transform: 'rotateY(' + turn + 'deg)', easing: 'ease-out' },
        { transform: 'rotateY(' + (turn + 18) + 'deg)', offset: 0.28, easing: 'ease-in-out' },
        { transform: 'rotateY(' + (turn + 70) + 'deg)', offset: 0.57, easing: 'ease-out' },
        { transform: 'rotateY(' + (turn + 79) + 'deg)', offset: 0.74, easing: 'cubic-bezier(.33,0,.09,1)' },
        { transform: 'rotateY(' + (turn + 180) + 'deg)' },
      ];
      const edge = { x: deck.x - w * 0.24, y: deck.y - w * 0.53, w: w * 1.7 };
      shine(draw, el, up, tempo.flip * 0.79, tempo.flip * 0.21 + tempo.reveal * 0.98);
      void move(back, tilt(0), tempo.flip);
      void move(face, tilt(-180), tempo.flip);
      void move(
        el,
        [
          { filter: 'drop-shadow(0 2px 1px #0007)' },
          { filter: 'drop-shadow(5px 16px 8px #000b)', offset: 0.41 },
          { filter: 'drop-shadow(0 23px 12px #0009)' },
        ],
        tempo.flip,
      );
      await move(
        el,
        [
          { ...frame(deck, w), easing: 'ease-out' },
          {
            ...frame({ x: deck.x + w * 0.14, y: deck.y - w * 0.21, w: w * 1.26 }, w, 6),
            offset: 0.27,
            easing: 'ease-in-out',
          },
          { ...frame(edge, w, -11), offset: 0.58, easing: 'ease-out' },
          { ...frame(edge, w, -13, 1.02), offset: 0.74, easing: 'cubic-bezier(.18,.75,.32,1)' },
          frame(up, w, -7),
        ],
        tempo.flip,
      );
      if (signal.aborted) return;
      layer.dataset.stage = 'reveal';
      void move(
        el,
        [
          { filter: 'drop-shadow(0 23px 12px #0009)', offset: 0.46 },
          { filter: 'drop-shadow(0 2px 1px #0006)' },
        ],
        tempo.reveal,
      );
      await move(
        el,
        [
          frame(up, w, -7),
          { ...frame(up, w, 1, 1.06), offset: 0.46, easing: 'cubic-bezier(.48,.02,.8,.35)' },
          frame(at, w, 2, 0.93),
        ],
        tempo.reveal,
      );
      if (signal.aborted) return;
      if (!thrown.length && !before.played.length) speakCard(draw);
      impact(draw, at, won.includes(draw));
      await move(el, [frame(at, w, 2, 0.93), frame(at, w, 0, 1.07), frame(at, w)], tempo.bounce);
    }
    if (signal.aborted) return;
    if (won.length) {
      layer.dataset.stage = 'gather';
      rustle();
      bar.textContent = before.players[before.turn].name + ' · ' + won.length + '장 획득';
      for (const { el } of pieces.values()) el.classList.remove('lit');
      const bundle = { x: deck.x * 0.5 + actor.x * 0.5, y: deck.y * 0.5 + actor.y * 0.5, w: w * 0.94 };
      const rad = ((actor.angle ?? 0) * Math.PI) / 180;
      const spacing = Math.min(0.36, 2.35 / won.length) * w;
      const collected = won.map((c, i) => {
        const from = pieces.get(c)?.point ?? center(locate(board, c)!);
        const el = pieces.get(c)?.el ?? piece(c, from);
        if (effect !== 'calm') {
          const tint = cardEffect(c).tint;
          const face = el.querySelector<HTMLElement>('.card')!;
          void move(
            face,
            [
              { boxShadow: '0 0 0 transparent' },
              { boxShadow: '0 0 20px 6px ' + tint, offset: 0.48 },
              { boxShadow: '0 0 0 transparent' },
            ],
            tempo.gather + tempo.sort,
            i * tempo.fan,
          );
        }
        const offset = i - (won.length - 1) / 2;
        return {
          el,
          from,
          mid: {
            ...bundle,
            x: bundle.x + Math.cos(rad) * spacing * offset,
            y: bundle.y + Math.sin(rad) * spacing * offset,
          },
          angle: (actor.angle ?? 0) * 0.62 + offset * 6,
          to: coordinates.get(c)!,
        };
      });
      await Promise.all(
        collected.map(({ el, from, mid, angle }, i) =>
          move(
            el,
            [{ ...frame(from, w), easing: 'ease-in-out' }, frame(mid, w, angle)],
            tempo.gather,
            Math.min(i, 4) * tempo.fan,
          ),
        ),
      );
      if (signal.aborted) return;
      hit(pan, false);
      rustle(0.1);
      layer.dataset.stage = 'sort';
      const aligning = align();
      await Promise.all(
        collected.map(({ el, mid, angle, to }, i) =>
          move(
            el,
            [{ ...frame(mid, w, angle), offset: 0.18, easing: 'cubic-bezier(.28,.06,.18,1)' }, frame(to, w)],
            tempo.sort,
            Math.min(i, 4) * tempo.fan,
          ),
        ),
      );
      await aligning;
    } else await align();
    await wait;
    return end.firstElementChild ?? undefined;
  } finally {
    signal.removeEventListener('abort', cancel);
    layer.remove();
    end.remove();
  }
}
