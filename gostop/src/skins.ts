import { kind, label } from './cards';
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
  const shared = kind(id) === '피' && kind(id - 1) === '피';
  const url = art[`./art/${skin}/${shared ? id - 1 : id}.webp`];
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
  for (let id = 0; id < 48; id++) image(faceUrl(id, skin));
}
export function card(id: number, skin: Skin) {
  const mark = id === 40 ? '光' : kind(id) === '쌍피' ? '×2' : '';
  const seal = mark ? `<span class="seal" aria-hidden="true"><span>${mark}</span></span>` : '';
  return `<span class="card ${skin}" data-id="${id}"><img draggable="false" src="${faceUrl(id, skin)}" alt="${label(id)}">${seal}</span>`;
}
