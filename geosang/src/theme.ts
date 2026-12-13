import { isDhsApp } from './variant';

/**
 * 세계관 옷. 규칙 엔진은 색 번호(0~4, 5=황금)만 알고, 이름·색·글은 전부 여기서 붙는다.
 * 세계관을 고르면 이 파일(과 그림)만 바꾼다.
 */
export interface Theme {
  title: string;
  tagline: string;
  token: string; // 토큰을 부르는 말
  gold: string; // 와일드 토큰 이름
  colors: { name: string; hex: string; ink: string }[];
  goldHex: string;
  cardWord: string; // 카드를 부르는 말
  tierNames: [string, string, string];
  nobleWord: string; // 귀족 자리
  reserveWord: string; // 찜하기
  buyWord: string; // 사기
}

export const THEME: Theme = {
  title: isDhsApp() ? '조선 대행수' : '조선의 거상',
  tagline: isDhsApp() ? '한양에서 장사하고 가게를 키워요' : '물건을 사고팔아 최고의 상인이 돼요',
  token: '물산',
  gold: '엽전',
  // 오방색: 청·적·황·백·흑
  colors: [
    { name: '청자', hex: '#4f9a94', ink: '#fff' },
    { name: '홍삼', hex: '#b8322c', ink: '#fff' },
    { name: '유기', hex: '#d9a521', ink: '#3a2600' },
    { name: '한지', hex: '#efe6d2', ink: '#3a2f22' },
    { name: '먹', hex: '#2b2a30', ink: '#fff' },
  ],
  goldHex: '#8a6a3f',
  cardWord: '가게',
  tierNames: ['장터', '객주', '육의전'],
  nobleWord: isDhsApp() ? '측근' : '귀인',
  reserveWord: isDhsApp() ? '계약' : '찜하기',
  buyWord: '들이기',
};

export function gemName(g: number): string {
  return g === 5 ? THEME.gold : THEME.colors[g].name;
}
