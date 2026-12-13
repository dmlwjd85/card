import { card, noble } from './cards';
import { act, bonuses, canDrop, goalTarget, freeProvs, isDhs, rng, hasMove, overflow, payment, points, reserveLimit, tokenCount, TOKEN_LIMIT } from './engine';
import { BALANCE_LINES, topShops, canLine, cardHits, shopLocked, rankOf, RANK_SHOPS, court, courtMet, dhsNeed, eventFor, eventIs, goodsCount, hasSpecial, nextFame, rumor, taxLimit } from './daehaengsu';
import { GOLD, type Action, type BotLevel, type Color, type Five, type GameState, type Gem, type Player } from './types';

/** 이 카드를 사려면 아직 모자란 토큰 수 (색별) */
/** 대행수 판인지: 봇 함수들이 state를 늘 받지 않아서 차례마다 기억해 둔다 */
let CUR: GameState | null = null;

function missing(p: Player, cardId: string): Five {
  const out: Five = [0, 0, 0, 0, 0];
  if (CUR && isDhs(CUR)) {
    const need = dhsNeed(CUR, p, cardId, null);
    for (let c = 0; c < 5; c += 1) out[c] = Math.max(0, need[c] - p.tokens[c]);
    return out;
  }
  const cost = card(cardId).cost;
  const bonus = bonuses(p);
  for (let c = 0; c < 5; c += 1) out[c] = Math.max(0, cost[c] - bonus[c] - p.tokens[c]);
  return out;
}

function shortBy(p: Player, cardId: string): number {
  const gap = missing(p, cardId).reduce((a, b) => a + b, 0);
  return Math.max(0, gap - p.tokens[GOLD]);
}

/** 귀인 위주 판단 무게 (거상 판) */
export const NOBLE_W = { focus: 4, other: 0.8, progress: 1.5, bias: 2.4 };

/** 귀인까지 모자란 할인 합 */
function nobleGap(p: Player, id: string): number {
  const have = bonuses(p);
  return noble(id).need.reduce((a, n, c) => a + Math.max(0, n - have[c]), 0);
}

/** 노리는 귀인: 가장 가까운 귀인 (같으면 남이 덜 가까운 쪽) */
function focusNoble(state: GameState, p: Player): string | null {
  let best: string | null = null;
  let bestScore = Infinity;
  for (const id of state.nobles) {
    const mine = nobleGap(p, id);
    const rival = Math.min(99, ...state.players.filter((o) => o !== p).map((o) => nobleGap(o, id)));
    const score = mine * 10 - Math.min(rival, 9);
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

/** 귀인에 다가가는 정도: 노리는 귀인에 필요한 색이면 크게, 다른 귀인에도 보탬이면 조금 */
function nobleHelp(state: GameState, p: Player, color: Color): number {
  const have = bonuses(p);
  const focus = focusNoble(state, p);
  let help = 0;
  for (const id of state.nobles) {
    if (noble(id).need[color] <= have[color]) continue;
    if (id === focus) help += NOBLE_W.focus * (1 + 2 / Math.max(1, nobleGap(p, id)));
    else help += NOBLE_W.other;
  }
  return help;
}

/** 수읽기에 얹는 귀인 쪽 덤: 노리는 귀인 색 가게를 들이는 수를 더 좋게 본다 */
function nobleBias(state: GameState, a: Action): number {
  if (isDhs(state) || !state.nobles.length) return 0;
  const p = state.players[state.turn];
  const id = a.type === 'buy' ? a.card : a.type === 'reserve' ? a.card : null;
  if (!id) return 0;
  const color = card(id).color;
  const have = bonuses(p);
  const focus = focusNoble(state, p);
  let bias = 0;
  for (const nid of state.nobles) {
    if (noble(nid).need[color] <= have[color]) continue;
    if (nid === focus) bias += 1 + (nobleGap(p, nid) <= 2 ? 0.5 : 0);
    else bias += 0.25;
  }
  return bias * NOBLE_W.bias * (a.type === 'reserve' ? 0.4 : 1);
}

/** 거상 판: 남은 찜은 끝나면 −1점. 마지막 바퀴엔 거의 그대로 깎인다고 본다 */
function reservePenalty(state: GameState, p: Player): number {
  if (isDhs(state)) return 0;
  return p.reserved.length * (state.lastRound ? 1 : 0.35);
}

/** 형세 판단용: 귀인에 얼마나 다가갔나 (가장 가까운 귀인 기준, 다 채우면 곧 3점) */
function nobleProgress(state: GameState, p: Player): number {
  let best = 0;
  for (const id of state.nobles) {
    const need = noble(id).need.reduce((a, n) => a + n, 0);
    const done = need - nobleGap(p, id);
    best = Math.max(best, (done / need) ** 2 * 3);
  }
  return best * NOBLE_W.progress;
}

function value(state: GameState, p: Player, cardId: string): number {
  const c = card(cardId);
  let early = points(p) < 6 ? 1.2 : 0.4; // 초반엔 보너스(할인)가 귀하다
  // 대행수: 거상(가게 6곳 + 측근 1명)이 되기 전엔 가게 수 자체가 값지다 (줄대기·육의전이 열린다)
  if (isDhs(state) && rankOf(state, p) < 2 && p.cards.length < RANK_SHOPS[2]) early += c.tier === 1 ? 1.6 : 1.0;
  return c.points * 2.2 + early + nobleHelp(state, p, c.color);
}

function candidates(state: GameState, p: Player): string[] {
  const market = state.market.flat().filter((id): id is string => !!id);
  const all = [...market, ...p.reserved];
  // 대행수: 아직 못 들이는 육의전 가게(거상부터)는 노리지 않는다
  return isDhs(state) ? all.filter((id) => !shopLocked(state, p, id)) : all;
}

function chooseDiscard(state: GameState, p: Player): Gem[] {
  let extra = overflow(state, state.turn);
  const tokens = p.tokens.slice();
  // 목표 카드에 필요 없는 색부터, 많이 가진 색부터 버린다. 황금은 마지막.
  const target = pickTarget(state, p);
  const need: number[] = [0, 0, 0, 0, 0];
  if (target) {
    const cost = card(target).cost;
    const bonus = bonuses(p);
    for (let c = 0; c < 5; c += 1) need[c] = Math.max(0, cost[c] - bonus[c]);
  }
  const out: Gem[] = [];
  while (extra > 0) {
    let best = -1;
    let bestScore = -Infinity;
    for (let g = 0; g < 5; g += 1) {
      if (tokens[g] <= 0) continue;
      const spare = tokens[g] - need[g];
      const score = spare * 10 + tokens[g];
      if (score > bestScore) {
        bestScore = score;
        best = g;
      }
    }
    if (best < 0) best = GOLD;
    tokens[best] -= 1;
    out.push(best as Gem);
    extra -= 1;
  }
  return out;
}

/** 대행수: 자격(육의전 가게·측근 2명)에 다가간 만큼 형세 점수 */
function dhsReady(state: GameState, p: Player): number {
  if (!isDhs(state)) return 0;
  return (topShops(p) >= 1 ? 3 : 0) + Math.min(p.lines?.length ?? 0, BALANCE_LINES) * 1.5;
}

/** 대행수: 육의전 가게가 없고 판이 무르익었으면 육의전 가게만 노린다 */
function needsTop(state: GameState, p: Player): boolean {
  return isDhs(state) && !!state.goal && topShops(p) === 0 && (p.cards.length >= 4 || points(p) >= state.goal - 8);
}

function pickTarget(state: GameState, p: Player): string | null {
  let best: string | null = null;
  let bestScore = -Infinity;
  const all = candidates(state, p);
  const tops = needsTop(state, p) ? all.filter((id) => card(id).tier === 3) : [];
  for (const id of tops.length ? tops : all) {
    const score = value(state, p, id) / (shortBy(p, id) + 1);
    if (score > bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}

function takeToward(state: GameState, p: Player, target: string | null): Color[] | null {
  const open = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0);
  if (open.length === 0) return null;
  const miss = target ? missing(p, target) : ([0, 0, 0, 0, 0] as Five);
  // 한 색이 2개 이상 모자라고 그 색이 넉넉하면 같은 색 2개
  const double = ([0, 1, 2, 3, 4] as Color[]).find((c) => miss[c] >= 2 && state.bank[c] >= 4);
  const room = TOKEN_LIMIT - tokenCount(p);
  if (double !== undefined && (room >= 2 || open.length < 3)) return [double, double];
  const ranked = open.slice().sort((a, b) => miss[b] - miss[a] || state.bank[b] - state.bank[a]);
  // 봇짐(10개)이 넘치지 않게 서로 다른 것은 1~3개까지만 (버리기를 피한다)
  return ranked.slice(0, Math.max(1, Math.min(3, room, ranked.length)));
}

// ---------- 조선 대행수 전용 손 ----------
function openColorsDhs(state: GameState): Color[] {
  const sunk = eventFor(state, state.players[state.turn], 'sink');
  return ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0 && c !== sunk);
}

function takeCap(p: Player): number {
  return hasSpecial(p, 'inn') ? 3 : 2;
}

function combos(list: Color[], k: number): Color[][] {
  if (k <= 0) return [[]];
  if (list.length < k) return [];
  const [head, ...rest] = list;
  return [...combos(rest, k - 1).map((c) => [head, ...c]), ...combos(rest, k)];
}

function takeOptionsDhs(state: GameState): Color[][] {
  const p = state.players[state.turn];
  const cap = takeCap(p);
  const open = openColorsDhs(state);
  const out = combos(open, Math.min(cap, open.length));
  for (const c of open) {
    if (state.bank[c] < 4) continue;
    out.push([c, c]);
    if (cap === 3) for (const d of open) if (d !== c) out.push([c, c, d]);
  }
  return out.filter((g) => g.length > 0);
}

/** 줄댈 측근(가장 큰 명성) */
function lineAction(state: GameState, minFame: number): Action | null {
  const seat = state.turn;
  let best: string | null = null;
  let bestFame = 0;
  for (const row of state.courts ?? []) {
    if (canLine(state, seat, row.id)) continue;
    const f = nextFame(state, row.id);
    if (f > bestFame) {
      bestFame = f;
      best = row.id;
    }
  }
  return best && bestFame >= minFame ? { type: 'line', court: best } : null;
}

/** 가게 조건은 됐는데 바칠 물산이 모자란 측근: 모자란 물산 */
function courtShort(state: GameState, p: Player): Five {
  const out: Five = [0, 0, 0, 0, 0];
  const seat = state.players.indexOf(p);
  let best: Five | null = null;
  let bestGap = 99;
  for (const row of state.courts ?? []) {
    if (row.slots.length >= 3 || row.slots.includes(seat) || nextFame(state, row.id) < 2) continue;
    if (!courtMet(p, row.id)) continue;
    const pay = court(row.id).pay;
    if (!pay) continue;
    const need: Five = [0, 0, 0, 0, 0];
    if (pay.distinct5) for (let c = 0; c < 5; c += 1) need[c] += 1;
    for (const [c, n] of Object.entries(pay.goods ?? {})) need[Number(c)] += n ?? 0;
    const gap: Five = [0, 0, 0, 0, 0];
    for (let c = 0; c < 5; c += 1) gap[c] = Math.max(0, need[c] - p.tokens[c]);
    const total = gap.reduce((a, b) => a + b, 0) - p.tokens[GOLD];
    if (total < bestGap) {
      bestGap = total;
      best = gap;
    }
  }
  if (best && bestGap <= 3) return best;
  return out;
}

/** 팔기: 목표에 엽전이 조금 모자라거나 세금이 걱정될 때, 안 쓰는 물산 2개(전당포 1개) */
function sellAction(state: GameState, target: string | null): Action | null {
  const p = state.players[state.turn];
  if (state.bank[GOLD] <= 0 || goodsCount(p) < 1) return null;
  const need: Five = target ? dhsNeed(state, p, target, null) : [0, 0, 0, 0, 0];
  const short = need.reduce((a, n, c) => a + Math.max(0, n - p.tokens[c]), 0) - p.tokens[GOLD];
  // 풍년 값 폭락에 걸리면 그 물산은 못 판다
  const glut = eventFor(state, p, 'har');
  const spare = ([0, 1, 2, 3, 4] as Color[])
    .filter((c) => c !== glut)
    .flatMap((c) => Array.from({ length: Math.max(0, p.tokens[c] - need[c]) }, () => c))
    .sort((a, b) => p.tokens[b] - p.tokens[a]);
  const one = hasSpecial(p, 'pawn');
  const trade = eventIs(state, 'trade');
  if (trade !== null && spare.includes(trade) && short >= 1) return { type: 'sell', gems: [trade] };
  const crowded = goodsCount(p) >= taxLimit(state, p);
  if ((short >= 1 && short <= 2) || crowded) {
    if (one && spare.length >= 1) return { type: 'sell', gems: [spare[0]] };
    if (spare.length >= 2) return { type: 'sell', gems: [spare[0], spare[1]] };
  }
  return null;
}

function takeTowardDhs(state: GameState, p: Player, target: string | null): Color[] | null {
  const open = openColorsDhs(state);
  if (!open.length) return null;
  const cap = takeCap(p);
  const miss = target ? missing(p, target) : ([0, 0, 0, 0, 0] as Five);
  const cs = courtShort(state, p);
  for (let c = 0; c < 5; c += 1) miss[c] = Math.max(miss[c], cs[c]);
  const ranked = open.slice().sort((a, b) => miss[b] - miss[a] || state.bank[b] - state.bank[a]);
  const double = ranked.find((c) => miss[c] >= 2 && state.bank[c] >= 4);
  if (double !== undefined) {
    const extra = cap === 3 ? ranked.filter((c) => c !== double).slice(0, 1) : [];
    return [double, double, ...extra];
  }
  return ranked.slice(0, Math.min(cap, ranked.length));
}

function merchantAction(state: GameState): Action {
  CUR = state;
  const seat = state.turn;
  const p = state.players[seat];
  const dhs = isDhs(state);
  if (dhs && state.phase === 'play') {
    const ln = lineAction(state, 2);
    if (ln) return ln;
  }
  if (state.phase === 'discard') return { type: 'discard', gems: chooseDiscard(state, p) };
  if (state.phase === 'noble') return { type: 'noble', noble: state.nobleChoices[0] };

  // 1) 살 수 있는 것 중 가장 값진 것
  let buy: string | null = null;
  let buyScore = -Infinity;
  for (const id of candidates(state, p)) {
    if (!payment(p, id, state)) continue;
    const score = value(state, p, id) - card(id).cost.reduce((a, b) => a + b, 0) * 0.05;
    if (score > buyScore) {
      buyScore = score;
      buy = id;
    }
  }
  const target = pickTarget(state, p);
  if (buy && (buy === target || buyScore >= 1)) return { type: 'buy', card: buy };

  if (dhs) {
    const sell = sellAction(state, target);
    if (sell) return sell;
    const ln = lineAction(state, 1);
    if (ln && !buy) return ln;
  }

  // 2) 토큰이 꽉 차 가면 목표 카드를 찜하고 황금을 받는다 (대행수: 계약으로 1개 깎기)
  const full = dhs ? goodsCount(p) >= taxLimit(state, p) - 1 : tokenCount(p) >= TOKEN_LIMIT - 1;
  // 거상 판 마지막 바퀴엔 못 들일 찜(−1점)을 새로 만들지 않는다
  const lateGs = !dhs && !!state.lastRound;
  if (full && !lateGs && p.reserved.length < reserveLimit(state, p) && target && !p.reserved.includes(target) && state.market.flat().includes(target)) {
    return { type: 'reserve', card: target };
  }

  // 3) 목표 쪽으로 토큰 가져오기
  const take = dhs ? takeTowardDhs(state, p, target) : takeToward(state, p, target);
  if (take) return { type: 'take', gems: take };

  if (buy) return { type: 'buy', card: buy };
  if (p.reserved.length < reserveLimit(state, p)) {
    const visible = state.market.flat().find((id): id is string => !!id);
    if (visible) return { type: 'reserve', card: visible };
    const tier = ([1, 2, 3] as const).find((t) => state.decks[t - 1].length > 0);
    if (tier) return { type: 'reserve', tier };
  }
  if (!hasMove(state, seat)) return { type: 'pass' };
  return { type: 'pass' };
}

// ======================= 수준별 =======================

/** 판마다 같은 결과가 나오게 판 씨앗·진행으로 만든 난수 */
function chance(state: GameState, salt: number): number {
  let x = (state.seed ^ (state.log.length * 2654435761) ^ (salt * 40503)) >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return (x >>> 0) / 4294967296;
}

/** 보부상(쉬움): 눈앞의 것만 본다. 살 수 있으면 대개 사고, 아니면 아무 물산이나 집는다 */
function peddlerAction(state: GameState): Action {
  const p = state.players[state.turn];
  const affordable = candidates(state, p).filter((id) => payment(p, id, state));
  if (affordable.length && chance(state, 1) < 0.75) {
    // 점수 있는 걸 조금 더 좋아하지만 고르는 눈은 어둡다
    const pick = affordable.sort((a, b) => card(b).points - card(a).points)[Math.floor(chance(state, 2) * Math.min(3, affordable.length))];
    return { type: 'buy', card: pick };
  }
  const open = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0);
  if (open.length) {
    const shuffled = open.slice().sort((a, b) => chance(state, 10 + a) - chance(state, 10 + b));
    const double = shuffled.find((c) => state.bank[c] >= 4);
    if (double !== undefined && (chance(state, 3) < 0.2 || open.length < 3)) return { type: 'take', gems: [double, double] };
    return { type: 'take', gems: shuffled.slice(0, Math.min(3, shuffled.length)) };
  }
  if (affordable.length) return { type: 'buy', card: affordable[0] };
  if (p.reserved.length < reserveLimit(state, p)) {
    const visible = state.market.flat().find((id): id is string => !!id);
    if (visible) return { type: 'reserve', card: visible };
  }
  return { type: 'pass' };
}

/** 이 사람이 다음 차례에 바로 살 수 있나 */
function canBuyNext(p: Player, cardId: string): boolean {
  return !!payment(p, cardId, CUR ?? undefined);
}

/** 이 카드를 사면 찾아올 귀인 점수 */
function nobleGain(state: GameState, p: Player, cardId: string): number {
  const have = bonuses(p);
  have[card(cardId).color] += 1;
  return state.nobles.some((id) => noble(id).need.every((n, c) => have[c] >= n)) ? 3 : 0;
}


/** 거상 판단 무게(시험으로 맞춘 값) */
export const TYCOON = { rollouts: 4, rounds: 5, bonusW: 0.45 };



/** 가져오기 후보 전부 (서로 다른 3개, 같은 색 2개, 남은 색이 적을 때 1~2개) */
function takeOptions(state: GameState): Color[][] {
  if (isDhs(state)) return takeOptionsDhs(state);
  const open = ([0, 1, 2, 3, 4] as Color[]).filter((c) => state.bank[c] > 0);
  const out: Color[][] = [];
  if (open.length >= 3) {
    for (let a = 0; a < open.length; a += 1)
      for (let b = a + 1; b < open.length; b += 1) for (let c = b + 1; c < open.length; c += 1) out.push([open[a], open[b], open[c]]);
  } else if (open.length) out.push(open.slice());
  for (const c of open) if (state.bank[c] >= 4) out.push([c, c]);
  // 봇짐이 거의 찼으면 서로 다른 것 1·2개만 가져오는 수도 따져 본다
  const room = TOKEN_LIMIT - tokenCount(state.players[state.turn]);
  if (room < 3) {
    for (let a = 0; a < open.length; a += 1) {
      out.push([open[a]]);
      for (let b = a + 1; b < open.length; b += 1) out.push([open[a], open[b]]);
    }
  }
  return out;
}


/** 거상(어려움): 이기는 수를 먼저 찾고, 남이 가져갈 큰 카드는 찜으로 막고, 두 목표를 함께 노려 물산을 모은다 */
function tycoonAction(state: GameState): Action {
  CUR = state;
  const seat = state.turn;
  const p = state.players[seat];
  const mine = points(p);
  const affordable = candidates(state, p).filter((id) => payment(p, id, state));

  // 1) 이번에 사면 목표 점수에 닿는 카드
  const winning = affordable
    .map((id) => ({ id, pts: mine + card(id).points + nobleGain(state, p, id) }))
    .filter((x) => x.pts >= goalTarget(state))
    // 찜한 카드로 닿으면 그게 먼저: 들고 있는 찜이 줄어야 판이 빨리 끝난다
    .sort((a, b) => Number(p.reserved.includes(b.id)) - Number(p.reserved.includes(a.id)) || b.pts - a.pts || card(a.id).cost.reduce((s, v) => s + v, 0) - card(b.id).cost.reduce((s, v) => s + v, 0));
  if (winning.length) return { type: 'buy', card: winning[0].id };

  // 2) 남이 다음 차례에 사서 크게 앞서거나 이길 카드 막기
  if (p.reserved.length < reserveLimit(state, p)) {
    for (let k = 1; k < state.players.length; k += 1) {
      const other = state.players[(seat + k) % state.players.length];
      const op = points(other);
      const danger = state.market
        .flat()
        .filter((id): id is string => !!id)
        .filter((id) => canBuyNext(other, id))
        .map((id) => ({ id, gain: card(id).points + nobleGain(state, other, id) }))
        .filter((x) => op + x.gain >= goalTarget(state) || (x.gain >= 4 && op >= goalTarget(state) - 6))
        .sort((a, b) => b.gain - a.gain)[0];
      if (danger) {
        if (payment(p, danger.id, state)) return { type: 'buy', card: danger.id };
        // 나도 목표가 코앞이면 막으려고 찜하지 않는다 (먼저 닿으면 찜을 처리해야 끝나니까)
        const wins = points(other) + danger.gain >= goalTarget(state);
        if (wins || mine < goalTarget(state) - 5) return { type: 'reserve', card: danger.id };
      }
    }
  }

  // 3) 나머지는 수읽기: 후보 수마다 몇 바퀴 앞을 굴려 보고 가장 앞서는 수
  return searchAction(state);
}

// ---------- 거상의 수읽기: 후보 수마다 몇 판을 앞으로 굴려 본다 ----------
function shuffleUnknown(state: GameState, rand: () => number): GameState {
  const g = structuredClone(state);
  // 더미 순서는 모르는 정보: 섞어서 가정한다
  g.decks = g.decks.map((d) => {
    const a = d.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }) as GameState['decks'];
  return g;
}

function evalFor(state: GameState, seat: number): number {
  const me = state.players[seat];
  if (state.phase === 'over') return state.winners.includes(seat) ? 100 : -100;
  const form = (p: Player) =>
    points(p) + bonuses(p).reduce((a, b) => a + b, 0) * TYCOON.bonusW + tokenCount(p) * 0.05 + nobleProgress(state, p) - reservePenalty(state, p) + dhsReady(state, p);
  const mine = form(me);
  let best = -Infinity;
  state.players.forEach((p, i) => {
    if (i === seat) return;
    best = Math.max(best, form(p));
  });
  return mine - best;
}

function candidateActions(state: GameState): Action[] {
  const p = state.players[state.turn];
  const out: Action[] = [];
  for (const id of candidates(state, p)) if (payment(p, id, state)) out.push({ type: 'buy', card: id });
  for (const gems of takeOptions(state)) out.push({ type: 'take', gems });
  if (p.reserved.length < reserveLimit(state, p)) {
    const tgt = pickTarget(state, p);
    if (tgt && !p.reserved.includes(tgt)) out.push({ type: 'reserve', card: tgt });
  }
  if (isDhs(state)) {
    for (const row of state.courts ?? []) if (!canLine(state, state.turn, row.id)) out.push({ type: 'line', court: row.id });
    const sell = sellAction(state, pickTarget(state, p));
    if (sell) out.push(sell);
  }
  out.push(merchantAction(state));
  return out;
}

function searchAction(state: GameState): Action {
  const seat = state.turn;
  const rand = rng((state.seed ^ (state.log.length * 7919)) >>> 0);
  const cands = candidateActions(state).filter((a) => act(state, seat, a).ok);
  let best: Action = cands[0] ?? merchantAction(state);
  let bestScore = -Infinity;
  const horizon = state.players.length * TYCOON.rounds;
  for (const a of cands) {
    let total = 0;
    for (let r = 0; r < TYCOON.rollouts; r += 1) {
      let g = act(shuffleUnknown(state, rand), seat, a).state;
      let k = 0;
      while (g.phase !== 'over' && k < horizon) {
        const res = act(g, g.turn, g.phase === 'play' ? merchantAction(g) : botAction(g, 2));
        if (!res.ok) break;
        g = res.state;
        k += 1;
      }
      total += evalFor(g, seat);
    }
    const score = total / TYCOON.rollouts + nobleBias(state, a);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

// ======================= 대행수(가장 어려움) =======================
/** 대행수 판단 무게 */
export const CHIEF = {
  rollouts: 24,
  rounds: 8,
  budgetMs: 1400,
  blockW: 0.35,
  /** AI가 여럿일 때: 사람 노림수 위험을 몇 배로 볼지 */
  humanThreat: 1.8,
  /** AI가 여럿일 때: 사람 쪽 형세에 더하는 몫(점) */
  humanEdge: 1.5,
  /** AI가 여럿일 때: 다른 AI가 이긴 판의 값(사람이 이긴 판은 -100) */
  allyWin: -30,
};

/** 사람 한 명 이상 + AI 둘 이상이면 AI들은 사람을 먼저 견제한다 */
function teamUp(state: GameState): boolean {
  const bots = state.players.filter((p) => p.bot).length;
  return bots >= 2 && bots < state.players.length;
}

/** 상대가 노리는 것(테크): 찜한 카드, 곧 살 수 있는 값진 카드, 가까운 귀인 */
export interface Plan {
  seat: number;
  card: string;
  /** 사면 얻는 명성(카드 + 따라오는 귀인) */
  gain: number;
  /** 아직 모자란 물산 수 */
  short: number;
  /** 모자란 색 */
  need: Five;
  /** 얼마나 위험한가 */
  threat: number;
}

export function readPlans(state: GameState, seat: number): Plan[] {
  CUR = state;
  const out: Plan[] = [];
  const n = state.players.length;
  for (let k = 1; k < n; k += 1) {
    const s = (seat + k) % n;
    const p = state.players[s];
    const pts = points(p);
    const ids = [...state.market.flat().filter((id): id is string => !!id), ...p.reserved];
    for (const id of ids) {
      const short = shortBy(p, id);
      const reserved = p.reserved.includes(id);
      // 찜한 카드는 멀어도 확실한 노림수다
      if (short > 4 && !reserved) continue;
      const gain = card(id).points + nobleGain(state, p, id);
      if (gain <= 0 && !reserved) continue;
      // 목표 점수에 가까울수록, 곧 살수록, 순서가 빨리 올수록 위험하다
      const closing = pts + gain >= goalTarget(state) ? 6 : 0;
      const soon = 1 / (short + 1);
      const order = 1 - (k - 1) * 0.15;
      const human = !p.bot && teamUp(state) ? CHIEF.humanThreat : 1;
      const threat = (gain * 1.4 + closing + (reserved ? 1 : 0) + pts * 0.15) * soon * order * human;
      out.push({ seat: s, card: id, gain, short, need: missing(p, id), threat });
    }
  }
  return out.sort((a, b) => b.threat - a.threat);
}

/** 막는 수: 상대의 큰 카드를 먼저 사거나 찜하고, 모자란 물산을 마르게 한다 */
function blockActions(state: GameState, plans: Plan[]): Action[] {
  const p = state.players[state.turn];
  const out: Action[] = [];
  const market = new Set(state.market.flat().filter((id): id is string => !!id));
  for (const plan of plans.slice(0, 3)) {
    if (market.has(plan.card)) {
      if (payment(p, plan.card, state)) out.push({ type: 'buy', card: plan.card });
      else if (p.reserved.length < reserveLimit(state, p)) out.push({ type: 'reserve', card: plan.card });
    }
    // 찜한 카드는 못 뺏으니 그 색을 마르게 한다 (은행에 조금 남은 색)
    const dry = ([0, 1, 2, 3, 4] as Color[]).filter((c) => plan.need[c] > 0 && state.bank[c] > 0 && state.bank[c] <= 3);
    if (dry.length) {
      const extra = ([0, 1, 2, 3, 4] as Color[]).filter((c) => !dry.includes(c) && state.bank[c] > 0);
      const gems = [...dry, ...extra].slice(0, 3);
      if (gems.length === 3 || gems.length === extra.length + dry.length) out.push({ type: 'take', gems });
    }
  }
  return out;
}

/** 줄여 준 위험: 이 수를 둔 뒤 상대 계획의 위험이 얼마나 줄었나 */
function threatLeft(state: GameState, seat: number): number {
  return readPlans(state, seat)
    .slice(0, 4)
    .reduce((a, b) => a + b.threat, 0);
}

/** 굴려 볼 때 쓰는 손: 이길 수가 있으면 반드시 두고, 아니면 객주 방식 */
function finisherAction(state: GameState): Action {
  const p = state.players[state.turn];
  if (state.phase === 'play') {
    const mine = points(p);
    let best: string | null = null;
    let bestPts = -1;
    for (const id of candidates(state, p)) {
      if (!payment(p, id, state)) continue;
      const pts = mine + card(id).points + nobleGain(state, p, id);
      if (pts >= goalTarget(state) && pts > bestPts) {
        bestPts = pts;
        best = id;
      }
    }
    if (best) return { type: 'buy', card: best };
    return merchantAction(state);
  }
  return botAction(state, 2);
}

function chiefEval(state: GameState, seat: number): number {
  const team = teamUp(state);
  if (state.phase === 'over') {
    if (!state.winners.includes(seat)) {
      // 다른 AI가 이긴 판은 사람이 이긴 판보다 덜 나쁘다
      return team && state.winners.every((w) => state.players[w].bot) ? CHIEF.allyWin : -100;
    }
    return state.winners.length > 1 ? 40 : 100;
  }
  const score = (p: Player) => {
    const b = bonuses(p);
    // 귀인에 다가간 정도
    const near = nobleProgress(state, p);
    return points(p) + b.reduce((a, v) => a + v, 0) * 0.42 + tokenCount(p) * 0.06 + p.tokens[GOLD] * 0.06 + near - reservePenalty(state, p);
  };
  const mine = score(state.players[seat]);
  let best = -Infinity;
  state.players.forEach((p, i) => {
    if (i !== seat) best = Math.max(best, score(p) + (team ? (p.bot ? -CHIEF.humanEdge : CHIEF.humanEdge) : 0));
  });
  return mine - best;
}

function chiefAction(state: GameState): Action {
  CUR = state;
  const seat = state.turn;
  const p = state.players[seat];
  const mine = points(p);
  const start = Date.now();

  // 1) 이번에 이기는 수가 있으면 무조건 (가장 크게 이기는 쪽)
  const winning = candidates(state, p)
    .filter((id) => payment(p, id, state))
    .map((id) => ({ id, pts: mine + card(id).points + nobleGain(state, p, id) }))
    .filter((x) => x.pts >= goalTarget(state))
    .sort((a, b) => b.pts - a.pts);
  if (winning.length) return { type: 'buy', card: winning[0].id };

  // 2) 후보: 일반 수 + 상대 테크를 막는 수
  const plans = readPlans(state, seat);
  const seen = new Set<string>();
  const cands: Action[] = [];
  for (const a of [...blockActions(state, plans), ...candidateActions(state)]) {
    const key = JSON.stringify(a);
    if (seen.has(key) || !act(state, seat, a).ok) continue;
    seen.add(key);
    cands.push(a);
  }
  if (cands.length <= 1) return cands[0] ?? merchantAction(state);

  // 3) 경우의 수: 같은 가정(섞인 더미)으로 모든 후보를 굴려 공정하게 비교한다
  const rand = rng((state.seed ^ (state.log.length * 104729) ^ 0x5bd1e995) >>> 0);
  const worlds = Array.from({ length: CHIEF.rollouts }, () => shuffleUnknown(state, rand));
  const horizon = state.players.length * CHIEF.rounds;
  const before = threatLeft(state, seat);
  const totals = cands.map(() => 0);
  const counts = cands.map(() => 0);
  for (let r = 0; r < worlds.length; r += 1) {
    if (r > 1 && Date.now() - start > CHIEF.budgetMs) break;
    cands.forEach((a, i) => {
      let g = act(worlds[r], seat, a).state;
      let k = 0;
      while (g.phase !== 'over' && k < horizon) {
        const res = act(g, g.turn, finisherAction(g));
        if (!res.ok) break;
        g = res.state;
        k += 1;
      }
      totals[i] += chiefEval(g, seat);
      counts[i] += 1;
    });
  }
  let best = cands[0];
  let bestScore = -Infinity;
  cands.forEach((a, i) => {
    const after = act(state, seat, a).state;
    const blocked = Math.max(0, before - threatLeft(after, seat));
    const score = totals[i] / Math.max(1, counts[i]) + blocked * CHIEF.blockW + nobleBias(state, a);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  });
  return best;
}

/**
 * 대행수(4단계) 소문 대비: 다음 바퀴 장날 소문을 보고 이번 차례에 미리 손을 쓴다. 대비할 일이 없으면 null.
 * - 풍년 값 폭락(그 물산 못 팖): 남는 그 물산을 지금 판다
 * - 암행어사(세금 기준 6): 물산을 6개 아래로 — 살 수 있는 가게를 들이거나 남는 물산을 판다
 * - 조운선 침몰(그 물산 못 받음): 목표에 모자란 그 물산을 지금 받아 둔다
 * - 가뭄(그 물산 드는 가게 1개씩 비쌈): 그 물산이 드는 가게를 살 수 있으면 지금 산다
 * - 청나라 사신(엽전을 물산 대신 못 씀): 엽전을 써서 살 수 있는 가게를 지금 산다
 */
export const BRACE = { on: true };
export function braceAction(state: GameState): Action | null {
  const rm = state.rumor;
  if (!BRACE.on || !rm || !isDhs(state) || state.phase !== 'play') return null;
  const p = state.players[state.turn];
  if (!cardHits(state, p, rm)) return null;
  const { kind, color } = rumor(rm);
  const target = pickTarget(state, p);
  const need: Five = target ? dhsNeed(state, p, target, null) : [0, 0, 0, 0, 0];
  const spareOf = (c: Color) => Math.max(0, p.tokens[c] - need[c]);
  const ok = (a: Action | null): Action | null => (a && act(state, state.turn, a).ok ? a : null);
  const one = hasSpecial(p, 'pawn');
  /** 살 수 있는 가게 중 가장 값진 것 (조건을 만족하는 것만) */
  const bestBuy = (pick: (id: string, pay: number[]) => boolean): Action | null => {
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const id of candidates(state, p)) {
      const pay = payment(p, id, state);
      if (!pay || !pick(id, pay)) continue;
      const score = value(state, p, id);
      if (score > bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best ? { type: 'buy', card: best } : null;
  };
  const sellSpare = (only?: Color): Action | null => {
    if (state.bank[GOLD] <= 0) return null;
    const spare = ([0, 1, 2, 3, 4] as Color[])
      .filter((c) => only === undefined || c === only)
      .filter((c) => c !== eventFor(state, p, 'har'))
      .flatMap((c) => Array.from({ length: spareOf(c) }, () => c))
      .sort((a, b) => p.tokens[b] - p.tokens[a]);
    if (one && spare.length >= 1) return { type: 'sell', gems: [spare[0]] };
    if (spare.length >= 2) return { type: 'sell', gems: [spare[0], spare[1]] };
    return null;
  };
  switch (kind) {
    case 'har':
      return spareOf(color) >= (one ? 1 : 2) ? ok(sellSpare(color)) : null;
    case 'insp': {
      if (goodsCount(p) <= 6) return null;
      return ok(bestBuy(() => true)) ?? ok(sellSpare());
    }
    case 'sink': {
      const miss = target ? missing(p, target)[color] : 0;
      if (miss <= 0 || !openColorsDhs(state).includes(color)) return null;
      if (goodsCount(p) + 2 > taxLimit(state, p)) return null;
      const gems: Color[] = miss >= 2 && state.bank[color] >= 4 ? [color, color] : [color, ...openColorsDhs(state).filter((c) => c !== color).sort((a, b) => (target ? missing(p, target)[b] - missing(p, target)[a] : 0)).slice(0, takeCap(p) - 1)];
      return ok({ type: 'take', gems });
    }
    case 'dro':
      return ok(bestBuy((id) => card(id).cost[color] > 0 && value(state, p, id) >= 1));
    case 'qing':
      return ok(bestBuy((id, pay) => pay[GOLD] > 0 && value(state, p, id) >= 1));
    default:
      return null;
  }
}

export const BOT_LEVEL_NAMES: Record<BotLevel, string> = { 1: '보부상', 2: '객주', 3: '거상', 4: '대행수' };

export function botAction(state: GameState, level?: BotLevel): Action {
  CUR = state;
  const p = state.players[state.turn];
  const lv = level ?? p.level ?? 2;
  if (state.phase === 'prov') {
    // 출신 도: 남은 도 중 판마다·자리마다 다르게
    const free = freeProvs(state);
    return { type: 'prov', color: free[(state.seed + state.turn * 7) % free.length] };
  }
  if (state.phase === 'discard') return { type: 'discard', gems: chooseDiscard(state, p) };
  if (state.phase === 'noble') {
    if (lv >= 3) {
      // 거상은 점수가 같으면 아무나, 다르면 큰 쪽
      const best = state.nobleChoices.slice().sort((a, b) => noble(b).points - noble(a).points)[0];
      return { type: 'noble', noble: best };
    }
    return { type: 'noble', noble: state.nobleChoices[0] };
  }
  // 목표에 먼저 닿았는데 찜이 남았으면: 들일 수 있는 건 들이고, 못 들이면 내려놓아 판을 끝낸다
  // (마지막 바퀴 안에서는 평소처럼 점수를 내고, 한 바퀴 더 붙은 뒤에만 찜부터 처리)
  if (state.phase === 'play' && canDrop(state, state.turn)) {
    const buyable = p.reserved.filter((id) => payment(p, id, state)).sort((a, b) => card(b).points - card(a).points);
    if (buyable.length) return { type: 'buy', card: buyable[0] };
    if (state.log.some((e) => e.kind === 'hold')) return { type: 'drop', card: p.reserved[0] };
  }
  // 대행수: 육의전 가게가 없으면, 살 수 있는 육의전 가게부터 들인다
  if (isDhs(state) && state.phase === 'play' && topShops(p) === 0) {
    const top = [...state.market[2], ...p.reserved].filter((id): id is string => !!id && card(id).tier === 3 && !!payment(p, id, state));
    if (top.length && (lv >= 2 || chance(state, 5) < 0.6)) return { type: 'buy', card: top.sort((a, b) => card(b).points - card(a).points)[0] };
  }
  // 대행수: 측근 2명을 아직 못 갖췄으면, 줄을 댈 수 있을 때 바로 댄다
  if (isDhs(state) && state.phase === 'play' && (p.lines?.length ?? 0) < BALANCE_LINES) {
    const ln = lineAction(state, 1);
    if (ln && (lv >= 2 || chance(state, 4) < 0.6)) return ln;
  }
  // 대행수(4단계): 다음 바퀴 장날 소문에 미리 대비한다
  if (lv === 4) {
    const brace = braceAction(state);
    if (brace) return brace;
  }
  const tries =
    lv === 1 ? [peddlerAction, merchantAction] : lv === 3 ? [tycoonAction, merchantAction] : lv === 4 ? [chiefAction, tycoonAction, merchantAction] : [merchantAction];
  // 혹시 규칙에 안 맞는 수가 나오면 다음 방식으로(판이 멈추지 않게)
  for (const fn of tries) {
    const action = fn(state);
    if (act(state, state.turn, action).ok) return action;
  }
  return merchantAction(state);
}
