import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshImport, isChunkLoadError, reloadOnceForNewVersion } from './stale';

function fakeBrowser() {
  const store = new Map<string, string>();
  const reload = vi.fn();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal('location', { reload });
  return reload;
}

afterEach(() => vi.unstubAllGlobals());

describe('새 배포 뒤 옛 화면 되살리기', () => {
  it('조각 파일을 못 받은 오류만 알아본다', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/firebase-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('permission_denied'))).toBe(false);
  });

  it('30초 안에는 한 번만 새로 불러온다', () => {
    const reload = fakeBrowser();
    expect(reloadOnceForNewVersion()).toBe(true);
    expect(reloadOnceForNewVersion()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('조각 파일 오류면 새로 불러오고, 다른 오류는 그대로 던진다', async () => {
    const reload = fakeBrowser();
    void freshImport(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
    await new Promise((r) => setTimeout(r, 10));
    expect(reload).toHaveBeenCalledTimes(1);
    await expect(freshImport(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(freshImport(() => Promise.resolve(7))).resolves.toBe(7);
  });
});
