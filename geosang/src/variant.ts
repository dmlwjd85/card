import type { Variant } from './game/types';

// 카드게임 라운지에는 조선의 거상만 싣는다. 조선 대행수는 보드게임월드(bgw)에 남아 있다.
// 규칙 엔진은 두 판이 함께 쓰던 것이라 대행수 쪽 코드도 들어 있지만, 여기서는 켜지지 않는다.
export const VARIANT: Variant = 'geosang';

export const isDhsApp = () => (VARIANT as Variant) === 'daehaengsu';
