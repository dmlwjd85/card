import { afterEach, expect, it, vi } from 'vitest';
import { duckMusic, gameMusic, musicMaster, musicVolume } from './music';

afterEach(() => vi.unstubAllGlobals());

it('게임이 갱신돼도 한 곡만 재생하고 대사와 음소거를 반영한다', async () => {
  const gain = {
    value: 0,
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
  };
  const source = { loop: false, connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
  const ctx = {
    currentTime: 0,
    createGain: () => ({ gain, connect: vi.fn() }),
    createBufferSource: () => source,
    decodeAudioData: async () => ({ duration: 80 }),
  };
  vi.stubGlobal('document', { hidden: false, addEventListener: vi.fn() });
  vi.stubGlobal('localStorage', { setItem: vi.fn() });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('music')),
  );
  musicMaster(ctx as unknown as AudioContext, true);
  gameMusic(true);
  await vi.waitFor(() => expect(source.start).toHaveBeenCalledOnce());
  expect(source.loop).toBe(true);
  gameMusic(true);
  expect(source.start).toHaveBeenCalledOnce();
  musicVolume(50);
  duckMusic(true);
  expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0.14, 0, 0.04);
  duckMusic(false);
  expect(gain.setTargetAtTime).toHaveBeenLastCalledWith(0.5, 0, 0.22);
  ctx.currentTime = 83;
  musicVolume(0);
  expect(source.stop).toHaveBeenCalledOnce();
  musicVolume(35);
  expect(source.start).toHaveBeenLastCalledWith(83, 3);
  gameMusic(false);
  expect(source.stop).toHaveBeenCalledTimes(2);
});
