import { isFullscreen, toggleFullscreen } from './fullscreen';
import { timing } from './turn';
import { toggleMusicPreview, gameMusic, musicSettings, musicVolume, endMusicPreview } from './music';
import { reaction } from './reactions';
import {
  chime,
  lineSettings,
  nextOf,
  previewCard,
  readyCue,
  readyCards,
  seatPlates,
  seatVoices,
  setRegion,
  speakCard,
  speakCue,
  speakReaction,
  stopLine,
  stopPreview,
  toggleLines,
  warmVoice,
} from './voice';
import { thinkTime, styles, personalities } from './opponent';
import { perform, sequence } from './solo';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/east-sea-dokdo/400.css';
import './style.css';
import QRCode from 'qrcode';
import { clearTicket, makeTicket, readTicket, saveTicket } from '../../shared/resume-kit';
import { isJoker, month } from './cards';
import { act, tally, type Game } from './engine';
import { extraKeys, extras, usual, type Extra } from './rules';
import { bloom, cardHit, effects, finale, hit, readyWords, sampleEffect, sceneOf, type Effect } from './fx';
import { sfx, unlock } from './sound';
import { acts, clearStage, warmStage } from './stage';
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
import { album, angle, btn, home, keys, lobby, money, play, setup, syncFullscreenButtons, tool } from './ui';

const app = document.querySelector('main')!,
  dialog = document.querySelector('dialog')!,
  toast = document.querySelector<HTMLElement>('#toast')!;
const params = new URL(location.href).searchParams;
const base = location.origin + location.pathname;
const pref = (key: string) => localStorage.getItem('gs-' + key);
const save = (key: string, v: string) => localStorage.setItem('gs-' + key, v);
// 패 빛깔을 실제 화투에 맞춘 뒤 처음 열 때, 검은 바탕을 쓰던 기기도 한 번만 알아보기 쉬운 기본 패로 시작한다.
if (!pref('colors')) {
  save('colors', '1');
  if (pref('skin') === 'pearl') save('skin', 'ivory');
}
let skin: Skin = keys.find((k) => k === pref('skin')) ?? 'ivory';
let effect: Effect = (Object.keys(effects) as Effect[]).find((k) => k === pref('effect')) ?? 'auto';
let sound = pref('sound') !== 'off';
// 마지막에 고른 조커 장수를 기억한다. 처음에는 가장 흔한 두 장(쌍피와 쓰리피)이다.
let jokerCount = Number(pref('jokers') ?? 2);
let chosenExtras: Extra[] = pref('extras') === null ? usual : extraKeys.filter((k) => pref('extras')!.split(',').includes(k));
let state: View | undefined,
  practice: Room | undefined,
  qr = '',
  invite = '',
  timer = 0,
  toastTimer = 0;
const useCloud =
  !import.meta.env.VITE_GOSTOP_WS &&
  (location.hostname.endsWith('.github.io') || import.meta.env.VITE_GOSTOP_FIREBASE === '1');
let socket: WebSocket | import('./online').Online | undefined,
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
function syncFullscreen() {
  syncFullscreenButtons(isFullscreen());
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);

// 판을 통째로 갈지 않고 칸 안만 바꾼다. 넓은 판 바탕을 차례마다 새로 칠하지 않아도 된다.
function swap(next: Element) {
  const now = app.firstElementChild;
  const shape = (el: Element) => Array.from(el.children, (c) => c.className.split(' ')[0]).filter((c) => c !== 'finish');
  if (!now?.matches('.game') || !next.matches('.game') || String(shape(now)) !== String(shape(next))) {
    app.replaceChildren(next);
    return;
  }
  while (now.nextElementSibling) now.nextElementSibling.remove();
  now.className = next.className;
  now.setAttribute('data-rev', next.getAttribute('data-rev')!);
  now.querySelector(':scope > .finish')?.remove();
  const parts = Array.from(next.children);
  parts.forEach((part, i) => {
    if (part.matches('.finish')) now.append(part);
    else now.children[i].replaceChildren(...part.childNodes);
  });
}
function render() {
  if (state?.game && app.firstElementChild?.matches('.game')) {
    const next = document.createElement('div');
    next.innerHTML = play(state, skin);
    swap(next.firstElementChild!);
    syncFullscreen();
    return;
  }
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
  syncFullscreen();
}
let motion: { view: View; control: AbortController } | undefined;
let sending = false;
let outgoing: Animation | undefined;
let syncTimer = 0;

function launch(el: HTMLElement, phone: boolean) {
  // 이어서 밀어 올린다. 응답 전에는 바닥패와 점수를 그대로 둔다.
  const start = el.style.translate || '0 0';
  const frames = phone
    ? [
        { translate: start, opacity: 1 },
        { translate: '0 -120dvh', scale: 0.8, opacity: 0 },
      ]
    : [
        { translate: start },
        { translate: '0 calc(' + (parseFloat(start.split(' ')[1]) || 0) + 'px - 32%)', scale: 1.06 },
      ];
  return el.animate(frames, { duration: 225, fill: 'forwards', easing: 'cubic-bezier(.22,.56,.42,1)' });
}
// 손을 뗀 바로 그때 소리와 말이 나가야 빠르게 느껴진다. 판정과 화면 준비는 그다음이다.
let spokenRev = -1;
function feel(value: string, rev: number) {
  const phone = state?.mode === 'table';
  if (!value.startsWith('play')) {
    if (value.startsWith('pick')) sfx('pick', { gain: 1.4 });
    return;
  }
  sfx('throw');
  if (phone) return;
  const id = Number(value.slice(4));
  if (isJoker(id)) speakCue('joker', state!.me, nextOf(state!.game!));
  else speakCard(id, state!.me);
  spokenRev = rev;
}
function sendMove(value: string, rev: number) {
  sending = true;
  // 먼저 전송한다. 화면 효과, 이미지 디코딩이나 소리 준비가 끝날 때까지 기다리지 않는다.
  send('act', { move: value, rev });
  feel(value, rev);
  app.dataset.sending = 'true';
  const el = app.querySelector<HTMLElement>('[data-cmd="move:' + value + '"]');
  if (el) {
    el.classList.add('sending');
    if (el.matches('.held') && value.startsWith('play')) {
      outgoing = launch(el, state?.mode === 'table');
    }
  }
  syncTimer = window.setTimeout(() => {
    if (!sending || socket?.readyState !== WebSocket.OPEN) return;
    send('sync');
    syncTimer = window.setTimeout(() => {
      if (sending) socket?.close();
    }, 3000);
  }, 2500);
}

// 패가 움직이는 동안 손을 막는다. inert를 켜고 끄면 판 전체의 모양을 다시 계산하느라 느리고,
// 흔들리는 판에서는 풀어도 눌리지 않는 채로 남는 크롬이 있어 직접 막는다.
let locked = false;
function lock(on: boolean) {
  locked = on;
  app.ariaBusy = String(on);
}
const blocked = (e: Event) => locked && app.contains(e.target as Element);
function clearMotion() {
  motion?.control.abort();
  motion = undefined;
  lock(false);
}
function releaseMove(accepted = false) {
  clearTimeout(syncTimer);
  if (!accepted) outgoing?.cancel();
  outgoing = undefined;
  sending = false;
  delete app.dataset.sending;
  app.querySelectorAll('.sending').forEach((el) => el.classList.remove('sending'));
}
function presentPractice() {
  if (practice) void present(practiceView(practice, id));
}

// 같은 판 버전의 접속 알림은 재생 중인 동작을 되감지 않는다.
async function present(v: View) {
  const after = v.game;
  // 접속 정보만 달라졌다면 누르는 중인 손패와 전송 잠금을 유지한다.
  if (!motion && after && state?.game?.rev === after.rev && !v.pause) {
    receive(v);
    return;
  }
  if (motion && after && motion.view.game?.rev === after.rev) {
    motion.view = v;
    return;
  }
  if (motion) {
    // 느린 기기에서 정렬이 늦게 끝나도 방금 도착한 다음 투척은 보여 준다.
    const latest = motion.view;
    clearMotion();
    if (state?.game?.rev !== latest.game?.rev) receive(latest, true);
  }
  const before = state?.game;
  const phone = v.mode === 'table' && !v.host;
  const steps =
    before && after && !document.hidden && !dialog.open && (practice || v.pause)
      ? sequence(before, after)
      : undefined;
  const sentCard = outgoing?.effect instanceof KeyframeEffect ? outgoing.effect.target : null;
  const delay = v.pause ?? 0;
  releaseMove(!!steps && before?.turn === v.me);

  if (!steps && !delay) {
    receive(v);
    return;
  }
  // 도중 입장 시에는 최신 상태를 즉시 표시하고 남은 시간 동안만 조작을 막는다.
  if (!steps) receive(v);
  const current = { view: v, control: new AbortController() };
  motion = current;
  lock(true);
  clearTimeout(timer);
  clearTimeout(nudge);
  if (steps) readyWords(steps.events, skin);
  const wait = new Promise<void>((done) => window.setTimeout(done, delay));
  if (phone && steps && before) {
    const bar = app.querySelector('.bar');
    const { flipAt, gatherAt } = timing(before, steps);
    const stage = (at: number, label: string) => {
      if (!bar) return;
      const show = () => {
        if (motion === current) bar.textContent = before.players[before.turn].name + ' · ' + label;
      };
      if (!at) return show();
      const update = window.setTimeout(show, at);
      current.control.signal.addEventListener('abort', () => clearTimeout(update), { once: true });
    };
    if (steps.thrown.length) stage(0, '패를 내는 중');
    if (steps.draw >= 0) stage(flipAt, '더미 뒤집는 중');
    if (steps.won.length) stage(gatherAt, steps.won.length + '장 획득');
    for (const c of steps.thrown) {
      const held = app.querySelector<HTMLElement>('.held:has([data-id="' + c + '"])');
      if (held && effect !== 'calm') {
        const rect = held.getBoundingClientRect();
        bloom(
          c,
          rect.x + rect.width / 2,
          Math.max(rect.width, rect.y + rect.height * 0.36),
          rect.width,
          360,
        );
      }
      if (held && sentCard !== held) launch(held, true);
    }
  }
  let nextBoard: Element | undefined;
  try {
    if (steps && before && !phone)
      nextBoard = await perform(
        app,
        () => play(v, skin),
        before,
        after!,
        steps,
        skin,
        effect,
        { mine: v.me === before.turn, spoken: v.me === before.turn && spokenRev === before.rev },
        current.control.signal,
        wait,
      );
  } catch (err) {
    console.warn('패 이동을 마치고 현재 판으로 복귀합니다.', err);
  }
  await wait;
  if (motion !== current) return;
  motion = undefined;
  lock(false);
  if (steps || current.view !== v) receive(current.view, !!steps, current.view === v ? nextBoard : undefined);
  if (phone && after && after.turn === v.me && after.phase !== 'end') navigator.vibrate?.([18, 42, 18]);
}
function receive(v: View, animated = false, nextBoard?: Element) {
  const old = state?.game;
  state = v;
  if (!v.game && (v.mode === 'normal' || v.host)) warmVoice();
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
  if (old && old.rev === v.game?.rev && old.phase === v.game?.phase && app.querySelector('.game')) {
    if (app.dataset.online !== String(v.online)) {
      app.dataset.online = String(v.online);
      v.online.forEach((online, i) => {
        const label = app.querySelector('.seat' + angle(v, i) + ' .name');
        if (!label) return;
        const mark = label.querySelector('.offline');
        if (online) mark?.remove();
        else if (!mark) {
          const status = document.createElement('span');
          status.className = 'offline';
          status.textContent = '연결 끊김 ';
          label.prepend(status);
        }
      });
    }
    return;
  }
  dropLift();
  app.dataset.online = String(v.online);
  // 도착 좌표를 잰 DOM을 그대로 사용해 원화와 손패를 두 번 만들지 않는다.
  if (nextBoard) {
    swap(nextBoard);
    syncFullscreen();
  } else render();
  let show = 0;
  if (v.game && (!old || old.round !== v.game.round)) {
    if (v.mode === 'normal' || v.host) {
      // 방 번호로 자리마다 누구 목소리인지 정한다. 혼자 연습은 판을 열 때마다 바뀐다.
      if (!old) seatVoices(v.code ? Number(v.code) : practiceSeed, v.seats.length);
      seatPlates((seat) => state && app.querySelector('.seat' + angle(state, seat) + ' .name'));
      warmVoice();
      warmStage();
      // 총통이면 패를 펴자마자 끝나고, 나가리 다음이면 배판을 알린다.
      const lucky = v.game.notes.includes('총통');
      if (lucky) opening('chongtong', v.game.winner, 1500);
      else if (v.game.stake > 1) opening('baepan', v.game.turn, 500);
      else speakCue('deal', v.game.turn, v.game, 350);
      const result = app.querySelector<HTMLElement>('.finish');
      if (result) result.style.animationDelay = '3600ms';
    }
    // 판을 펴자마자 바닥에 있던 조커는 선의 피가 된다. 까닭을 모르면 이상해 보이니 알려 준다.
    const lead = v.game.players[v.game.lead];
    const gift = v.game.played.length ? [] : lead.won;
    if (gift.length && gift.every(isJoker)) notify(lead.name + ' · 바닥에 깔린 조커 ' + gift.length + '장을 가져갔어요');
    sfx('deal');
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
        const delta = tally(v.game!, player.won).total - tally(v.game!, prev.won).total;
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
    const notes = v.game.rev !== old.rev ? v.game.notes : [];
    // 글자 그림이 뜨는 화면에서는 같은 말을 알림으로 또 띄우지 않는다.
    if (notes.length && (effect === 'calm' || !(v.mode === 'normal' || v.host))) notify(notes.join(' · '));
    if (v.mode === 'normal' || v.host) show = ending(old, v);
  }
  // 내 차례가 돌아오면 짧은 소리로도 알린다.
  if (v.game && v.game.phase !== 'end' && v.game.turn === v.me && old && (old.turn !== v.me || old.round !== v.game.round)) sfx('turn', { gain: 1.5 });
  if (v.game && (v.mode === 'normal' || v.host)) wakeTurn(v);
  if (practice && v.game && v.game.phase !== 'end' && v.game.players[v.game.turn].bot) {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (practice && automate(practice)) void presentPractice();
    }, Math.max(show + 450, thinkTime(practice.game!)));
  }
}
// 판을 펴면서 한 번 크게 알린다.
function opening(word: 'chongtong' | 'baepan', seat: number, ms: number) {
  const { game } = state!;
  readyWords([{ kind: 'snatch', moment: 'end', word }], skin);
  speakCue(word, seat, game!, ms);
  sfx(word === 'chongtong' ? 'gwang' : 'set', { at: ms });
  if (effect === 'calm') return notify(word === 'chongtong' ? '총통' : '배판 ×' + game!.stake);
  window.setTimeout(() => {
    if (state?.game?.rev === game!.rev) acts.snatch(sceneOf(document, angle(state, seat)), word);
  }, ms);
}
let practiceSeed = 0;
let nudge = 0;
// 족보·고·스톱을 보여 주고 외친다. 보여 주는 데 걸리는 시간을 돌려준다.
function ending(old: Game, v: View) {
  const game = v.game!;
  if (game.rev !== old.rev + 1 || game.round !== old.round) return 0;
  const angles = v.seats.map((_, i) => angle(v, i));
  const { list, ms } = finale(old, game, effect, angles, skin);
  for (const h of list) if (h.cue) speakCue(h.cue, h.kind === 'nagari' ? game.lead : old.turn, game, h.at + 90);
  const last = list.at(-1);
  if (list.some((h) => h.kind === 'stop')) chime('lose', game.winner, game, ms + 610);
  else if (last?.kind === 'go') chime('dare', old.turn, game, last.at + 1200);
  else if (last?.kind === 'set') chime('wow', old.turn, game, last.at + 1290);
  speakReaction(reaction(old, game), old.turn);
  const result = app.querySelector<HTMLElement>('.finish');
  if (result) result.style.animationDelay = Math.max(850, ms + 250) + 'ms';
  return ms;
}
// 내 차례가 되면 손패의 말을 미리 풀어 두고, 오래 고민하면 옆 사람이 재촉한다.
function wakeTurn(v: View) {
  const game = v.game!;
  clearTimeout(nudge);
  if (game.phase === 'end') return;
  const mine = game.players[v.me]?.hand ?? [];
  readyCards(v.me, mine);
  if (game.turn === v.me && mine.some(isJoker)) readyCue('joker', v.me, nextOf(game));
  if (game.players[game.turn].bot) return;
  const wait = (again: number) => {
    nudge = window.setTimeout(() => {
      if (motion || state?.game?.rev !== game.rev) return;
      chime('hurry', game.turn, game, 0, 11 + again);
      if (!again) wait(1);
    }, again ? 16000 : 10000);
  };
  wait(0);
}
function reset(clear = true) {
  clearMotion();
  releaseMove();
  delete app.dataset.reconnecting;
  dropLift();
  gameMusic(false);
  stopLine();
  clearStage();
  clearTimeout(nudge);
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
let loading = false;
async function send(type: string, extra: Record<string, unknown> = {}) {
  const data = JSON.stringify({ type, id, ...extra });
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(data);
    return;
  }
  if (socket?.readyState === WebSocket.CONNECTING) return;
  const endpoint =
    import.meta.env.VITE_GOSTOP_WS || location.origin.replace(/^http/, 'ws') + '/card/gostop/ws';
  if (loading) return;
  loading = true;
  let ws: WebSocket | import('./online').Online;
  try {
    if (useCloud) notify('실시간 방에 연결하는 중…');
    ws = socket = useCloud ? new (await import('./online')).Online() : new WebSocket(endpoint);
  } catch {
    notify('네트워크 연결을 확인해 주세요.');
    return;
  } finally {
    loading = false;
  }
  const timeout = setTimeout(
    () => {
      if (ws.readyState !== WebSocket.OPEN) ws.close();
    },
    useCloud ? 18000 : 7000,
  );
  ws.onopen = () => {
    clearTimeout(timeout);
    ws.send(data);
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    if (state?.code) {
      releaseMove();
      app.dataset.reconnecting = 'true';
      notify('다시 연결하는 중…');
      retry = window.setTimeout(() => send('find', { code: state?.code }), 2200);
    } else notify('방 서버에 연결할 수 없어요. 혼자 연습은 가능해요.');
  };
  ws.onmessage = (e: { data: string }) => {
    if (socket !== ws) return;
    const msg = JSON.parse(e.data);
    if (msg.error) {
      releaseMove();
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
      delete app.dataset.reconnecting;
      void present(msg.view);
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
  warmStage();
  if (state?.game && (state.mode === 'normal' || state.host)) warmVoice();
  const disconnected = state?.seats
    .map((s, i) => (s && !state!.online[i] ? btn('replace:' + i, s.name + ' · AI 교체', 'wide') : ''))
    .join('');
  modal(
    `<h2>환경 설정</h2><p>화투 스킨</p><div class="pair effect-options">${keys.map((k) => btn('skin:' + k, skins[k].name, skin === k ? 'on' : '')).join('')}</div><p>타격 효과</p><div class="pair effect-options">${(Object.keys(effects) as Effect[]).map((k) => btn('effect:' + k, effects[k].name, effect === k ? 'on' : '')).join('')}</div>${lineSettings()}${state?.mode === 'table' && !state.host ? '' : musicSettings()}<hr><div class="pair">${btn('sound', sound ? '소리 켜짐' : '소리 꺼짐')}${btn('full', '전체 화면')}${btn('help', '게임 방법')}</div>${state?.host ? disconnected : ''}`,
  );
  syncFullscreen();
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
      if (key === 'sample') {
        const rect = dialog.querySelector('.sample [data-id="' + sample + '"]')?.getBoundingClientRect();
        if (rect) bloom(sample, rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width, 850);
      }
      cardHit(sample);
      previewCard(key === 'listen' ? Math.floor(Math.random() * 48) : sample);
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
      if (useCloud && key !== 'solo') void import('./online').then((m) => m.connect()).catch(() => {});
      modal(setup(key, jokerCount, chosenExtras));
      // 사람 수를 고르는 동안 목소리를 받아 두면 첫 패부터 말이 나온다.
      warmVoice();
      break;
    case 'join':
      if (useCloud) void import('./online').then((m) => m.connect()).catch(() => {});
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
      if (sending || locked || !state?.game || (socket && socket.readyState !== WebSocket.OPEN)) return;
      navigator.vibrate?.(16);
      if (practice) {
        const { rev } = state.game;
        feel(value, rev);
        const el = app.querySelector<HTMLElement>('[data-cmd="move:' + value + '"]');
        if (el?.matches('.held') && value.startsWith('play')) outgoing = launch(el, false);
        sending = true;
        // 손패가 먼저 날아오르게 한 장면을 내준 다음 판정하고 새 판을 짠다.
        requestAnimationFrame(() =>
          setTimeout(() => {
            sending = false;
            if (practice && !locked && act(practice.game!, 0, rev, value)) void presentPractice();
          }),
        );
      } else {
        sendMove(value, state.game.rev);
      }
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
      if (effect === 'auto')
        bloom(8, innerWidth / 2, innerHeight / 2, Math.min(innerWidth, innerHeight) * 0.21, 760);
      sampleEffect(effect);
      break;
    case 'settings':
      settings();
      break;
    case 'full':
      void toggleFullscreen(notify);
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
 <h3>조커</h3><p>방을 만들 때 조커를 몇 장 넣을지 골라요. 조커는 쌍피나 쓰리피로 치고 어느 달과도 짝이 맞지 않아요. 손에서 내면 내 피가 되고, 더미에서 한 장을 받아 한 번 더 내요. 더미에서 나오면 뒤집은 사람이 갖고 한 장 더 뒤집어요. 처음 바닥에 깔린 조커는 선이 가져가요.</p>
 <h3>점수와 고·스톱</h3><p>맞고는 7점, 고스톱은 3점부터 스톱으로 승리하거나 고로 계속해요. 삼광 3점(비삼광 2점), 사광 4점, 오광 15점. 홍단·청단·초단 각 3점, 고도리 5점. 열끗과 띠는 5장부터, 피는 10장부터 한 장당 1점씩 올라요.</p>
 <h3>네 명이 모이면</h3><p>선 다음부터 참가 여부를 정하고 마지막 후보가 남으면 광을 팔아요. 광이 없으면 무료로 쉬어요. 판이 끝나면 승자가 선이 돼요. 가상 머니는 음수도 허용해요.</p>
 <p>같은 달 3장이면 흔들기 또는 폭탄으로 배수를 올려요. 폭탄은 남은 두 차례에 손패 없이 뒤집을 수 있어요. 피박·광박·멍따는 각 2배, 고박은 대신 지불해요.</p><h3>특별 규칙</h3><p>방을 만들 때 켜고 꺼요. 돈을 주고받는 규칙은 나는 점수(맞고 7점, 고스톱 3점)를 기준으로 셈해요.</p><p>${extraKeys.map((k) => '<b>' + extras[k].name + '</b> ' + extras[k].detail).join('<br>')}</p><p>20분간 조작이 없으면 방과 기록이 모두 삭제돼요.</p>`);
      break;
    case 'score':
      modal(
        '<h2>현재 점수</h2>' +
          state!
            .game!.players.map((p) => {
              const q = tally(state!.game!, p.won);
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
    rules = {
      start: Number(f.get('start')),
      unit: Number(f.get('unit')),
      sale: Number(f.get('sale')),
      firstBot: styles.find((k) => k === f.get('firstBot')),
      jokers: Number(f.get('jokers')),
      extras: extraKeys.filter((k) => f.getAll('extra').includes(k)),
    };
  if (f.has('jokers')) {
    save('jokers', String((jokerCount = rules.jokers)));
    save('extras', (chosenExtras = rules.extras).join());
  }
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
    practiceSeed = Math.floor(Math.random() * 4);
    start(practice);
    receive(practiceView(practice, id));
  } else send('create', { mode, name, n, rules });
});
// 잠든 폰이 돌아오면 게임을 건드리지 않는 조회로 최신 판만 받는다.
document.addEventListener('visibilitychange', () => {
  if (!state?.code) return;
  if (document.hidden) {
    stopLine();
    return;
  }
  if (socket?.readyState === WebSocket.OPEN) send('sync');
  else if (!socket || socket.readyState === WebSocket.CLOSED) {
    clearTimeout(retry);
    send('find', { code: state.code });
  }
});
let active = 0;
document.addEventListener('click', (e) => {
  const cmd = blocked(e) ? '' : (e.target as Element).closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
  if (cmd) handle(cmd);
  if (!cmd?.startsWith('move:') && state?.code && Date.now() - active > 15000 && socket?.readyState === 1) {
    active = Date.now();
    send('active');
  }
});
let drag: { el: HTMLElement; x: number; y: number; finger: number } | undefined;
function dropLift() {
  if (drag) {
    drag.el.classList.remove('lifted');
    drag.el.style.translate = '';
    drag.el.style.rotate = '';
    drag = undefined;
    app.querySelectorAll('.target').forEach((el) => el.classList.remove('target'));
  }
}
document.addEventListener('pointerdown', (e) => {
  if (blocked(e)) return;
  const el = (e.target as Element).closest<HTMLElement>('.held[data-cmd]');
  if (el && !drag && !sending && e.isPrimary && e.button === 0) {
    drag = { el, x: e.clientX, y: e.clientY, finger: e.pointerId };
    el.setPointerCapture(e.pointerId);
    el.classList.add('lifted');
    sfx('pick');
    const id = Number(el.querySelector<HTMLElement>('.card')?.dataset.id);
    for (const target of app.querySelectorAll<HTMLElement>('.floor .card')) {
      if (month(Number(target.dataset.id)) === month(id)) target.classList.add('target');
    }
  }
});
document.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.finger) return;
  const dx = Math.max(-30, Math.min(30, (e.clientX - drag.x) * 0.38));
  drag.el.style.translate = dx + 'px ' + Math.min(0, e.clientY - drag.y) + 'px';
  drag.el.style.rotate = dx * 0.18 + 'deg';
});
document.addEventListener('pointerup', (e) => {
  if (!drag || drag.finger !== e.pointerId) return;
  const { el, x, y } = drag;
  const tap = Math.hypot(e.clientX - x, e.clientY - y) <= 32;
  if ((tap || y - e.clientY > 32) && el.isConnected) {
    handle(el.dataset.cmd!);
  }
  // 터치 후 생성되는 click은 무시한다. 키보드 입력은 click으로 처리한다.
  if (el.isConnected) {
    const skip = (e: MouseEvent) => {
      if (e.detail) e.stopPropagation();
    };
    el.addEventListener('click', skip, { once: true });
    window.setTimeout(() => el.removeEventListener('click', skip), 300);
  }
  dropLift();
});
document.addEventListener('pointercancel', (e) => {
  if (e.pointerId === drag?.finger) dropLift();
});
window.addEventListener('blur', dropLift);
dialog.addEventListener('close', () => {
  stopPreview();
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
  if (field instanceof HTMLInputElement && field.name === 'extra')
    dialog.querySelector('.extras summary b')!.textContent = dialog.querySelectorAll('.extras input:checked').length + '개 켜짐';
  if (field instanceof HTMLSelectElement && field.name === 'firstBot') {
    const key = styles.find((k) => k === field.value);
    dialog.querySelector('.strategy')!.textContent = key
      ? personalities[key].detail
      : '빈자리는 서로 다른 성향의 AI가 맡아요.';
  }
  if (field instanceof HTMLSelectElement && field.matches('.speech select')) {
    setRegion(field.value);
    settings();
  }
  if (field instanceof HTMLSelectElement && field.matches('.album select')) handle('album:' + field.value);
});
render();
warmDeck(skin);
// 첫 손길에 소리 장치를 깨워 두면 방을 고르는 동안 효과음이 모두 풀린다.
document.addEventListener('pointerdown', () => unlock(sound), { once: true });
const code = params.get('room');
if (code && /^\d{6}$/.test(code)) send('find', { code });
// 첫 화면을 다 그린 뒤 한가할 때 목소리를 받아 둔다. 자료를 아끼는 기기에서는 판을 고를 때 받는다.
else if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData)
  addEventListener('load', () => window.setTimeout(warmVoice, 1200), { once: true });
