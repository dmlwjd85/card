import { personalities, styles } from './opponent';
import { coordinates, visibleFloor, type Place } from './floor';
import { groups, isJoker, kind, label, maxJokers, month, months, same } from './cards';
import { moves, tally, type Game } from './engine';
import { extraKeys, extras, type Extra } from './rules';
import { positions, side, type View } from './room';
import { card, skins, type Skin } from './skins';

const icons = {
  sound: 'M4 9H8L13 5V19L8 15H4Z M16 9Q19 12 16 15 M19 6Q25 12 19 18',
  mute: 'M4 9H8L13 5V19L8 15H4Z M16 10L21 15 M21 10L16 15',
  settings:
    'M3 7H6M10 7H21M3 17H14M18 17H21 M10 7A2 2 0 1 1 6 7A2 2 0 1 1 10 7 M18 17A2 2 0 1 1 14 17A2 2 0 1 1 18 17',
  help: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12 M9 9Q9 6 12 6Q15 6 15 9Q15 11 12 13V14M12 17v.3',
  back: 'M20 12H4L11 5 M4 12L11 19',
  enter: 'M14 4H21V20H14M3 12H16L11 7M16 12L11 17',
  cards: 'M9 5H21V21H9Z M6 18L2 4L14 1L14 2 M15 10L17 13L15 16L13 13Z',
  table: 'M2 5H22V19H2Z M6 8V16 M18 8V16 M10 10H14V14H10Z',
  lock: 'M5 11H19V21H5Z M8 11V7A4 4 0 1 1 16 7V11 M12 15V17',
  right: 'M8 5L15 12L8 19',
  close: 'M6 6L18 18 M6 18L18 6',
  shrink: 'M3 9H9V3 M15 3V9H21 M21 15H15V21 M9 21V15H3',
  expand: 'M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15',
};
export function icon(k: keyof typeof icons) {
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`;
}
export const btn = (cmd: string, name: string, cls = '') =>
  `<button type="button" data-cmd="${cmd}" class="${cls}">${name}</button>`;
export const tool = (cmd: string, k: keyof typeof icons, title: string) =>
  `<button type="button" data-cmd="${cmd}" aria-label="${title}" title="${title}" class="tool">${icon(k)}</button>`;
const fullscreenTool = () =>
  `<button type="button" data-cmd="full" class="tool fullscreen" title="전체 화면" aria-label="전체 화면">${icon('expand')}<span>전체 화면</span></button>`;

// 판을 다시 그리면 드래그 중인 손패와 애니메이션이 끊기므로 버튼만 갱신한다.
export function syncFullscreenButtons(active: boolean) {
  const label = active ? '전체 화면 종료' : '전체 화면';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-cmd="full"]')) {
    const caption = button.querySelector('span');
    if (caption) {
      button.title = label;
      button.setAttribute('aria-label', label);
      button.querySelector('path')!.setAttribute('d', active ? icons.shrink : icons.expand);
      caption.textContent = label;
    } else {
      button.textContent = label;
    }
  }
}

export const money = (n: number) => n.toLocaleString('ko-KR') + '전';
export const keys = Object.keys(skins) as Skin[];
export const tools = (sound: boolean) =>
  fullscreenTool() +
  tool('sound', sound ? 'sound' : 'mute', sound ? '소리 끄기' : '소리 켜기') +
  tool('help', 'help', '게임 방법') +
  tool('settings', 'settings', '설정');
export function home(skin: Skin, sound: boolean, resume: string) {
  return `<section class="home"><header><a href="../">${icon('back')} 카드게임</a><nav>${tools(sound)}</nav></header>
 <div class="hero"><div class="menu">
 <div class="title"><h1>고스톱</h1><b>花鳥</b></div>
 <div class="actions">
 ${resume ? btn('resume', resume + '번 방 이어하기', 'primary') : ''}
 ${btn('normal', icon('cards') + '<span>일반 모드<small>내 화면에서 즐기는 고스톱</small></span>' + icon('right'), 'primary')}
 ${btn('table', icon('table') + '<span>판깔기 모드<small>공용 태블릿과 개인 스마트폰</small></span>' + icon('right'), 'jade')}
 <div class="pair">${btn('join', icon('enter') + '방 입장')}${btn('solo', '혼자 연습')}</div>
 </div></div>
 <div class="collection"><button class="fan" data-cmd="album:0" aria-label="화투패 보기">${[8, 28, 0].map((c) => card(c, skin)).join('')}<span class="inspect">${icon('expand')} 패 보기</span></button>
 <div class="switch">${keys.map((k) => btn('skin:' + k, skins[k].name, k === skin ? 'on' : '')).join('')}</div></div></div>
 <footer>2–4인 · 맞고 / 고스톱 / 광팔이 ${btn('master', icon('lock') + '진행 중인 방', 'quiet')}</footer></section>`;
}
export function album(skin: Skin, page: number) {
  const ids = page === 13 ? [48, 49] : page ? [0, 1, 2, 3].map((i) => 4 * (page - 1) + i) : [0, 8, 28, 40, 44];
  const choices = ['오광', ...months.map((m, i) => i + 1 + '월 ' + m), '조커'];
  const pages = choices.length;
  return `<div class="album">
  <h2>${skins[skin].name}</h2>
  <div class="faces">${ids.map((id) => `<figure><button class="sample" data-cmd="sample:${id}" aria-label="${label(id)} 효과 보기와 대사 듣기">${card(id, skin)}</button><figcaption>${page ? kind(id) : month(id) + '월 ' + months[month(id) - 1]}</figcaption></figure>`).join('')}</div>
  <nav aria-label="화투패 보기">
  ${tool('album:' + ((page + pages - 1) % pages), 'back', '이전')}
  <select aria-label="월 선택">${choices.map((name, i) => `<option value="${i}" ${page === i ? 'selected' : ''}>${name}</option>`).join('')}</select>
  ${tool('album:' + ((page + 1) % pages), 'back', '다음')}</nav></div>`;
}
export function setup(mode: string, jokers: number, chosen: Extra[]) {
  return `<form data-form="${mode}"><h2>${mode === 'solo' ? '혼자 연습' : mode === 'normal' ? '일반 모드' : '판깔기 모드'}</h2>
 <p>${mode === 'table' ? '이 화면이 공용 판이에요. 방을 만든 뒤 각자 폰으로 입장하세요.' : mode === 'solo' ? '상대 자리는 AI가 맡아요.' : '각자 기기에서 바닥패와 내 손패를 함께 봐요.'}</p>
 ${mode === 'normal' ? '<label>내 이름<input name="nick" maxlength="6" value="방장" required></label>' : ''}
 <div class="modes">${['2인 맞고', '3인 고스톱', '4인 광팔이'].map((n, i) => `<label><input type="radio" name="people" value="${i + 2}" ${i === (mode === 'solo' ? 0 : 2) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>
 <label class="opponent">첫 AI 상대<select name="firstBot" aria-label="첫 AI 상대">
 <option value="">무작위</option>${styles.map((key) => `<option value="${key}">${personalities[key].label}</option>`).join('')}</select></label>
 <small class="strategy">빈자리는 서로 다른 성향의 AI가 맡아요.</small>
 <fieldset class="modes jokers"><legend>조커 장수</legend>${Array.from({ length: maxJokers + 1 }, (_, n) => `<label><input type="radio" name="jokers" value="${n}" ${n === jokers ? 'checked' : ''}><span>${n ? n + '장' : '없음'}</span></label>`).join('')}</fieldset>
 <small>쌍피와 쓰리피를 번갈아 넣어요. 조커를 내면 더미에서 한 장을 받고 한 번 더 내요.</small>
 <details class="extras"><summary>특별 규칙 <b>${chosen.length}개 켜짐</b></summary>${extraKeys.map((k) => `<label><input type="checkbox" name="extra" value="${k}" ${chosen.includes(k) ? 'checked' : ''}><span><b>${extras[k].name}</b><small>${extras[k].detail}</small></span></label>`).join('')}</details>
 <label>시작 머니<input name="start" type="number" min="1" max="10000000" value="100000" required> 전</label>
 <label>1점당<input name="unit" type="number" min="1" max="10000000" value="100" required> 전</label>
 <label>광 1장당 · 인당<input name="sale" type="number" min="0" max="10000000" value="500" required> 전</label>
 <p>환전할 수 없는 가상 머니예요. 잔액은 다음 판에 이어져요.</p>
 <button class="primary wide">${mode === 'solo' ? '연습 시작' : '방 만들기'}</button></form>`;
}
export function lobby(v: View, qr: string) {
  const n = v.seats.length;
  return `<section class="lobby"><article>${fullscreenTool()}<small>${v.mode === 'table' ? '판깔기' : '일반'} 모드 · ${n}인</small><h2>방 번호 ${v.code}</h2>
 <p>QR 또는 방 번호로 입장하세요. 방장은 이 화면을 열어 두세요.</p>
 <div class="invites"><div>${qr ? '<img width="174" alt="입장 QR 코드" src="' + qr + '">' : ''}${btn('link', '초대 링크 복사', 'wide')}</div><div>${v.seats.map((s, i) => `<div class="row"><small>${positions[side(n, i)]}</small><strong>${s?.name || '빈자리'}</strong><small>${i === v.me ? '나' : s ? (v.online[i] ? '준비' : v.host ? btn('replace:' + i, '자리 비우기') : '끊김') : 'AI 대기'}</small></div>`).join('')}</div></div>
 <p>시작 ${money(v.rules.start)} · 점당 ${money(v.rules.unit)} · 광 ${money(v.rules.sale)} · 조커 ${v.rules.jokers ? v.rules.jokers + '장' : '없음'}</p>
 ${v.rules.extras?.length ? '<p class="chosen">' + extraKeys.filter((k) => v.rules.extras!.includes(k)).map((k) => '<span>' + extras[k].name + '</span>').join('') + '</p>' : ''}
 ${v.host ? btn('start', '게임 시작 · 빈자리는 AI', 'primary wide') : '<p>방장이 시작할 때까지 기다려 주세요.</p>'}
 ${btn('leave', v.host ? '방 닫기' : '나가기', 'quiet wide')}</article></section>`;
}
export const angle = (v: View, i: number) =>
  (4 + side(v.seats.length, i) - (v.mode === 'normal' ? side(v.seats.length, v.me) : 0)) % 4;
function plaque(v: View, i: number, skin: Skin) {
  const s = v.game!,
    p = s.players[i],
    q = tally(s, p.won),
    a = angle(v, i),
    seller = s.seller === i;
  return `<div data-angle="${a === 3 ? -90 : a * 90}" class="seat seat${a} ${s.turn === i ? 'turn' : ''}"><div class="rot"><div class="won">${
    seller
      ? ''
      : groups(p.won, q.asJunk)
          .map(
            (row, j) =>
              `<div class="group" style="--n:${row.length}">${row.length ? row.map((c, k) => '<div class="overlap" style="--x:' + k / Math.max(1, row.length - 1) + '">' + card(c, skin) + '</div>').join('') : ['광', '열끗', '띠', '피'][j]}${row.length ? '<i>' + [q.g, q.a, q.b, q.p][j] + '</i>' : ''}</div>`,
          )
          .join('')
  }</div>
 <div class="name">${v.online[i] ? '' : '<span class="offline">연결 끊김 </span>'}${p.name}${p.bot ? ' · ' + (p.style ? personalities[p.style].label : 'AI') : ''} <b>${seller ? '광팔이' : q.total + '점'} ${p.go ? p.go + '고' : ''}</b> ${money(p.cash)}</div></div></div>`;
}
export function hand(s: Game, me: number, skin: Skin) {
  const p = s.players[me],
    mine = s.turn === me && s.phase !== 'end',
    selling = s.phase === 'sell',
    picking = mine && s.phase === 'pick';
  if (me === s.seller)
    return `<div>광팔이 · ${s.sold.length}장 판매 · +${money(p.cash - p.before)}<br>다음 판에 다시 참여해요</div>`;
  const cards = picking ? s.choices : p.hand;
  const actions = mine ? moves(s) : [];
  const command = (cmd: string, str: string) => btn('move:' + cmd, str, 'primary');
  const legal = mine && s.phase === 'play';
  return `<div class="hand">${cards.map((c) => `<button class="held ${legal && (isJoker(c) || same(s.floor, c).length) ? 'match' : ''}" aria-label="${label(c)}" ${picking || legal ? 'data-cmd="move:' + (picking ? 'pick' : 'play') + c + '"' : 'disabled'}>${card(c, skin)}<i>${isJoker(c) ? '조커' : month(c) + '월'}</i></button>`).join('')}</div>
 <div class="bar">${
   !mine
     ? s.players[s.turn].name + (s.players[s.turn].bot ? ' · 고민 중' : ' 차례')
     : selling
       ? command(
           'sell',
           '광팔기 · +' + money(p.hand.filter((c) => kind(c) === '광').length * s.rules.sale * 3),
         ) + (actions.includes('stay') ? btn('move:stay', '참가하기') : '마지막 순서는 자동 광팔이 대상')
       : s.phase === 'decide'
         ? command('go', '고!') + btn('move:stop', '스톱 · ' + tally(s, p.won).total + '점', 'red')
         : picking
           ? label(s.drawn < 0 ? s.played[0] : s.drawn) + ' · 가져갈 바닥패를 선택하세요'
           : actions
               .filter((a) => !a.startsWith('play'))
               .map((a) =>
                 command(
                   a,
                   a === 'pass'
                     ? '더미만 뒤집기'
                     : month(Number(a.match(/\d+/)?.[0])) +
                         '월 ' +
                         (a.startsWith('bomb') ? '폭탄' : '흔들기'),
                 ),
               )
               .join('') || '↑ 위로 밀거나 눌러서 내기'
 }</div>`;
}
function result(v: View) {
  const s = v.game!;
  return `<div class="finish"><article>${fullscreenTool()}<small>제 ${s.round}판 · 정산</small><h2>${s.winner === -1 ? '나가리' : s.players[s.winner].name + ' 승리'}</h2>
 ${s.players.map((p, i) => `<div class="row"><strong>${p.name}</strong><small>${s.seller === i ? '광팔이' : tally(s, p.won).total + '점'}</small><b>${p.cash >= p.before ? '+' : ''}${money(p.cash - p.before)}</b>${money(p.cash)}</div>`).join('')}
 <p>${s.bill.join('<br>')}</p>${v.host ? btn('start', '다음 판', 'primary wide') : '다음 판을 기다리는 중'}${btn('leave', '종료', 'quiet wide')}</article></div>`;
}
export function placeStyle(place: Place) {
  const { x, y, midX, midY, narrowX, narrowY } = coordinates(place);
  return `--x:${x};--y:${y};--mx:${midX};--my:${midY};--nx:${narrowX};--ny:${narrowY};z-index:${place.layer}`;
}
export function play(v: View, skin: Skin) {
  const s = v.game!,
    phone = v.mode === 'table' && !v.host,
    table = v.mode === 'table' && v.host;
  const title =
    s.phase === 'sell'
      ? '광팔이 선택'
      : s.phase === 'decide'
        ? '고 / 스톱'
        : s.phase === 'pick'
          ? '바닥패 선택'
          : '차례';
  const me = s.players[v.me];
  const floor = visibleFloor(s);
  // 겹친 패는 맨 위 한 장에만 달 숫자를 붙인다. 아래 패의 숫자는 반쯤 가려 읽기 어렵다.
  const top = (c: number) => !floor.some((x) => s.places[x]?.slot === s.places[c].slot && s.places[x].layer > s.places[c].layer);
  const field = Object.entries(s.places)
    .map(([id, place]) => {
      const c = Number(id);
      return `<div class="stack ${s.choices.includes(c) ? 'choice' : ''}" data-place="${c}" style="${placeStyle(place)}">${floor.includes(c) ? card(c, skin, top(c)) : ''}</div>`;
    })
    .join('');
  const actor = s.players[s.turn];
  const thinking = actor.bot && s.phase !== 'end';
  const pondering =
    s.phase === 'sell'
      ? '광을 셈하는 중'
      : s.phase === 'decide'
        ? '고를 할까 말까'
        : s.phase === 'pick'
          ? '두 장을 살피는 중'
          : '패 고르는 중';
  const myTurn = s.turn === v.me && s.phase !== 'end';
  const status = myTurn && s.phase === 'play' ? '내 차례예요' : actor.name + ' · ' + (thinking ? pondering : title);
  const direction = phone ? positions[side(v.seats.length, v.me)] : '';
  return `<section data-rev="${s.rev}" class="game ${thinking ? 'thinking' : ''} ${myTurn ? 'my-turn' : ''} players${s.players.length} ${phone ? 'phone' : table ? 'table' : 'normal'} ${table && s.phase !== 'end' ? 'side' + angle(v, s.turn) : ''}">
 <div class="gameTop">${tool('leave', 'back', '나가기')}<span>${phone ? direction + ' 자리' : v.code || '연습'} · ${s.round}판${s.stake > 1 ? ' <em>배판 ×' + s.stake + '</em>' : ''}</span><b>${phone ? (myTurn ? '내 차례 · ' : '') + me.name + ' · ' + tally(s, me.won).total + '점 · ' + money(me.cash) : status}</b>${btn('score', '점수', 'quiet')}${s.phase === 'end' ? '' : fullscreenTool()}${tool('settings', 'settings', '설정')}</div>
 ${
   phone
     ? ''
     : `<div class="felt">${s.players.map((_, i) => plaque(v, i, skin)).join('')}
 <div class="center">
 <div class="floor">${field}</div>
 <div class="pile" style="--depth:${Math.ceil(s.deck.length / 3)}px"><i>${s.deck.length}</i></div>
 </div>
 ${s.phase === 'sell' ? '<div class="notice">' + status + '</div>' : ''}<i class="lamp" aria-hidden="true"></i></div>`
 }
 ${table ? '' : `<div class="rack">${hand(s, v.me, skin)}<i class="lamp" aria-hidden="true"></i></div>`}${s.phase === 'end' ? result(v) : ''}</section>`;
}
