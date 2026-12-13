import { duckMusic } from './music';
import type { reaction } from './reactions';
import { cast } from './cast';
import { dialects, regions, lineFor, type Dialect } from './lines';

const clips = import.meta.glob<string>('./voice/*/*.mp3', { eager: true, query: '?url', import: 'default' });
const reactions = import.meta.glob<string>('./reactions/*/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});
let region: Dialect = regions.find((d) => d === globalThis.localStorage?.getItem('gs-region')) ?? 'chungnam';
let enabled = globalThis.localStorage?.getItem('gs-lines') !== 'off';
let player: HTMLAudioElement | undefined;
let utterance: SpeechSynthesisUtterance | undefined;
let serial = 0;
const clip = (id: number) => clips[`./voice/${region}/${id}.mp3`];
const voices = () => window.speechSynthesis?.getVoices().find((v) => /^ko(-|_|$)/i.test(v.lang));
// 플레이할 때 선택한 화자의 짧은 MP3만 보관한다. 화자 변경 시 이전 URL은 해제한다.
const cache = new Map<number, string>();
let warming: AbortController | undefined;
function clearCache() {
  warming?.abort();
  warming = undefined;
  for (const url of cache.values()) URL.revokeObjectURL(url);
  cache.clear();
}
export function warmVoice() {
  if (warming || !enabled || localStorage.getItem('gs-sound') === 'off') return;
  const { signal } = (warming = new AbortController());
  let next = 0;
  async function load() {
    while (!signal.aborted && next < 48) {
      const id = next++;
      const url = clip(id);
      if (!url) continue;
      try {
        const response = await fetch(url, { signal, cache: 'force-cache' });
        if (!response.ok) continue;
        const data = await response.blob();
        if (!signal.aborted && data.size && data.type.startsWith('audio/'))
          cache.set(id, URL.createObjectURL(data));
      } catch {
        // 불러오지 못한 패는 실제 재생 시 번들 URL로 한 번 더 시도한다.
      }
    }
  }
  for (let i = 0; i < 3; i++) void load();
}
export function lineSettings() {
  const [name, role] = cast[region];
  return `<p>패 대사</p><div class="pair speech"><select aria-label="지역 말투">${regions.map((d) => `<option value="${d}" ${d === region ? 'selected' : ''}>${dialects[d]}</option>`).join('')}</select>
  <button type="button" data-cmd="lines" aria-pressed="${enabled}">${enabled ? '켜짐' : '꺼짐'}</button>
  <button type="button" data-cmd="listen">미리 듣기</button></div>
  <small class="source">${clip(0) ? `${name} · ${role} · ElevenLabs` : voices() ? '기기 한국어 음성' : '한국어 음성이 없는 기기에서는 자막으로 표시돼요.'}</small>`;
}
export function setRegion(value: string) {
  const selected = regions.find((d) => d === value);
  if (!selected) return;
  stopLine();
  clearCache();
  region = selected;
  localStorage.setItem('gs-region', region);
}
export function toggleLines() {
  stopLine();
  enabled = !enabled;
  if (!enabled) clearCache();
  localStorage.setItem('gs-lines', enabled ? 'on' : 'off');
}
export function stopLine() {
  serial++;
  duckMusic(false);
  player?.pause();
  player = undefined;
  if (utterance) window.speechSynthesis?.cancel();
  utterance = undefined;
  document.querySelector('.saying')?.remove();
}
export function speakCard(id: number, preview = false) {
  speak(lineFor(region, id), cache.get(id) ?? clip(id), preview);
}
export function speakReaction(line: ReturnType<typeof reaction>) {
  if (line) speak(line.text, reactions[`./reactions/${line.style}/${line.id}.mp3`], false);
}
function speak(text: string, url: string | undefined, preview: boolean) {
  if (!preview && (!enabled || document.hidden || document.querySelector('dialog[open]'))) return;
  stopLine();
  const token = serial;
  const caption = document.createElement('div');
  caption.className = 'saying';
  caption.setAttribute('role', 'status');
  caption.textContent = text;
  (preview ? document.querySelector('dialog')! : document.body).append(caption);
  const animation = caption.animate(
    [
      { opacity: 0, translate: '0 5px' },
      { opacity: 1, translate: '0 0', offset: 0.1 },
      { opacity: 1, offset: 0.83 },
      { opacity: 0 },
    ],
    { duration: preview ? 2600 : 1820, fill: 'both' },
  );
  animation.onfinish = () => caption.remove();
  if (globalThis.localStorage?.getItem('gs-sound') === 'off') return;
  const finish = () => {
    if (serial === token) duckMusic(false);
  };
  const fallback = () => {
    if (serial !== token) return;
    const voice = voices();
    if (!voice || !window.SpeechSynthesisUtterance) return finish();
    utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.voice = voice;
    utterance.rate = 1.08;
    utterance.volume = 0.85;
    utterance.onstart = () => {
      if (serial === token) duckMusic(true);
    };
    utterance.onend = utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  };

  if (!url) return fallback();
  player = new Audio(url);
  player.volume = 0.85;
  player.onended = player.onerror = finish;
  player.onplaying = () => {
    if (serial !== token || !player || !Number.isFinite(player.duration)) return;
    duckMusic(true);
    const ms = Math.max(preview ? 2600 : 1820, player.duration * 1000 + 200);
    animation.effect?.updateTiming({ duration: ms });
    animation.currentTime = 0;
  };
  void player.play().catch(fallback);
}
