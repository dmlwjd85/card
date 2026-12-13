import { card, noble } from '../game/cards';
import { act, bonuses, canDrop, finalPoints, holding, isDhs, isEndless, overflow, payment, roundCap, points, RESERVE_PENALTY, reserveLimit, tokenCount } from '../game/engine';
import { court, courtSeatsLeft, rankOf, RANK_NAMES, dhsNeed, ENDLESS_CAP, goodsCount, SPECIAL_INFO, specialOf, taxLimit } from '../game/daehaengsu';
import { tip } from './tips';
import { chronicle, goalSheet, rankBadge, rankPanel, recordsHtml, provPickHtml, chipMeta, courtSheet, courtsHtml, dhsHelp, fairHtml, mySpecials, partnerBtn, priced, provBadge, sellSheet, specialTag, taxHead } from './dhsView';
import { GOLD, type Color, type GameState, type Move, type Gem, type Player, type Tier } from '../game/types';
import { THEME, gemName } from '../theme';
import { cardArt, cardItemName, coinArt, nobleArt, nobleName } from '../art';
import { BOT_LEVEL_NAMES } from '../game/bots';
import { cardLabel, logText } from './text';
import { TURN_LIMIT_MS } from '../sync/table';
const courtTitle = (id: string) => court(id).title;
import type { Why } from './why';
import type { CoachFocus, CoachView } from './tutorial';

/** 화면에서만 쓰는 고르는 중 상태 */
export interface Ui {
  picks: Color[];
  sheet:
    | { kind: 'card'; id: string }
    | { kind: 'deck'; tier: Tier }
    | { kind: 'player'; seat: number }
    | { kind: 'help' }
    | { kind: 'goal' }
    | { kind: 'court'; id: string }
    | { kind: 'sell' }
    | null;
  /** 팔려고 고른 물산 (대행수) */
  sell: Color[];
  discard: Gem[];
  draft?: { move: Move; preview: GameState };
  error: string;
  /** 방금 바뀐 카드(새로 깔린 자리) 반짝임 */
  flash: string[];
  /** 막힌 까닭 팝업 */
  why: Why | null;
  /** 버리기 창을 잠깐 내려 시장을 보는 중 (버리기는 그대로 해야 한다) */
  discardAway: boolean;
}

export function emptyUi(): Ui {
  return { picks: [], sheet: null, discard: [], error: '', flash: [], why: null, discardAway: false, sell: [] };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);

/** 못 하는 버튼도 눌리게 둔다: 누르면 왜 안 되는지 알려 준다 */
const off = (blocked: boolean) => (blocked ? ' aria-disabled="true"' : '');

/** 튜토리얼이 가리키는 곳 */
let focus: CoachFocus = {};
const lit = (on: boolean | undefined) => (on ? ' coach-lit' : '');

/** 지금 그리는 판 (대행수: 시세·특수 가게를 카드에 붙이려고) */
let CUR: GameState | null = null;
const dhs = () => !!CUR && isDhs(CUR);

function gemDot(g: Gem, n?: number, extra = ''): string {
  const label = n === undefined ? '' : String(n);
  const coin = g === GOLD && n !== undefined ? ` data-n="${n}"` : '';
  return `<i class="gem g${g} ${extra}"${coin} aria-label="${esc(gemName(g))}${label ? ` ${label}` : ''}">${label}</i>`;
}

/** 쌓인 동전: 몇 개 남았는지 높이로 보인다 (8개부터는 높이 그대로, 숫자로) */
export const STACK_MAX = 7;
function coinStack(g: number, n: number, extra = ''): string {
  const shown = Math.min(Math.max(n, 0), STACK_MAX);
  const coins = shown
    ? Array.from({ length: shown }, (_, i) => `<i style="--i:${i}"></i>`).join('')
    : '<i class="ghost" style="--i:0"></i>';
  const tall = shown >= 6 ? ` h${shown}` : '';
  return `<span class="stack g${g}${n <= 0 ? ' empty' : ''}${tall}${extra ? ` ${extra}` : ''}" style="--coin:url('${coinArt(g)}');--n:${shown}" aria-label="${esc(gemName(g as Gem))} ${n}개">${coins}<b class="stack-n">${n}</b></span>`;
}

function costHtml(cost: number[], afford?: number[]): string {
  return cost
    .map((n, c) => {
      if (!n) return '';
      // 내가 실제로 가진 것(물산+점포)으로 채워지는 색만 켜고, 나머지는 꺼 둔다
      const lit = afford ? (afford[c] >= n ? ' on' : ' off') : '';
      return `<span class="cost g${c}${lit}">${n}</span>`;
    })
    .join('');
}

/** 이름이 카드 폭에 들어가는지 가늠하는 글자 수 (띄어쓰기·가운뎃점은 좁게 센다) */
export function nameLen(name: string): number {
  return Array.from(name).reduce((n, ch) => n + (ch === ' ' ? 0.4 : ch === '·' ? 0.5 : 1), 0);
}

/**
 * 이 가게를 들이려면: 색마다 모자란 물산(점포·지방 할인 뒤, 엽전 빼고), 엽전으로 메울 수 있는 만큼, 그래도 모자란 개수.
 * 엽전은 아무 색이나 대신하지만 한 개는 한 번만 쓰이므로 '색마다 엽전을 더해' 보면 착각하기 쉽다.
 */
export function lackOf(p: Player, id: string): { short: number[]; gold: number; missing: number } {
  const need = dhs() && CUR ? dhsNeed(CUR, p, id, null) : card(id).cost.map((n, c) => Math.max(0, n - bonuses(p)[c]));
  const short = need.map((n, c) => Math.max(0, n - p.tokens[c]));
  const total = short.reduce((a, b) => a + b, 0);
  const gold = Math.min(total, p.tokens[GOLD]);
  return { short, gold, missing: total - gold };
}

/** 카드 위 꼬리표: 엽전을 써야만 들일 수 있을 때, 엽전 몇 개면 되는지(금색). 모자란 개수는 보이지 않는다. */
function lackTag(p: Player, id: string): string {
  if (!payment(p, id, CUR ?? undefined)) return '';
  const { gold } = lackOf(p, id);
  return gold ? `<span class="cd-lack gold" title="${THEME.gold} ${gold}개를 쓰면 들일 수 있어요">${THEME.gold} ${gold}개로 구매</span>` : '';
}

function cardHtml(id: string, opts: { mine?: Player; flash?: boolean; small?: boolean; lit?: boolean } = {}): string {
  const c = card(id);
  const p = opts.mine;
  let can = '';
  let have: number[] | undefined;
  let tag = '';
  if (p) {
    // 값 동그라미는 엽전을 빼고 본다: 그 색 물산·점포로 채워지는 색만 켜진다 (엽전으로 들일 수 있으면 꼬리표가 알려 준다)
    const b = bonuses(p);
    have = b.map((n, i) => n + p.tokens[i]);
    can = payment(p, id, CUR ?? undefined) ? ' can' : '';
    if (dhs() && p.prov !== undefined) have[p.prov] += 1;
    tag = lackTag(p, id);
  }
  const cost = dhs() && CUR ? priced(CUR, id) : c.cost;
  return `<button class="card t${c.tier} c${c.color}${can}${opts.flash ? ' flash' : ''}${opts.small ? ' small' : ''}${lit(opts.lit)}" data-card="${id}" aria-label="${esc(cardLabel(id))}${cardItemName(id) ? ` · ${esc(cardItemName(id))}` : ''}">
    <span class="cd-head"><b class="pts">${c.points || ''}</b>${gemDot(c.color, undefined, 'bonus')}</span>
    <span class="cd-art" aria-hidden="true"${cardArt(id) ? ` style="--art:url('${cardArt(id)}')"` : ''}></span>
    <span class="cd-cost">${costHtml(cost, have)}</span>
    ${dhs() ? specialTag(id) : ''}
    ${tag}
    ${cardItemName(id) ? `<span class="cd-name" style="--len:${nameLen(cardItemName(id))}">${cardItemName(id)}</span>` : ''}
  </button>`;
}

function nobleHtml(id: string, state: GameState, me: number | null): string {
  const n = noble(id);
  const fit = me !== null ? bonuses(state.players[me]) : null;
  const reqs = n.need
    .map((v, c) => (v ? `<span class="need g${c}${fit && fit[c] >= v ? ' met' : ''}">${v}</span>` : ''))
    .join('');
  const art = nobleArt(id);
  return `<div class="noble" aria-label="${nobleName(id)} ${n.points}점"><span class="medal"${art ? ` style="--art:url('${art}')"` : ''}></span><b class="pts">${n.points}</b><span class="needs">${reqs}</span></div>`;
}

/** 이미 누군가를 찾아간 귀인: 판 위에 그 자리를 남기고 누구에게 갔는지 이름표를 단다 */
function visitedNobleHtml(id: string, seat: number, state: GameState, me: number | null): string {
  const n = noble(id);
  const mine = seat === me;
  const owner = esc(state.players[seat]?.name ?? '?');
  const art = nobleArt(id);
  return `<div class="noble visited${mine ? ' mine' : ''}" aria-label="${nobleName(id)} ${mine ? '내 상단에 방문함' : `${owner}의 상단에 방문함`}"><span class="medal"${art ? ` style="--art:url('${art}')"` : ''}></span><b class="pts">${n.points}</b><span class="owner-tag">${mine ? '내 귀인' : `→ ${owner}`}</span></div>`;
}

/** 판 위 귀인 줄: 기다리는 귀인 먼저, 이미 방문한 귀인은 주인 이름표와 함께 */
function boardNobles(state: GameState, me: number | null): string {
  const waiting = state.nobles.map((id) => nobleHtml(id, state, me));
  const visited = state.players.flatMap((p, seat) => p.nobles.map((id) => visitedNobleHtml(id, seat, state, me)));
  return [...waiting, ...visited].join('');
}

/** 내 귀인 줄: 내가 영입한 귀인을 이름과 함께 금빛으로 */
function myNobles(state: GameState, me: number): string {
  const p = state.players[me];
  const list = p.nobles.length
    ? p.nobles
        .map((id) => {
          const art = nobleArt(id);
          return `<span class="mn"><span class="medal"${art ? ` style="--art:url('${art}')"` : ''}></span><b>${nobleName(id)}</b><small>+${noble(id).points}</small></span>`;
        })
        .join('')
    : `<span class="empty">아직 없어요 · 할인이 조건에 닿으면 찾아와요</span>`;
  return `<div class="me-nobles${p.nobles.length ? ' has' : ''}"><span class="mn-label">내 귀인</span>${list}</div>`;
}

function playerChip(state: GameState, seat: number, me: number | null): string {
  const p = state.players[seat];
  const b = bonuses(p);
  const turn = state.turn === seat && state.phase !== 'over';
  const gems = [0, 1, 2, 3, 4]
    .map((c) => `<span class="pc g${c}" aria-label="${esc(gemName(c))} 점포 ${b[c]}, ${THEME.token} ${p.tokens[c]}"><b>${b[c]}</b><i>${p.tokens[c]}</i></span>`)
    .join('');
  return `<button class="pchip${turn ? ' turn' : ''}${seat === me ? ' me' : ''}${turn && state.deadline ? ' timed' : ''}" data-player="${seat}">
    ${turn && state.deadline ? turnRing(state.deadline, seat === me) : ''}
    <span class="pc-name">${dhs() ? provBadge(p) : ''}${esc(p.name)}${dhs() && CUR ? rankBadge(CUR, p) : ''}${p.bot ? `<small>${dhs() ? `AI ${'★'.repeat(p.level ?? 2)}` : BOT_LEVEL_NAMES[p.level ?? 2]}</small>` : ''}</span>
    <span class="pc-line"><span class="pc-pts"${dhs() ? tip(`명성 ${points(p)}점\n가게 왼쪽 위 숫자와 측근 줄대기로 얻어요. ${state.goal ? `목표 ${state.goal}점.` : '끝까지 가기 판: 장이 파할 때 가장 높은 사람이 이겨요.'}`) : ''}>${points(p)}<small>점</small></span><span class="pc-legend"${dhs() ? tip(`네모 숫자 = 그 색 점포 수 (가게 값이 늘 깎여요)\n동그라미 숫자 = 가진 물산 수\n맨 끝 동그라미 = 엽전 (아무 물산 대신)`) : ' aria-hidden="true"'}><s class="lg-shop"></s>점포 <s class="lg-coin"></s>${THEME.token}</span></span>
    <span class="pc-gems">${gems}<span class="pc g5"><i>${p.tokens[GOLD]}</i></span></span>
    <span class="pc-meta">${dhs() && CUR ? chipMeta(CUR, p) : `${THEME.reserveWord.replace('하기', '')} ${p.reserved.length} · ${THEME.nobleWord} ${p.nobles.length}`}</span>
    ${p.nobles.length ? `<span class="pc-nobles" aria-label="${p.nobles.map(nobleName).join(', ')}">${p.nobles.map((id) => `<i style="--art:url('${nobleArt(id)}')" title="${nobleName(id)}"></i>`).join('')}</span>` : ''}
  </button>`;
}

function bankHtml(state: GameState, ui: Ui, myTurn: boolean): string {
  const picked = (g: number) => ui.picks.filter((x) => x === g).length;
  const piles = [0, 1, 2, 3, 4, GOLD]
    .map((g) => {
      const left = state.bank[g] - (g < 5 ? picked(g) : 0);
      const sel = g < 5 && picked(g) ? ` sel${picked(g)}` : '';
      const blocked = g === GOLD || !myTurn || left <= 0;
      return `<button class="pile g${g}${sel}${lit(focus.piles?.includes(g))}" data-gem="${g}"${off(blocked)}>${coinStack(g, left)}${picked(g) ? `<em>+${picked(g)}</em>` : ''}</button>`;
    })
    .join('');
  return `<div class="bank-wrap"><p class="bank-tag"${dhs() ? tip('공용 물산 창고\n내 차례에 서로 다른 물산 1~2개, 또는 같은 물산 2개(그 더미가 4개 이상 남았을 때)를 가져와요.\n엽전은 여기서 못 가져와요. 물산을 팔아서 얻어요.') : ''}><i class="ico-coin" aria-hidden="true"></i><b>공용 물산 창고</b><small>${myTurn ? '눌러서 가져오기' : '모두가 같이 써요'}</small></p><div class="bank">${piles}</div></div>`;
}

function takeBar(state: GameState, me: number, ui: Ui): string {
  if (!ui.picks.length) {
    if (dhs()) {
      return `<div class="takebar dhs"><span class="hint"${tip('내 차례엔 하나만 해요.\n· 물산 받기: 창고 동전을 눌러 고르기\n· 가게 들이기 · 계약: 가게 카드를 눌러서\n· 줄대기: 측근을 눌러서\n· 팔기: 물산 2개 → 엽전 1개')}>물산을 고르거나, 가게·측근을 눌러 보세요</span><button class="btn${lit(focus.sell)}" data-act="sell-open"${off(!state.players[me].tokens.slice(0, 5).some((n) => n > 0))}>팔기</button></div>`;
    }
    return `<p class="hint">물산을 눌러 고르거나, 가게를 눌러 들이거나 찜하기</p>`;
  }
  const ok = act(state, me, { type: 'take', gems: ui.picks }).ok;
  const names = ui.picks.map(gemName).join('·');
  return `<div class="takebar"><span>${names}</span>
    <button class="btn ghost" data-act="clear-picks">취소</button>
    <button class="btn go" data-act="take"${off(!ok)}>가져오기</button></div>`;
}

function myPanel(state: GameState, me: number, ui: Ui): string {
  const p = state.players[me];
  const b = bonuses(p);
  const myTurn = state.turn === me && state.phase === 'play';
  const coins = [0, 1, 2, 3, 4]
    .map((c) => `<span class="mine g${c}">${coinStack(c, p.tokens[c])}</span>`)
    .join('');
  // 점포: 산 가게가 주는 영구 할인. 동전(둥근 것)과 달리 지붕 달린 가게 카드 모양
  const shops = [0, 1, 2, 3, 4]
    .map(
      (c) =>
        `<span class="shop g${c}${b[c] ? '' : ' none'}" aria-label="${esc(gemName(c))} 점포 ${b[c]}곳, ${gemName(c)} 값 ${b[c]} 할인"><i class="roof"></i><b>${b[c] ? `−${b[c]}` : '0'}</b></span>`,
    )
    .join('');
  // 쓸 수 있는 힘 = 내 물산 + 점포 (+ 대행수: 지방 특산 할인) (황금은 아무 색 대신)
  const pb = b.slice();
  if (dhs() && p.prov !== undefined) pb[p.prov] += 1;
  const power = [0, 1, 2, 3, 4]
    .map(
      (c) =>
        `<span class="pw g${c}" aria-label="${esc(gemName(c))} 쓸 수 있는 힘 ${p.tokens[c] + pb[c]} (물산 ${p.tokens[c]} + ${dhs() ? '할인' : '점포'} ${pb[c]})"><b>${p.tokens[c] + pb[c]}</b><small>${p.tokens[c]}+${pb[c]}</small></span>`,
    )
    .join('');
  const reserved = p.reserved.length
    ? p.reserved.map((id) => cardHtml(id, { mine: p, small: true })).join('')
    : `<span class="empty"${tip(`계약: 시장 가게를 눌러 '계약'하면 계약증으로 잡아 둬요.\n남이 못 들이고, 나중에 들일 때 1개 깎아 줘요.\n최대 ${reserveLimit(state, p)}장. 엽전은 안 줘요.`)}>${THEME.reserveWord.replace('하기', '')}한 ${THEME.cardWord} 없음 (최대 ${reserveLimit(state, p)})</span>`;
  const load = dhs()
    ? `<em class="${goodsCount(p) > taxLimit(state, p) ? 'warn' : ''}">물산 ${goodsCount(p)}/${taxLimit(state, p)}</em>`
    : `<em>${tokenCount(p)}/10개</em>`;
  return `<section class="me-panel${lit(focus.me)}">
    <div class="me-top"><strong>${esc(p.name)}</strong><span class="me-pts">${dhs() ? '명성 ' : ''}${points(p)}점</span></div>
    ${dhs() ? rankPanel(state, p) : ''}
    <div class="me-block me-tokens">
      <p class="me-tag"${dhs() ? tip(`보유 물산 ${goodsCount(p)}/${taxLimit(state, p)}\n차례가 끝날 때 ${taxLimit(state, p)}개를 넘으면 넘친 만큼 + 1개를 세금으로 내요.\n엽전은 세지 않고 세금으로 걷지도 않아요.`) : ''}><i class="ico-coin" aria-hidden="true"></i><b>보유 ${THEME.token}</b><small>${dhs() ? '넘치면 세금' : '쓰면 줄어요'}</small>${load}</p>
      <div class="me-gems">${coins}<span class="mine g5">${coinStack(GOLD, p.tokens[GOLD])}</span></div>
    </div>
    <div class="me-block me-shops">
      <p class="me-tag"${tip('내 점포 = 들인 가게\n가게마다 그 색 값이 1개씩, 판이 끝날 때까지 계속 깎여요.\n가게 왼쪽 위 숫자는 명성이에요.')}><i class="ico-shop" aria-hidden="true"></i><b>내 점포</b><small>계속 할인돼요</small><em>${p.cards.length}곳</em></p>
      <div class="me-gems">${shops}</div>
    </div>
    <div class="me-block me-power">
      <p class="me-tag"${tip('쓸 힘 = 가게 값을 낼 때 쓸 수 있는 양\n큰 숫자 = 물산 + 할인(점포·특산)\n작은 숫자 = 물산+할인 따로\n엽전은 아무 색 1개를 대신해요.')}><i class="ico-sum" aria-hidden="true">=</i><b>쓸 힘</b><small>${THEME.token}+점포</small></p>
      <div class="me-gems">${power}<span class="pw g5" aria-label="${esc(THEME.gold)} ${p.tokens[GOLD]}개, 아무 색 대신"><b>+${p.tokens[GOLD]}</b><small>${esc(THEME.gold)}</small></span></div>
    </div>
    ${dhs() ? mySpecials(p) : myNobles(state, me)}
    <div class="me-reserved">${reserved}</div>
    ${!dhs() && p.reserved.length ? `<p class="res-warn">끝날 때 못 들인 찜은 한 장에 −1점 (지금 −${p.reserved.length * RESERVE_PENALTY})</p>` : ''}
    ${myTurn ? takeBar(state, me, ui) : ''}
  </section>`;
}

function marketHtml(state: GameState, me: number | null, ui: Ui): string {
  const mine = me !== null ? state.players[me] : undefined;
  return ([3, 2, 1] as Tier[])
    .map((tier) => {
      const deckLeft = state.decks[tier - 1].length;
      const cards = state.market[tier - 1]
        .map((id) => (id ? cardHtml(id, { mine, flash: ui.flash.includes(id), lit: focus.cards?.includes(id) }) : '<span class="card blank"></span>'))
        .join('');
      const shut = dhs() && tier === 3 && !!mine && rankOf(state, mine) < 2;
      return `<div class="mrow${lit(focus.tiers?.includes(tier))}${shut ? ' shut' : ''}">
        <button class="deck t${tier}" data-deck="${tier}"${off(!deckLeft)}><b>${THEME.tierNames[tier - 1]}</b><small>${deckLeft}</small>${shut ? '<em class="deck-shut">거상부터</em>' : ''}</button>
        ${cards}
      </div>`;
    })
    .join('');
}

/**
 * 차례 시계: 차례인 사람 카드 테두리를 불빛 하나가 한 바퀴 돈다 (다 돌면 시간 끝).
 * 남은 시간에 맞춰 애니메이션을 앞당겨 시작하므로 다시 그려도 위치가 이어진다.
 */
function turnRing(deadline: number, mine: boolean): string {
  const lap = TURN_LIMIT_MS;
  const left = Math.max(0, Math.min(lap, deadline - Date.now()));
  const t = `--lap:${lap}ms;animation-delay:${-(lap - left)}ms`;
  return `<svg class="turn-ring${mine ? ' mine' : ''}" aria-hidden="true" preserveAspectRatio="none"><rect class="tr-track" x="0" y="0" width="100%" height="100%" rx="5" pathLength="100"/><rect class="tr-trail" x="0" y="0" width="100%" height="100%" rx="5" pathLength="100" style="${t}"/><rect class="tr-head" x="0" y="0" width="100%" height="100%" rx="5" pathLength="100" style="${t}"/></svg>
    <span class="clock${mine ? ' mine' : ''}" data-deadline="${deadline}" aria-label="남은 시간">${clockText(deadline)}</span>`;
}

/** 남은 초 (차례 시계) */
export function clockText(deadline: number): string {
  return `${Math.max(0, Math.ceil((deadline - Date.now()) / 1000))}초`;
}

/** 바퀴 칸 설명: 언제 끝나는지 */
function roundTip(state: GameState): string {
  const head = `${state.round}바퀴째: 모두가 한 번씩 차례를 마치면 한 바퀴예요.`;
  if (isEndless(state))
    return `${head}\n끝까지 가기 판: ${ENDLESS_CAP}바퀴째가 되거나, 측근 자리가 모두 차거나(남은 자리 ${courtSeatsLeft(state)}개), 한 단계 가게가 바닥나면 그 바퀴까지 하고 끝나요.`;
  return `${head}\n자격(육의전 가게 1곳 + 측근 2명)을 갖추고 명성 ${state.goal}점에 누군가 닿으면 그 바퀴까지 하고 끝나요. 아무도 못 닿으면 ${roundCap(state)}바퀴째에 임금이 불러요.`;
}

function turnBanner(state: GameState, me: number | null): string {
  if (state.phase === 'over') return '';
  const p = state.players[state.turn];
  const mine = state.turn === me;
  const held = holding(state);
  const closer = state.closer !== undefined ? state.players[state.closer] : null;
  const last = state.lastRound ? `<em${held && closer ? ` title="${esc(closer.name)}의 찜 ${held}장을 처리해야 끝나요"` : ''}>마지막 바퀴${held && closer ? ` · ${esc(closer.name)} 찜 ${held}장 남음` : ''}</em>` : '';
  const thinking = p.bot && state.phase === 'play';
  const text = mine ? '내 차례' : `${esc(p.name)} 차례${thinking ? ' <span class="thinking">셈하는 중<i>.</i><i>.</i><i>.</i></span>' : ''}`;
  return `<div class="banner${mine ? ' my-turn' : ''}"><span class="who">${text}</span>${last}<span class="round"${isDhs(state) ? tip(roundTip(state)) : ''}>${isEndless(state) ? `${state.round}/${ENDLESS_CAP}바퀴` : `${state.round}바퀴 · 목표 ${state.goal}`}</span></div>`;
}

function sheetHtml(state: GameState, me: number | null, ui: Ui): string {
  const sheet = ui.sheet;
  if (!sheet) return '';
  const myTurn = me !== null && state.turn === me && state.phase === 'play';
  // 내 자리가 있으면 차례가 아니어도 버튼을 보여 준다 (누르면 까닭 안내)
  const seated = me !== null && state.phase !== 'over';
  let body = '';
  if (sheet.kind === 'card') {
    const id = sheet.id;
    const p = me !== null ? state.players[me] : null;
    const inMarket = state.market.flat().includes(id);
    const inHand = !!p && p.reserved.includes(id);
    const canBuy = myTurn && !!p && (inMarket || inHand) && !!payment(p, id, state);
    const canReserve = myTurn && !!p && inMarket && p.reserved.length < reserveLimit(state, p);
    const pay = p ? payment(p, id, state) : null;
    const payText = pay
      ? pay.map((n, g) => (n ? `${gemName(g)} ${n}` : '')).filter(Boolean).join(', ') || '공짜(보너스로 충분)'
      : '';
    body = `<div class="sheet-card">${cardHtml(id)}</div>
      <p class="sheet-title">${esc(cardLabel(id))}</p>
      ${pay && myTurn ? `<p class="sheet-sub">낼 ${THEME.token}: ${payText}</p>` : ''}
      ${dhs() && specialOf(id) ? `<p class="sheet-sub sp-line">현판 <b>${SPECIAL_INFO[specialOf(id)!].name}</b> · 들이면 ${SPECIAL_INFO[specialOf(id)!].text}</p>` : ''}
      <div class="sheet-btns">
        ${seated && (inMarket || inHand) ? `<button class="btn go" data-act="buy" data-id="${id}"${off(!canBuy)}>${THEME.buyWord}</button>` : ''}
        ${seated && dhs() && me !== null && (inMarket || inHand) ? partnerBtn(state, me, id, myTurn) : ''}
        ${seated && inHand && me !== null && canDrop(state, me) ? `<button class="btn" data-act="drop" data-id="${id}"${off(!myTurn || state.phase !== 'play')}>내려놓기<small>판을 끝내려면 찜을 처리해요</small></button>` : ''}
        ${seated && inMarket ? `<button class="btn" data-act="reserve" data-id="${id}"${off(!canReserve)}>${THEME.reserveWord}${dhs() ? '<small>들일 때 1개 깎기</small>' : state.bank[GOLD] ? ` (+${THEME.gold})` : ''}</button>` : ''}
        <button class="btn ghost" data-act="close">닫기</button>
      </div>`;
  } else if (sheet.kind === 'deck') {
    const p = me !== null ? state.players[me] : null;
    const can = myTurn && !!p && p.reserved.length < reserveLimit(state, p) && state.decks[sheet.tier - 1].length > 0;
    body = `<p class="sheet-title">${THEME.tierNames[sheet.tier - 1]} 더미 (${state.decks[sheet.tier - 1].length}장)</p>
      <p class="sheet-sub">${dhs() ? '계약은 펼쳐진 가게로만 맺어요.' : '맨 위 가게를 몰래 찜할 수 있어요.'}</p>
      <div class="sheet-btns">
        ${seated && !dhs() ? `<button class="btn" data-act="reserve-deck" data-tier="${sheet.tier}"${off(!can)}>더미에서 ${THEME.reserveWord}</button>` : ''}
        <button class="btn ghost" data-act="close">닫기</button>
      </div>`;
  } else if (sheet.kind === 'player') {
    const p = state.players[sheet.seat];
    const hidden = sheet.seat !== me;
    const reserved = p.reserved.length
      ? hidden
        ? p.reserved
            .map((id) => (id.startsWith('h') || p.hidden.includes(id) ? `<span class="card back small t${id.startsWith('h') ? id.slice(1) : card(id).tier}"></span>` : cardHtml(id, { small: true })))
            .join('')
        : p.reserved.map((id) => cardHtml(id, { small: true })).join('')
      : '<span class="empty">없음</span>';
    const nobles = dhs()
      ? (p.lines ?? []).map((id) => `<span class="mn"><b>${esc(courtTitle(id))}</b></span>`).join('') || '<span class="empty">없음</span>'
      : p.nobles.length
        ? p.nobles.map((id) => nobleHtml(id, state, null)).join('')
        : '<span class="empty">없음</span>';
    body = `<p class="sheet-title">${esc(p.name)} · ${points(p)}점 · 산 ${THEME.cardWord} ${p.cards.length}장</p>
      <p class="sheet-sub">${THEME.reserveWord.replace('하기', '')}</p><div class="sheet-row">${reserved}</div>
      <p class="sheet-sub">${THEME.nobleWord}</p><div class="sheet-row">${nobles}</div>
      <div class="sheet-btns"><button class="btn ghost" data-act="close">닫기</button></div>`;
  } else if (sheet.kind === 'court') {
    body = courtSheet(state, me, sheet.id, seated, myTurn);
  } else if (sheet.kind === 'sell') {
    body = me !== null ? sellSheet(state, me, ui.sell) : '';
  } else if (sheet.kind === 'goal') {
    body = goalSheet(state, me);
  } else {
    body = dhs() ? dhsHelp(state.goal) : helpHtml(state.goal);
  }
  return `<div class="veil" data-act="close"></div><div class="sheet" role="dialog">${body}</div>`;
}

export function helpHtml(goal = 15): string {
  return `<p class="sheet-title">어떻게 해요?</p>
    <ol class="help">
      <li>내 차례엔 셋 중 하나: <b>물산 가져오기</b> · <b>가게 들이기</b> · <b>가게 찜하기</b></li>
      <li>물산은 서로 다른 것 1~3개, 또는 같은 것 2개(그 물산이 4개 이상 남았을 때). 봇짐에는 10개까지.</li>
      <li>들인 가게는 그 물산 1개 몫을 계속 깎아 줘요(할인).</li>
      <li>찜은 3곳까지, 찜하면 엽전(아무 물산이나 대신)을 1개 받아요. 끝날 때까지 못 들인 찜은 한 장에 −1점.</li>
      <li>한 차례는 30초. 시간이 다 되면 자동으로 아무 물산이나 가져와요.</li>
      <li>할인이 귀인의 조건에 닿으면 차례 끝에 귀인이 찾아와 명성 3.</li>
      <li>누가 명성 ${goal}에 닿으면 그 바퀴까지 하고 끝. 같으면 가게를 덜 들인 사람이 이겨요.</li>
    </ol>
    <div class="sheet-btns"><button class="btn ghost" data-act="close">닫기</button></div>`;
}

function discardHtml(state: GameState, me: number, ui: Ui): string {
  const p = state.players[me];
  const need = overflow(state, me);
  const marked = (g: number) => ui.discard.filter((x) => x === g).length;
  const piles = [0, 1, 2, 3, 4, GOLD]
    .filter((g) => p.tokens[g] > 0 && !(dhs() && g === GOLD))
    .map((g) => `<button class="pile g${g}${marked(g) ? ' sel1' : ''}" data-discard="${g}">${coinStack(g, p.tokens[g] - marked(g))}${marked(g) ? `<em>-${marked(g)}</em>` : ''}</button>`)
    .join('');
  return `<div class="veil"></div><div class="sheet" role="dialog">
    ${dhs() ? `${taxHead(state, me)}<p class="sheet-sub">(${ui.discard.length}/${need} 골랐어요)</p>` : `<p class="sheet-title">봇짐이 너무 무거워요</p>
    <p class="sheet-sub">${need}개를 내려놓아 10개로 맞춰 주세요. (${ui.discard.length}/${need})</p>`}
    <div class="bank">${piles}</div>
    <div class="sheet-btns discard-actions">
      <button class="btn ghost" data-act="discard-reset">다시${ui.draft ? '<small>모든 선택 취소</small>' : ''}</button>
      ${ui.draft ? '<button class="btn ghost" data-act="discard-clear">선택 지우기</button>' : ''}
      <button class="btn go" data-act="discard"${off(ui.discard.length !== need)}>${dhs() ? '세금 바치기' : '내려놓기'}</button>
    </div>
    <button class="btn peek" data-act="discard-away">▼ 창을 내리고 시장 보기<small>선택은 그대로 남아요</small></button></div>`;
}

/** 창을 내려 둔 동안 화면 아래에 계속 떠 있는 '다시 펴기' 띠. 버리기를 건너뛸 수는 없다. */
function discardBarHtml(state: GameState, me: number, ui: Ui): string {
  const need = overflow(state, me);
  return `<div class="discard-bar" role="region" aria-label="버리기 남음">
    <span class="db-text"><b>${dhs() ? '세금' : THEME.token} ${need}개</b> ${dhs() ? '바치기' : '내려놓기'}<small>(${ui.discard.length}/${need} 골랐어요)</small></span>
    <button class="btn ghost" data-act="discard-reset">다시${ui.draft ? '<small>모든 선택 취소</small>' : ''}</button>
    <button class="btn go db-open" data-act="discard-back">▲ 창 펴기</button>
  </div>`;
}

function nobleChoiceHtml(state: GameState): string {
  const list = state.nobleChoices
    .map((id) => `<button class="pick-noble" data-noble="${id}">${nobleHtml(id, state, null)}</button>`)
    .join('');
  return `<div class="veil"></div><div class="sheet" role="dialog">
    <p class="sheet-title">${THEME.nobleWord} 둘 이상이 찾아왔어요</p>
    <p class="sheet-sub">한 명만 모실 수 있어요. 골라 주세요.</p>
    <div class="sheet-row">${list}</div></div>`;
}

export interface GameOpts {
  canRestart: boolean;
  code?: string;
  /** 방 판: 끝난 뒤 '한 판 더' 준비 상황 (방이 아니면 없음) */
  rematch?: { ready: string[]; waiting: string[]; mine: boolean } | null;
  /** 방장인가 (기다리지 않고 시작할 수 있다) */
  host?: boolean;
  backToLobby?: boolean;
  sound?: boolean;
  voice?: boolean;
  coach?: CoachView | null;
}

function whyHtml(why: Why): string {
  const lines = why.lines.map((l) => `<li>${esc(l)}</li>`).join('');
  return `<div class="veil why-veil" data-act="why-close"></div><div class="why" role="alertdialog" aria-live="assertive">
    <p class="why-title">${esc(why.title)}</p>
    <ul class="why-lines">${lines}</ul>
    ${why.tip ? `<p class="why-tip">${esc(why.tip)}</p>` : ''}
    <button class="btn go" data-act="why-close">알겠어요</button>
  </div>`;
}

function coachHtml(c: CoachView): string {
  const dots = Array.from({ length: c.total }, (_, i) => `<i class="${i < c.step ? 'on' : ''}"></i>`).join('');
  const btns = [
    c.skip ? `<button class="btn ghost" data-act="tut-next">${esc(c.skip)}</button>` : '',
    c.next ? `<button class="btn go" data-act="tut-next">${esc(c.next)}</button>` : '',
  ].join('');
  // 아래쪽(물산·내 칸)을 가리킬 땐 위에, 아니면 아래에 뜬다
  const up = !!(c.focus.piles?.length || c.focus.me || c.focus.sell);
  // 가로 화면: 판(왼쪽)을 가리키면 오른쪽에, 아니면 왼쪽에
  const board = !!(c.focus.cards?.length || c.focus.tiers?.length || c.focus.nobles);
  return `<aside class="coach${up ? ' up' : ''}${board ? ' on-board' : ''}${c.waiting ? ' waiting' : ''}" aria-live="polite">
    <div class="coach-head"><span class="coach-dots" aria-label="${c.step}/${c.total}단계">${dots}</span><span class="coach-acts"><button class="coach-x" data-act="tut-quit">설명 그만 보기</button><button class="coach-x" data-act="leave">나가기</button></span></div>
    <p class="coach-title">${esc(c.title)}</p>
    <p class="coach-text">${esc(c.text)}</p>
    ${btns ? `<div class="coach-btns">${btns}</div>` : ''}
  </aside>`;
}

function overHtml(state: GameState, me: number | null, opts: GameOpts): string {
  const rows = state.players
    .map((p, seat) => ({ p, seat, pts: finalPoints(state, p) }))
    .sort((a, b) => b.pts - a.pts || (dhs() ? tokenCount(b.p) - tokenCount(a.p) : a.p.cards.length - b.p.cards.length))
    .map(
      (r, i) => `<li class="${state.winners.includes(r.seat) ? 'win' : ''}${r.seat === me ? ' me' : ''}">
        <span>${i + 1}</span><b>${esc(r.p.name)}${r.p.bot ? `<i class="lv lv${r.p.level ?? 2}">${BOT_LEVEL_NAMES[r.p.level ?? 2]}</i>` : ''}</b><em>${r.pts}점</em><small>${dhs() ? `${state.winners.includes(r.seat) ? '대행수' : RANK_NAMES[rankOf(state, r.p)]} · 가게 ${r.p.cards.length}곳 · 줄 ${r.p.lines?.length ?? 0} · ${THEME.token} ${goodsCount(r.p)}` : `${THEME.cardWord} ${r.p.cards.length}장 · ${THEME.nobleWord} ${r.p.nobles.length}${r.p.reserved.length ? ` · 못 들인 찜 −${r.p.reserved.length * RESERVE_PENALTY}` : ''}`}</small></li>`,
    )
    .join('');
  const iWon = me !== null && state.winners.includes(me);
  // 이긴 AI 난이도: 가장 어려운 상대부터
  const beaten = state.players
    .filter((p, seat) => p.bot && !state.winners.includes(seat))
    .map((p) => p.level ?? 2)
    .sort((a, b) => b - a);
  const tally = [...new Set(beaten)]
    .map((lv) => {
      const n = beaten.filter((x) => x === lv).length;
      return `<b class="lv lv${lv}">${BOT_LEVEL_NAMES[lv]}</b>${n > 1 ? ` ${n}명` : ''}`;
    })
    .join(' · ');
  const beatLine = iWon && beaten.length ? `<p class="sheet-sub beat">이긴 AI · ${tally}</p>` : '';
  return `<div class="veil"></div><div class="sheet over" role="dialog">
    <p class="sheet-title">${iWon ? (dhs() ? '육의전 대행수에 올랐어요! 🎉' : '이겼어요! 🎉') : `${esc(state.winners.map((w) => state.players[w].name).join(', '))} 승리`}</p>
    ${beatLine}
    <ol class="rank">${rows}</ol>
    ${dhs() && me !== null ? `<div class="chron"><p class="chron-t">내가 걸어온 길</p><ol>${chronicle(state, me).map((l) => `<li>${esc(l)}</li>`).join('')}</ol></div>${recordsHtml()}` : ''}
    <div class="sheet-btns">
      ${againHtml(opts)}
      ${opts.backToLobby ? '<button class="btn" data-act="to-lobby">대기실로</button>' : ''}
      <button class="btn ghost" data-act="leave">나가기</button>
    </div></div>`;
}

/** 끝난 판의 '한 판 더': 혼자 판은 바로, 방 판은 모두 누르면 같은 방·같은 자리로 시작 */
function againHtml(opts: GameOpts): string {
  const r = opts.rematch;
  if (!opts.code) return opts.canRestart ? '<button class="btn go" data-act="restart">한 판 더</button>' : '';
  if (!r) return '<button class="btn go" data-act="again">한 판 더</button>';
  const names = (list: string[]) => list.map(esc).join(', ');
  const status = `<p class="sheet-sub wide again-line">${r.ready.length ? `<b>✓ ${names(r.ready)}</b>` : ''}${r.waiting.length ? `${r.ready.length ? ' · ' : ''}기다리는 중: ${names(r.waiting)}` : ''}</p>`;
  if (!r.mine) return `<button class="btn go" data-act="again">한 판 더<small>모두 누르면 바로 시작</small></button>${status}`;
  return `${status}${opts.host ? '<button class="btn go" data-act="restart">기다리지 않고 시작<small>나간 사람 자리는 빼요</small></button>' : ''}`;
}

export function gameHtml(state: GameState, me: number | null, ui: Ui, opts: GameOpts): string {
  focus = opts.coach?.focus ?? {};
  CUR = state;
  const myTurn = me !== null && state.turn === me && state.phase === 'play';
  const chips = state.players.map((_, seat) => playerChip(state, seat, me)).join('');
  const nobles = dhs() ? courtsHtml(state, me, focus.courts) : boardNobles(state, me);
  const log = state.log
    .slice(-3)
    .reverse()
    .map((e, i) => `<li class="${i === 0 ? 'new' : ''}">${esc(logText(state, e))}</li>`)
    .join('');
  let modal = '';
  if (state.phase === 'over') modal = overHtml(state, me, opts);
  else if (state.phase === 'prov') modal = provPickHtml(state, me);
  else if (me !== null && state.turn === me && state.phase === 'discard') {
    modal = ui.discardAway ? sheetHtml(state, me, ui) + discardBarHtml(state, me, ui) : discardHtml(state, me, ui);
  } else if (me !== null && state.turn === me && state.phase === 'noble') modal = nobleChoiceHtml(state);
  else modal = sheetHtml(state, me, ui);
  const myTurnNow = me !== null && state.turn === me && state.phase !== 'over';
  return `<div class="game${dhs() ? ' dhs' : ''}${myTurnNow ? ' my-turn' : ''}${me === null ? ' tv' : ''}${opts.coach ? ' coached' : ''}${ui.discardAway && state.phase === 'discard' ? ' discard-away' : ''}">
    <header class="topbar">
      <button class="icon-btn leave-btn" data-act="leave" aria-label="나가기"><span aria-hidden="true">✕</span><b>나가기</b></button>
      ${turnBanner(state, me)}
      ${opts.code ? `<span class="room-code">방 ${opts.code}</span>` : ''}
      <button class="icon-btn${opts.sound ? '' : ' off'}" data-act="vol" aria-label="소리 설정">♪</button>
      <button class="icon-btn${opts.voice ? '' : ' off'}" data-act="voice" aria-label="말소리 ${opts.voice ? '끄기' : '켜기'}">말</button>
      ${dhs() ? '<button class="icon-btn goal-btn" data-act="goal" aria-label="이 판의 목표" title="이 판의 목표">🎯</button>' : ''}
      <button class="icon-btn" data-act="help" aria-label="규칙">?</button>
    </header>
    <div class="players${lit(focus.players)}">${chips}</div>
    <main class="board">
      ${dhs() ? `<div class="dhs-top"><div class="dhs-fair-top">${fairHtml(state, me, focus.fair)}</div><div class="nobles courts">${nobles}</div></div>` : `<div class="nobles${lit(focus.nobles)}">${nobles}</div>`}
      <div class="market">${marketHtml(state, me, ui)}</div>
    </main>
    <aside class="side">
      ${dhs() ? `<div class="dhs-side">${fairHtml(state, me, focus.fair)}</div>` : ''}
      ${bankHtml(state, ui, myTurn)}
      ${me !== null ? myPanel(state, me, ui) : ''}
      <ul class="log">${log}</ul>
    </aside>
    ${ui.error ? `<div class="toast err">${esc(ui.error)}</div>` : ''}
    ${opts.coach && !modal ? coachHtml(opts.coach) : ''}
    ${modal}
    ${ui.why ? whyHtml(ui.why) : ''}
  </div>`;
}
