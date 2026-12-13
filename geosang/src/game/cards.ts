import type { Card, Color, Five, Noble, Tier } from './types';

/**
 * 우리 덱. 카드마다 "자기 색에서 몇 칸 떨어진 색을 몇 개"로 비용을 적고,
 * 다섯 색에 돌려 붙여 색끼리 공평하게 만든다. (1단계 8장·2단계 6장·3단계 4장 × 5색 = 90장)
 */
type Pattern = { points: number; cost: Record<number, number> };

const TIER1: Pattern[] = [
  { points: 0, cost: { 1: 1, 2: 1, 3: 1, 4: 1 } },
  { points: 0, cost: { 1: 1, 2: 1, 3: 2, 4: 1 } },
  { points: 0, cost: { 1: 2, 2: 2, 4: 1 } },
  { points: 0, cost: { 0: 1, 2: 1, 3: 3 } },
  { points: 0, cost: { 1: 2, 3: 1 } },
  { points: 0, cost: { 2: 2, 4: 2 } },
  { points: 0, cost: { 3: 3 } },
  { points: 1, cost: { 4: 4 } },
];

const TIER2: Pattern[] = [
  { points: 1, cost: { 1: 2, 2: 2, 4: 3 } },
  { points: 1, cost: { 0: 2, 2: 3, 3: 3 } },
  { points: 2, cost: { 2: 1, 3: 4, 4: 2 } },
  { points: 2, cost: { 3: 5 } },
  { points: 2, cost: { 0: 3, 4: 5 } },
  { points: 3, cost: { 0: 6 } },
];

const TIER3: Pattern[] = [
  { points: 3, cost: { 1: 3, 2: 3, 3: 5, 4: 3 } },
  { points: 4, cost: { 2: 7 } },
  { points: 4, cost: { 0: 3, 1: 3, 2: 6 } },
  { points: 5, cost: { 0: 3, 2: 7 } },
];

function five(color: Color, cost: Record<number, number>): Five {
  const out: Five = [0, 0, 0, 0, 0];
  for (const [offset, amount] of Object.entries(cost)) {
    out[(color + Number(offset)) % 5] += amount;
  }
  return out;
}

function build(tier: Tier, patterns: Pattern[]): Card[] {
  const cards: Card[] = [];
  for (let color = 0 as Color; color < 5; color = (color + 1) as Color) {
    patterns.forEach((pattern, i) => {
      cards.push({ id: `t${tier}-${color}-${i}`, tier, color, points: pattern.points, cost: five(color, pattern.cost) });
    });
  }
  return cards;
}

export const CARDS: Card[] = [...build(1, TIER1), ...build(2, TIER2), ...build(3, TIER3)];
export const CARD_BY_ID = new Map(CARDS.map((card) => [card.id, card]));

function nobles(): Noble[] {
  const list: Noble[] = [];
  for (let c = 0; c < 5; c += 1) {
    const need: Five = [0, 0, 0, 0, 0];
    need[c] = 4;
    need[(c + 2) % 5] = 4;
    list.push({ id: `n-pair-${c}`, points: 3, need });
  }
  for (let c = 0; c < 5; c += 1) {
    const need: Five = [0, 0, 0, 0, 0];
    need[c] = 3;
    need[(c + 1) % 5] = 3;
    need[(c + 3) % 5] = 3;
    list.push({ id: `n-trio-${c}`, points: 3, need });
  }
  return list;
}

export const NOBLES: Noble[] = nobles();
export const NOBLE_BY_ID = new Map(NOBLES.map((noble) => [noble.id, noble]));

export function card(id: string): Card {
  const found = CARD_BY_ID.get(id);
  if (!found) throw new Error(`unknown card ${id}`);
  return found;
}

export function noble(id: string): Noble {
  const found = NOBLE_BY_ID.get(id);
  if (!found) throw new Error(`unknown noble ${id}`);
  return found;
}
