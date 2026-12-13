import { describe, expect, it } from 'vitest';
import { botAction, braceAction } from './bots';
import { act, createGame, tokenCount } from './engine';
import { canLine, courtMet, courtProgress, COURTS, eventFor, IMMUNE_TO, isBoon, rankOf, recommended, rumor, startRound } from './daehaengsu';
import { CARDS } from './cards';
import type { BotLevel, GameState } from './types';

function bots(levels: BotLevel[]) {
  return levels.map((level, i) => ({ id: `b${i}`, name: `b${i}`, bot: true, level }));
}

function total(g: GameState): number {
  const held = g.players.reduce((a, p) => a + tokenCount(p), 0);
  return held + g.bank.reduce((a, b) => a + b, 0);
}

function play(levels: BotLevel[], seed: number): GameState {
  let g = createGame(bots(levels), seed, undefined, 0, 'daehaengsu');
  const start = total(g);
  let k = 0;
  while (g.phase !== 'over' && k < 4000) {
    const a = botAction(g);
    const r = act(g, g.turn, a);
    if (!r.ok) throw new Error(`${JSON.stringify(a)} → ${r.error}`);
    g = r.state;
    expect(total(g)).toBe(start);
    k += 1;
  }
  expect(g.phase).toBe('over');
  return g;
}

describe('조선 대행수 규칙', () => {
  it('판 준비: 측근 n+2명, 소문 더미, 지방 특산', () => {
    const g = createGame(bots([1, 1, 1]), 7, undefined, 0, 'daehaengsu');
    expect(g.variant).toBe('daehaengsu');
    expect(g.courts?.length).toBe(5);
    expect(g.nobles.length).toBe(0);
    // 예고 없음: 다음 소문을 펼쳐 두지 않는다. 장날 카드는 앉은 도 수(3) + 좋은 일 2장
    expect([null, g.rumorDeck![0]]).toContain(g.rumor ?? null); // 소문: 다음 바퀴에 터질 카드(덱 맨 위) 또는 조용함
    expect(g.rumorDeck?.length).toBe(5);
    expect(new Set(g.players.map((p) => p.prov)).size).toBe(3);
    // 나쁜 일 카드는 앉은 도와 1대1로 짝이 맞는다
    const bad = g.rumorDeck!.map((id) => rumor(id).kind).filter((k) => !isBoon(k)).sort();
    expect(bad).toEqual(g.players.map((p) => IMMUNE_TO[p.prov!]).sort());
    expect(COURTS.length).toBe(12);
  });

  it('장날 카드는 한 판에 한 번씩, 한 바퀴만, 짝이 되는 도는 면역', () => {
    const g = createGame(bots([1, 1]), 11, undefined, 0, 'daehaengsu');
    g.event = 'sink-2';
    const sinkProv = Number(Object.entries(IMMUNE_TO).find(([, k]) => k === 'sink')![0]);
    g.players[0].prov = sinkProv as never;
    g.players[1].prov = ((sinkProv + 1) % 5) as never;
    expect(eventFor(g, g.players[0], 'sink')).toBeNull();
    expect(eventFor(g, g.players[1], 'sink')).toBe(2);
    // 바퀴가 넘어가면 장날은 끝난다
    const s = g;
    const seen = new Set<string>();
    for (let r = 0; r < 40; r += 1) {
      s.round += 1;
      startRound(s);
      if (s.event) {
        expect(seen.has(s.event)).toBe(false);
        seen.add(s.event);
      }
    }
    expect(s.rumorDeck?.length).toBe(0);
  });

  it('서로 다른 물산 1개만 받아도 된다', () => {
    const g = createGame(bots([1, 1]), 3, undefined, 0, 'daehaengsu');
    g.event = null;
    expect(act(g, 0, { type: 'take', gems: [0] as never }).ok).toBe(true);
  });

  it('한 번에 3색은 못 가져온다 (2개까지)', () => {
    const g = createGame(bots([1, 1]), 3, undefined, 0, 'daehaengsu');
    const open = [0, 1, 2, 3, 4].filter((c) => g.bank[c] > 0 && !(g.event && g.event.startsWith('sink')));
    const r = act(g, 0, { type: 'take', gems: open.slice(0, 3) as never });
    expect(r.ok).toBe(false);
  });

  it('AI끼리 끝까지 둔다 (토큰 보존, 판이 끝남)', () => {
    for (let s = 1; s <= 6; s += 1) play(s % 2 ? [1, 2] : [2, 3, 1], s * 37 + 5);
  });

  it('거상 AI가 보부상보다 대체로 낫다', () => {
    let win = 0;
    for (let s = 1; s <= 12; s += 1) {
      const g = play(s % 2 ? [3, 1] : [1, 3], s * 53 + 1);
      if (g.winners.some((w) => g.players[w].level === 3)) win += 1;
    }
    expect(win).toBeGreaterThanOrEqual(7);
  });
});

describe('대행수 손보기', () => {
  const two = () => [0, 1].map((i) => ({ id: `p${i}`, name: `p${i}`, bot: false }));

  it('시작하면 선 차례부터 한 명씩 도를 고르고, 남이 고른 도는 못 고른다', () => {
    let g = createGame(two(), 5, undefined, 1, 'daehaengsu', true);
    expect(g.phase).toBe('prov');
    expect(g.turn).toBe(1);
    expect(act(g, 1, { type: 'take', gems: [0, 1] }).ok).toBe(false);
    g = act(g, 1, { type: 'prov', color: 2 }).state;
    expect(g.turn).toBe(0);
    expect(act(g, 0, { type: 'prov', color: 2 }).ok).toBe(false);
    g = act(g, 0, { type: 'prov', color: 4 }).state;
    expect(g.phase).toBe('play');
    expect(g.turn).toBe(1);
    expect(g.players.map((p) => p.prov)).toEqual([4, 2]);
    // 장날 카드: 고른 도마다 1장 + 좋은 일 2장
    expect(g.rumorDeck).toHaveLength(4);
    expect(act(g, 1, { type: 'prov', color: 0 }).ok).toBe(false);
  });

  it('AI도 도를 고른다', () => {
    const g = createGame(bots([2, 2, 2]), 8, undefined, 0, 'daehaengsu', true);
    let s = g;
    for (let k = 0; k < 3; k += 1) s = act(s, s.turn, botAction(s)).state;
    expect(s.phase).toBe('play');
    expect(new Set(s.players.map((p) => p.prov)).size).toBe(3);
  });

  it('측근 조건: 종류마다 가진 수/필요한 수가 맞게 세진다', () => {
    const g = createGame(two(), 3, undefined, 0, 'daehaengsu');
    const p = g.players[0];
    const pick = (tier: number, color: number, k = 0) => CARDS.filter((c) => c.tier === tier && c.color === color)[k].id;
    p.cards = [pick(1, 0), pick(1, 1), pick(1, 1, 1), pick(2, 3), pick(3, 4)];
    expect(courtProgress(p, 'hojo')).toEqual({ have: 5, need: 3 }); // 가게 3곳
    expect(courtProgress(p, 'daebi')).toEqual({ have: 2, need: 1 }); // 홍삼 가게
    expect(courtProgress(p, 'byeong')).toEqual({ have: 0, need: 1 }); // 유기 가게
    expect(courtProgress(p, 'u')).toEqual({ have: 3, need: 4 }); // 1단계 4곳
    expect(courtProgress(p, 'yeong')).toEqual({ have: 1, need: 1 }); // 3단계 1곳
    expect(courtProgress(p, 'seja')).toEqual({ have: 4, need: 3 }); // 서로 다른 색 3
    expect(courtProgress(p, 'jungjeon')).toEqual({ have: 4, need: 5 }); // 다섯 색
    expect(courtMet(p, 'byeong')).toBe(false);
    expect(courtMet(p, 'jungjeon')).toBe(false);
    p.cards.push(pick(1, 2));
    expect(courtMet(p, 'jungjeon')).toBe(true);
    expect(courtMet(p, 'u')).toBe(true);
  });

  it('줄대기: 조건을 채우고 바칠 것이 있어야 되고, 명성은 3·2·1', () => {
    let g = createGame(two(), 3, undefined, 0, 'daehaengsu');
    g.courts = [{ id: 'daebi', slots: [] }];
    const hong = CARDS.find((c) => c.tier === 1 && c.color === 1)!.id;
    g.players[0].cards = [hong];
    expect(canLine(g, 0, 'daebi')).toContain('문전박대'); // 보부상(가게 1곳)은 줄을 못 댄다
    g.players[0].cards = [hong, CARDS.find((c) => c.tier === 1 && c.color === 0)!.id];
    expect(canLine(g, 0, 'daebi')).toContain('문전박대'); // 가게 2곳은 아직 보부상
    g.players[0].cards.push(CARDS.find((c) => c.tier === 1 && c.color === 2)!.id); // 가게 3곳 = 객주
    expect(canLine(g, 0, 'daebi')).toContain('바칠');
    g.players[0].tokens = [0, 3, 0, 0, 0, 0];
    g.bank[1] -= 3;
    expect(canLine(g, 0, 'daebi')).toBeNull();
    g = act(g, 0, { type: 'line', court: 'daebi' }).state;
    expect(g.players[0].extra).toBe(3);
    expect(g.players[0].tokens[1]).toBe(0);
    expect(canLine(g, 1, 'daebi')).toContain('문전박대');
  });

  it('육의전 가게가 없으면 명성이 넘쳐도 추천을 못 받는다', () => {
    const g = createGame(two(), 3, undefined, 0, 'daehaengsu');
    const p = g.players[0];
    p.cards = CARDS.filter((c) => c.tier === 2).slice(0, 6).map((c) => c.id);
    p.lines = ['a', 'b', 'c'];
    expect(recommended(g, p, 30)).toBe(false);
    p.cards.push(CARDS.find((c) => c.tier === 3)!.id);
    expect(recommended(g, p, 30)).toBe(true);
  });

  it('한 길만 파서는 추천을 못 받는다: 육의전 가게 + 측근 2명', () => {
    const g = createGame(two(), 3, undefined, 0, 'daehaengsu');
    const p = g.players[0];
    const big = CARDS.filter((c) => c.tier === 3).slice(0, 4).map((c) => c.id);
    p.cards = big; // 가게만 잔뜩
    expect(recommended(g, p, 20)).toBe(false);
    p.lines = ['a', 'b'];
    expect(recommended(g, p, 20)).toBe(true);
    p.cards = [CARDS.find((c) => c.tier === 1 && c.points === 0)!.id]; // 측근만
    p.lines = ['a', 'b', 'c', 'd', 'e'];
    expect(recommended(g, p, 20)).toBe(false);
  });

  it('장날 카드: 판 전체에 고르게 (셋째~스물넷째 바퀴, 2바퀴 이상 떨어져, 카드 수만큼)', () => {
    for (const n of [2, 3, 4]) {
      for (const seed of [1, 5, 21, 77, 300]) {
        const g = createGame(bots(Array(n).fill(1) as BotLevel[]), seed, undefined, 0, 'daehaengsu');
        const at = g.eventRounds!;
        expect(at.length).toBe(g.rumorDeck!.length);
        expect(at[0]).toBe(3);
        expect(at[at.length - 1]).toBe(24);
        for (let i = 1; i < at.length; i += 1) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(2);
        const fired: number[] = [];
        for (let r = 2; r <= 30; r += 1) {
          g.round = r;
          startRound(g);
          if (g.event) fired.push(r);
        }
        expect(fired).toEqual(at);
      }
    }
  });
  it('장날 카드(예전 판, 장날 바퀴를 안 정해 둔 판): 둘째 바퀴부터 두 바퀴 내리 조용하지 않는다', () => {
    const g = createGame(bots([1, 1]), 21, undefined, 0, 'daehaengsu');
    delete g.eventRounds;
    let quiet = 0;
    for (let r = 2; r <= 8 && g.rumorDeck!.length; r += 1) {
      g.round = r;
      startRound(g);
      if (g.event) quiet = 0;
      else quiet += 1;
      expect(quiet).toBeLessThanOrEqual(1);
    }
  });
});

describe('장날 소문', () => {
  it('소문은 다음 바퀴에 실제로 터지는 카드와 늘 같다', () => {
    let checked = 0;
    for (const seed of [3, 11, 29, 47, 90]) {
      let g = createGame(bots([1, 1, 1]), seed, undefined, 0, 'daehaengsu');
      let round = g.round;
      let said = g.rumor ?? null;
      let k = 0;
      while (g.phase !== 'over' && k < 3000) {
        g = act(g, g.turn, botAction(g)).state;
        k += 1;
        if (g.round !== round && g.phase !== 'over') {
          expect(g.event ?? null).toBe(said);
          if (said) checked += 1;
          round = g.round;
          said = g.rumor ?? null;
        }
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('대행수(4단계) 소문 대비', () => {
  const setup = () => {
    const g = createGame(bots([4, 1]), 3, undefined, 0, 'daehaengsu');
    g.players[0].prov = 1; // 경기: 암행어사에만 면역
    g.players[0].tokens = [0, 0, 0, 0, 0, 0];
    return g;
  };
  it('풍년 값 폭락 소문: 남는 그 물산을 미리 판다', () => {
    const g = setup();
    g.players[0].tokens[2] = 4;
    g.market = g.market.map((row) => row.map(() => null)) as typeof g.market; // 노리는 가게가 없어 전부 남는 물산
    g.rumor = 'har-2';
    const a = braceAction(g);
    expect(a).toEqual({ type: 'sell', gems: [2, 2] });
    expect(act(g, 0, a!).ok).toBe(true);
  });
  it('암행어사 소문: 물산이 6개를 넘으면 가게를 들이거나 판다', () => {
    const g = setup();
    g.players[0].prov = 0; // 전라: 암행어사에 걸린다
    g.players[0].tokens = [2, 2, 2, 1, 1, 0];
    g.rumor = 'insp-0';
    const a = braceAction(g);
    expect(a && (a.type === 'buy' || a.type === 'sell')).toBe(true);
    const after = act(g, 0, a!).state.players[0];
    expect(after.tokens.slice(0, 5).reduce((x, y) => x + y, 0)).toBeLessThan(8);
  });
  it('면역이거나 소문이 없으면 평소대로', () => {
    const g = setup();
    g.players[0].tokens = [2, 2, 2, 1, 1, 0];
    g.rumor = 'insp-0'; // 경기는 면역
    expect(braceAction(g)).toBeNull();
    g.rumor = null;
    expect(braceAction(g)).toBeNull();
  });
});

describe('신분: 보부상 → 객주 → 거상 → 대행수 후보', () => {
  it('가게 3곳 객주, 가게 6곳 + 측근 1명 거상, 육의전 가게는 거상부터', () => {
    const g = createGame(bots([1, 1]), 3, undefined, 0, 'daehaengsu');
    const p = g.players[0];
    const t1 = CARDS.filter((c) => c.tier === 1).map((c) => c.id);
    const top = g.market[2].find((id) => !!id)!;
    p.tokens = [7, 7, 7, 7, 7, 5];
    expect(rankOf(g, p)).toBe(0);
    expect(act(g, 0, { type: 'buy', card: top }).error).toContain('거상');
    p.cards = t1.slice(0, 2);
    expect(rankOf(g, p)).toBe(0);
    p.cards = t1.slice(0, 3);
    expect(rankOf(g, p)).toBe(1);
    p.cards = t1.slice(0, 6);
    expect(rankOf(g, p)).toBe(1); // 가게만 여섯이어도 측근 줄이 없으면 아직 객주
    expect(act(g, 0, { type: 'buy', card: top }).error).toContain('거상');
    p.lines = ['a'];
    expect(rankOf(g, p)).toBe(2);
    const r = act(g, 0, { type: 'buy', card: top });
    expect(r.ok).toBe(true);
    p.cards.push(top);
    p.lines = ['a', 'b'];
    expect(rankOf(g, p)).toBe(3);
  });
  it('신분이 오르면 기록에 남는다 (AI 한 판)', () => {
    const g = play([2, 2], 5);
    const ranks = g.log.filter((e) => e.kind === 'rank');
    expect(ranks.length).toBeGreaterThan(1);
    expect(g.log.some((e) => e.kind === 'start')).toBe(true);
  });
  it('동업패는 더 쓰지 않는다', () => {
    const g = createGame(bots([1, 1]), 3, undefined, 0, 'daehaengsu');
    const id = g.market[0].find((x) => !!x)!;
    expect(act(g, 0, { type: 'buy', card: id, partner: true }).ok).toBe(false);
  });
});
