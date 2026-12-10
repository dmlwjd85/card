/**
 * 보드게임월드 공통 이어하기 표.
 * 이 기기가 어느 게임의 어느 방, 몇 번 자리에 앉아 있었는지만 브라우저에 기억한다.
 * 서버의 방 문서는 읽기만 하고 절대 고치지 않는다.
 * 자리를 되찾는 일(같은 사람인지 확인)은 각 게임의 서버 규칙(토큰·로그인)이 맡는다.
 */

export const TICKETS_KEY = 'bgw.resume.tickets.v1';
export const TICKET_MAX_AGE_MS = 3 * 60 * 60 * 1000; // 3시간

// 저장소에서 표 묶음(객체, 키=게임)을 읽는다. 깨졌으면 빈 묶음.
function readAll(storage) {
  try {
    const raw = storage.getItem(TICKETS_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

// 표가 약속한 모양인지 다시 검사한다.
function isValid(t) {
  if (!t || typeof t !== 'object' || t.v !== 1) return false;
  return makeTicket({ ...t, now: t.savedAt }) !== null;
}

// 입력을 검사해 표를 만든다. 하나라도 틀리면 null.
export function makeTicket(input) {
  if (!input || typeof input !== 'object') return null;
  const { game, seat, url } = input;
  if (typeof game !== 'string' || !/^[a-z0-9-]{1,20}$/.test(game)) return null;
  if (typeof input.label !== 'string') return null;
  const label = input.label.trim();
  if (label.length < 1 || label.length > 30) return null;
  if (typeof input.room !== 'string' && typeof input.room !== 'number') return null;
  const room = String(input.room).trim();
  if (room.length < 1 || room.length > 12) return null;
  if (!Number.isInteger(seat) || seat < 0 || seat > 99) return null;
  let name = typeof input.name === 'string' ? input.name.trim().slice(0, 20) : '';
  if (!name) name = `${seat + 1}번`;
  if (typeof url !== 'string') return null;
  if (!/^(\/|\.\/|https:\/\/|http:\/\/)/.test(url)) return null;
  if (url.toLowerCase().includes('javascript:')) return null;
  let phaseUrl = input.phaseUrl ?? null;
  if (phaseUrl !== null) {
    if (typeof phaseUrl !== 'string') return null;
    if (!/^(https:\/\/|http:\/\/127\.0\.0\.1|http:\/\/localhost)/.test(phaseUrl)) return null;
  }
  const endedPhases = Array.isArray(input.endedPhases) ? input.endedPhases.filter((p) => typeof p === 'string') : [];
  const now = input.now === undefined ? Date.now() : input.now;
  if (typeof now !== 'number' || !Number.isFinite(now)) return null;
  return { v: 1, game, label, room, seat, name, url, phaseUrl, endedPhases, savedAt: now };
}

// 표 하나를 저장한다(다른 게임 표는 그대로 둔다). 실패해도 예외를 던지지 않는다.
export function saveTicket(storage, ticket) {
  if (!storage || !ticket) return false;
  try {
    const map = readAll(storage);
    map[ticket.game] = ticket;
    storage.setItem(TICKETS_KEY, JSON.stringify(map));
    return true;
  } catch {
    return false;
  }
}

// 그 게임의 살아 있는 표를 읽는다. 잘못됐거나 오래됐으면 지우고 null.
export function readTicket(storage, game, now = Date.now()) {
  if (!storage) return null;
  const t = readAll(storage)[game];
  if (!t) return null;
  if (!isValid(t) || now - t.savedAt >= TICKET_MAX_AGE_MS || t.savedAt - now > 60000) {
    clearTicket(storage, game);
    return null;
  }
  return t;
}

// 살아 있는 표를 최근 순으로 모두 돌려준다.
export function listTickets(storage, now = Date.now()) {
  if (!storage) return [];
  return Object.keys(readAll(storage))
    .map((game) => readTicket(storage, game, now))
    .filter(Boolean)
    .sort((a, b) => b.savedAt - a.savedAt);
}

// 그 게임 표만 지운다. 묶음이 비면 키도 지운다.
export function clearTicket(storage, game) {
  if (!storage) return;
  try {
    const map = readAll(storage);
    delete map[game];
    if (Object.keys(map).length === 0) storage.removeItem(TICKETS_KEY);
    else storage.setItem(TICKETS_KEY, JSON.stringify(map));
  } catch {
    /* 저장소를 못 써도 게임은 계속한다 */
  }
}

// 공개 주소를 한 번 읽어 방 상태를 알아본다(읽기만 한다).
export async function checkTicket(ticket, fetchImpl, timeoutMs = 4000) {
  if (!ticket || !ticket.phaseUrl || typeof fetchImpl !== 'function') return 'unknown';
  let timer;
  try {
    const limit = new Promise((resolve) => {
      timer = setTimeout(() => resolve('unknown'), timeoutMs);
    });
    const work = (async () => {
      const res = await fetchImpl(ticket.phaseUrl, { cache: 'no-store' });
      if (!res || !res.ok) return 'unknown';
      const value = await res.json();
      if (value === null || value === undefined) return 'gone';
      if (typeof value === 'string' && ticket.endedPhases.includes(value)) return 'ended';
      return 'live';
    })();
    return await Promise.race([work, limit]);
  } catch {
    return 'unknown';
  } finally {
    clearTimeout(timer);
  }
}

// 표와 상태로 화면에 쓸 문구를 정한다.
export function resumeView(ticket, status) {
  if (!ticket) return { show: false, tone: 'none', title: '', detail: '', button: '', hint: '' };
  const seatText = ticket.name === `${ticket.seat + 1}번` ? `${ticket.seat + 1}번 자리` : `${ticket.seat + 1}번 ${ticket.name}`;
  const detail = `${ticket.label} · 방 ${ticket.room} · ${seatText}`;
  if (status === 'ended') return { show: true, tone: 'result', title: '게임이 끝났어요', detail, button: '🏆 결과 보기', hint: '끝난 게임의 결과를 볼 수 있어요.' };
  if (status === 'gone') return { show: false, tone: 'gone', title: '지난 방은 닫혔어요', detail: `${ticket.label} 방 ${ticket.room}은 이제 없어요.`, button: '', hint: '새로 입장해 주세요.' };
  if (status === 'live') return { show: true, tone: 'go', title: '하던 게임이 있어요', detail, button: '▶ 이어하기', hint: '누르면 내 자리로 바로 돌아가요.' };
  return { show: true, tone: 'check', title: '하던 게임이 있어요', detail, button: '▶ 이어하기', hint: '인터넷이 느리면 잠시 뒤 다시 눌러 주세요.' };
}
