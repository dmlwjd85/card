// 월별 4장씩 고정한 ID. 그림이나 스킨은 판정에 관여하지 않는다.
export const months = '송학 매조 벚꽃 흑싸리 난초 모란 홍싸리 억새 국화 단풍 오동 비'.split(' ');
export const kinds = [
  '광 홍단 피 피',
  '열끗 홍단 피 피',
  '광 홍단 피 피',
  '열끗 초단 피 피',
  '열끗 초단 피 피',
  '열끗 청단 피 피',
  '열끗 초단 피 피',
  '광 열끗 피 피',
  '열끗 청단 피 피',
  '열끗 청단 피 피',
  '광 쌍피 피 피',
  '광 열끗 띠 쌍피',
].flatMap((row) => row.split(' '));
export const month = (c: number) => Math.floor(c / 4) + 1;
export const kind = (c: number) => kinds[c];
export const label = (c: number) => month(c) + '월 ' + months[month(c) - 1] + ' ' + kind(c);
export const group = (c: number) =>
  kind(c) === '광' ? 0 : kind(c) === '열끗' ? 1 : kind(c).endsWith('피') ? 3 : 2;
export const same = (cards: number[], c: number) => cards.filter((x) => month(x) === month(c));
export const groups = (cards: number[]) => [0, 1, 2, 3].map((i) => cards.filter((c) => group(c) === i));
export function score(cards: number[]) {
  const [lights, animals, bands, junk] = groups(cards);
  const g = lights.length,
    a = animals.length,
    b = bands.length,
    p = junk.length + junk.filter((c) => kind(c) === '쌍피').length;
  const points: Record<string, number> = {};
  if (g === 5) points.오광 = 15;
  else if (g === 4) points.사광 = 4;
  else if (g === 3) {
    if (lights.includes(44)) points.비삼광 = 2;
    else points.삼광 = 3;
  }
  if (a >= 5) points.열끗 = a - 4;
  if (b >= 5) points.띠 = b - 4;
  if (p >= 10) points.피 = p - 9;
  if ([4, 12, 29].every((c) => cards.includes(c))) points.고도리 = 5;
  for (const k of ['청단', '홍단', '초단'])
    if (bands.filter((c) => kind(c) === k).length === 3) points[k] = 3;
  return { g, a, b, p, points, total: Object.values(points).reduce((x, y) => x + y, 0) };
}
