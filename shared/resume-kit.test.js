import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TICKETS_KEY, TICKET_MAX_AGE_MS, checkTicket, clearTicket, listTickets, makeTicket, readTicket, resumeView, saveTicket } from './resume-kit.js';

const mem = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const boom = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
const base = { game: 'mafia', label: ' 마피아 하우스 ', room: 1234, seat: 2, name: '', url: '/bgw/mafia/?room=1234#play', phaseUrl: 'https://x.test/p.json', endedPhases: ['ended', 5], now: 1000 };

test('표 만들기: 값을 자르고 빈 이름은 번호로 채운다', () => {
  const t = makeTicket(base);
  assert.deepEqual(t, { v: 1, game: 'mafia', label: '마피아 하우스', room: '1234', seat: 2, name: '3번', url: base.url, phaseUrl: base.phaseUrl, endedPhases: ['ended'], savedAt: 1000 });
});
test('표 만들기: 잘못된 입력은 거절한다', () => {
  assert.equal(makeTicket({ ...base, game: 'Mafia' }), null);
  assert.equal(makeTicket({ ...base, url: 'javascript:alert(1)' }), null);
  assert.equal(makeTicket({ ...base, phaseUrl: 'http://evil.com/x.json' }), null);
  assert.equal(makeTicket({ ...base, seat: 1.5 }), null);
  assert.equal(makeTicket({ ...base, now: NaN }), null);
});
test('저장하고 읽기: 다른 게임 표를 지우지 않는다', () => {
  const s = mem();
  assert.equal(saveTicket(s, makeTicket(base)), true);
  assert.equal(saveTicket(s, makeTicket({ ...base, game: 'rr', label: '룰렛' })), true);
  assert.equal(readTicket(s, 'mafia', 2000).room, '1234');
  assert.equal(readTicket(s, 'rr', 2000).label, '룰렛');
});
test('오래된 표와 미래 표는 지운다', () => {
  const s = mem();
  saveTicket(s, makeTicket(base));
  assert.equal(readTicket(s, 'mafia', 1000 + TICKET_MAX_AGE_MS), null);
  assert.equal(s.m.has(TICKETS_KEY), false);
  saveTicket(s, makeTicket({ ...base, now: 200000 }));
  assert.equal(readTicket(s, 'mafia', 1000), null);
});
test('목록은 최근 먼저, 오래된 것은 뺀다', () => {
  const s = mem();
  saveTicket(s, makeTicket({ ...base, now: 5000 }));
  saveTicket(s, makeTicket({ ...base, game: 'rr', label: '룰렛', now: 9000 }));
  saveTicket(s, makeTicket({ ...base, game: 'old', label: '옛', now: 1 }));
  assert.deepEqual(listTickets(s, 9500).map((t) => t.game), ['rr', 'mafia', 'old']);
  assert.deepEqual(listTickets(s, 7000 + TICKET_MAX_AGE_MS).map((t) => t.game), ['rr']);
});
test('지우기: 하나만 지우고 다 지우면 키도 사라진다', () => {
  const s = mem();
  saveTicket(s, makeTicket(base));
  saveTicket(s, makeTicket({ ...base, game: 'rr', label: '룰렛' }));
  clearTicket(s, 'mafia');
  assert.equal(readTicket(s, 'mafia', 2000), null);
  assert.ok(readTicket(s, 'rr', 2000));
  clearTicket(s, 'rr');
  assert.equal(s.m.has(TICKETS_KEY), false);
});
test('깨진 저장소에서도 예외 없이 동작한다', () => {
  const s = mem();
  s.m.set(TICKETS_KEY, '{깨짐');
  assert.equal(readTicket(s, 'mafia'), null);
  assert.deepEqual(listTickets(s), []);
  assert.equal(saveTicket(boom, makeTicket(base)), false);
  assert.equal(readTicket(boom, 'mafia'), null);
  assert.deepEqual(listTickets(boom), []);
  clearTicket(boom, 'mafia');
});
test('방 확인: 상태별 결과', async () => {
  const t = makeTicket(base);
  const ok = (v) => async () => ({ ok: true, json: async () => v });
  assert.equal(await checkTicket(makeTicket({ ...base, phaseUrl: null }), ok('night')), 'unknown');
  assert.equal(await checkTicket(t, ok(null)), 'gone');
  assert.equal(await checkTicket(t, ok('ended')), 'ended');
  assert.equal(await checkTicket(t, ok('night')), 'live');
  assert.equal(await checkTicket(t, async () => ({ ok: false, json: async () => 'night' })), 'unknown');
  assert.equal(await checkTicket(t, async () => { throw new Error('끊김'); }), 'unknown');
  assert.equal(await checkTicket(t, () => new Promise(() => {}), 30), 'unknown');
});
test('화면 문구', () => {
  const t = makeTicket({ ...base, name: '하늘' });
  assert.equal(resumeView(t, 'live').button, '▶ 이어하기');
  assert.equal(resumeView(t, 'live').detail, '마피아 하우스 · 방 1234 · 3번 하늘');
  assert.equal(resumeView(makeTicket(base), 'live').detail, '마피아 하우스 · 방 1234 · 3번 자리');
  assert.equal(resumeView(t, 'ended').button, '🏆 결과 보기');
  assert.equal(resumeView(t, 'unknown').hint, '인터넷이 느리면 잠시 뒤 다시 눌러 주세요.');
  const gone = resumeView(t, 'gone');
  assert.equal(gone.show, false);
  assert.equal(gone.detail, '마피아 하우스 방 1234은 이제 없어요.');
  assert.equal(resumeView(null, 'live').show, false);
});
