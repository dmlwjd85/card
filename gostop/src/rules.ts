// 방을 만들 때 켜고 끄는 규칙. 이름표만 방과 함께 저장하므로 순서를 바꿔도 된다.
export const extras = {
  first: { name: '첫뻑 · 연뻑', detail: '첫 차례에 싸면 바로 돈을 받아요. 이어서 또 싸면 두 배예요.' },
  triple: { name: '삼뻑 승리', detail: '한 판에 세 번 싸면 그 자리에서 이겨요.' },
  ttadak: { name: '첫따닥', detail: '첫 차례에 따닥이면 바로 돈을 받아요.' },
  chongtong: { name: '총통', detail: '처음 받은 패에 같은 달이 네 장이면 바로 이겨요.' },
  nagari: { name: '나가리 배판', detail: '나가리 다음 판은 두 배예요. 이어지면 여덟 배까지 커져요.' },
  gukjin: { name: '국진 쌍피', detail: '9월 열끗을 쌍피로도 쳐요. 점수가 높은 쪽으로 저절로 바뀌어요.' },
  steal: { name: '조커 피 뺏기', detail: '조커를 얻으면 상대마다 피를 한 장씩 가져와요.' },
};
export type Extra = keyof typeof extras;
export const extraKeys = Object.keys(extras) as Extra[];
// 처음 켜 두는 규칙. 조커 피 뺏기는 온라인 게임에서 흔하고 실제 판에서는 드물어 꺼 둔다.
export const usual: Extra[] = extraKeys.filter((k) => k !== 'steal');
export const has = (rules: { extras?: Extra[] }, key: Extra) => !!rules.extras?.includes(key);
// 뻑값, 첫따닥, 총통, 삼뻑은 모두 나는 점수(맞고 7점, 고스톱 3점)를 기준으로 셈한다.
export const basis = (players: number) => (players === 2 ? 7 : 3);
