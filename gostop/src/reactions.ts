import type { Game } from './engine';
import type { Style } from './opponent';

const lines = {
  bold: [
    '한 번 더 간다, 고!',
    '요기서 딱 스톱!',
    '광 팔고 한 판 쉴란다.',
    '자, 흔든데이!',
    '폭탄 받아라!',
    '아이고, 이게 붙나!',
    '판이 깨끗하네!',
    '따닥, 손맛 좋네!',
    '이 맛에 치지!',
  ],
  safe: [
    '딱 한 번만 더 가세.',
    '이만하면 됐지, 스톱!',
    '이번엔 내가 빠짐세.',
    '한번 흔들어 볼까?',
    '셋을 한꺼번에!',
    '허허, 도로 붙었네.',
    '한 장도 안 남았구먼.',
    '두 쌍이 딱 맞네.',
    '차곡차곡 모았지.',
  ],
  sets: [
    '아직 아쉬워, 고!',
    '딱 맞췄다, 스톱!',
    '이번 판은 구경할래요.',
    '세 장, 보이시죠?',
    '한 방에 가져갈게요!',
    '어머, 이게 왜 붙어?',
    '싹 쓸어 갈게요!',
    '따닥, 두 쌍이네요!',
    '드디어 다 모았다!',
  ],
} satisfies Record<Style, string[]>;

export function reaction(before: Game, after: Game) {
  const who = before.players[before.turn];
  if (!who.bot || !who.style || before.round !== after.round || after.rev !== before.rev + 1) return;
  const notes = after.notes;
  const triggers = [
    notes.some((n) => /^\d+고$/.test(n)),
    notes.includes('스톱'),
    notes.includes('광팔이'),
    notes.some((n) => n.endsWith('흔들기')),
    notes.includes('폭탄'),
    notes.includes('뻑'),
    notes.includes('싹쓸이'),
    notes.includes('따닥'),
    notes.some((n) => ['삼광', '비삼광', '사광', '오광', '고도리', '홍단', '청단', '초단'].includes(n)),
  ];
  const id = triggers.indexOf(true);
  if (id < 0) return;
  return { id, style: who.style, text: who.name + ' · ' + lines[who.style][id] };
}
