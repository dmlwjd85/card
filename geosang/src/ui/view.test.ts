import { describe, expect, it } from 'vitest';
import { act, createGame, type Seat } from '../game/engine';
import type { GameState } from '../game/types';
import { emptyUi, gameHtml } from './view';
import { logText } from './text';

const seats: Seat[] = [
  { id: 'a', name: '나나', bot: false },
  { id: 'b', name: '모모', bot: true },
];
const opts = { canRestart: true };

/** 내 봇짐이 넘쳐 '버리기' 단계가 된 판 */
function discardState(): GameState {
  const g = createGame(seats, 7);
  g.players[0].tokens = [3, 3, 3, 3, 0, 0];
  g.phase = 'discard';
  g.turn = 0;
  return g;
}

describe('버리기 창 내리기', () => {
  it('처음엔 버리기 창이 뜨고, 창을 내릴 수 있는 단추가 있다', () => {
    const html = gameHtml(discardState(), 0, emptyUi(), opts);
    expect(html).toContain('봇짐이 너무 무거워요');
    expect(html).toContain('data-act="discard-away"');
    expect(html).not.toContain('discard-bar');
  });

  it('창을 내리면 시장이 보이고, 다시 펴는 단추가 계속 떠 있다', () => {
    const ui = { ...emptyUi(), discardAway: true, discard: [0] as never[] };
    const html = gameHtml(discardState(), 0, ui, opts);
    expect(html).not.toContain('봇짐이 너무 무거워요');
    expect(html).toContain('data-act="discard-back"');
    expect(html).toContain('2개');
    expect(html).toContain('(1/2 골랐어요)');
    expect(html).toContain('discard-away');
    expect(html).toContain('data-card='); // 시장 카드는 그대로 보인다
  });

  it('창을 내려도 버리기를 건너뛸 수 없다 (단계가 그대로)', () => {
    const g = discardState();
    expect(act(g, 0, { type: 'pass' }).ok).toBe(false);
    expect(act(g, 0, { type: 'take', gems: [0, 1, 2] }).ok).toBe(false);
    expect(act(g, 0, { type: 'discard', gems: [0, 1] }).ok).toBe(true);
  });

  it('TV(내 자리 없음)에는 버리기 창도 띠도 없다', () => {
    const html = gameHtml(discardState(), null, { ...emptyUi(), discardAway: true }, opts);
    expect(html).not.toContain('discard-bar');
    expect(html).not.toContain('data-act="discard-away"');
  });
});

describe('귀인 표시', () => {
  function withNobles(): GameState {
    const g = createGame(seats, 7);
    const mine = g.nobles[0];
    const theirs = g.nobles[1];
    g.nobles = g.nobles.slice(2);
    g.players[0].nobles = [mine];
    g.players[1].nobles = [theirs];
    g.log.push({ seat: 0, kind: 'noble', noble: mine });
    return g;
  }

  it('내 귀인 줄에 내가 영입한 귀인이 이름과 함께 보인다', () => {
    const html = gameHtml(withNobles(), 0, emptyUi(), opts);
    expect(html).toContain('class="me-nobles has"');
    expect(html).toContain('내 귀인');
  });

  it('귀인이 없으면 안내만 보인다', () => {
    const html = gameHtml(createGame(seats, 7), 0, emptyUi(), opts);
    expect(html).toContain('class="me-nobles"');
    expect(html).toContain('아직 없어요');
  });

  it('판 위에서 방문한 귀인은 주인 이름표가 붙고, 내 귀인과 남의 귀인이 다르다', () => {
    const html = gameHtml(withNobles(), 0, emptyUi(), opts);
    expect(html).toContain('noble visited mine');
    expect(html).toContain('→ 모모');
    expect(html.match(/noble visited/g)).toHaveLength(2);
  });

  it('TV에서는 모두 남의 귀인으로, 이름표에 주인 이름이 나온다', () => {
    const html = gameHtml(withNobles(), null, emptyUi(), opts);
    expect(html).not.toContain('visited mine');
    expect(html).toContain('→ 나나');
    expect(html).toContain('→ 모모');
  });

  it('기록에 누가 누구를 방문했는지 적는다', () => {
    const g = withNobles();
    const text = logText(g, g.log[g.log.length - 1]);
    expect(text).toContain('나나를 방문');
    expect(text).toContain('명성 +3');
  });
});

describe('토큰·점포 구분과 카드 이름', () => {
  function mine(): GameState {
    const g = createGame(seats, 7);
    // 청자(0) 색 1단계 가게 두 장 = 점포(할인) 청자 2
    g.players[0].cards = g.market[0].filter((id): id is string => !!id).filter((id) => id.startsWith('t1-0-')).concat(g.decks[0].filter((id) => id.startsWith('t1-0-'))).slice(0, 2);
    g.players[0].tokens = [3, 0, 1, 0, 0, 2];
    return g;
  }

  it('내 칸에 보유 물산·내 점포·쓸 힘 이름표가 따로 있다', () => {
    const html = gameHtml(mine(), 0, emptyUi(), opts);
    expect(html).toContain('보유 물산');
    expect(html).toContain('내 점포');
    expect(html).toContain('쓸 힘');
    expect(html).toContain('me-tokens');
    expect(html).toContain('me-shops');
    expect(html).toContain('me-power');
  });

  it('쓸 수 있는 힘은 물산 + 점포이고 황금은 따로 센다', () => {
    const g = mine();
    expect(g.players[0].cards).toHaveLength(2);
    const html = gameHtml(g, 0, emptyUi(), opts);
    expect(html).toContain('청자 쓸 수 있는 힘 5 (물산 3 + 점포 2)');
    expect(html).toContain('청자 점포 2곳');
    expect(html).toContain('내 점포</b><small>계속 할인돼요</small><em>2곳');
    expect(html).toContain('아무 색 대신');
  });

  it('게임 규칙은 그대로: 보여 주는 것만 바뀌고 점수·물산 수는 같다', () => {
    const g = mine();
    const before = JSON.stringify(g);
    gameHtml(g, 0, emptyUi(), opts);
    expect(JSON.stringify(g)).toBe(before);
  });

  it('공용 창고에 이름표가 있고, 7개 더미는 칸 안에 들어오도록 촘촘한 표시를 쓴다', () => {
    const four = createGame([...seats, { id: 'c', name: '토리', bot: true }, { id: 'd', name: '보라', bot: true }], 7);
    const html = gameHtml(four, 0, emptyUi(), opts);
    expect(html).toContain('공용 물산 창고');
    expect(html).toContain('stack g0 h7');
    const two = gameHtml(createGame(seats, 7), 0, emptyUi(), opts);
    expect(two).not.toContain(' h7');
  });

  it('카드 아래에 물건 이름이 쓰인다 (그림 15장 모두 이름이 있다)', async () => {
    const html = gameHtml(createGame(seats, 7), 0, emptyUi(), opts);
    expect(html).toContain('class="cd-name"');
    const { ITEM_NAMES, cardItemName } = await import('../art');
    expect(Object.keys(ITEM_NAMES)).toHaveLength(15);
    for (const t of [1, 2, 3]) for (const c of [0, 1, 2, 3, 4]) expect(ITEM_NAMES[`t${t}-${c}`]).toBeTruthy();
    expect(cardItemName('t2-2-0')).toBe('놋그릇 세 벌');
  });
});

describe('카드 값 표시', () => {
  /** 시장 첫 장(1단계)을 노리게 판을 만든다 */
  function costState(tokens: [number, number, number, number, number, number]) {
    const g = createGame(seats, 7);
    g.players[0].tokens = tokens;
    g.turn = 0;
    return g;
  }

  it('모자란 개수 꼬리표는 없고, 가진 색만 켜진다', () => {
    const g = costState([1, 1, 1, 1, 1, 0]);
    const html = gameHtml(g, 0, emptyUi(), opts);
    expect(html).not.toContain('모자람');
    expect(html).toContain('class="cost g');
    expect(html).toMatch(/class="cost g\d on"/);
    expect(html).toMatch(/class="cost g\d off"/);
  });

  it('엽전을 써야만 들일 수 있는 가게에만 엽전 몇 개인지 보인다', () => {
    const g = costState([0, 0, 0, 0, 0, 5]);
    const html = gameHtml(g, 0, emptyUi(), opts);
    expect(html).toMatch(/엽전 [1-5]개로 구매/);
    const none = gameHtml(costState([0, 0, 0, 0, 0, 0]), 0, emptyUi(), opts);
    expect(none).not.toContain('cd-lack');
  });

  it('방 판이 끝나면 모두가 한 판 더를 누를 수 있고, 누른 사람이 보인다', () => {
    const g = costState([0, 0, 0, 0, 0, 0]);
    g.phase = 'over';
    g.winners = [0];
    const html = gameHtml(g, 0, emptyUi(), { canRestart: false, code: '12345', rematch: { ready: ['모모'], waiting: ['나나'], mine: false } });
    expect(html).toContain('data-act="again"');
    expect(html).toContain('✓ 모모');
    const waiting = gameHtml(g, 0, emptyUi(), { canRestart: true, code: '12345', host: true, rematch: { ready: ['나나'], waiting: ['모모'], mine: true } });
    expect(waiting).not.toContain('data-act="again"');
    expect(waiting).toContain('기다리지 않고 시작');
  });
});

describe.each(['geosang', 'daehaengsu'] as const)('%s 확정 전 다시 고르기', (variant) => {
  function setup() {
    const g = createGame(seats, 7, undefined, 0, variant);
    g.players[0].tokens = [2, 2, 2, 2, variant === 'geosang' ? 2 : 0, 0];
    g.event = null;
    return g;
  }

  it('창을 내린 뒤에도 다시와 창 펴기 중 고를 수 있다', () => {
    const g = setup();
    const move = { type: 'take' as const, gems: [0] as [0] };
    const preview = act(g, 0, move).state;
    const ui = { ...emptyUi(), draft: { move, preview } };
    for (const discardAway of [false, true]) {
      const html = gameHtml(preview, 0, { ...ui, discardAway }, opts);
      expect(html).toContain('data-act="discard-reset"');
      expect(html).toContain('모든 선택 취소');
      expect(html).toContain(discardAway ? 'data-act="discard-back"' : 'data-act="discard-clear"');
    }
  });

  it('잘못 낸 경우 거래 전체를 취소하고, 확정한 경우에만 차례가 넘어간다', () => {
    const g = setup();
    const original = structuredClone(g);
    const move = { type: 'take' as const, gems: [0] as [0] };
    const failed = act(g, 0, { type: 'with-discard', move, gems: [] });
    expect(failed.ok).toBe(false);
    expect(failed.state).toEqual(original);
    const gems: (1 | 2)[] = variant === 'geosang' ? [1] : [1, 2];
    const ok = act(g, 0, { type: 'with-discard', move, gems });
    expect(ok.ok).toBe(true);
    expect(ok.state.turn).toBe(1);
    expect(ok).toEqual(act(act(g, 0, move).state, 0, { type: 'discard', gems }));
    expect(g).toEqual(original);
  });
});
