import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** 소리 장치 흉내: 몇 번 틀었는지, 멈췄는지 세어 본다 */
function installFakeAudio() {
  const log = { starts: 0, suspends: 0, resumes: 0, fetches: [] as string[] };
  class FakeParam {
    value = 0;
    setValueAtTime() {}
    linearRampToValueAtTime() {}
    cancelScheduledValues() {}
  }
  class FakeNode {
    gain = new FakeParam();
    connect(n: unknown) {
      return n;
    }
  }
  class FakeSource extends FakeNode {
    buffer: unknown = null;
    loop = false;
    start() {
      log.starts += 1;
    }
    stop() {}
  }
  class FakeContext {
    state: 'running' | 'suspended' = 'running';
    currentTime = 0;
    destination = new FakeNode();
    createGain() {
      return new FakeNode();
    }
    createBufferSource() {
      return new FakeSource();
    }
    createBuffer() {
      return {};
    }
    decodeAudioData() {
      return Promise.resolve({ duration: 10 });
    }
    suspend() {
      log.suspends += 1;
      this.state = 'suspended';
      return Promise.resolve();
    }
    resume() {
      log.resumes += 1;
      this.state = 'running';
      return Promise.resolve();
    }
  }
  const store = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g.window = { AudioContext: FakeContext };
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  g.fetch = (url: string) => {
    log.fetches.push(url);
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
  };
  return { log, store };
}

async function freshAudio() {
  vi.resetModules();
  return import('./audio');
}

describe('배경음악 겹침 막기', () => {
  let fake: ReturnType<typeof installFakeAudio>;
  beforeEach(() => {
    fake = installFakeAudio();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('같은 곡을 연달아 여러 번 불러도 한 번만 튼다', async () => {
    const a = await freshAudio();
    // 화면이 다시 그려질 때마다 불리는 상황: 첫 곡이 아직 불러오는 중에 또 부른다
    await Promise.all([a.playBgm('market'), a.playBgm('market'), a.playBgm('market')]);
    await a.playBgm('market');
    expect(fake.log.starts).toBe(1);
  });

  it('곡이 바뀌면 옛 곡 요청은 버리고 새 곡만 튼다', async () => {
    const a = await freshAudio();
    await Promise.all([a.playBgm('title'), a.playBgm('market')]);
    expect(fake.log.starts).toBe(1);
  });

  it('불러오는 중에 멈추면 곡이 뒤늦게 켜지지 않는다', async () => {
    const a = await freshAudio();
    const p = a.playBgm('market');
    a.stopBgm(0);
    await p;
    expect(fake.log.starts).toBe(0);
  });

  it('멈춘 뒤 같은 곡을 다시 부르면 다시 튼다', async () => {
    const a = await freshAudio();
    await a.playBgm('market');
    a.stopBgm(0);
    await a.playBgm('market');
    expect(fake.log.starts).toBe(2);
  });
});

describe('화면이 안 보이면 소리 멈추기', () => {
  let fake: ReturnType<typeof installFakeAudio>;
  beforeEach(() => {
    fake = installFakeAudio();
  });

  it('가려지면 멈추고, 돌아오면 이어서 튼다', async () => {
    const a = await freshAudio();
    a.unlockAudio();
    await a.playBgm('market');
    a.setPageHidden(true);
    expect(fake.log.suspends).toBe(1);
    a.setPageHidden(false);
    expect(fake.log.resumes).toBe(1);
  });

  it('소리를 꺼 둔 채 돌아오면 다시 켜지 않는다', async () => {
    const a = await freshAudio();
    a.unlockAudio();
    a.setSoundOn(false);
    a.setPageHidden(true);
    a.setPageHidden(false);
    expect(fake.log.resumes).toBe(0);
  });

  it('가려진 동안에는 효과음·말소리를 틀지 않는다', async () => {
    const a = await freshAudio();
    a.unlockAudio();
    await a.playBgm('market');
    a.setPageHidden(true);
    const before = fake.log.starts;
    await a.sfx('pick');
    expect(await a.voice('my_turn')).toBe(0);
    expect(fake.log.starts).toBe(before);
    expect(fake.log.resumes).toBe(0);
  });

  it('같은 상태를 거듭 알려도 한 번만 멈춘다', async () => {
    const a = await freshAudio();
    a.unlockAudio();
    a.setPageHidden(true);
    a.setPageHidden(true);
    expect(fake.log.suspends).toBe(1);
  });
});
