import { group, kind, same, score } from './cards';
import type { Game } from './engine';

// 멀티플레이에서는 이전 투척·수거가 끝날 시간까지 기다린다. 연습은 수거 완료 후 시작한다.
export function thinkTime(s: Game, random = Math.random) {
  const hand = s.players[s.turn].hand;
  let base = 1900;
  if (s.phase === 'decide') base = 2550;
  else if (s.phase === 'pick') base = 1600;
  else if (s.phase === 'play') {
    const options = hand.filter((c) => same(s.floor, c).length).length;
    base = hand.length <= 1 ? 1350 : options > 1 ? 2250 : options === 1 ? 1750 : 2100;
  }
  return base + Math.round(random() * 800);
}

const sets = [
  [4, 12, 29],
  [1, 5, 9],
  [13, 17, 25],
  [21, 33, 37],
];
function potential(c: number, won: number[]) {
  const set = sets.find((ids) => ids.includes(c));
  const progress = set?.filter((id) => won.includes(id)).length ?? 0;
  const value = [5, 2, 2, kind(c) === '쌍피' ? 4 : 1][group(c)];
  return value + [0, 2, 7][Math.min(progress, 2)];
}

// 자기 손패, 공개된 바닥과 획득패만 살핀다. 더미 순서와 상대 손패는 평가에 사용하지 않는다.
export function choose(s: Game, legal: string[], random = Math.random) {
  if (legal.length <= 1) return legal[0];
  const me = s.players[s.turn];
  const rivals = s.players.filter((_, i) => i !== s.turn && i !== s.seller);
  const close = rivals.some((p) => p.go > 0 || score(p.won).total >= p.threshold - 1);
  if (s.phase === 'sell') {
    const lights = me.hand.filter((c) => group(c) === 0).length;
    const matches = me.hand.filter((c) => same(s.floor, c).length).length;
    return matches >= 2 || (lights > 0 && matches > 0) ? 'stay' : 'sell';
  }
  const current = score(me.won).total;
  if (s.phase === 'decide') {
    if (close || me.hand.length < 2 || me.go >= 2) return 'stop';
    const gain = me.hand.some((c) => same(s.floor, c).some((f) => score([...me.won, c, f]).total > current));
    return gain && (me.go === 0 || me.hand.length >= 4) ? 'go' : 'stop';
  }
  const danger = (c: number) =>
    Math.max(
      ...rivals.map((p) => potential(c, p.won) + (score([...p.won, c]).total - score(p.won).total) * 3),
    );
  function capture(cards: number[]) {
    const next = score([...me.won, ...cards]).total;
    const value = cards.reduce((sum, c) => sum + potential(c, me.won) + danger(c) * 0.45, 0);
    return value + 9 * (next - current) + (next >= me.threshold ? 50 : 0);
  }
  function rank(move: string) {
    const c = Number(move.slice(4));
    if (move.startsWith('pick')) {
      const incoming = s.drawn < 0 ? s.played : [s.drawn];
      return capture([...s.pending, ...incoming, c]);
    }
    if (move.startsWith('bomb')) return capture([...same(me.hand, c), ...same(s.floor, c)]) + 6;
    if (move === 'pass') return 0;
    if (move.startsWith('shake')) return -Infinity;
    const floor = same(s.floor, c);
    if (floor.length === 2) return Math.max(...floor.map((f) => capture([c, f])));
    if (floor.length) return capture([c, ...floor]);
    // 막판에 상대에게 족보를 내주지 않도록 이미 나간 달의 패를 먼저 버린다.
    const gone = s.players.reduce((n, p) => n + same(p.won, c).length, 0);
    return gone * 1.5 - potential(c, me.won) - danger(c) * (close ? 1.3 : 0.65);
  }
  const ranked = legal.map((move) => ({ move, value: rank(move) + random() * 0.8 }));
  return ranked.sort((a, b) => b.value - a.value)[0].move;
}
