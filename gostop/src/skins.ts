import { kind, label } from './cards';
import back from './art/back.webp';
import seasons from './art/seasons.webp';
import powder from './art/powder.webp';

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
export function warmDeck(skin: Skin) {
  const urls = Array.from({ length: 48 }, (_, id) => faceUrl(id, skin));
  for (const url of [back, seasons, powder, ...urls]) {
    if (loaded.has(url)) continue;
    const image = new Image();
    image.fetchPriority = url === seasons || url === powder ? 'auto' : 'low';
    image.onerror = () => loaded.delete(url);
    image.src = url;
    loaded.set(url, image);
  }
}

export function card(id: number, skin: Skin) {
  const mark = id === 40 ? '光' : kind(id) === '쌍피' ? '×2' : '';
  const seal = mark ? `<span class="seal" aria-hidden="true"><span>${mark}</span></span>` : '';
  return `<span class="card ${skin}" data-id="${id}"><img draggable="false" src="${faceUrl(id, skin)}" alt="${label(id)}">${seal}</span>`;
}
