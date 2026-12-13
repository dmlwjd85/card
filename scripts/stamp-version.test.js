import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkInstallable, resolveVersion, stampVersion } from './stamp-version.mjs';

const root = new URL('../', import.meta.url);

// Vite 가 만드는 dist 를 흉내 낸다: public/ 을 그대로 복사하고, index.html 의 /로 시작하는 주소 앞에 /card 를 붙인다.
function fakeDist() {
  const dist = mkdtempSync(join(tmpdir(), 'card-dist-'));
  cpSync(new URL('public/', root), dist, { recursive: true });
  const html = readFileSync(new URL('index.html', root), 'utf8').replace(/(href|src)="\//g, '$1="/card/');
  writeFileSync(join(dist, 'index.html'), html);
  return dist;
}

const pngSize = (file) => {
  const b = readFileSync(file);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', file);
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`;
};

test('버전은 커밋 번호 앞 7자리, 없으면 local- 로 시작한다', () => {
  assert.equal(resolveVersion({ GITHUB_SHA: '109E382ABCDEF0123456789ABCDEF0123456789A' }), '109e382');
  assert.match(resolveVersion({ GITHUB_SHA: '이상한 값' }), /^local-[a-z0-9]+$/);
});

test('버전을 새기면 화면·서비스 워커·version.json 이 같은 버전을 갖고 설치 검사를 통과한다', () => {
  const dist = fakeDist();
  try {
    assert.throws(() => checkInstallable(dist), /버전이 새겨지지/);
    stampVersion(dist, { version: 'abc1234', builtAt: '2026-12-13T14:10:00.000Z' });
    checkInstallable(dist);
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    assert.match(html, /<meta name="app-version" content="abc1234"/);
    assert.match(html, /<meta name="app-built" content="2026-12-13T14:10:00.000Z"/);
    assert.match(readFileSync(join(dist, 'sw.js'), 'utf8'), /const VERSION = 'abc1234';/);
    assert.deepEqual(JSON.parse(readFileSync(join(dist, 'version.json'), 'utf8')), { version: 'abc1234', builtAt: '2026-12-13T14:10:00.000Z' });
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('이상한 버전 값은 새기지 않는다', () => {
  const dist = fakeDist();
  try {
    assert.throws(() => stampVersion(dist, { version: "x'; alert(1)//", builtAt: '' }), /버전 값이 이상/);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('빠진 파일이 있으면 설치 검사가 알려 준다', () => {
  const dist = fakeDist();
  try {
    stampVersion(dist, { version: 'abc1234', builtAt: '2026-12-13T14:10:00.000Z' });
    rmSync(join(dist, 'icons/icon-512.png'));
    assert.throws(() => checkInstallable(dist), /icon-512\.png/);
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('앱 정보 파일의 아이콘은 적힌 크기 그대로이고, 범위는 /card/ 이다', () => {
  const m = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', root), 'utf8'));
  assert.equal(m.start_url, '/card/');
  assert.equal(m.scope, '/card/');
  assert.equal(m.display, 'standalone');
  for (const icon of m.icons) assert.equal(pngSize(new URL('public/' + icon.src, root)), icon.sizes, icon.src);
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  assert.equal(pngSize(new URL('public/icons/apple-touch-icon.png', root)), '180x180');
});

test('서비스 워커와 화면이 같은 저장소 이름 머리말을 쓴다', () => {
  const sw = readFileSync(new URL('public/sw.js', root), 'utf8');
  const tools = readFileSync(new URL('src/app-tools.js', root), 'utf8');
  const a = sw.match(/const PREFIX = '([^']+)'/)[1];
  const b = tools.match(/const CACHE_PREFIX = '([^']+)'/)[1];
  assert.equal(a, b);
});
