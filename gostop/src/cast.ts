import type { Dialect } from './lines';

// 화자의 실제 나이가 아닌 배역의 목소리와 분위기다.
export const cast = {
  chungnam: ['봉팔', '느긋하고 능청스러운 어르신'],
  chungbuk: ['설연', '생기 넘치는 중년 여성'],
  gyeonggi: ['혜림', '밝고 또렷한 청년 여성'],
  gangwon: ['남춘', '다정한 할아버지'],
  jeonbuk: ['만보', '흥이 많은 중년 남성'],
  jeonnam: ['조이', '호탕한 어르신'],
  gyeongbuk: ['강', '낮고 차분한 중년 남성'],
  gyeongnam: ['주태발', '시원시원한 청년 남성'],
  jeju: ['엠제이', '포근한 중년 여성'],
  standard: ['유리', '경쾌한 청년 여성'],
} satisfies Record<Dialect, [string, string]>;
