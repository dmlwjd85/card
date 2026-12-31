import { isJoker, kind, label, month } from './cards';
import back from './art/back.webp';

export const skins = {
  ivory: { name: '전통 나전' },
  pearl: { name: '흑칠 나전' },
  modern: { name: '모던 클래식' },
  folk: { name: '한지 민화' },
};
export type Skin = keyof typeof skins;
const art = import.meta.glob<string>('./art/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

// 같은 월의 일반 피 두 장은 그림만 공유한다. 판정과 애니메이션은 개별 ID를 유지한다.
export function faceUrl(id: number, skin: Skin) {
  const shared = !isJoker(id) && kind(id) === '피' && kind(id - 1) === '피';
  // 조커 그림은 쌍피와 쓰리피 두 장이다.
  const name = isJoker(id) ? (kind(id) === '쌍피' ? 'joker2' : 'joker3') : shared ? id - 1 : id;
  const url = art[`./art/${skin}/${name}.webp`];
  if (!url) throw new Error(`화투 원화 누락 ${skin} ${id}`);
  return url;
}

const loaded = new Map<string, HTMLImageElement>();
function image(url: string) {
  let found = loaded.get(url);
  if (!found) {
    found = new Image();
    found.fetchPriority = 'low';
    found.onerror = () => loaded.delete(url);
    found.src = url;
    loaded.set(url, found);
  }
}
export function warmDeck(skin: Skin) {
  image(back);
  for (let id = 0; id < 50; id++) image(faceUrl(id, skin));
}
// 바닥에 놓이는 패에는 손패처럼 달 숫자를 붙인다(numbered).
export function card(id: number, skin: Skin, numbered = false) {
  const mark = id === 40 ? '光' : ({ 쌍피: '×2', 쓰리피: '×3' }[kind(id)] ?? '');
  const number = numbered && !isJoker(id) ? `<b class="month" aria-hidden="true">${month(id)}월</b>` : '';
  const seal = mark ? `<span class="seal${mark.length > 1 ? ' worth' : ''}" aria-hidden="true"><span>${mark}</span></span>` : '';
  return `<span class="card ${skin}" data-id="${id}"><img draggable="false" src="${faceUrl(id, skin)}" alt="${label(id)}">${seal}${number}</span>`;
}
