import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { games } from './games.js';

test('게임 id는 겹치지 않는다', () => {
  const ids = games.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('열려 있는 게임은 주소가 있고, 준비 중인 자리는 주소가 없다', () => {
  for (const g of games) {
    if (g.ready) assert.match(g.href, /^\.\/[a-z0-9-]+\/$/);
    else assert.equal(g.href, '');
  }
});

test('목록에 쓴 그림 파일이 실제로 있다', () => {
  for (const g of games) for (const f of g.images) assert.ok(existsSync(new URL('../public/hub/' + f, import.meta.url)), f);
});

test('열려 있는 게임 폴더에 package.json이 있다', () => {
  for (const g of games.filter((x) => x.ready)) {
    const dir = g.href.replace(/^\.\//, '');
    assert.ok(JSON.parse(readFileSync(new URL('../' + dir + 'package.json', import.meta.url), 'utf8')).name);
  }
});

test('첫 화면은 실제 돈이 오가지 않는다고 밝힌다', () => {
  const html = readFileSync(new URL('./hub.js', import.meta.url), 'utf8');
  assert.match(html, /가상 점수/);
});
