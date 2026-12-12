import { dialects, regions, lineFor, type Dialect } from './lines';

const clips = import.meta.glob<string>('./voice/*/*.mp3', { eager: true, query: '?url', import: 'default' });
let region: Dialect = regions.find((d) => d === globalThis.localStorage?.getItem('gs-region')) ?? 'chungnam';
let enabled = globalThis.localStorage?.getItem('gs-lines') !== 'off';
let player: HTMLAudioElement | undefined;
let utterance: SpeechSynthesisUtterance | undefined;
let serial = 0;
const clip = (id: number) => clips[`./voice/${region}/${id}.mp3`];
const voices = () => window.speechSynthesis?.getVoices().find((v) => /^ko(-|_|$)/i.test(v.lang));
export function lineSettings() {
  return `<p>패 대사</p><div class="pair speech"><select aria-label="지역 말투">${regions.map((d) => `<option value="${d}" ${d === region ? 'selected' : ''}>${dialects[d]}</option>`).join('')}</select>
  <button type="button" data-cmd="lines" aria-pressed="${enabled}">${enabled ? '켜짐' : '꺼짐'}</button>
  <button type="button" data-cmd="listen">미리 듣기</button></div>
  <small class="source">${clip(0) ? 'ElevenLabs' : voices() ? '기기 한국어 음성' : '한국어 음성이 없는 기기에서는 자막으로 표시돼요.'}</small>`;
}
export function setRegion(value: string) {
  const selected = regions.find((d) => d === value);
  if (!selected) return;
  stopLine();
  region = selected;
  localStorage.setItem('gs-region', region);
}
export function toggleLines() {
  stopLine();
  enabled = !enabled;
  localStorage.setItem('gs-lines', enabled ? 'on' : 'off');
}
export function stopLine() {
  serial++;
  player?.pause();
  player = undefined;
  if (utterance) window.speechSynthesis?.cancel();
  utterance = undefined;
  document.querySelector('.saying')?.remove();
}
export function speakCard(id: number, preview = false) {
  if (!preview && (!enabled || document.querySelector('dialog[open]'))) return;
  stopLine();
  const token = serial;
  const text = lineFor(region, id);
  const caption = document.createElement('div');
  caption.className = 'saying';
  caption.setAttribute('role', 'status');
  caption.textContent = text;
  (preview ? document.querySelector('dialog')! : document.body).append(caption);
  caption.animate(
    [
      { opacity: 0, translate: '0 5px' },
      { opacity: 1, translate: '0 0', offset: 0.1 },
      { opacity: 1, offset: 0.83 },
      { opacity: 0 },
    ],
    { duration: preview ? 2600 : 1820, fill: 'both' },
  ).onfinish = () => caption.remove();
  if (globalThis.localStorage?.getItem('gs-sound') === 'off') return;
  const fallback = () => {
    if (serial !== token) return;
    const voice = voices();
    if (!voice || !window.SpeechSynthesisUtterance) return;
    utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.voice = voice;
    utterance.rate = 1.08;
    utterance.volume = 0.85;
    window.speechSynthesis.speak(utterance);
  };
  const url = clip(id);
  if (!url) return fallback();
  player = new Audio(url);
  player.volume = 0.85;
  void player.play().catch(fallback);
}
