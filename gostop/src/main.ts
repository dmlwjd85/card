import { toggleMusicPreview, gameMusic, musicSettings, musicVolume, endMusicPreview } from './music';
import { warmVoice, lineSettings, setRegion, toggleLines, speakCard, stopLine } from './voice';
import { thinkTime } from './opponent';
import { perform, sequence } from './solo';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/east-sea-dokdo/400.css';
import './style.css';
import QRCode from 'qrcode';
import { clearTicket, makeTicket, readTicket, saveTicket } from '../../shared/resume-kit';
import { score } from './cards';
import { act } from './engine';
import { burst, effects, hit, cardHit, transition, unlock, type Effect } from './fx';
import {
  automate,
  create,
  positions,
  side,
  start,
  TTL,
  practiceView,
  type Room,
  type Summary,
  type View,
} from './room';
import { skins, warmDeck, type Skin } from './skins';
import { album, angle, btn, home, keys, lobby, money, play, setup, tool } from './ui';

const app = document.querySelector('main')!,
  dialog = document.querySelector('dialog')!,
  toast = document.querySelector<HTMLElement>('#toast')!;
const params = new URL(location.href).searchParams;
const base = location.origin + location.pathname;
const pref = (key: string) => localStorage.getItem('gs-' + key);
const save = (key: string, v: string) => localStorage.setItem('gs-' + key, v);
let skin: Skin = keys.find((k) => k === pref('skin')) ?? 'pearl';
let effect: Effect = (Object.keys(effects) as Effect[]).find((k) => k === pref('effect')) ?? 'silk';
let sound = pref('sound') !== 'off';
let state: View | undefined,
  practice: Room | undefined,
  qr = '',
  invite = '',
  timer = 0,
  toastTimer = 0;
let socket: WebSocket | undefined,
  retry = 0;
const id =
  pref('token') ||
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, '0')).join('');
save('token', id);
function notify(msg: string) {
  if (dialog.open) {
    let alert = dialog.querySelector('output');
    if (!alert) {
      alert = document.createElement('output');
      dialog.append(alert);
    }
    alert.textContent = msg;
    return;
  }
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2000);
}
function modal(html: string) {
  dialog.innerHTML = tool('close', 'close', '닫기') + html;
  if (!dialog.open) dialog.showModal();
}
function render() {
  const ticket = readTicket(localStorage, 'gostop');
  app.innerHTML = state
    ? state.game
      ? play(state, skin)
      : lobby(state, qr)
    : home(
        skin,
        sound,
        ticket && /^\d{6}$/.test(ticket.room) && Date.now() - ticket.savedAt < TTL ? ticket.room : '',
      );
}
async function presentPractice() {
  if (!practice) return;
  const v = practiceView(practice, id),
    before = state?.game;
  const steps = before && v.game && sequence(before, v.game);
  // 패의 이동 순서는 판정 과정이므로 OS의 애니메이션 설정과 관계없이 보여 준다.
  if (!steps || !before) {
    receive(v);
    return;
  }
  app.inert = true;
  clearTimeout(timer);
  try {
    await perform(app, play(v, skin), before, steps, skin, effect);
  } finally {
    app.inert = false;
    receive(v, true);
  }
}
function receive(v: View, animated = false) {
  const old = state?.game;
  const previous = new Map<number, DOMRect>();
  if (!animated && old && old.rev !== v.game?.rev) {
    for (const el of document.querySelectorAll<HTMLElement>('.felt [data-id]'))
      previous.set(Number(el.dataset.id), el.getBoundingClientRect());
  }
  state = v;
  gameMusic(!!v.game && (v.mode === 'normal' || v.host));
  if (v.code) {
    const url = base + '?room=' + v.code;
    if (url !== invite) {
      invite = url;
      history.replaceState({}, '', url);
      void QRCode.toDataURL(url, { width: 348, margin: 2 }).then((result) => {
        qr = result;
        if (!state?.game) render();
      });
    }
    saveTicket(
      localStorage,
      makeTicket({
        game: 'gostop',
        room: v.code,
        seat: v.me + 1,
        label: '고스톱',
        url: location.pathname + '?room=' + v.code,
        name: v.seats[v.me]?.name || '공용 판',
      }),
    );
  }
  if (
    old &&
    old.rev === v.game?.rev &&
    old.phase === v.game?.phase &&
    app.querySelector('.game') &&
    app.dataset.online === String(v.online)
  )
    return;
  app.dataset.online = String(v.online);
  render();
  if (v.game && (!old || old.round !== v.game.round)) {
    if (v.mode === 'normal' || v.host) warmVoice();
    hit(-0.6);
    hit(0, false, 0.09);
    hit(0.6, false, 0.18);
    const deck = app.querySelector('.pile')?.getBoundingClientRect();
    const deal = Array.from(app.querySelectorAll<HTMLElement>('.held,.stack .card'));
    const rects = deal.map((el) => el.getBoundingClientRect());
    deal.forEach((el, i) => {
      const rect = rects[i];
      const x = deck ? deck.x + deck.width / 2 - rect.x - rect.width / 2 : 0;
      const y = deck ? deck.y + deck.height / 2 - rect.y - rect.height / 2 : -70;
      el.animate(
        [
          { opacity: 0, translate: x + 'px ' + y + 'px', rotate: '-13deg', scale: 0.72 },
          { opacity: 1, offset: 0.22 },
          { translate: '0 -3px', rotate: '1deg', scale: 1.02, offset: 0.84 },
          { translate: '0 0', rotate: '0deg', scale: 1 },
        ],
        { duration: 360, delay: i * 25, fill: 'backwards', easing: 'cubic-bezier(.24,.66,.21,1)' },
      );
    });
  }
  if (old && v.game) {
    if (v.game.rev !== old.rev && v.game.round === old.round) {
      v.game.players.forEach((player, i) => {
        const prev = old.players[i];
        if (player.won.length <= prev.won.length) return;
        const seat = app.querySelector('.seat' + angle(v, i));
        const delta = score(player.won).total - score(prev.won).total;
        const target = seat?.querySelector(delta > 0 ? '.name b' : '.name');
        target?.animate(
          [
            { filter: 'brightness(1)' },
            { filter: 'brightness(1.7)', offset: 0.32 },
            { filter: 'brightness(1)' },
          ],
          { duration: 460, delay: animated ? 0 : 500 },
        );
        if (delta > 0 && target) {
          const pts = document.createElement('span');
          pts.className = 'points';
          pts.textContent = '+' + delta;
          target.append(pts);
          pts.animate(
            [
              { opacity: 0, translate: '0 4px' },
              { opacity: 1, translate: '0 -4px', offset: 0.24 },
              { opacity: 1, offset: 0.65 },
              { opacity: 0, translate: '0 -22px' },
            ],
            { duration: 940, delay: animated ? 0 : 510, fill: 'both' },
          ).onfinish = () => pts.remove();
        }
      });
    }
    if (v.game.rev !== old.rev && v.game.notes.length) notify(v.game.notes.join(' · '));
    if (v.mode === 'normal' || v.host)
      transition(old, v.game, skin, effect, angle(v, old.turn), previous, animated);
  }
  if (practice && v.game && v.game.phase !== 'end' && v.game.players[v.game.turn].bot) {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (practice && automate(practice)) void presentPractice();
    }, thinkTime(v.game));
  }
}
function reset(clear = true) {
  gameMusic(false);
  stopLine();
  clearTimeout(timer);
  clearTimeout(retry);
  socket?.close();
  socket = undefined;
  state = undefined;
  practice = undefined;
  qr = invite = '';
  dialog.close();
  if (clear) clearTicket(localStorage, 'gostop');
  history.replaceState({}, '', base);
  render();
}
const field = (name: string, placeholder: string, opts: string) =>
  `<input class="wide" aria-label="${placeholder}" name="${name}" placeholder="${placeholder}" required ${opts}>`;
function send(type: string, extra: Record<string, unknown> = {}) {
  const data = JSON.stringify({ type, id, ...extra });
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(data);
    return;
  }
  if (socket?.readyState === WebSocket.CONNECTING) return;
  const endpoint =
    import.meta.env.VITE_GOSTOP_WS || location.origin.replace(/^http/, 'ws') + '/bgw/gostop/ws';
  if (location.hostname.endsWith('.github.io') && !import.meta.env.VITE_GOSTOP_WS) {
    notify('실시간 방 서버가 설정되지 않았어요. 혼자 연습을 이용해 주세요.');
    return;
  }
  const ws = (socket = new WebSocket(endpoint));
  const timeout = setTimeout(() => {
    if (ws.readyState !== WebSocket.OPEN) ws.close();
  }, 7000);
  ws.onopen = () => {
    clearTimeout(timeout);
    ws.send(data);
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    if (state?.code) {
      notify('다시 연결하는 중…');
      retry = window.setTimeout(() => send('find', { code: state?.code }), 2200);
    } else notify('방 서버에 연결할 수 없어요. 혼자 연습은 가능해요.');
  };
  ws.onmessage = (e) => {
    if (socket !== ws) return;
    const msg = JSON.parse(e.data);
    if (msg.error) {
      notify(msg.error);
      return;
    }
    if (msg.missing && !state && dialog.open) {
      notify('방이 없거나 만료됐어요');
      return;
    }
    if (msg.missing || msg.closed || msg.replaced) {
      reset(!msg.replaced);
      notify(
        msg.missing
          ? '방이 없거나 만료됐어요'
          : msg.replaced
            ? '다른 화면에서 이어서 플레이합니다'
            : '방을 나왔어요',
      );
      return;
    }
    if (msg.view) {
      if (
        !state ||
        state.game?.round !== msg.view.game?.round ||
        (state.game?.phase !== 'end' && msg.view.game?.phase === 'end')
      )
        dialog.close();
      receive(msg.view);
    }
    if (msg.list) {
      modal(
        '<h2>진행 중인 방</h2>' +
          (msg.list
            .map(
              (r: Summary) =>
                `<div class="row"><b>${r.code}</b>${r.mode === 'table' ? '판깔기' : '일반'} · ${r.n}/${r.total}명 · ${r.round ? r.round + '판' : '대기'}<small>${Math.floor((Date.now() - r.active) / 60000)}분 전</small></div>`,
            )
            .join('') || '<p>진행 중인 방이 없어요.</p>'),
      );
    }
    if (msg.free) {
      const free: boolean[] = msg.free;
      modal(`<form data-form="seat" data-code="${msg.code}"><h2>${msg.code}번 방</h2><p>${msg.mode === 'table' ? '태블릿을 기준으로 앉은 방향을 골라 주세요.' : '빈자리를 골라 주세요.'}</p>
 ${field('nick', '내 이름', 'maxlength="6"')}<div class="modes">${free.map((f, i) => `<label><input required type="radio" name="seat" value="${i}" ${f ? '' : 'disabled'} ${i === free.indexOf(true) ? 'checked' : ''}><span>${positions[side(free.length, i)]}</span></label>`).join('')}</div>
 ${free.some(Boolean) ? '<button class="primary wide">입장하기</button>' : '빈자리가 없어요'}</form>`);
    }
  };
}
function settings() {
  if (state?.game && (state.mode === 'normal' || state.host)) warmVoice();
  const disconnected = state?.seats
    .map((s, i) => (s && !state!.online[i] ? btn('replace:' + i, s.name + ' · AI 교체', 'wide') : ''))
    .join('');
  modal(
    `<h2>환경 설정</h2><p>화투 스킨</p><div class="pair">${keys.map((k) => btn('skin:' + k, skins[k].name, skin === k ? 'on' : '')).join('')}</div><p>타격 효과</p><div class="pair">${(Object.keys(effects) as Effect[]).map((k) => btn('effect:' + k, effects[k].name, effect === k ? 'on' : '')).join('')}</div>${lineSettings()}${state?.mode === 'table' && !state.host ? '' : musicSettings()}<hr><div class="pair">${btn('sound', sound ? '소리 켜짐' : '소리 꺼짐')}${btn('full', '전체 화면')}${btn('help', '게임 방법')}</div>${state?.host ? disconnected : ''}`,
  );
}
function handle(cmd: string) {
  unlock(sound);
  const [key, value] = cmd.split(':');
  switch (key) {
    case 'music-preview':
      if (!sound) return notify('전체 소리를 먼저 켜 주세요.');
      if (dialog.querySelector<HTMLInputElement>('#music-volume')?.value === '0')
        return notify('배경음악 음량을 올려 주세요.');
      toggleMusicPreview();
      settings();
      break;
    case 'sample':
    case 'listen': {
      const sample = key === 'listen' ? 0 : Number(value);
      cardHit(sample);
      speakCard(sample, true);
      break;
    }
    case 'lines':
      toggleLines();
      settings();
      break;
    case 'album': {
      const focus = dialog.querySelector(':focus')?.getAttribute('aria-label');
      modal(album(skin, Number(value)));
      if (focus) dialog.querySelector<HTMLElement>(`.album [aria-label="${focus}"]`)?.focus();
      break;
    }
    case 'close':
      dialog.close();
      break;
    case 'normal':
    case 'table':
    case 'solo':
      modal(setup(key));
      break;
    case 'join':
      modal(
        '<form data-form="join"><h2>방 입장</h2>' +
          field('code', '방 번호 6자리', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6"') +
          '<button class="primary wide">자리 선택</button></form>',
      );
      break;
    case 'resume':
      send('find', { code: readTicket(localStorage, 'gostop')?.room });
      break;
    case 'master':
      modal(
        '<form data-form="master"><h2>진행 중인 방</h2>' +
          field('pin', '마스터 비밀번호', 'type="password" autocomplete="off"') +
          '<button class="primary wide">확인</button></form>',
      );
      break;
    case 'link':
      navigator.clipboard
        ?.writeText(invite)
        .then(() => notify('초대 링크를 복사했어요'))
        .catch(() => prompt('초대 링크', invite)) ?? prompt('초대 링크', invite);
      break;
    case 'start':
      if (practice) {
        start(practice);
        receive(practiceView(practice, id));
      } else send('start');
      break;
    case 'move':
      if (!state?.game || (socket && socket.readyState !== WebSocket.OPEN)) return;
      navigator.vibrate?.(16);
      if (practice) {
        if (!app.inert && act(practice.game!, 0, state.game.rev, value)) void presentPractice();
      } else send('act', { move: value, rev: state.game.rev });
      break;
    case 'replace':
      modal(
        '<h2>자리를 바꿀까요?</h2><p>이 참가자는 자리를 되찾을 수 없어요.</p>' +
          btn('swap:' + value, '교체', 'red wide'),
      );
      break;
    case 'swap':
      dialog.close();
      send('replace', { index: Number(value) });
      break;
    case 'leave':
      modal(
        '<h2>' +
          (practice ? '연습을 끝낼까요?' : state?.host ? '방을 닫을까요?' : '나갈까요?') +
          '</h2><p>' +
          (practice
            ? '연습 기록이 사라져요.'
            : state?.host
              ? '모든 사람의 게임이 종료돼요.'
              : '진행 중인 판은 AI가 이어받아요.') +
          '</p>' +
          btn('confirm', '종료', 'red wide'),
      );
      break;
    case 'confirm':
      if (!practice) send('leave');
      reset(!practice);
      break;
    case 'skin':
      skin = value as Skin;
      save('skin', skin);
      render();
      warmDeck(skin);
      if (dialog.open) settings();
      hit();
      break;
    case 'effect':
      effect = value as Effect;
      save('effect', effect);
      settings();
      hit(0, true);
      burst(effect, innerWidth / 2, innerHeight / 2, 0, true);
      break;
    case 'settings':
      settings();
      break;
    case 'full':
      if (document.fullscreenElement) void document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => notify('전체 화면을 지원하지 않아요'));
      break;
    case 'sound':
      stopLine();
      sound = !sound;
      save('sound', sound ? 'on' : 'off');
      unlock(sound);
      hit();
      render();
      if (dialog.open) settings();
      break;
    case 'help':
      endMusicPreview();
      modal(`<h2>고스톱 하는 법</h2>
 <p>일반 모드에서는 한 화면에서, 판깔기에서는 태블릿을 가운데 놓고 각자 폰을 가로로 들어요. 방 번호 또는 QR로 입장해요.</p>
 <h3>같은 달 맞추기</h3><p>손패를 누르거나 위로 밀면 더미에서 한 장을 자동으로 뒤집어요. 같은 달 바닥패가 2장이면 원하는 패를 골라요. 금색 테두리는 맞는 패예요.</p>
 <h3>점수와 고·스톱</h3><p>맞고는 7점, 고스톱은 3점부터 스톱으로 승리하거나 고로 계속해요. 삼광 3점(비삼광 2점), 사광 4점, 오광 15점. 홍단·청단·초단 각 3점, 고도리 5점. 열끗과 띠는 5장부터, 피는 10장부터 한 장당 1점씩 올라요.</p>
 <h3>네 명이 모이면</h3><p>선 다음부터 참가 여부를 정하고 마지막 후보가 남으면 광을 팔아요. 광이 없으면 무료로 쉬어요. 판이 끝나면 승자가 선이 돼요. 가상 머니는 음수도 허용해요.</p>
 <p>같은 달 3장이면 흔들기 또는 폭탄으로 배수를 올려요. 폭탄은 남은 두 차례에 손패 없이 뒤집을 수 있어요. 피박·광박·멍따는 각 2배, 고박은 대신 지불해요.</p><p>20분간 조작이 없으면 방과 기록이 모두 삭제돼요.</p>`);
      break;
    case 'score':
      modal(
        '<h2>현재 점수</h2>' +
          state!
            .game!.players.map((p) => {
              const q = score(p.won);
              return `<h3>${p.name} · ${q.total}점 · ${money(p.cash)}</h3><p>광 ${q.g} · 열끗 ${q.a} · 띠 ${q.b} · 피 ${q.p}<br>${Object.entries(
                q.points,
              )
                .map(([k, n]) => k + ' ' + n + '점')
                .join(' · ')}</p>`;
            })
            .join(''),
      );
      break;
  }
}
document.addEventListener('submit', (e) => {
  e.preventDefault();
  unlock(sound);
  const form = e.target as HTMLFormElement,
    f = new FormData(form),
    mode = form.dataset.form;
  const name = f.get('nick'),
    n = Number(f.get('people')),
    rules = { start: Number(f.get('start')), unit: Number(f.get('unit')), sale: Number(f.get('sale')) };
  if (mode === 'join') send('find', { code: f.get('code') });
  else if (mode === 'master') {
    send('master', { pin: f.get('pin') });
    form.reset();
  } else if (mode === 'seat') send('join', { name, i: Number(f.get('seat')), code: form.dataset.code });
  else if (mode === 'solo') {
    dialog.close();
    socket?.close();
    socket = undefined;
    practice = create('', id, '나', 'normal', n, rules);
    start(practice);
    receive(practiceView(practice, id));
  } else send('create', { mode, name, n, rules });
});
let active = 0;
document.addEventListener('click', (e) => {
  const cmd = (e.target as Element).closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
  if (cmd) handle(cmd);
  if (state?.code && Date.now() - active > 15000 && socket?.readyState === 1) {
    active = Date.now();
    send('active');
  }
});
let drag: { el: HTMLElement; y: number } | undefined;
document.addEventListener('pointerdown', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('.held[data-cmd]');
  if (el && !drag) {
    drag = { el, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  }
});
document.addEventListener('pointermove', (e) => {
  if (drag) drag.el.style.translate = '0 ' + Math.min(0, e.clientY - drag.y) + 'px';
});
document.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { el, y } = drag;
  drag = undefined;
  if (y - e.clientY > 32) {
    const skip = (e: Event) => e.stopPropagation();
    el.addEventListener('click', skip, { once: true });
    window.setTimeout(() => el.removeEventListener('click', skip), 300);
    handle(el.dataset.cmd!);
  }
  el.style.translate = '';
});
document.addEventListener('pointercancel', () => {
  if (drag) drag.el.style.translate = '';
  drag = undefined;
});
dialog.addEventListener('close', () => {
  stopLine();
  endMusicPreview();
});
dialog.addEventListener('input', (event) => {
  const el = event.target;
  if (!(el instanceof HTMLInputElement) || el.id !== 'music-volume') return;
  unlock(sound);
  musicVolume(el.valueAsNumber);
  dialog.querySelector('.music span')!.textContent = el.value + '%';
  const preview = dialog.querySelector('.music button');
  if (preview) preview.textContent = sound && el.valueAsNumber > 0 ? '정지' : '곡 듣기';
});
dialog.addEventListener('change', (event) => {
  const field = event.target;
  if (field instanceof HTMLSelectElement && field.matches('.speech select')) {
    setRegion(field.value);
    settings();
  }
  if (field instanceof HTMLSelectElement && field.matches('.album select')) handle('album:' + field.value);
});
render();
warmDeck(skin);
const code = params.get('room');
if (code && /^\d{6}$/.test(code)) send('find', { code });
