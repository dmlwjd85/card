import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../game/engine';
import { Referee, setTurnHold } from './table';

describe('장면 중엔 AI 차례 멈춤', () => {
  afterEach(() => {
    setTurnHold(() => false);
    vi.useRealTimers();
  });

  it('귀인 장면이 나오는 동안 AI는 두지 않고, 끝나면 이어서 둔다', () => {
    vi.useFakeTimers();
    let held = true;
    setTurnHold(() => held);
    const seats = [0, 1].map((i) => ({ id: `b${i}`, name: `b${i}`, bot: true, level: 1 as const }));
    const ref = new Referee(createGame(seats, 5), () => {}, 1000);
    vi.advanceTimersByTime(8000);
    expect(ref.state.log.length).toBe(0);
    held = false;
    vi.advanceTimersByTime(1500);
    expect(ref.state.log.length).toBeGreaterThan(0);
    ref.stop();
  });
});

describe('사람 차례 30초', () => {
  afterEach(() => vi.useRealTimers());

  it('시간이 다 되면 기록을 남기고 대신 둔다', () => {
    vi.useFakeTimers();
    const seats = [
      { id: 'me', name: '나', bot: false },
      { id: 'b', name: '토리', bot: true, level: 1 as const },
    ];
    const ref = new Referee(createGame(seats, 9, undefined, 0), () => {}, 1000, 30000);
    expect(ref.state.deadline).toBeGreaterThan(Date.now());
    vi.advanceTimersByTime(29000);
    expect(ref.state.log.length).toBe(0);
    vi.advanceTimersByTime(1500);
    expect(ref.state.log[0]).toEqual({ seat: 0, kind: 'timeout' });
    expect(ref.state.turn).toBe(1);
    expect(ref.state.deadline).toBeUndefined();
    ref.stop();
  });

  it('대행수 판과 튜토리얼(0)은 시간 제한이 없다', () => {
    const seats = [
      { id: 'me', name: '나', bot: false },
      { id: 'b', name: '토리', bot: true, level: 1 as const },
    ];
    const a = new Referee(createGame(seats, 9, undefined, 0, 'daehaengsu'), () => {}, 1000, 30000);
    const b = new Referee(createGame(seats, 9, undefined, 0), () => {}, 1000, 0);
    expect(a.state.deadline).toBeUndefined();
    expect(b.state.deadline).toBeUndefined();
    a.stop();
    b.stop();
  });
});
