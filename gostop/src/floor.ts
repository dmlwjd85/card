import { month } from './cards';
import type { Game } from './engine';

export type Place = { slot: number; layer: number };
export type Places = Record<number, Place>;

export function visibleFloor(s: Game) {
  if (s.phase !== 'pick') return s.floor;
  return [...s.floor, ...s.pending, ...(s.drawn < 0 ? s.played : [s.drawn])];
}

// 한 달에 한 자리, 한 자리에 네 층. 직전 패를 수거하는 동안은 그 위치를 재사용하지 않는다.
export function placeCards(ids: number[], previous: Places = {}): Places {
  const places: Places = {};
  const reserved = new Map<number, number>();
  const used = new Set<number>();
  for (const [key, place] of Object.entries(previous)) {
    reserved.set(month(Number(key)), place.slot);
    used.add(place.slot);
    if (ids.includes(Number(key))) places[Number(key)] = place;
  }
  for (const id of ids) {
    if (places[id]) continue;
    const m = month(id);
    let slot = reserved.get(m);
    if (slot === undefined) {
      slot = 0;
      while (used.has(slot)) slot++;
      reserved.set(m, slot);
      used.add(slot);
    }
    let layer = 0;
    while (Object.values(places).some((p) => p.slot === slot && p.layer === layer)) layer++;
    places[id] = { slot, layer };
  }
  return places;
}

// 더미 중심을 원점으로 한 좌표. 패의 가로 길이가 한 단위이며 같은 달만 바깥으로 겹친다.
export function coordinates({ slot, layer }: Place) {
  const col = slot % 2 === 0 ? -1 : 1;
  const row = Math.floor(slot / 2) % 2 === 0 ? -1 : 1;
  const band = Math.floor(slot / 4);
  const dx = [0, 0.23, 0.34, 0.41][layer],
    dy = layer * 0.075;
  // 가로로 긴 판은 좌우 3열, 정사각형에 가까운 판은 좌우 2열, 세로로 긴 판은 더미 바깥 고리.
  const pair = Math.floor(slot / 2);
  return {
    x: col * (1.38 + band * 1.5 + dx),
    y: row * (0.96 + dy),
    midX: col * ([1.38, 1.38, 2.88, 2.88, 2.88, 1.38][pair] + dx),
    midY: [-1, 1, 0, -1, 1, 0][pair] * (1.94 + dy),
    narrowX: col * ((band === 1 ? 0.65 : 2.15) + dx),
    narrowY: row * ((band === 0 ? 0.97 : 2.92) + dy),
  };
}
