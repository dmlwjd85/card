import { card } from '../game/cards';
import { canLine, court, dhsNeed, eventFor, IMMUNE_TO, needText, payText, provinceOf, RUMOR_INFO, taxLimit } from '../game/daehaengsu';
import { payment } from '../game/engine';
import { GOLD, type Color, type GameState } from '../game/types';
import { gemName } from '../theme';
import type { CoachFocus, CoachView } from './tutorial';
import { josa } from './why';

/** 조선 대행수 배우며 한 판: 거상 튜토리얼과 같은 틀, 대행수 규칙 순서로 */

const eul = (w: string) => josa(w, '을', '를');
const ME = 0;

export const DHS_TUTORIAL_SEED = 20261207;
export const DHS_TUTORIAL_DONE_KEY = 'dhs-tutorial-done';

type StepId = 'intro' | 'fair' | 'take' | 'others' | 'buy' | 'shop' | 'tags' | 'court' | 'sell' | 'contract' | 'tax' | 'end';
const STEPS: StepId[] = ['intro', 'fair', 'take', 'others', 'buy', 'shop', 'tags', 'court', 'sell', 'contract', 'tax', 'end'];

/** 이 가게까지 모자란 물산 (시세·지방 할인까지) */
function lack(state: GameState, id: string): number[] {
  const p = state.players[ME];
  return dhsNeed(state, p, id, null).map((n, c) => Math.max(0, n - p.tokens[c]));
}

/** 목표 가게: 장터에서 제일 가까운 것 */
export function dhsGoal(state: GameState): string | null {
  const row = state.market[0].filter((id): id is string => !!id);
  if (!row.length) return null;
  const gold = state.players[ME].tokens[GOLD];
  return row
    .map((id) => ({ id, miss: Math.max(0, lack(state, id).reduce((a, b) => a + b, 0) - gold), pts: card(id).points }))
    .sort((a, b) => a.miss - b.miss || b.pts - a.pts)[0].id;
}

/** 받을 물산 추천: 2개 모자란 색이 4개 이상 남았으면 같은 것 2개, 아니면 서로 다른 2개 */
export function dhsSuggest(state: GameState, goal: string | null): Color[] {
  const miss = goal ? lack(state, goal) : [0, 0, 0, 0, 0];
  const sunk = eventFor(state, state.players[ME], 'sink');
  const open = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0 && c !== sunk);
  const two = open.find((c) => miss[c] >= 2 && state.bank[c] >= 4);
  if (two !== undefined) return [two, two];
  return open.sort((a, b) => miss[b] - miss[a] || state.bank[b] - state.bank[a]).slice(0, 2);
}

export class DhsCoach {
  private i = 0;
  private takes = 0;
  private sells = 0;
  private logSeen = 0;
  private goal: string | null = null;
  done = false;

  private target(state: GameState): string | null {
    if (!this.goal || !state.market[0].includes(this.goal)) this.goal = dhsGoal(state);
    return this.goal;
  }

  get stepId(): StepId {
    return STEPS[this.i];
  }

  seen(state: GameState) {
    for (const e of state.log.slice(this.logSeen)) {
      if (e.seat !== ME) continue;
      if (e.kind === 'take') this.takes += 1;
      if (e.kind === 'sell') this.sells += 1;
    }
    this.logSeen = state.log.length;
    const p = state.players[ME];
    const myTurn = state.turn === ME && state.phase === 'play';
    const id = this.stepId;
    if (id === 'take' && (this.takes >= 1 || p.cards.length)) this.go('others');
    else if (id === 'others' && myTurn) this.go(p.cards.length ? 'shop' : 'buy');
    else if (id === 'buy' && p.cards.length) this.go('shop');
    else if (id === 'court' && (p.lines?.length ?? 0) > 0) this.go('sell');
    else if (id === 'sell' && this.sells > 0) this.go('contract');
    else if (id === 'contract' && p.reserved.length) this.go('tax');
    if (state.phase === 'over' && !this.done) this.go('end');
  }

  private go(id: StepId) {
    this.i = Math.max(this.i, STEPS.indexOf(id));
  }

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
          title: '대행수가 되어 볼까요?',
          text: `봇짐 하나 멘 보부상으로 시작해 객주 → 거상 → 대행수까지 올라가요. 가게를 들이면 신분이 오르고(3곳 객주, 6곳 + 측근 1명 거상), 가게와 왕의 측근 줄대기로 명성(점수)이 쌓여요. 차례가 오면 다섯 가지 중 딱 하나만 해요: 물산 받기 · 가게 들이기 · 계약 · 팔기 · 줄대기. 차근차근 해 볼게요.`,
          next: '시작',
          focus: {},
        };
      case 'fair': {
        const prov = p.prov !== undefined ? provinceOf(p.prov) : null;
        const immune = p.prov !== undefined ? RUMOR_INFO[IMMUNE_TO[p.prov]].name : '';
        return {
          ...base,
          title: '장날 카드와 내 도',
          text: `모두가 한 번씩 두면 한 바퀴. 바퀴가 시작될 때 장날 카드가 터질 수 있고, 그 바퀴 동안만 적용돼요(카드마다 한 판에 한 번). 한 바퀴 전에 '소문'으로 다음 장날을 미리 알려 주니 대비하세요. 나쁜 일은 도마다 면역이 하나씩 있어요.${prov ? ` 나는 ${prov.name} 상인(이름 앞 꼬리표): ${eul(gemName(p.prov!))} 늘 1개 덜 내고, '${immune}'에 면역이에요.` : ''} 좋은 일 카드 2장(대풍년·청나라 교역)은 모두가 받아요.`,
          next: '다음',
          focus: { fair: true },
        };
      }
      case 'take': {
        if (!myTurn) return wait(`${other} 차례예요`, '잠깐 기다리면 내 차례가 와요.');
        const s = dhsSuggest(state, this.target(state));
        const same = s.length === 2 && s[0] === s[1];
        return {
          ...base,
          title: '물산 받기',
          text: same
            ? `아래 공용 창고에서 물산을 2개 받아요. 같은 물산 2개는 그 더미가 4개 이상일 때만 돼요. 반짝이는 ${eul(gemName(s[0]))} 두 번 누르고, 아래에 뜨는 '가져오기'를 눌러요.`
            : `아래 공용 창고에서 물산을 2개 받아요(서로 다른 것 1~2개). 반짝이는 ${eul(s.map(gemName).join('·'))} 하나씩 누르고, 아래에 뜨는 '가져오기'를 눌러요.`,
          focus: { piles: [...new Set(s)] },
        };
      }
      case 'others':
        return wait(`${other}도 한 수 둬요`, '위쪽 이름표를 누르면 상대의 물산·계약·줄댄 측근을 볼 수 있어요.');
      case 'buy': {
        if (!myTurn) return wait(`${other} 차례예요`, '내 차례가 오면 가게를 들여 봐요.');
        const goal = this.target(state);
        if (goal && payment(p, goal, state)) {
          return {
            ...base,
            title: '가게 들이기',
            text: '가게 왼쪽의 색 동그라미가 값이에요(그 색 물산을 그 개수만큼). 금빛 테두리면 지금 들일 수 있어요. 반짝이는 가게를 눌러 \'들이기\'.',
            focus: { cards: [goal] },
          };
        }
        const s = dhsSuggest(state, goal);
        return {
          ...base,
          title: '조금만 더 모아요',
          text: `가게 왼쪽 색 동그라미가 값이에요. 반짝이는 장터 가게를 들이려면 물산이 더 필요해요. ${eul([...new Set(s)].map(gemName).join('·'))} 받아 보세요.`,
          focus: { piles: [...new Set(s)], cards: goal ? [goal] : [] },
        };
      }
      case 'shop':
        return {
          ...base,
          title: '들인 가게 = 할인 + 명성',
          text: `들인 가게는 그 색 물산을 앞으로 계속 1개씩 깎아 줘요(내 칸 '내 점포'의 −1). 가게 왼쪽 위 큰 숫자는 명성이에요. 싼 장터 가게로 할인을 모아 비싼 객주·육의전 가게를 노려요.`,
          next: '다음',
          focus: { me: true },
        };
      case 'tags':
        return {
          ...base,
          title: '꼬리표 읽기',
          text: `가게 그림 아래 검은 패(객주·포구·전당포…)는 특수 가게예요. 들이면 효과가 생겨요(가게를 누르면 설명). 내 칸 아래 꼬리표에 내 지방 할인과 가진 효과가 보여요.`,
          next: '다음',
          focus: { me: true },
        };
      case 'court': {
        const ready = (state.courts ?? []).find((r) => !canLine(state, ME, r.id));
        if (ready && myTurn) {
          return {
            ...base,
            title: '측근에게 줄대기',
            text: `${court(ready.id).title}에게 줄을 댈 수 있어요! 반짝이는 초상을 눌러 '줄대기'. 먼저 온 순서로 명성 3·2·1.`,
            skip: '나중에',
            focus: { courts: [ready.id] },
          };
        }
        // 예로 들 측근: 내가 들인 가게 색이 조건인 측근 → 없으면 가장 쉬운 측근
        const mine = new Set(p.cards.map((id) => card(id).color));
        const rows = state.courts ?? [];
        const ex = rows.find((r) => { const n = court(r.id).need; return n.kind === 'color' && mine.has(n.color); }) ?? rows.find((r) => court(r.id).need.kind === 'color') ?? rows[0];
        const c = ex ? court(ex.id) : null;
        const pay = c?.pay ? payText(c.pay, gemName) : '';
        return {
          ...base,
          title: '측근에게 줄대기',
          text: `초상은 왕의 측근이에요. 윗줄은 필요한 가게, 아랫줄은 바칠 물산이에요.${c ? ` 예: ${c.title} — ${needText(c.need, gemName)}이 있어야 하고, 바칠 것은 ${pay || '없음(보여 주기만)'}.` : ''} 아래 +3·+2·+1은 먼저 온 순서대로 받는 명성이에요. 줄대기는 객주(가게 3곳)부터 할 수 있고, 줄댈 수 있으면 금빛으로 빛나요.`,
          next: '다음',
          focus: { courts: (state.courts ?? []).map((r) => r.id) },
        };
      }
      case 'sell':
        return {
          ...base,
          title: '물산 팔기 → 엽전',
          text: '반짝이는 \'팔기\'로 아무 물산 2개를 엽전 1개로 바꿔요(이것도 한 차례를 써요). 엽전은 가게를 들이거나 줄을 댈 때 모자란 물산 대신 내요. 딱 1개 모자랄 때 쓰면 좋아요.',
          skip: '알겠어요',
          focus: { sell: true },
        };
      case 'contract':
        return {
          ...base,
          title: '계약하기',
          text: '탐나는 가게를 눌러 \'계약\'하면 내 칸으로 옮겨 와 남이 못 들이고, 나중에 들일 때 1개 깎아 줘요. 계약은 2장까지. 반짝이는 객주·육의전 줄에서 골라 보거나 건너뛰어요.',
          skip: '건너뛰기',
          focus: { tiers: [2, 3] },
        };
      case 'tax':
        return {
          ...base,
          title: '관아 세금 조심',
          text: `물산을 너무 쌓아 두면 안 돼요. 차례가 끝날 때 물산이 ${taxLimit(state, p)}개를 넘으면 넘친 만큼에 1개를 더 세금으로 걷어 가요(엽전은 안 걷어요). 암행어사 장날엔 6개가 기준! 내 칸 '물산 ○/8'을 늘 보세요.`,
          next: '다음',
          focus: { me: true },
        };
      case 'end':
        return {
          ...base,
          title: state.phase === 'over' ? '첫 판 끝!' : '이제 혼자 해 봐요',
          text: `누가 '육의전 추천'을 받으면 그 바퀴까지 하고 끝나요. 육의전(맨 위 줄, 거상부터 들일 수 있어요) 가게 1곳과 측근 2명은 꼭 있어야 하고(한 길만 파면 못 이겨요), 그다음 명성 ${state.goal}점에 닿으면 돼요. 안 되는 버튼을 누르면 까닭을 알려 주고, 오른쪽 위 ?에서 규칙을 다시 볼 수 있어요.`,
          next: state.phase === 'over' ? '닫기' : '혼자 해 보기',
          focus: {},
        };
    }
  }
}
