// 첫 화면에 보이는 게임 목록. 새 게임을 추가할 때는 이 목록에 한 줄만 더하면 된다.
const art = (name) => import.meta.env.BASE_URL + 'hub/' + name;

export const games = [
  {
    id: 'gostop',
    name: '고스톱',
    blurb: '2~4명 · 일반 · 판깔기 · AI 연습 · 나전칠기 화투',
    href: './gostop/',
    images: ['hak.webp', 'moon.webp', 'phoenix.webp'],
    ready: true,
  },
  {
    id: 'geosang',
    name: '조선의 거상',
    blurb: '2~4명 · AI 연습 · 온라인 방 · 물산을 모아 가게를 들이고 귀인을 맞는 상인 카드게임',
    href: './geosang/',
    images: ['geosang-inspector.webp', 'geosang-merchant.webp', 'geosang-prince.webp'],
    ready: true,
  },
  { id: 'next-1', name: '새 카드게임 자리', blurb: '곧 만나요', href: '', images: ['back.webp'], ready: false },
];

export const imageUrl = art;
