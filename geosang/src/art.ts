import { card } from './game/cards';

/** 그림: public/art/ (제미나이로 그리고 배경을 오려 낸 것) */
const BASE = import.meta.env.BASE_URL ?? '/';

/** 귀인 10명: 선비·암행어사·사또·의녀·화원 / 대행수·상궁·역관·장군·세자 */
const NOBLE_ART: Record<string, number> = {
  'n-pair-0': 0,
  'n-pair-1': 1,
  'n-pair-2': 2,
  'n-pair-3': 3,
  'n-pair-4': 4,
  'n-trio-0': 5,
  'n-trio-1': 6,
  'n-trio-2': 7,
  'n-trio-3': 8,
  'n-trio-4': 9,
};

export const NOBLE_NAMES = ['선비', '암행어사', '사또', '의녀', '화원', '대행수', '상궁', '역관', '장군', '세자'];

export function cardArt(id: string): string {
  if (id.startsWith('h')) return '';
  const c = card(id);
  return `${BASE}art/card-t${c.tier}-c${c.color}.webp`;
}

/** 카드 그림에 그려진 물건 이름 (단계 t1~t3 × 색 0~4). 그림 15장을 하나씩 보고 붙였다 */
export const ITEM_NAMES: Record<string, string> = {
  't1-0': '청자 사발',
  't1-1': '인삼 다발',
  't1-2': '놋그릇 수저',
  't1-3': '한지 묶음',
  't1-4': '먹과 벼루',
  't2-0': '청자 항아리',
  't2-1': '말린 홍삼',
  't2-2': '놋그릇 세 벌',
  't2-3': '한지와 부채',
  't2-4': '문방사우',
  't3-0': '청자 향로·병',
  't3-1': '나전 홍삼함',
  't3-2': '유기 한 상',
  't3-3': '책과 두루마리',
  't3-4': '용 벼루와 먹',
};

/** 카드 아래에 쓰는 물건 이름 (그림이 없는 카드는 빈 글) */
export function cardItemName(id: string): string {
  if (id.startsWith('h')) return '';
  const c = card(id);
  return ITEM_NAMES[`t${c.tier}-${c.color}`] ?? '';
}

/** 물산 동전 (제미나이): 0 청자 · 1 홍삼 · 2 유기 · 3 한지 · 4 먹 · 5 엽전 */
export function coinArt(g: number): string {
  return `${BASE}art/coin-${g}.webp`;
}

export function nobleArt(id: string): string {
  const n = NOBLE_ART[id];
  return n === undefined ? '' : `${BASE}art/noble-${n}.webp`;
}

export function nobleName(id: string): string {
  const n = NOBLE_ART[id];
  return n === undefined ? '귀인' : NOBLE_NAMES[n];
}

export function nobleIndex(id: string): number {
  return NOBLE_ART[id] ?? -1;
}

/** 등장 장면용 큰 초상 (제미나이, 3:4) */
export function nobleFull(id: string): string {
  const n = NOBLE_ART[id];
  return n === undefined ? '' : `${BASE}art/noble-full-${n}.webp`;
}

/** 귀인 등장 장면: 낙관 글자 · 별칭 · 대사 (음성은 public/voice/noble-n.mp3, 일레븐랩스) */
export const NOBLE_LORE: { seal: string; title: string; line: string }[] = [
  { seal: '士', title: '천 권을 읽은 붓', line: '붓으로 천 권을 읽었으나, 그대만 한 장부는 처음 보았소. 이 선비, 그대 곁에 서겠소.' },
  { seal: '御', title: '어명을 품은 자', line: '암행어사 출두요! 허나 오늘은 죄를 묻지 않겠소. 그대의 공을 팔도에 알리러 왔으니.' },
  { seal: '守', title: '고을의 주인', line: '이 고을의 모든 길이, 오늘부터 그대의 봇짐을 위해 열릴 것이다.' },
  { seal: '醫', title: '궐의 손길', line: '팔도를 누빈 그 고된 발걸음, 이제부터는 제가 지켜 드리겠습니다.' },
  { seal: '畵', title: '도화서의 붓끝', line: '그대가 일군 이 장터, 내 붓끝으로 천 년을 남겨 드리리다.' },
  { seal: '商', title: '팔도 상단의 우두머리', line: '허허허! 물산은 돌고 돌아도 사람은 남는 법. 이 늙은이, 그대에게 걸겠네!' },
  { seal: '宮', title: '궐의 안주인', line: '궐 안까지 그대의 이름이 자자하옵니다. 중전마마께서 기다리고 계시옵니다.' },
  { seal: '譯', title: '바다 건너의 말', line: '바다 건너 청나라, 왜국의 저잣거리까지. 그대의 이름, 내가 전하겠소.' },
  { seal: '將', title: '변방의 호랑이', line: '그대의 길을 막는 자가 있거든, 내 칼이 먼저 답할 것이다!' },
  { seal: '世', title: '조선의 내일', line: '조선의 앞날이 그대 같은 이의 어깨에 있구나. 가까이 오라. 내 그대를 기억하겠다.' },
];
