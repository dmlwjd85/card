import { card } from '../game/cards';
import {
  BALANCE_LINES,
  balanced,
  topShops,
  ENDLESS_CAP,
  canLine,
  court,
  courtMet,
  courtPayment,
  courtProgress,
  goodsCount,
  hasSpecial,
  needText,
  nextFame,
  payText,
  PROVINCES,
  provinceOf,
  rumor,
  cardHits,
  rankOf,
  rankNext,
  RANK_LINES,
  canCourt,
  RANK_NAMES,
  RANK_SHOPS,
  DOOR_LINES,
  RUMOR_PREP,
  RUMOR_LESSON,
  START_LORE,
  eventFor,
  immuneProv,
  IMMUNE_TO,
  isImmune,
  IMMUNE_WHY,
  isBoon,
  RUMOR_INFO,
  SPECIAL_INFO,
  specialOf,
  taxDue,
  taxLimit,
  type SpecialKind,
} from '../game/daehaengsu';
import { DHS_ROUND_CAP, points } from '../game/engine';
import { readRecords } from '../records';
import { GOLD, type Color, type GameState, type Gem, type Player } from '../game/types';
import { THEME, gemName } from '../theme';
import { tip } from './tips';

/** 조선 대행수 화면 조각: 측근 줄 · 장날 · 시세 · 지방 · 팔기 · 세금 */

const BASE = import.meta.env.BASE_URL ?? '/';
const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
const off = (blocked: boolean) => (blocked ? ' aria-disabled="true"' : '');

export const courtArt = (id: string) => `${BASE}art/noble-${court(id).portrait}.webp`;
export const courtFull = (id: string) => `${BASE}art/noble-full-${court(id).portrait}.webp`;
export const rumorArt = (id: string) => {
  const a = RUMOR_INFO[rumor(id).kind].art;
  return a < 0 ? '' : `${BASE}art/jangnal-${a}.webp`;
};

export function rumorName(id: string): string {
  const r = rumor(id);
  const info = RUMOR_INFO[r.kind];
  return ['har', 'dro', 'sink', 'qing'].includes(r.kind) ? `${info.name} · ${gemName(r.color)}` : info.name;
}

export function rumorText(id: string): string {
  const r = rumor(id);
  return RUMOR_INFO[r.kind].text(gemName(r.color));
}

/** 이름 첫 글자 (자리 표시) */
const initial = (s: string) => Array.from(s)[0] ?? '?';

function slotsHtml(state: GameState, id: string, me: number | null): string {
  const row = state.courts?.find((c) => c.id === id);
  const fame = court(id).fame;
  return fame
    .map((f, i) => {
      const seat = row?.slots[i];
      if (seat === undefined) return `<i class="slot open">+${f}</i>`;
      const p = state.players[seat];
      return `<i class="slot taken${seat === me ? ' me' : ''}" title="${esc(p.name)}">${esc(initial(p.name))}</i>`;
    })
    .join('');
}

/** 판 위 측근 줄 */
export function courtsHtml(state: GameState, me: number | null, lit: string[] = []): string {
  return (state.courts ?? [])
    .map((row) => {
      const c = court(row.id);
      const p = me !== null ? state.players[me] : null;
      const met = p ? courtMet(p, row.id) : false;
      const ready = me !== null && !canLine(state, me, row.id);
      const shut = !!p && !canCourt(state, p) && !row.slots.includes(me!);
      const full = row.slots.length >= 3;
      const mine = me !== null && row.slots.includes(me);
      // 조건(가게)과 바칠 것을 따로 ✓/✗로: 무엇이 모자란지 한눈에
      const prog = p ? courtProgress(p, row.id) : null;
      const canPay = p ? !!courtPayment(p, row.id, eventFor(state, p, 'qing') !== null) : false;
      const needCls = p && !mine ? (met ? ' met' : ' unmet') : '';
      const payCls = p && !mine && c.pay ? (canPay ? ' met' : ' unmet') : '';
      const count = prog && !mine ? ` <b class="ct-count">${Math.min(prog.have, prog.need)}/${prog.need}</b>` : '';
      return `<button class="court${ready ? ' ready' : ''}${full ? ' full' : ''}${mine ? ' lined' : ''}${shut ? ' shut' : ''}${lit.includes(row.id) ? ' coach-lit' : ''}" data-court="${row.id}" aria-label="${esc(c.title)}: ${esc(needText(c.need, gemName))}, 바칠 것 ${esc(payText(c.pay, gemName))}">
        <span class="medal" style="--art:url('${courtArt(row.id)}')"></span>
        <b class="ct-title">${esc(c.title)}</b>
        <span class="ct-need${needCls}">${esc(needText(c.need, gemName))}${count}</span>
        <span class="ct-pay${payCls}">${esc(payText(c.pay, gemName))}</span>
        <span class="ct-slots">${slotsHtml(state, row.id, me)}</span>
        ${shut ? '<span class="ct-shut">객주부터</span>' : ''}
      </button>`;
    })
    .join('');
}

/** 장날 띠: 이번 바퀴 장날 · 면역인 도 · 다음 바퀴 소문 · 남은 카드 수 */
export function fairHtml(state: GameState, me: number | null, lit = false): string {
  const ev = state.event ?? null;
  const art = ev ? rumorArt(ev) : '';
  const left = state.rumorDeck?.length ?? 0;
  let body: string;
  if (ev) {
    const r = rumor(ev);
    const prov = immuneProv(r.kind);
    const p = me !== null ? state.players[me] : null;
    const safe = p ? isImmune(state, p) : false;
    const shield = p && !(prov !== null && p.prov === prov) && safe ? ' (상선 덕)' : '';
    const boon = isBoon(r.kind);
    const who = boon ? '좋은 일 · 모두가 받아요' : prov !== null ? `${provinceOf(prov).name} 상인은 면역 · ${IMMUNE_WHY[r.kind]}` : '';
    body = `<div class="jd now ${boon ? 'boon' : 'hit'}"><span class="jd-art"${art ? ` style="--art:url('${art}')"` : ''}></span><span class="jd-txt"><small>이번 바퀴 장날</small><b>${esc(rumorName(ev))}</b><em>${esc(rumorText(ev))}</em><em class="immune">${esc(who)}</em></span></div>
      ${p && !boon ? `<div class="jd me ${safe ? 'safe' : 'hurt'}"><b>${safe ? `나는 면역!${shield}` : '나도 걸려요'}</b></div>` : ''}
      ${p && !boon && !safe ? `<div class="jd lesson">${esc(RUMOR_LESSON[r.kind])}</div>` : ''}`;
  } else {
    body = `<div class="jd now"><span class="jd-art calm"></span><span class="jd-txt"><small>이번 바퀴 장날</small><b>평온한 장</b><em>오늘은 장이 평온해요</em></span></div>`;
  }
  // 소문: 다음 바퀴에 터질 장날 카드를 한 바퀴 먼저 알려 준다 (미리 팔아 두거나 세금에 대비하게)
  const rm = state.rumor ?? null;
  if (rm) {
    const r = rumor(rm);
    const boon = isBoon(r.kind);
    const p = me !== null ? state.players[me] : null;
    const hit = p ? cardHits(state, p, rm) : null;
    const mine = p && hit !== null ? `<i class="${boon ? 'good' : hit ? 'hurt' : 'safe'}">${boon ? '모두 받아요' : hit ? '나도 걸려요' : '나는 면역'}</i>` : '';
    body += `<div class="jd soon ${boon ? 'boon' : 'hit'}"><small>소문 · 다음 바퀴 장날</small><b>${esc(rumorName(rm))}</b><em>${esc(rumorText(rm).replace(/^이번 바퀴/, '다음 바퀴'))}</em>${mine}${hit !== false ? `<em class="prep">${esc(RUMOR_PREP[r.kind](gemName(r.color)))}</em>` : ''}</div>`;
  } else if (left > 0) {
    // 장날이 서는 바퀴는 미리 정해져 있어 다음 장날까지 몇 바퀴 남았는지 알려 준다 (카드 이름은 한 바퀴 전 소문으로)
    const nextAt = state.eventRounds?.find((r) => r > state.round + 1);
    const when = nextAt ? `다음 장날은 ${nextAt}바퀴째` : '';
    body += `<div class="jd soon calm"><small>소문 · 다음 바퀴</small><b>조용할 듯해요</b>${when ? `<em>${when}</em>` : ''}</div>`;
  }
  const why = ev
    ? (() => {
        const r = rumor(ev);
        const prov = immuneProv(r.kind);
        const who = isBoon(r.kind) ? '좋은 일이라 모두가 받아요.' : prov !== null ? `${provinceOf(prov).name} 상인과 상선에게 줄을 댄 사람은 면역이라 안 걸려요.` : '';
        return `${rumorName(ev)}\n${rumorText(ev)}.\n${who}\n이 바퀴가 끝나면 사라지고, 같은 카드는 다시 안 나와요.`;
      })()
    : '장날은 판 내내 고르게, 몇 바퀴마다 한 번씩 서요(셋째 바퀴부터 스물넷째 바퀴까지, 막판 결판 무렵엔 다 끝나요).\n한 바퀴 전에 소문이 돌아서, 다음 바퀴에 무엇이 터질지 미리 알 수 있어요. 팔아 두거나 세금에 대비하세요.\n한 장은 한 판에 한 번만, 그 바퀴 동안만 적용돼요.\n내 도와 짝인 나쁜 카드에는 면역이에요.';
  return `<div class="fair${ev ? ' on' : ''}${lit ? ' coach-lit' : ''}"${tip(why)}>${body}<div class="jd-left" aria-label="남은 장날 카드 ${left}장">남은 장날 카드 ${left}장</div></div>`;
}

/** 시작: 출신 도 고르기 (선 차례부터 한 명씩, 남이 고른 도는 못 고른다) */
export function provPickHtml(state: GameState, me: number | null): string {
  const mine = me !== null && state.turn === me;
  const who = state.players[state.turn];
  const rows = PROVINCES.map((pv) => {
    const owner = state.players.find((x) => x.prov === pv.color);
    const imm = RUMOR_INFO[IMMUNE_TO[pv.color]].name;
    const body = `<span class="pv-dot g${pv.color}"></span><span class="pv-txt"><b>${pv.name} <small>${pv.town}</small></b><em>${esc(gemName(pv.color))} 1개 늘 덜 내요</em><em>'${esc(imm)}' 면역 · ${esc(IMMUNE_WHY[IMMUNE_TO[pv.color]])}</em></span>${owner ? `<i class="pv-owner">${esc(owner.name)}</i>` : ''}`;
    return mine && !owner
      ? `<button class="pv-row" data-act="prov" data-color="${pv.color}">${body}</button>`
      : `<div class="pv-row${owner ? ' taken' : ''}">${body}</div>`;
  }).join('');
  const order = state.players
    .map((_, k) => state.players[((state.first ?? 0) + k) % state.players.length])
    .map((x) => `<span class="${x === who ? 'now' : x.prov !== undefined ? 'done' : ''}">${esc(x.name)}</span>`)
    .join(' → ');
  return `<div class="veil"></div><div class="sheet prov-pick" role="dialog">
    <p class="sheet-title">${mine ? '출신 도를 골라 주세요' : `${esc(who.name)}${who.bot ? '(AI)' : ''}가 도를 고르는 중…`}</p>
    <p class="sheet-sub">선 차례부터 한 명씩 골라요 · ${order}</p>
    <div class="pv-list">${rows}</div>
  </div>`;
}

/** 지방 꼬리표 */
export function provBadge(p: Player): string {
  if (p.prov === undefined) return '';
  const pv = provinceOf(p.prov);
  const imm = RUMOR_INFO[IMMUNE_TO[p.prov]].name;
  return `<span class="prov g${p.prov}"${tip(`${pv.name} 상인 (${pv.town})\n· 가게 값에서 ${gemName(p.prov)} 1개가 늘 깎여요.\n· 장날 카드 '${imm}'에 면역이에요.`)}>${pv.name}</span>`;
}

/** 내가 가진 특수 가게 현판 */
export function mySpecials(p: Player): string {
  const kinds = [...new Set(p.cards.map(specialOf).filter((k): k is SpecialKind => !!k))];
  if (!kinds.length && p.prov === undefined) return '';
  const prov = p.prov !== undefined ? `<span class="sp prov-sp g${p.prov}"${tip(`${provinceOf(p.prov).name} 특산물은 ${gemName(p.prov)}이에요.\n어느 가게를 들이든 ${gemName(p.prov)} 값이 1개 깎여요.`)}>${provinceOf(p.prov).name} 특산 · ${gemName(p.prov)} −1</span>` : '';
  const sps = kinds.map((k) => `<span class="sp"${tip(SPECIAL_TIP[k])}><b>${SPECIAL_INFO[k].name}</b> ${SPECIAL_INFO[k].text}</span>`).join('');
  return `<div class="me-sp">${prov}${sps}</div>`;
}

/** 현판 설명 (풍선용, 자세히) */
export const SPECIAL_TIP: Record<SpecialKind, string> = {
  inn: '객주 현판\n이 가게를 들이면, 물산 받기 때마다 1개를 더 받아요.',
  port: '포구 현판\n이 가게를 들이면, 관아 세금을 낼 때 1개를 덜 내요.',
  pawn: '전당포 현판\n이 가게를 들이면, 물산 1개만 팔아도 엽전 1개를 받아요. (원래는 2개)',
  fair: '장시 현판\n이 가게를 들이면, 가뭄처럼 값이 오르는 장날에도 원래 값으로 들여요.',
  post: '역참 현판\n이 가게를 들이면, 계약증을 3장까지 가질 수 있어요. (원래는 2장)',
  academy: '서원 현판\n이 가게를 들이면, 측근 줄대기 조건의 가게 수가 1곳 줄어요.',
};

export function specialTag(id: string): string {
  const k = specialOf(id);
  return k ? `<span class="cd-sp"${tip(SPECIAL_TIP[k])}>${SPECIAL_INFO[k].name}</span>` : '';
}

/** 시세까지 붙인 가게 값 (카드에 그대로 쓰는 값) */
export function priced(state: GameState, id: string): number[] {
  const cost = card(id).cost;
  return cost.map((n, c) => (n ? Math.max(0, n + (state.prices?.[c] ?? 0)) : 0));
}

export function chipMeta(state: GameState, p: Player): string {
  const lim = taxLimit(state, p);
  return `<span${tip(`계약 ${p.reserved.length}: 계약증으로 잡아 둔 가게 수\n줄 ${p.lines?.length ?? 0}: 줄을 댄 측근 수\n짐 ${goodsCount(p)}/${lim}: 가진 물산 / 세금 한도\n차례가 끝날 때 물산이 ${lim}개를 넘으면 넘친 만큼 + 1개를 세금으로 내요. 엽전은 세지 않아요.`)}>${THEME.reserveWord} ${p.reserved.length} · 줄 ${p.lines?.length ?? 0} · 짐 ${goodsCount(p)}/${lim}</span>${balanceHtml(state, p)}`;
}

/** 추천 자격(두 길): 측근 줄 n/2 · 가게 명성 n/5 */
export function balanceHtml(state: GameState, p: Player): string {
  if (!state.goal) return ''; // 끝까지 가기 판엔 추천이 없어 두 길 조건도 없음
  const lines = p.lines?.length ?? 0;
  const top = topShops(p);
  const ok = balanced(state, p);
  return `<span class="balance${ok ? ' ok' : ''}"${tip(`대행수 자격: 육의전(맨 위 줄) 가게 1곳과 측근 ${BALANCE_LINES}명이 있어야 육의전 추천을 받을 수 있어요.\n한 길만 파서는 못 이겨요.`)}>${ok ? '✓ 대행수 자격' : `육의전 ${Math.min(top, 1)}/1 · 줄 ${Math.min(lines, BALANCE_LINES)}/${BALANCE_LINES}`}</span>`;
}

/** 가게 창: 동업 들이기 단추 */
export function partnerBtn(_state: GameState, _me: number, _id: string, _myTurn: boolean): string {
  return ''; // 동업패는 뺐다
}

/** 측근 창 */
export function courtSheet(state: GameState, me: number | null, id: string, seated: boolean, myTurn: boolean): string {
  const c = court(id);
  const row = state.courts?.find((r) => r.id === id);
  const who = (row?.slots ?? []).map((s, i) => `${esc(state.players[s].name)} +${c.fame[i]}`).join(' · ') || '아직 아무도 없어요';
  const why = me !== null ? canLine(state, me, id) : null;
  const p = me !== null ? state.players[me] : null;
  const pay = p ? courtPayment(p, id) : null;
  const payNow = pay ? pay.map((n, g) => (n ? `${gemName(g)} ${n}` : '')).filter(Boolean).join(', ') || '바칠 것 없음' : '';
  const fame = nextFame(state, id);
  return `<div class="court-hero"><img src="${courtFull(id)}" alt="" /></div>
    <p class="sheet-title">${esc(c.title)}</p>
    ${p && !(row?.slots ?? []).includes(me!) ? `<p class="sheet-sub door r${rankOf(state, p)}">${esc(DOOR_LINES[rankOf(state, p)])}${canCourt(state, p) ? '' : ` <b>가게 ${RANK_SHOPS[1]}곳을 들여 객주가 되면 줄을 댈 수 있어요.</b>`}</p>` : ''}
    <p class="sheet-sub"${tip('조건: 이만큼 가게(점포)를 갖고 있어야 줄을 댈 수 있어요.\n가게는 내지 않아요. 보여 주기만 하면 돼요.')}>조건 · ${esc(needText(c.need, gemName))}${p && courtMet(p, id) ? ' ✓' : ''}</p>
    <p class="sheet-sub"${tip(`바칠 것: 줄을 대면 이 물산을 내요.\n모자라면 엽전으로 대신할 수 있어요(청나라 사신 접대 장날만 빼고).${c.shield ? '\n상선에게 줄을 대면 그 뒤로 나쁜 장날 카드에 모두 면역이에요.' : ''}`)}>바칠 것 · ${esc(payText(c.pay, gemName))}${c.shield ? ' · 줄을 대면 그 뒤로 장날 카드에 면역' : ''}</p>
    <p class="sheet-sub"${tip(`명성: 먼저 줄 댄 사람이 ${c.fame[0]}, 다음이 ${c.fame[1]}, 마지막이 ${c.fame[2]}.\n세 자리가 다 차면 더는 못 대요.\n측근 3명에게 줄을 대면 명성 조건이 낮아져요.`)}>명성 ${c.fame.join(' / ')} (먼저 줄 댄 순서) · ${who}</p>
    ${pay && myTurn && !why ? `<p class="sheet-sub">낼 것: ${payNow}</p>` : ''}
    <div class="sheet-btns">
      ${seated ? `<button class="btn go" data-act="line" data-id="${id}"${off(!myTurn || !!why || !fame)}>줄대기${fame ? ` (명성 +${fame})` : ''}</button>` : ''}
      <button class="btn ghost" data-act="close">닫기</button>
    </div>`;
}

/** 팔기 창: 물산 2개 → 엽전 1개 (전당포·청나라 사신은 1개) */
export function sellSheet(state: GameState, me: number, picks: Color[]): string {
  const p = state.players[me];
  const one = hasSpecial(p, 'pawn');
  const glut = eventFor(state, p, 'har');
  const marked = (g: number) => picks.filter((x) => x === g).length;
  const piles = ([0, 1, 2, 3, 4] as Color[])
    .filter((g) => p.tokens[g] > 0)
    .map((g) => `<button class="pile g${g}${marked(g) ? ' sel1' : ''}" data-sell="${g}"><span class="stack g${g}" style="--coin:url('${BASE}art/coin-${g}.webp');--n:1"><i style="--i:0"></i><b class="stack-n">${p.tokens[g] - marked(g)}</b></span>${marked(g) ? `<em>-${marked(g)}</em>` : ''}</button>`)
    .join('');
  const trade = state.event && rumor(state.event).kind === 'trade' ? rumor(state.event).color : null;
  const rule = (one ? '전당포가 있어서 1개만 팔아도 돼요.' : trade !== null ? `청나라 교역: ${gemName(trade)}은 1개만 팔아도 돼요.` : '아무 물산 2개를 엽전 1개로 바꿔요.') + (glut !== null ? ` 풍년 값 폭락: ${gemName(glut)}은 이번 바퀴 못 팔아요.` : '');
  const ok = (picks.length === 2 || (picks.length === 1 && (one || picks[0] === trade))) && state.bank[GOLD] > 0;
  return `<p class="sheet-title">물산 팔기</p>
    <p class="sheet-sub">${rule} 엽전은 아무 물산 대신 쓸 수 있어요. (남은 엽전 ${state.bank[GOLD]})</p>
    <div class="bank">${piles || '<span class="empty">팔 물산이 없어요</span>'}</div>
    <div class="sheet-btns">
      <button class="btn ghost" data-act="sell-reset">다시</button>
      <button class="btn go" data-act="sell"${off(!ok)}>엽전 1개로 팔기</button>
      <button class="btn ghost" data-act="close">닫기</button>
    </div>`;
}

/** 세금 창 머리말 */
export function taxHead(state: GameState, me: number): string {
  const p = state.players[me];
  const due = taxDue(state, me);
  const lim = taxLimit(state, p);
  const port = hasSpecial(p, 'port');
  return `<p class="sheet-title">관아에서 세금을 걷어요</p>
    <p class="sheet-sub">물산이 ${lim}개를 넘었어요(${goodsCount(p)}개). 넘친 만큼${port ? '' : ' + 1개'}, ${due}개를 바쳐 주세요.${port ? ' 포구 덕에 1개 면제!' : ''} 엽전은 안 걷어요.</p>
    <p class="sheet-sub lesson">다음엔 물산이 ${lim}개를 넘기 전에 가게를 들이거나, 남는 물산 2개를 팔아 엽전으로 바꿔 두면 세금을 안 내요.</p>`;
}

export function dhsHelp(goal: number): string {
  const end = goal
    ? `<li>대행수 자격: <b>육의전 가게 1곳</b>과 <b>측근 ${BALANCE_LINES}명</b>이 꼭 있어야 해요. 한 길만 파서는 못 이겨요.</li>
      <li>육의전 추천: 자격을 갖추고 명성 ${goal}점. 그 바퀴까지 하고 끝(추천받은 사람이 계약을 들고 있으면 처리할 때까지 더). 자격을 갖춘 사람 중 명성이 높은 사람이 이기고, 같으면 남은 물산이 많은 사람.</li>`
    : `<li>끝까지 가기: 육의전 추천 없이, ${ENDLESS_CAP}바퀴째가 되거나 측근 자리가 모두 차거나(2명이면 측근마다 2자리) 한 단계 가게가 바닥나면 그 바퀴까지 하고 끝. 명성이 가장 높은 사람이 대행수, 같으면 남은 물산이 많은 사람.</li>`;
  return `<p class="sheet-title">조선 대행수 · 어떻게 해요?</p>
    <ol class="help">
      <li><b>보부상 → 객주 → 거상 → 대행수 후보 → 대행수.</b> 봇짐 하나로 시작해요. 가게 3곳을 들이면 객주(측근 줄대기가 열림), 6곳 + 측근 1명이면 거상(육의전 가게가 열림), 육의전 가게 1곳 + 측근 2명이면 대행수 후보.</li>
      <li>내 차례엔 하나: <b>물산 받기</b> · <b>가게 들이기</b> · <b>계약</b> · <b>팔기</b> · <b>줄대기</b></li>
      <li>물산은 서로 다른 것 1~2개, 또는 같은 것 2개(4개 이상 남았을 때). 객주 현판이 있으면 1개 더.</li>
      <li>내 지방 특산물은 늘 1개 할인.</li>
      <li>장날 카드: 앉은 도마다 1장 + 좋은 일 2장. 판 내내 판 내내 고르게 서고(셋째~스물넷째 바퀴), 한 바퀴 전에 소문으로 미리 알려 줘요. 바퀴가 시작될 때 터지며, 한 판에 한 번씩, 그 바퀴 동안만. 도마다 면역 카드가 하나 있어요 — 경기 암행어사 · 전라 가뭄 · 평안 청 사신 접대 · 강원 조운선 · 황해 풍년 값 폭락. 상선에게 줄을 대면 모든 나쁜 장날 카드에 면역.</li>
      <li>좋은 일 카드 2장도 섞여 있어요: 대풍년(그 물산 가게 1개씩 싸짐) · 청나라 교역(그 물산 1개만 팔아도 엽전). 모두가 받아요.</li>
      <li>계약은 시장 가게만, 2장까지. 계약한 가게는 들일 때 1개 깎아 줘요. 엽전은 안 줘요.</li>
      <li>물산 2개를 팔면 엽전 1개. 엽전은 아무 물산 대신.</li>
      <li>측근 조건(가게)을 채우고 물산을 바치면 줄대기: 먼저 온 순서로 명성 3·2·1.</li>
      <li>차례가 끝날 때 물산이 8개(암행어사 땐 6개)를 넘으면 넘친 만큼 + 1개를 세금으로.</li>
      <li>시작할 때 선 차례부터 한 명씩 출신 도를 골라요.</li>
${end}
    </ol>
    <div class="sheet-btns"><button class="btn ghost" data-act="close">닫기</button></div>`;
}

export function overSub(p: Player): string {
  return `가게 ${p.cards.length}곳 · 줄 ${p.lines?.length ?? 0} · 명성 ${points(p)}`;
}

export const sellableGems = (p: Player): Gem[] => ([0, 1, 2, 3, 4] as Gem[]).filter((g) => p.tokens[g] > 0);

/** 신분 꼬리표 (이름 옆) */
export function rankBadge(state: GameState, p: Player): string {
  const r = rankOf(state, p);
  return `<i class="rk rk${r}"${tip(`신분: ${RANK_NAMES[r]}\n보부상 → 객주(가게 ${RANK_SHOPS[1]}곳) → 거상(가게 ${RANK_SHOPS[2]}곳 + 측근 ${RANK_LINES}명) → 대행수 후보(육의전 가게 + 측근 2명)\n${rankNext(state, p)}`)}>${RANK_NAMES[r]}</i>`;
}

const BASE_URL = import.meta.env.BASE_URL ?? '/';
export const rankArt = (r: number) => `${BASE_URL}art/dhs-rank-${r}.webp`;

/** 목표 창: 이 판에서 무엇을 하면 이기는지, 신분 사다리와 내 진행 */
export function goalSheet(state: GameState, me: number | null): string {
  const p = me !== null ? state.players[me] : null;
  const r = p ? rankOf(state, p) : -1;
  const shops = p?.cards.length ?? 0;
  const lines = p?.lines?.length ?? 0;
  const tops = p ? topShops(p) : 0;
  const endless = !state.goal;
  const cap = endless ? ENDLESS_CAP : DHS_ROUND_CAP;
  const mark = (i: number) => (r < 0 ? '' : r >= i ? '<b class="gs-ok">✓</b>' : r === i - 1 ? '<b class="gs-next">다음 목표</b>' : '');
  const prog = (t: string) => (p ? `<small>${t}</small>` : '');
  const steps = [
    { name: RANK_NAMES[1], need: `가게 ${RANK_SHOPS[1]}곳`, opens: '측근 줄대기가 열려요', now: `가게 ${Math.min(shops, RANK_SHOPS[1])}/${RANK_SHOPS[1]}` },
    { name: RANK_NAMES[2], need: `가게 ${RANK_SHOPS[2]}곳 + 측근 ${RANK_LINES}명`, opens: '육의전(맨 윗줄) 가게가 열려요', now: `가게 ${Math.min(shops, RANK_SHOPS[2])}/${RANK_SHOPS[2]} · 측근 ${Math.min(lines, RANK_LINES)}/${RANK_LINES}` },
    { name: RANK_NAMES[3], need: `육의전 가게 1곳 + 측근 ${BALANCE_LINES}명`, opens: endless ? '마지막까지 명성을 쌓아요' : '명성을 채우면 육의전 추천을 받을 수 있어요', now: `육의전 ${Math.min(tops, 1)}/1 · 측근 ${Math.min(lines, BALANCE_LINES)}/${BALANCE_LINES}` },
  ];
  const ladder = steps
    .map((s, k) => `<li class="${r >= k + 1 ? 'done' : r === k ? 'next' : ''}"><span class="gs-name">${s.name}${mark(k + 1)}</span><span class="gs-need">${s.need} → ${s.opens}</span>${r >= k + 1 ? '' : prog(s.now)}</li>`)
    .join('');
  const fame = p ? points(p) : 0;
  const last = endless
    ? `<li class="${state.phase === 'over' && me !== null && state.winners.includes(me) ? 'done' : 'next'}"><span class="gs-name">대행수</span><span class="gs-need">장이 파할 때 명성이 가장 높은 사람</span>${prog(`내 명성 ${fame}점`)}</li>`
    : `<li class="${r >= 3 ? 'next' : ''}"><span class="gs-name">대행수</span><span class="gs-need">대행수 후보가 명성 ${state.goal}점을 채우면 육의전 추천 → 그 바퀴까지 하고, 명성이 가장 높은 후보가 대행수</span>${prog(`내 명성 ${Math.min(fame, state.goal)}/${state.goal}점`)}</li>`;
  const ends = endless
    ? `측근 자리가 모두 차거나, 가게 한 단계가 바닥나거나, ${cap}바퀴째가 되면 그 바퀴까지 하고 끝나요.`
    : `누가 육의전 추천을 받거나, 아무도 못 받고 ${cap}바퀴째가 되면 그 바퀴까지 하고 끝나요.`;
  return `<p class="sheet-title">이 판의 목표 · 육의전 대행수</p>
    <p class="sheet-sub">봇짐 하나 멘 보부상에서 시작해 신분을 올리고, 명성(점수)을 쌓아 육의전 대행수가 되면 이겨요. 명성은 가게 카드 점수와 측근 줄대기로 얻어요.</p>
    <ol class="goal-ladder"><li class="${r >= 0 ? 'done' : ''}"><span class="gs-name">${RANK_NAMES[0]}${r === 0 ? '<b class="gs-now">지금 여기</b>' : r > 0 ? '<b class="gs-ok">✓</b>' : ''}</span><span class="gs-need">봇짐 하나로 시작</span></li>${ladder}${last}</ol>
    <p class="sheet-sub gs-end"><b>판 길이 · ${endless ? '끝까지' : `${state.goal}점`}</b> ${ends} 지금 ${state.round}바퀴째.</p>
    <div class="sheet-btns"><button class="btn ghost" data-act="close">닫기</button></div>`;
}

/** 내 칸 맨 위: 지금 신분 그림 · 이름 · 다음 신분까지 */
export function rankPanel(state: GameState, p: Player): string {
  const r = rankOf(state, p);
  const steps = RANK_NAMES.map((n, i) => `<i class="${i < r ? 'done' : i === r ? 'now' : ''}">${n}</i>`).join('<s>›</s>');
  return `<div class="me-rank rk${r}"><span class="mr-art" style="--art:url('${rankArt(r)}')"></span><span class="mr-txt"><b>${RANK_NAMES[r]}</b><span class="mr-steps">${steps}<s>›</s><i>대행수</i></span><em>${esc(rankNext(state, p))}</em><button class="mr-goal" data-act="goal">🎯 목표 보기</button></span></div>`;
}

/** 판이 끝난 뒤: 내가 걸어온 길 (바퀴 순서대로) */
export function chronicle(state: GameState, me: number): string[] {
  const p = state.players[me];
  const out: string[] = [];
  const at = (r?: number) => (r ? `${r}바퀴` : '');
  if (p.prov !== undefined) out.push(`1바퀴 · ${provinceOf(p.prov).name} ${provinceOf(p.prov).town}에서 봇짐 하나로 시작`);
  let top = false;
  let taxN = 0;
  let taxG = 0;
  for (const e of state.log) {
    if (e.kind === 'rank' && e.seat === me) out.push(`${at(e.round)} · ${RANK_NAMES[e.rank]}${e.rank === 3 ? '가' : '이'} 됨`);
    else if (e.kind === 'event' && e.hit?.includes(me)) out.push(`${at(e.round)} · ${rumorName(e.card)}에 걸림`);
    else if (e.kind === 'event' && e.hit && !isBoon(rumor(e.card).kind)) out.push(`${at(e.round)} · ${rumorName(e.card)}을(를) 면역으로 넘김`);
    else if (e.kind === 'buy' && e.seat === me && !top && card(e.card).tier === 3) {
      top = true;
      out.push(`${at(e.round)} · 육의전에 첫 가게를 냄`);
    } else if (e.kind === 'line' && e.seat === me) out.push(`${at(e.round)} · ${court(e.court).title}에게 줄을 댐 (명성 +${e.fame})`);
    else if (e.kind === 'tax' && e.seat === me) {
      taxN += 1;
      taxG += e.gems.length;
    } else if (e.kind === 'last' && e.seat === me) out.push(`${at(e.round)} · 육의전 추천을 받음`);
  }
  if (taxN) out.push(`관아 세금 ${taxN}번, 물산 ${taxG}개를 바침`);
  out.push(state.winners.includes(me) ? `${state.round}바퀴 · 마침내 육의전 대행수에 오름` : `${state.round}바퀴 · ${RANK_NAMES[rankOf(state, p)]}에서 여정을 마침`);
  return out;
}

/** 판을 여는 첫 장면 글 */
export function startLine(p: Player): string {
  return p.prov !== undefined ? START_LORE[p.prov] : '';
}

const TOP_NAMES = [...RANK_NAMES, '대행수'];
/** 내 기록 한 줄 (첫 화면·끝난 판) */
export function recordsHtml(): string {
  const r = readRecords();
  if (!r.plays) return '<p class="recs none">아직 기록이 없어요. 봇짐 하나로 첫 판을 시작해 보세요.</p>';
  const provs = PROVINCES.filter((pv) => r.byProv[pv.color]).map((pv) => `${pv.name} ${r.byProv[pv.color]}`).join(' · ');
  return `<p class="recs"><b>내 기록</b> ${r.plays}판 · 대행수 ${r.wins}번${provs ? ` (${provs})` : ''}${r.best ? ` · 가장 빨리 ${r.best}바퀴` : ''} · 가장 높이 오른 신분 <b>${TOP_NAMES[r.top]}</b></p>`;
}
