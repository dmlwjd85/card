import { card } from '../game/cards';
import { bonuses, payment } from '../game/engine';
import { GOLD, type Color, type GameState } from '../game/types';
import { THEME, gemName } from '../theme';
import { josa } from './why';

const eul = (w: string) => josa(w, '을', '를');

/** 화면에서 반짝여 줄 곳 */
export interface CoachFocus {
  piles?: number[];
  cards?: string[];
  tiers?: number[];
  nobles?: boolean;
  me?: boolean;
  players?: boolean;
  /** 대행수: 장날 띠 · 측근 · 팔기 단추 */
  fair?: boolean;
  courts?: string[];
  sell?: boolean;
}

export interface CoachView {
  step: number;
  total: number;
  title: string;
  text: string;
  /** 있으면 "다음" 버튼, 없으면 해 보면 넘어감 */
  next?: string;
  skip?: string;
  waiting?: boolean;
  focus: CoachFocus;
}

/** 튜토리얼 판: 첫 장터에 싼 가게가 여럿 깔리는 씨앗 */
export const TUTORIAL_SEED = 20261205;
export const TUTORIAL_BOT_DELAY: [number, number] = [2000, 3500];
export const TUTORIAL_DONE_KEY = 'gems-tutorial-done';

type StepId = 'intro' | 'take3' | 'others' | 'take2' | 'buy' | 'discount' | 'reserve' | 'nobles' | 'end';
const STEPS: StepId[] = ['intro', 'take3', 'others', 'take2', 'buy', 'discount', 'reserve', 'nobles', 'end'];

const ME = 0;

/** 지금 가진 걸로 이 가게까지 모자란 물산 (색별) */
function lack(state: GameState, id: string): number[] {
  const p = state.players[ME];
  const b = bonuses(p);
  return card(id).cost.map((need, c) => Math.max(0, need - b[c] - p.tokens[c]));
}

/** 목표 가게: 장터에서 제일 가까운 것 */
export function goalCard(state: GameState): string | null {
  const row = state.market[0].filter((id): id is string => !!id);
  if (!row.length) return null;
  const gold = state.players[ME].tokens[GOLD];
  return row
    .map((id) => ({ id, miss: Math.max(0, lack(state, id).reduce((a, b) => a + b, 0) - gold), pts: card(id).points }))
    .sort((a, b) => a.miss - b.miss || b.pts - a.pts)[0].id;
}

/** 서로 다른 3개 추천: 목표에 모자란 색부터 */
export function suggestThree(state: GameState, goal: string | null, saveForTwo = false): Color[] {
  const miss = goal ? lack(state, goal) : [0, 0, 0, 0, 0];
  // 다음 차례에 같은 것 2개로 가져올 색은 남겨 둔다 (4개 이상 남아야 하니까)
  const keep = saveForTwo ? ([0, 1, 2, 3, 4] as Color[]).find((c) => miss[c] >= 2 && state.bank[c] >= 4) : undefined;
  const pool = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0 && c !== keep);
  return pool
    .sort((a, b) => miss[b] - miss[a] || state.bank[b] - state.bank[a])
    .slice(0, 3);
}

/** 같은 것 2개 추천: 목표에 2개 이상 모자라고 4개 이상 남은 색 */
export function suggestTwo(state: GameState, goal: string | null): Color | null {
  const miss = goal ? lack(state, goal) : [0, 0, 0, 0, 0];
  const ok = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] >= 4 && (!goal || miss[c] >= 1));
  if (!ok.length) return null;
  return ok.sort((a, b) => miss[b] - miss[a] || state.bank[b] - state.bank[a])[0];
}

/** 첫 판을 손잡고 이끌어 주는 코치. 판이 바뀔 때마다 seen()으로 알려 주면 알아서 다음 걸음으로 간다. */
export class Coach {
  private i = 0;
  private takes = 0;
  private logSeen = 0;
  /** 첫 목표 가게: 누가 채 가기 전까진 바꾸지 않는다 (추천이 흔들리지 않게) */
  private goal: string | null = null;
  done = false;

  private target(state: GameState): string | null {
    if (!this.goal || !state.market[0].includes(this.goal)) this.goal = goalCard(state);
    return this.goal;
  }

  get stepId(): StepId {
    return STEPS[this.i];
  }

  /** 판이 바뀌었을 때: 내 행동을 세고 걸음을 넘긴다 */
  seen(state: GameState) {
    for (const e of state.log.slice(this.logSeen)) {
      if (e.seat !== ME) continue;
      if (e.kind === 'take') this.takes += 1;
    }
    this.logSeen = state.log.length;
    const p = state.players[ME];
    const myTurn = state.turn === ME && state.phase === 'play';
    const id = this.stepId;
    if (id === 'take3' && this.takes >= 1) this.go('others');
    else if (id === 'others' && myTurn) this.go(p.cards.length ? 'discount' : 'take2');
    else if (id === 'take2' && (this.takes >= 2 || p.cards.length)) this.go(p.cards.length ? 'discount' : 'buy');
    else if (id === 'buy' && p.cards.length) this.go('discount');
    else if (id === 'reserve' && p.reserved.length) this.go('nobles');
    if (state.phase === 'over' && !this.done) this.go('end');
  }

  private go(id: StepId) {
    this.i = Math.max(this.i, STEPS.indexOf(id));
  }

  /** "다음"·"건너뛰기" */
  next() {
    if (this.stepId === 'end') {
      this.done = true;
      return;
    }
    this.i = Math.min(STEPS.length - 1, this.i + 1);
  }

  view(state: GameState): CoachView | null {
    if (this.done) return null;
    const p = state.players[ME];
    const myTurn = state.turn === ME && state.phase === 'play';
    const other = state.players[1]?.name ?? '상대';
    const base = { step: this.i + 1, total: STEPS.length };
    const wait = (title: string, text: string, focus: CoachFocus = { players: true }): CoachView => ({ ...base, title, text, focus, waiting: true });
    switch (this.stepId) {
      case 'intro':
        return {
          ...base,
          title: '보부상이 되어 볼까요?',
          text: `가게를 들여 명성 15를 먼저 모으면 이겨요. 내 차례엔 셋 중 하나만 해요: 물산 가져오기 · 가게 들이기 · 가게 찜하기.`,
          next: '시작',
          focus: {},
        };
      case 'take3': {
        if (!myTurn) return wait(`${other} 차례예요`, '잠깐 기다리면 내 차례가 와요.');
        const s = suggestThree(state, this.target(state), true);
        return {
          ...base,
          title: '물산 가져오기 ① 서로 다른 3개',
          text: `아래 물산 더미에서 서로 다른 것을 3개까지(1·2개도 돼요) 눌러 고르고 '가져오기'. 반짝이는 ${eul(s.map(gemName).join('·'))} 추천해요.`,
          focus: { piles: s },
        };
      }
      case 'others':
        return wait(`${other}도 한 수 둬요`, '위쪽 이름표를 누르면 상대의 물산·찜·귀인을 볼 수 있어요.');
      case 'take2': {
        if (!myTurn) return wait(`${other} 차례예요`, '내 차례가 오면 이어서 배워요.');
        const goal = this.target(state);
        const g = suggestTwo(state, goal);
        return {
          ...base,
          title: '물산 가져오기 ② 같은 것 2개',
          text:
            g === null
              ? '같은 물산 2개는 그 물산이 4개 이상 남았을 때만 가져와요. 지금은 없으니 서로 다른 3개를 가져오세요.'
              : `같은 물산 2개도 돼요. 단, 그 물산이 4개 이상 남았을 때만. 반짝이는 ${eul(gemName(g))} 두 번 눌러 보세요.`,
          focus: { piles: g === null ? suggestThree(state, goal) : [g] },
        };
      }
      case 'buy': {
        if (!myTurn) return wait(`${other} 차례예요`, '내 차례가 오면 가게를 들여 봐요.');
        const goal = this.target(state);
        if (goal && payment(p, goal)) {
          return {
            ...base,
            title: '가게 들이기',
            text: `테두리가 금빛인 가게는 지금 들일 수 있어요. 반짝이는 가게를 눌러 '들이기'. 낸 물산은 더미로 돌아가요.`,
            focus: { cards: [goal] },
          };
        }
        const s = suggestThree(state, goal);
        return {
          ...base,
          title: '조금만 더 모아요',
          text: `반짝이는 장터 가게를 들이려면 물산이 더 필요해요. ${eul(s.map(gemName).join('·'))} 가져와 보세요.`,
          focus: { piles: s, cards: goal ? [goal] : [] },
        };
      }
      case 'discount':
        return {
          ...base,
          title: '들인 가게 = 할인 + 명성',
          text: `들인 가게는 그 물산 1개 몫을 계속 깎아 줘요. 내 칸의 '내 점포' 줄 숫자가 할인이고, '보유 물산' 줄은 쓰면 줄어드는 동전이에요. 가게 왼쪽 위 숫자는 명성이고요.`,
          next: '다음',
          focus: { me: true },
        };
      case 'reserve':
        if (!myTurn) return wait(`${other} 차례예요`, '다음은 찜하기예요. 내 차례를 기다려요.');
        return {
          ...base,
          title: '가게 찜하기',
          text: `비싼 객주·육의전 가게는 찜해 두면 남이 못 들여요. 찜하면 ${THEME.gold}(아무 물산 대신 쓰는 돈)도 1개 받아요. 가게를 눌러 '찜하기'.`,
          skip: '건너뛰기',
          focus: { tiers: [2, 3] },
        };
      case 'nobles':
        return {
          ...base,
          title: `${josa(THEME.nobleWord, '이', '가')} 찾아와요`,
          text: `맨 위 초상화가 귀인이에요. 들인 가게 색 숫자(할인)를 채우면 차례 끝에 저절로 찾아와 명성 3을 줘요. 밝게 바뀐 숫자는 이미 채운 조건이에요.`,
          next: '다음',
          focus: { nobles: true },
        };
      case 'end':
        return {
          ...base,
          title: state.phase === 'over' ? '첫 판 끝!' : '이제 혼자 해 봐요',
          text: `봇짐엔 물산 10개까지, 넘치면 내려놓아요. 누가 명성 15에 닿으면 그 바퀴까지 하고 끝. 막히는 버튼을 누르면 왜 안 되는지 알려 줘요.`,
          next: state.phase === 'over' ? '닫기' : '혼자 해 보기',
          focus: {},
        };
    }
  }
}
