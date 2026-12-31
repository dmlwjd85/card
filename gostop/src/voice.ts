import { duckMusic } from './music';
import { openPack, type Pack } from './pack';
import { audible, decode, fire, type Playing } from './sound';
import { roll } from './events';
import { isJoker } from './cards';
import type { reaction } from './reactions';
import { cast } from './cast';
import { members, table, type Cue, type MemberId } from './banter';
import { dialects, regions, lineFor, type Dialect } from './lines';

// 'party'는 네 사람이 떠드는 판, 나머지는 한 사람이 읽는 지역 말투다.
type Cast = 'party' | Dialect;
const clips = import.meta.glob<string>('./voice/*/*.mp3', { eager: true, query: '?url', import: 'default' });
const packs = import.meta.glob<string>('./voice/party/*.bin', { eager: true, query: '?url', import: 'default' });
const reactions = import.meta.glob<string>('./reactions/*/*.mp3', { eager: true, query: '?url', import: 'default' });
// 네 사람 목소리가 들어온 뒤 처음 열 때는 한 번만 이 판으로 시작한다. 그 뒤로는 고른 대로 둔다.
if (globalThis.localStorage && !localStorage.getItem('gs-party')) {
  localStorage.setItem('gs-party', '1');
  if (localStorage.getItem('gs-region')) localStorage.setItem('gs-region', 'party');
}
const stored = globalThis.localStorage?.getItem('gs-region');
let chosen: Cast = regions.find((d) => d === stored) ?? 'party';
let enabled = globalThis.localStorage?.getItem('gs-lines') !== 'off';

// ── 음원 ───────────────────────────────────────────────────────────
// 받아 둔 mp3는 눌린 채로 두고(네 사람 합쳐 5MB 안쪽), 곧 쓸 것만 풀어 둔다.
const opened = new Map<MemberId, Pack>();
const raw = new Map<string, ArrayBuffer>();
const buffers = new Map<string, Promise<AudioBuffer | undefined>>();
const keep = 26;
let warming: AbortController | undefined;

function forget() {
  warming?.abort();
  warming = undefined;
  opened.clear();
  raw.clear();
  buffers.clear();
}
async function pull(url: string | undefined, signal?: AbortSignal) {
  if (!url) return;
  try {
    const response = await fetch(url, { signal, cache: 'force-cache' });
    return response.ok ? await response.arrayBuffer() : undefined;
  } catch {
    return;
  }
}
export function warmVoice() {
  if (warming || !enabled || localStorage.getItem('gs-sound') === 'off') return;
  const { signal } = (warming = new AbortController());
  void (async () => {
    if (chosen === 'party') {
      // 자리에 앉은 사람부터 받는다.
      for (const id of members.map((_, seat) => memberAt(seat))) {
        const data = await pull(packs[`./voice/party/${id}.bin`], signal);
        if (signal.aborted) return;
        if (data) opened.set(id, openPack(data));
      }
      return;
    }
    const region = chosen;
    let next = 0;
    const load = async () => {
      while (!signal.aborted && next < 48) {
        const url = clips[`./voice/${region}/${next++}.mp3`];
        const data = await pull(url, signal);
        if (data && !signal.aborted) raw.set(url, data);
      }
    };
    await Promise.all([load(), load(), load()]);
  })();
}
// 쓴 지 오래된 것부터 버려 메모리를 일정하게 지킨다.
function buffer(key: string, narrow: boolean, bytes: () => ArrayBuffer | undefined | Promise<ArrayBuffer | undefined>) {
  let found = buffers.get(key);
  if (found) buffers.delete(key);
  else
    found = (async () => {
      const data = await bytes();
      const made = data && (await decode(data, narrow));
      if (!made) buffers.delete(key);
      return made;
    })();
  buffers.set(key, found);
  if (buffers.size > keep) buffers.delete(buffers.keys().next().value!);
  return found;
}
type Clip = { key: string; text: string; url?: string; member?: MemberId };
function sound(clip: Clip) {
  return buffer(clip.key, !!clip.member, () => {
    if (clip.member) return opened.get(clip.member)?.bytes(clip.key.split('/')[1]);
    // decodeAudioData가 원본을 가져가 버리므로 사본을 넘긴다.
    const data = raw.get(clip.url!);
    return data ? data.slice(0) : pull(clip.url);
  });
}

// ── 누가 말하나 ────────────────────────────────────────────────────
let shift = 0;
let seats = 2;
// 방마다 앉는 사람이 달라진다. 같은 방의 모든 기기는 같은 사람 목소리를 듣는다.
export function seatVoices(seed: number, count: number) {
  shift = seed % members.length;
  seats = count;
}
const memberAt = (seat: number) => members[(seat + shift) % members.length];
function cardClip(seat: number, id: number): Clip {
  if (chosen !== 'party') return { key: chosen + id, text: lineFor(chosen, id), url: clips[`./voice/${chosen}/${id}.mp3`] };
  const member = memberAt(seat);
  return { key: `${member}/c${id}`, text: table[member].cards[id], member };
}
function cueClip(seat: number, cue: Cue, pick: number): Clip {
  const member = memberAt(seat);
  const lines = table[member].says[cue];
  const i = pick % lines.length;
  return { key: `${member}/${cue}${i}`, text: lines[i], member };
}
// 내 손패의 말은 미리 풀어 둔다. 누르는 순간 바로 나와야 한다.
export function readyCards(seat: number, ids: number[]) {
  if (!enabled || !warming) return;
  for (const id of ids) if (!isJoker(id)) void sound(cardClip(seat, id));
}
// 손에 든 조커를 낼 때의 외침. 어느 줄이 나올지는 다음 판 번호로 정해져 있다.
export const nextOf = (game: Now): Now => ({ rev: game.rev + 1, round: game.round });

// ── 말하기 ─────────────────────────────────────────────────────────
type Rank = 0 | 1 | 2 | 3; // 추임새 · 패 · 거드는 말 · 큰일
type Speech = { rank: Rank; seat: number; ends: number; play?: Playing; el?: HTMLElement; done: boolean; preview: boolean };
let talking: Speech[] = [];
let waiting: number[] = [];
let quiet = 0;
let anchor: (seat: number) => Element | null | undefined = () => null;
export function seatPlates(find: typeof anchor) {
  anchor = find;
}
function hush(speech: Speech, fade = 0.09) {
  speech.done = true;
  speech.play?.stop(fade);
  speech.el?.remove();
  talking = talking.filter((s) => s !== speech);
}
export function stopLine() {
  waiting.forEach(clearTimeout);
  waiting = [];
  [...talking].forEach((s) => hush(s));
  clearTimeout(quiet);
  duckMusic(false);
  document.querySelectorAll('.saying').forEach((el) => el.remove());
}
// 창을 닫으면 미리 듣던 말만 그친다. 막 시작한 판의 첫마디까지 지우지 않는다.
export function stopPreview() {
  talking.filter((s) => s.preview).forEach((s) => hush(s));
}
function later(at: number, run: () => void) {
  if (at <= 0) return run();
  const id = window.setTimeout(() => {
    waiting = waiting.filter((x) => x !== id);
    run();
  }, at);
  waiting.push(id);
}

// 말풍선은 말한 사람의 이름표 옆에서 판 쪽으로 뜬다.
function bubble(text: string, seat: number, member: MemberId | undefined, ms: number, preview: boolean) {
  const el = document.createElement('div');
  el.className = 'saying' + (member ? ' by-' + member : '');
  el.setAttribute('role', 'status');
  el.textContent = text;
  if (preview) document.querySelector('dialog')!.append(el);
  else {
    const plate = seat < seats ? anchor(seat)?.getBoundingClientRect() : undefined;
    document.body.append(el);
    if (plate?.width) {
      el.classList.add('beside');
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const px = plate.left + plate.width / 2;
      const py = plate.top + plate.height / 2;
      const dx = innerWidth / 2 - px;
      const dy = innerHeight * 0.42 - py;
      const across = Math.abs(dx) / innerWidth > Math.abs(dy) / innerHeight;
      const x = across ? (dx > 0 ? plate.right + 10 : plate.left - w - 10) : px - w / 2;
      const y = across ? py - h / 2 : dy > 0 ? plate.bottom + 9 : plate.top - h - 9;
      el.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + 'px';
      el.style.top = Math.max(4, Math.min(innerHeight - h - 4, y)) + 'px';
      el.dataset.tail = across ? (dx > 0 ? 'left' : 'right') : dy > 0 ? 'up' : 'down';
    }
  }
  const lift = el.classList.contains('beside') ? '' : 'translateX(-50%) ';
  const motion = el.animate(
    [
      { opacity: 0, transform: lift + 'scale(.7)' },
      { opacity: 1, transform: lift + 'scale(1.07)', offset: Math.min(0.2, 110 / ms) },
      { opacity: 1, transform: lift + 'scale(1)', offset: Math.min(0.3, 190 / ms) },
      { opacity: 1, transform: lift + 'scale(1)', offset: 0.9 },
      { opacity: 0, transform: lift + 'scale(.96)' },
    ],
    { duration: ms, fill: 'both' },
  );
  motion.onfinish = () => el.remove();
  return { el, motion };
}

function speak(clip: Clip, seat: number, rank: Rank, { at = 0, gain = 1, preview = false, late = 420 } = {}) {
  if (!preview && !enabled) return;
  if (!preview && rank < 3 && document.querySelector('dialog[open]')) return;
  const loading = audible() ? sound(clip) : undefined;
  later(at, () => {
    if (!preview && (document.hidden || document.querySelector('dialog[open]'))) return;
    const now = performance.now();
    talking = talking.filter((s) => !s.done && s.ends > now);
    // 큰일을 외칠 때는 앞의 말을 끊는다. 패 이야기끼리는 겹쳐 떠들되 앞사람 소리를 낮춘다.
    for (const s of [...talking]) {
      if (preview || s.seat === seat || rank === 3 || (rank === 1 && s.rank < 1)) hush(s, rank === 3 ? 0.07 : 0.1);
      else s.play?.level(0.36);
    }
    while (talking.length > 1) hush(talking[0]);
    const guess = Math.max(preview ? 2300 : 1300, clip.text.length * (clip.member ? 86 : 95));
    const { el, motion } = bubble(clip.text, seat, clip.member, guess, preview);
    const speech: Speech = { rank, seat, ends: now + guess, el, done: false, preview };
    talking.push(speech);
    if (!loading) return;
    void loading.then((data) => {
      if (speech.done) return;
      // 너무 늦게 풀린 말은 소리 없이 말풍선만 둔다. 뒷북이 침묵보다 거슬린다.
      if (!data || performance.now() - now > (preview ? 9000 : late)) {
        if (!data && !clip.member) device(clip.text);
        return;
      }
      const spread = seats > 2 ? [0, -0.5, 0, 0.5][seat] ?? 0 : 0;
      speech.play = fire(data, { gain, pan: preview ? 0 : spread, voice: true });
      if (!speech.play) return;
      const ms = speech.play.ends;
      speech.ends = performance.now() + ms;
      if (ms + 180 > guess) motion.effect?.updateTiming({ duration: ms + 180 });
      duckMusic(true);
      clearTimeout(quiet);
      quiet = window.setTimeout(() => duckMusic(false), ms + 120);
    });
  });
}
// 음원이 없는 기기에서는 기기에 든 한국어 음성으로 읽는다.
const voices = () => window.speechSynthesis?.getVoices().find((v) => /^ko(-|_|$)/i.test(v.lang));
function device(text: string) {
  const voice = voices();
  if (!voice || !window.SpeechSynthesisUtterance) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ko-KR';
  utterance.voice = voice;
  utterance.rate = 1.08;
  utterance.volume = 0.85;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export function speakCard(id: number, seat = 0, at = 0) {
  speak(cardClip(seat, id), seat, 1, { at });
}
let sampler = 0;
export function previewCard(id: number) {
  stopLine();
  if (chosen === 'party') {
    // 패를 누를 때마다 다음 사람이 읽는다.
    const member = members[sampler++ % members.length];
    const at = isJoker(id) ? id % 3 : id;
    const text = isJoker(id) ? table[member].says.joker[at] : table[member].cards[id];
    speak({ key: `${member}/${isJoker(id) ? 'joker' : 'c'}${at}`, text, member }, 0, 1, { preview: true });
    if (!opened.size) warmVoice();
  } else speak(isJoker(id) ? { key: 'joker', text: '조커다!' } : cardClip(0, id), 0, 1, { preview: true });
}
export const isParty = () => chosen === 'party';
type Now = { rev: number; round: number };
// 일이 벌어진 사람이 외친다. 지역 말투에서는 AI가 성향별 대사를 한다.
export function speakCue(cue: Cue, seat: number, game: Now, at = 0) {
  if (chosen === 'party') speak(cueClip(seat, cue, roll(game, 1, 6)), seat, 3, { at });
  // 지역 말투에는 조커 녹음이 없다. 글을 띄우고 기기 목소리로 읽는다.
  else if (cue === 'joker') speak({ key: 'joker', text: '조커다!' }, seat, 3, { at });
}
export function speakReaction(line: ReturnType<typeof reaction>, seat: number, at = 0) {
  if (!line || chosen === 'party') return;
  const url = reactions[`./reactions/${line.style}/${line.id}.mp3`];
  speak({ key: line.style + '/' + line.id, text: line.text, url }, seat, 3, { at });
}
// 옆 사람이 거든다. 둘이 치는 판에서는 구경꾼(앉지 않은 두 사람)도 끼어든다.
export function chime(cue: Cue, notSeat: number, game: Now, at = 0, salt = 7) {
  if (chosen !== 'party') return;
  const others = members.map((_, i) => i).filter((i) => i !== notSeat);
  const seat = others[roll(game, salt, others.length)];
  speak(cueClip(seat, cue, roll(game, salt + 1, 6)), seat, cue === 'cheer' ? 0 : 2, { at, gain: cue === 'cheer' ? 0.62 : 0.82 });
}
// 곧 외칠 말을 미리 풀어 둔다.
export function readyCue(cue: Cue, seat: number, game: Now) {
  if (enabled && chosen === 'party' && audible()) void sound(cueClip(seat, cue, roll(game, 1, 6)));
}

// ── 설정 ───────────────────────────────────────────────────────────
export function lineSettings() {
  const who =
    chosen === 'party'
      ? members.map((id) => table[id].name).join(' · ') + ' · 음성 Qwen3-TTS'
      : clips[`./voice/${chosen}/0.mp3`]
        ? `${cast[chosen].join(' · ')} · ElevenLabs`
        : voices()
          ? '기기 한국어 음성'
          : '한국어 음성이 없는 기기에서는 자막으로 표시돼요.';
  const option = (id: Cast, name: string) => `<option value="${id}" ${id === chosen ? 'selected' : ''}>${name}</option>`;
  return `<p>패 대사</p><div class="pair speech"><select aria-label="패 대사 말투">${option('party', '시끌벅적 네 사람')}${regions.map((d) => option(d, dialects[d])).join('')}</select>
  <button type="button" data-cmd="lines" aria-pressed="${enabled}">${enabled ? '켜짐' : '꺼짐'}</button>
  <button type="button" data-cmd="listen">미리 듣기</button></div>
  <small class="source">${who}</small>`;
}
export function setRegion(value: string) {
  const selected: Cast | undefined = value === 'party' ? 'party' : regions.find((d) => d === value);
  if (!selected) return;
  stopLine();
  forget();
  chosen = selected;
  localStorage.setItem('gs-region', chosen);
}
export function toggleLines() {
  stopLine();
  enabled = !enabled;
  if (!enabled) forget();
  localStorage.setItem('gs-lines', enabled ? 'on' : 'off');
}
