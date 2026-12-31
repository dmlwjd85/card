import { chime, speakCard, speakCue } from './voice';
import { isJoker, month } from './cards';
import type { Game } from './engine';
import { bloom, cardEffect, cardHit, clack, hit, sceneOf, strike, strikeSound, type Effect } from './fx';
import { card, type Skin } from './skins';
import { sfx } from './sound';
import { acts } from './stage';
import { holdAt, jokerPause, roll, type Moment } from './events';
import { tempo, type Steps } from './turn';
import { placeStyle } from './ui';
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
const rest = (ms: number, signal: AbortSignal) =>
  ms > 0 && !signal.aborted
    ? new Promise<void>((done) => {
        const id = window.setTimeout(done, ms);
        signal.addEventListener('abort', () => (clearTimeout(id), done()), { once: true });
      })
    : undefined;
const locate = (root: Element, c: number) => root.querySelector<HTMLElement>('[data-id="' + c + '"]');

// 두 번째 판은 도착 좌표만 측정한다. 움직임이 끝날 때까지 첫 판의 차례·점수·패를 유지한다.
export async function perform(
  root: HTMLElement,
  // 다음 판의 글. 패가 날아가는 동안 만들어 누른 직후를 가볍게 한다.
  finalHTML: () => string,
  before: Game,
  after: Game,
  steps: Steps,
  skin: Skin,
  effect: Effect,
  // 내가 방금 누른 패면 소리와 말은 누르는 순간 이미 나갔다.
  { mine, spoken }: { mine: boolean; spoken: boolean },
  signal: AbortSignal,
  wait: Promise<void>,
) {
  const { thrown, jokers, draw, won, events } = steps;
  const bonus = isJoker(thrown[0]); // 손에서 조커를 냈다. 더미에서 한 장을 받고 한 번 더 낸다.
  const who = before.turn;
  const layer = document.createElement('div');
  layer.className = 'solo-layer';
  layer.setAttribute('aria-hidden', 'true');
  root.append(layer);
  const booked: ({ stop: (fade?: number) => void } | undefined)[] = [];
  const cancel = () => {
    layer.getAnimations({ subtree: true }).forEach((a) => a.finish());
    booked.forEach((b) => b?.stop());
  };
  signal.addEventListener('abort', cancel, { once: true });
  const board = root.querySelector<HTMLElement>('.game')!;
  const pile = board.querySelector<HTMLElement>('.pile')!;
  const deck = center(pile),
    w = deck.w;
  const focus = document.createElement('div');
  focus.className = 'flight-focus';
  layer.append(focus);
  const plate = board.querySelector('.turn .name')!;
  const actor = center(plate);
  const seat = Number(plate.closest('.seat')!.className.match(/seat(\d)/)![1]);
  const due = (moment: Moment) => events.filter((h) => h.moment === moment);
  // 큰일의 소리와 외침을 닿는 때에 맞춰 건다. 외침 뒤에는 옆 사람이 거든다.
  function book(moment: Moment, ms: number) {
    for (const h of due(moment)) {
      booked.push(...strikeSound(h, pan, ms));
      if (h.cue && !(h.kind === 'joker' && spoken)) speakCue(h.cue, who, after, ms + 70);
      if (h.kind !== 'joker' || !roll(after, 5, 3)) chime(h.kind === 'ppuk' ? 'laugh' : h.kind === 'jjok' ? 'cheer' : 'wow', who, after, ms + 1000);
    }
  }
  function show(moment: Moment, place?: Point) {
    for (const h of due(moment)) strike(h, sceneOf(board, seat, place), effect);
  }
  const coordinates = new Map<number, Point>();
  let end: HTMLElement | undefined;
  // 도착 자리를 재려고 보이지 않게 펼치는 다음 판. 무거워서 던진 패가 공중에 있을 때 만든다.
  function unfold() {
    if (end) return end;
    end = document.createElement('div');
    end.className = 'solo-layout';
    end.innerHTML = finalHTML();
    end.setAttribute('aria-hidden', 'true');
    root.append(end);
    for (const el of end.querySelectorAll<HTMLElement>('.won .card,.hand .card'))
      coordinates.set(Number(el.dataset.id), center(el));
    return end;
  }
  const pan = Math.max(-0.8, Math.min(0.8, ((actor.x - deck.x) / innerWidth) * 2));
  const pieces = new Map<number, { el: HTMLElement; point: Point }>();
  function piece(c: number, point: Point, back = false) {
    const el = document.createElement('div');
    el.className = 'solo-piece';
    el.style.width = w * rasterScale + 'px';
    el.style.setProperty('--w', w * rasterScale + 'px');
    el.innerHTML =
      '<i class="shade"></i>' +
      card(c, skin, true) +
      (back ? '<div class="pile reverse" style="--depth:1px;--w:' + w * rasterScale + 'px"></div>' : '');
    layer.append(el);
    const original = locate(board, c);
    if (original) (original.closest<HTMLElement>('.held') ?? original).style.visibility = 'hidden';
    pieces.set(c, { el, point });
    return el;
  }
  // 바닥 자리는 빈 칸 하나만 놓아 보고 잰다.
  const spots = new Map<number, Point>();
  function landing(c: number) {
    let spot = spots.get(c);
    if (!spot && isJoker(c)) {
      // 조커는 바닥 자리가 없다. 더미 위아래 빈칸에 잠깐 놓였다가 가져가는 사람을 따라간다.
      const list = [...thrown, ...jokers].filter(isJoker);
      const row = actor.y < deck.y - w ? -1 : 1;
      spot = { x: deck.x + (list.indexOf(c) - (list.length - 1) / 2) * w * 0.62, y: deck.y + row * w * 1.72, w: w * 1.05 };
      spots.set(c, spot);
    }
    if (!spot) {
      const mark = document.createElement('div');
      mark.className = 'stack';
      mark.style.cssText = placeStyle(after.places[c]);
      board.querySelector('.floor')!.append(mark);
      spot = center(mark);
      mark.remove();
      spots.set(c, spot);
    }
    return spot;
  }
  function align() {
    const moves: Promise<Animation>[] = [];
    for (const target of unfold().querySelectorAll<HTMLElement>('.won .card, .hand .card')) {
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
    bloom(id, peak.x, peak.y, peak.w, duration, delay);
  }
  function impact(id: number, at: Point, matched: boolean) {
    clack(effect, id, at.x, at.y, at.w, matched);
    if (matched) {
      if (mine) navigator.vibrate?.([21, 32, 11]);
      if (effect !== 'calm') {
        const under = before.floor.find((f) => month(f) === month(id));
        const tile = under == null ? undefined : locate(board, under);
        tile?.animate([{ scale: 1 }, { scale: 0.93, offset: 0.24 }, { scale: 1 }], { duration: 164 });
      }
    } else if (mine) navigator.vibrate?.(9);
  }
  // 그림자는 흐린 그림을 옮기기만 한다. filter를 움직이면 매 장면 새로 칠해야 해서 느린 기기가 버벅인다.
  function lift(el: HTMLElement, high: number, duration: number, delay = 0) {
    void move(
      el.querySelector<HTMLElement>('.shade')!,
      [
        { transform: 'translate(0,2%)', opacity: 1 },
        { transform: `translate(0,${high}%) scale(1.03)`, opacity: 0.7, offset: 0.46 },
        { transform: 'translate(0,1%)', opacity: 1 },
      ],
      duration,
      delay,
    );
  }
  // 더미에서 한 장을 집으면 남은 장수와 두께가 준다.
  let left = before.deck.length;
  function takeTop() {
    left--;
    pile.querySelector('i')!.textContent = String(left);
    pile.style.setProperty('--depth', Math.ceil(left / 3) + 'px');
    if (!left) pile.style.visibility = 'hidden';
  }
  // 뒤집힌 조커가 여럿이어도 외침은 한 번만 한다.
  let called = false;
  function bookJoker(ms: number) {
    booked.push(sfx('joker', { pan: pan * 0.4, at: ms }));
    if (!called) speakCue('joker', who, after, ms + 40);
    called = true;
  }
  function showJoker(at: Point) {
    const event = due('joker')[0];
    if (event) strike(event, sceneOf(board, seat, at), effect);
  }
  async function turnUp(c: number) {
    layer.dataset.stage = 'flip';
    if (!end) window.setTimeout(() => !signal.aborted && unfold(), 90);
    const lands = tempo.flip + tempo.reveal + 14;
    const alone = !thrown.length && !before.played.length;
    booked.push(sfx('flip', { rate: 0.9 }), sfx('flip', { at: tempo.flip * 0.74, rate: 1.2 }));
    if (!isJoker(c)) booked.push(...cardHit(c, pan * 0.5, won.includes(c), lands));
    if (alone && !isJoker(c) && !due('draw').length) speakCard(c, who, lands - 120);
    if (isJoker(c)) bookJoker(lands);
    else book('draw', lands);
    bar.textContent = '더미 뒤집기';
    const at = landing(c);
    const el = piece(c, at, true);
    takeTop();
    const up = crest(c, deck.x, deck.y - w * 0.22, 2.18);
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
    shine(c, el, up, tempo.flip * 0.79, tempo.flip * 0.21 + tempo.reveal * 0.98);
    void move(back, tilt(0), tempo.flip);
    void move(face, tilt(-180), tempo.flip);
    const shade = el.querySelector<HTMLElement>('.shade')!;
    void move(shade, [{ transform: 'translate(0,2%)' }, { transform: 'translate(3%,15%) scale(1.04)' }], tempo.flip);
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
    void move(shade, [{ transform: 'translate(3%,15%) scale(1.04)' }, { transform: 'translate(0,1%)' }], tempo.reveal);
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
    if (isJoker(c)) showJoker(at);
    else {
      impact(c, at, won.includes(c));
      show('draw', at);
    }
    await move(el, [frame(at, w, 2, 0.93), frame(at, w, 0, 1.07), frame(at, w)], tempo.bounce);
    await rest(isJoker(c) ? jokerPause : holdAt(events, 'draw'), signal);
  }
  // 조커를 낸 사람은 더미에서 한 장을 받는다. 내 패면 손패 자리에서 앞면이 열리고, 남의 패면 뒷면째 이름표로 간다.
  async function refill() {
    takeTop();
    const id = after.players[who].hand.find((c) => !before.players[who].hand.includes(c));
    const to = id === undefined ? undefined : coordinates.get(id);
    const time = tempo.gather + tempo.sort;
    sfx('flip', { pan, rate: 1.1 });
    if (id === undefined || !to) {
      const el = document.createElement('div');
      el.className = 'solo-piece';
      el.style.width = w * rasterScale + 'px';
      el.innerHTML = '<div class="pile reverse" style="--depth:1px;--w:' + w * rasterScale + 'px"></div>';
      layer.append(el);
      await move(el, [frame(deck, w), { ...frame({ ...actor, w: w * 0.6 }, w), opacity: 1, offset: 0.86 }, { ...frame({ ...actor, w: w * 0.45 }, w), opacity: 0 }], time);
      return;
    }
    const el = piece(id, to, true);
    const half = [{ offset: 0.3 }, { offset: 0.8 }];
    void move(el.querySelector<HTMLElement>('.reverse')!, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(0deg)', ...half[0] }, { transform: 'rotateY(180deg)', ...half[1] }, { transform: 'rotateY(180deg)' }], time);
    void move(el.querySelector<HTMLElement>('.card')!, [{ transform: 'rotateY(-180deg)' }, { transform: 'rotateY(-180deg)', ...half[0] }, { transform: 'rotateY(0deg)', ...half[1] }, { transform: 'rotateY(0deg)' }], time);
    await move(el, [{ ...frame(deck, w), easing: 'cubic-bezier(.3,.1,.2,1)' }, frame(to, w)], time);
  }
  const bar = board.querySelector<HTMLElement>('.bar') ?? board.querySelector<HTMLElement>('.gameTop b')!;
  try {
    const ai = before.players[before.turn].bot;
    board.classList.remove('thinking', 'my-turn', 'side0', 'side1', 'side2', 'side3');
    if (ai) board.querySelector('.gameTop b')!.textContent = before.players[before.turn].name + ' · 차례';
    if (thrown.length) {
      layer.dataset.stage = 'throw';
      const launch = ai ? tempo.botThrow : tempo.throw;
      const blast = due('throw').length > 0;
      if (!spoken) {
        sfx('throw', { pan });
        if (!blast) speakCard(thrown[0], who);
      }
      const pairs = before.floor.some((f) => month(f) === month(thrown[0]));
      if (!blast) booked.push(...cardHit(thrown[0], pan, pairs, launch + 14));
      book('throw', launch + 14);
      if (blast && !bonus && effect !== 'calm') acts.bombDrop(sceneOf(board, seat, landing(thrown[0])), launch);
      bar.textContent = before.players[before.turn].name + ' · ' + (bonus ? '조커' : month(thrown[0]) + '월');
      window.setTimeout(() => !signal.aborted && unfold(), 60);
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
          lift(el, 13, duration, delay);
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
            if (blast) show('throw', at);
            else impact(c, at, matched);
          } else hit(pan);
          await move(
            el,
            [frame(at, w, spin * 2, 0.91), frame(at, w, -spin * 1.6, 1.075), frame(at, w)],
            tempo.bounce,
          );
        }),
      );
      await rest(holdAt(events, 'throw'), signal);
    }
    if (signal.aborted) return;
    // 조커가 나오면 보통 패가 나올 때까지 이어서 뒤집는다.
    for (const c of [...jokers, draw]) {
      if (c < 0) continue;
      await turnUp(c);
      if (signal.aborted) return;
    }
    if (signal.aborted) return;
    if (won.length) {
      layer.dataset.stage = 'gather';
      unfold();
      const first = pieces.get(won[0])?.point;
      book('gather', 0);
      show('gather', first);
      await rest(holdAt(events, 'gather'), signal);
      if (signal.aborted) return;
      sfx('gather', { pan });
      if (!events.length && won.length > 1 && !roll(after, 3, 4)) chime('cheer', who, after, 60);
      bar.textContent = before.players[before.turn].name + ' · ' + won.length + '장 획득';
      for (const { el } of pieces.values()) el.classList.remove('lit');
      for (const c of won) pieces.get(c)?.el.classList.add('taken');
      if (bonus) void refill();
      const bundle = { x: deck.x * 0.5 + actor.x * 0.5, y: deck.y * 0.5 + actor.y * 0.5, w: w * 0.94 };
      const rad = ((actor.angle ?? 0) * Math.PI) / 180;
      const spacing = Math.min(0.36, 2.35 / won.length) * w;
      const collected = won.map((c, i) => {
        const from = pieces.get(c)?.point ?? center(locate(board, c)!);
        const el = pieces.get(c)?.el ?? piece(c, from);
        if (effect !== 'calm') {
          const tint = cardEffect(c).tint;
          const glow = document.createElement('i');
          glow.className = 'glow';
          glow.style.setProperty('--glow', tint);
          el.prepend(glow);
          void move(
            glow,
            [{ opacity: 0 }, { opacity: 1, offset: 0.48 }, { opacity: 0 }],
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
      sfx('slap', { pan, gain: 0.5, rate: 1.12 });
      layer.dataset.stage = 'sort';
      book('sort', tempo.sort);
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
      show('sort');
      await rest(holdAt(events, 'sort'), signal);
    } else await align();
    await wait;
    return unfold().firstElementChild ?? undefined;
  } finally {
    signal.removeEventListener('abort', cancel);
    layer.remove();
    end?.remove();
  }
}
