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
// 조커(보너스패)는 48번부터. 첫 장은 쌍피, 둘째 장은 쓰리피로 번갈아 넣는다.
export const maxJokers = 6;
export const isJoker = (c: number) => c >= 48;
// 조커는 어느 달과도 짝이 맞지 않는다. 저마다 다른 달로 쳐서 조커끼리도 묶이지 않게 한다.
export const month = (c: number) => (isJoker(c) ? c - 35 : Math.floor(c / 4) + 1);
export const kind = (c: number) => (isJoker(c) ? (c % 2 ? '쓰리피' : '쌍피') : kinds[c]);
export const label = (c: number) =>
  isJoker(c) ? '조커 ' + kind(c) : month(c) + '월 ' + months[month(c) - 1] + ' ' + kind(c);
const junkWorth: Record<string, number> = { 쌍피: 2, 쓰리피: 3 };
export const worth = (c: number) => junkWorth[kind(c)] ?? 1;
export const group = (c: number) =>
  kind(c) === '광' ? 0 : kind(c) === '열끗' ? 1 : kind(c).endsWith('피') ? 3 : 2;
export const same = (cards: number[], c: number) => cards.filter((x) => month(x) === month(c));
// 국진(9월 열끗). 규칙을 켜면 쌍피로도 친다.
export const gukjin = 32;
// asJunk면 국진을 피 줄에 넣는다.
export const groups = (cards: number[], asJunk = false) =>
  [0, 1, 2, 3].map((i) => cards.filter((c) => (asJunk && c === gukjin ? 3 : group(c)) === i));
export function score(cards: number[], flexible = false) {
  const plain = count(cards, false);
  if (!flexible || !cards.includes(gukjin)) return plain;
  // 점수가 같으면 쌍피로 친다. 피가 많을수록 피박을 피한다.
  const junk = count(cards, true);
  return junk.total >= plain.total ? junk : plain;
}
function count(cards: number[], asJunk: boolean) {
  const [lights, animals, bands, junk] = groups(cards, asJunk);
  const g = lights.length,
    a = animals.length,
    b = bands.length,
    p = junk.reduce((sum, c) => sum + (c === gukjin ? 2 : worth(c)), 0);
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
  return { g, a, b, p, asJunk, points, total: Object.values(points).reduce((x, y) => x + y, 0) };
}
