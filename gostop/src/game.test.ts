import { describe, it, expect } from 'vitest';
import { act, bot, deal, moves } from './engine';
import { score, kinds } from './cards';
import { create, view, expired, TTL, side } from './room';
import { skins, card, faceUrl, type Skin } from './skins';

const seats = [0, 1, 2, 3].map((i) => ({ name: '이름' + i, uid: 'secret' + i, bot: false }));
describe('판정', () => {
  it('48장과 족보', () => {
    expect(kinds).toHaveLength(48);
    expect(score([0, 8, 44]).total).toBe(2);
    expect(score([0, 8, 28, 40, 44]).total).toBe(15);
    expect(score([4, 12, 29, 1, 5, 9]).total).toBe(8);
    expect(score([2, 3, 6, 7, 10, 11, 41, 47]).total).toBe(1);
  });
  it('광을 판 사람만 빠지며 선은 참가한다', () => {
    const s = deal(seats);
    s.players[1].hand = [0, 1, 2, 4, 5, 6, 8];
    expect(act(s, 0, s.rev, 'sell')).toBe(false);
    expect(act(s, 1, s.rev, 'sell')).toBe(true);
    expect(s.players.map((p) => p.cash)).toEqual([99000, 103000, 99000, 99000]);
    expect(s.deck.length).toBe(21);
    expect(s.players[1].hand).toEqual([]);
    expect(s.turn).toBe(0);
    expect(act(s, 0, s.rev - 1, moves(s)[0])).toBe(false);
  });
  it('뻑은 세 장을 바닥에 남기고 따닥은 네 장을 가져간다', () => {
    for (const floor of [[1], [1, 2]]) {
      const s = deal(seats.slice(0, 2));
      s.players[0].hand = [0, 7];
      s.floor = [...floor];
      s.deck = [10, 3];
      act(s, 0, s.rev, 'play0');
      if (floor.length === 1) {
        expect(s.notes).toContain('뻑');
        expect(s.floor).toEqual([0, 1, 3]);
      } else {
        expect(s.phase).toBe('pick');
        act(s, 0, s.rev, 'pick1');
        expect(s.notes).toContain('따닥');
        expect(s.players[0].won).toHaveLength(4);
      }
    }
  });
  it('배수와 고박 적용 후 잔액 승계', () => {
    const s = deal(seats.slice(0, 3));
    s.phase = 'decide';
    s.lastGo = 1;
    s.players[0].won = [0, 8, 28];
    act(s, 0, s.rev, 'stop');
    expect(s.players.map((p) => p.cash)).toEqual([101200, 98800, 100000]);
    const t = deal(s.players, s.rules, s);
    expect(t.players[0].before).toBe(101200);
    expect(t.players[0].won).toEqual([]);
  });
  it.each([2, 3, 4])('%i인 100판에서 중복·누락·정산 오차와 교착 없음', (n) => {
    let s = deal(seats.slice(0, n));
    for (let round = 1; round <= 100; round++) {
      let steps = 0;
      while (s.phase !== 'end') {
        const old = s.places;
        const valid = moves(s);
        const move = round % 2 ? bot(s) : valid[(steps + round) % valid.length];
        if (!act(s, s.turn, s.rev, move) || ++steps > 100) throw Error('교착');
        for (const c of s.floor) {
          if (!s.places[c] || s.places[c].slot > 11 || s.places[c].layer > 3) throw Error('바닥 자리 오류');
          if (old[c] && (old[c].slot !== s.places[c].slot || old[c].layer !== s.places[c].layer))
            throw Error('바닥패 이동');
        }
        const all = [...s.floor, ...s.deck, ...s.pending, ...s.players.flatMap((p) => [...p.hand, ...p.won])];
        if (s.phase === 'pick') all.push(...(s.drawn < 0 ? s.played : [s.drawn]));
        if (all.length !== 48 || new Set(all).size !== 48) throw Error('패 누락');
        if (s.players.reduce((sum, p) => sum + p.cash, 0) !== 100000 * n) throw Error('정산 오류');
      }
      s = deal(s.players, s.rules, s);
    }
  });
});
describe('좌석과 공개 범위', () => {
  it('4방향과 개인 정보', () => {
    const g = deal(seats);
    const r = { ...create('123456', 'host', '', 'table', 4, g.rules), game: g, seats };
    for (const uid of ['host', 'secret0', 'secret1']) {
      const v = view(r, uid);
      expect(JSON.stringify(v)).not.toContain('secret');
      expect(v.game!.deck.every((c) => c === -1)).toBe(true);
      v.game!.players.forEach((p, i) => expect(p.hand.length).toBe(i === v.me ? 7 : 0));
    }
    expect(seats.map((_, i) => side(4, i))).toEqual([0, 1, 2, 3]);
    expect(expired(r, r.active + TTL - 1)).toBe(false);
    expect(expired(r, r.active + 20 * 60000)).toBe(true);
  });
  it('모든 스킨의 48장이 전용 원화를 사용하고 같은 월 일반 피만 공유한다', () => {
    const all = new Set<string>();
    for (const skin of Object.keys(skins) as Skin[]) {
      const deck = kinds.map((k, id) => {
        const url = faceUrl(id, skin);
        expect(url).toMatch(/\.webp(?:\?|$)/);
        expect(all.has(url)).toBe(k === '피' && kinds[id - 1] === '피');
        all.add(url);
        expect(card(id, skin)).toContain(`data-id="${id}"><img draggable="false" src="${url}"`);
        return url;
      });
      expect(new Set(deck).size).toBe(37);
    }
  });
});
