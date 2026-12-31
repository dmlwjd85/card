import { group, isJoker, same, score, worth as junk } from './cards';
import type { Game } from './engine';
import { has } from './rules';

export const personalities = {
  bold: { label: '승부사', detail: '폭탄과 흔들기, 과감한 고', delay: -140, defense: 0.28, set: 0.8 },
  sets: { label: '족보꾼', detail: '고도리와 삼단을 노리는 수집가', delay: 180, defense: 0.46, set: 2.5 },
  safe: { label: '실속파', detail: '상대 족보를 막고 빠르게 스톱', delay: 380, defense: 1.18, set: 0.85 },
};
export type Style = keyof typeof personalities;
export const styles = Object.keys(personalities) as Style[];
const tally = (s: Game, cards: number[]) => score(cards, has(s.rules, 'gukjin'));
function underPressure(s: Game) {
  return s.players.some(
    (p, i) => i !== s.turn && i !== s.seller && (p.go > 0 || tally(s, p.won).total >= p.threshold - 1),
  );
}

// 패가 다 정리된 다음부터의 고민 시간. 연출 시간은 별도로 계산한다.
export function thinkTime(s: Game, random = Math.random) {
  const hand = s.players[s.turn].hand;
  let base = 1900;
  if (s.phase === 'decide') base = 2550;
  else if (s.phase === 'pick') base = 1600;
  else if (s.phase === 'play') {
    const options = hand.filter((c) => same(s.floor, c).length).length;
    base = hand.length <= 1 ? 1350 : options > 1 ? 2250 : options === 1 ? 1750 : 2100;
  }
  const style = s.players[s.turn].style;
  if (style) base += personalities[style].delay;
  if (hand.length > 1 && underPressure(s)) base += 350;
  // 조커는 고민할 것 없이 먼저 낸다.
  if (s.phase === 'play' && hand.some(isJoker)) return 1000 + Math.round(random() * 500);
  if (s.phase === 'play' && hand.some((c) => same(s.floor, c).length === 2)) base += 280;
  return Math.max(1350, base) + Math.round(random() * 800);
}

const sets = [
  [4, 12, 29],
  [1, 5, 9],
  [13, 17, 25],
  [21, 33, 37],
];
function potential(c: number, won: number[], weight = 1) {
  const set = sets.find((ids) => ids.includes(c));
  const progress = set?.filter((id) => won.includes(id)).length ?? 0;
  const value = [5, 2, 2, [0, 1, 4, 6][junk(c)]][group(c)];
  return value + weight * [0, 2, 7][Math.min(progress, 2)];
}

// 자기 손패, 공개된 바닥과 획득패만 살핀다. 더미 순서와 상대 손패는 평가에 사용하지 않는다.
export function choose(s: Game, legal: string[], random = Math.random) {
  if (legal.length <= 1) return legal[0];
  const me = s.players[s.turn];
  const rivals = s.players.filter((_, i) => i !== s.turn && i !== s.seller);
  const close = underPressure(s);
  const style = me.style;
  const profile = style && personalities[style];
  const worth = (c: number) => potential(c, me.won, profile?.set);
  if (s.phase === 'play') {
    const joker = legal.find((move) => move.startsWith('play') && isJoker(Number(move.slice(4))));
    if (joker) return joker;
  }
  if (s.phase === 'sell') {
    const lights = me.hand.filter((c) => group(c) === 0).length;
    const matches = me.hand.filter((c) => same(s.floor, c).length).length;
    if (style === 'safe' && lights && matches < 3) return 'sell';
    if (style === 'bold' && matches) return 'stay';
    return matches >= 2 || (lights > 0 && matches > 0) ? 'stay' : 'sell';
  }
  const current = tally(s, me.won).total;
  if (s.phase === 'decide') {
    if (me.hand.length < 2 || me.go >= 2) return 'stop';
    if (style === 'safe' && (me.go || me.hand.length < 5 || current >= me.threshold + 2)) return 'stop';
    if (
      style === 'bold' &&
      !me.go &&
      !rivals.some((p) => p.go) &&
      me.hand.length >= 3 &&
      me.hand.some((c) => same(s.floor, c).length)
    )
      return 'go';
    if (close) return 'stop';
    const gain = me.hand.some((c) => same(s.floor, c).some((f) => tally(s, [...me.won, c, f]).total > current));
    return gain && (me.go === 0 || me.hand.length >= 4) ? 'go' : 'stop';
  }
  const danger = (c: number) =>
    Math.max(
      ...rivals.map((p) => potential(c, p.won) + (tally(s, [...p.won, c]).total - tally(s, p.won).total) * 3),
    );
  function capture(cards: number[]) {
    const next = tally(s, [...me.won, ...cards]).total;
    const value = cards.reduce(
      (sum, c) =>
        sum +
        worth(c) +
        danger(c) * (profile?.defense ?? 0.45) +
        (style === 'safe' && group(c) === 3 ? 2 : 0),
      0,
    );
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
    if (move.startsWith('shake')) {
      if (style === 'bold' && !close && me.hand.length >= 4) return 40;
      if (style === 'sets' && current >= me.threshold - 1 && !close) return 22;
      return -Infinity;
    }
    const floor = same(s.floor, c);
    if (floor.length === 2) return Math.max(...floor.map((f) => capture([c, f])));
    if (floor.length) return capture([c, ...floor]);
    // 막판에 상대에게 족보를 내주지 않도록 이미 나간 달의 패를 먼저 버린다.
    const gone = s.players.reduce((n, p) => n + same(p.won, c).length, 0);
    return gone * 1.5 - worth(c) - danger(c) * ((profile?.defense ?? 0.45) + (close ? 0.85 : 0.2));
  }
  const ranked = legal.map((move) => ({ move, value: rank(move) + random() * 0.8 }));
  return ranked.sort((a, b) => b.value - a.value)[0].move;
}
