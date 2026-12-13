import test from 'node:test';
import assert from 'node:assert/strict';
import { compareVersion, detectPlatform, formatBuilt, installGuide } from './app-logic.js';

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK/11.2.0 (INAPP)',
  kakaoIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.2.0',
  winChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

test('기기와 브라우저를 가려낸다', () => {
  assert.deepEqual(detectPlatform(UA.iphoneSafari, 5), { os: 'ios', browser: 'safari' });
  assert.deepEqual(detectPlatform(UA.iphoneChrome, 5), { os: 'ios', browser: 'other' });
  assert.deepEqual(detectPlatform(UA.ipad, 5), { os: 'ios', browser: 'safari' });
  assert.deepEqual(detectPlatform(UA.macSafari, 0), { os: 'desktop', browser: 'safari' });
  assert.deepEqual(detectPlatform(UA.androidChrome, 5), { os: 'android', browser: 'chrome' });
  assert.deepEqual(detectPlatform(UA.samsung, 5), { os: 'android', browser: 'samsung' });
  assert.deepEqual(detectPlatform(UA.kakao, 5), { os: 'android', browser: 'inapp' });
  assert.deepEqual(detectPlatform(UA.kakaoIphone, 5), { os: 'ios', browser: 'inapp' });
  assert.deepEqual(detectPlatform(UA.winChrome, 0), { os: 'desktop', browser: 'chrome' });
  assert.deepEqual(detectPlatform(UA.winEdge, 0), { os: 'desktop', browser: 'edge' });
  assert.deepEqual(detectPlatform(UA.winFirefox, 0), { os: 'desktop', browser: 'firefox' });
  assert.deepEqual(detectPlatform(), { os: 'desktop', browser: 'other' });
});

test('어느 브라우저든 설치 안내에 제목과 순서가 있다', () => {
  for (const [name, ua] of Object.entries(UA)) {
    const guide = installGuide(detectPlatform(ua, name === 'macSafari' || name.startsWith('win') ? 0 : 5));
    assert.ok(guide.title.length > 0, name);
    assert.ok(guide.steps.length >= 2 && guide.steps.every((s) => s.length > 0), name);
  }
});

test('아이폰 Safari 안내는 공유 버튼과 홈 화면에 추가를 알려 준다', () => {
  const text = installGuide(detectPlatform(UA.iphoneSafari, 5)).steps.join(' ');
  assert.match(text, /공유 버튼/);
  assert.match(text, /홈 화면에 추가/);
});

test('카카오톡 안에서 열면 다른 브라우저로 열라고 알려 준다', () => {
  assert.match(installGuide(detectPlatform(UA.kakao, 5)).steps.join(' '), /다른 브라우저로 열기/);
});

test('버전을 견준다', () => {
  assert.equal(compareVersion('abc1234', { version: 'abc1234' }), 'same');
  assert.equal(compareVersion('abc1234', { version: 'def5678' }), 'new');
  assert.equal(compareVersion('dev', { version: 'def5678' }), 'unknown');
  assert.equal(compareVersion('', { version: 'def5678' }), 'unknown');
  assert.equal(compareVersion('abc1234', {}), 'unknown');
  assert.equal(compareVersion('abc1234', null), 'unknown');
  assert.equal(compareVersion('abc1234', { version: 7 }), 'unknown');
});

test('만든 시각을 우리말로 보여 준다', () => {
  assert.equal(formatBuilt('2026-12-13T14:10:00Z', 'Asia/Seoul'), '12월 13일 23:10');
  assert.equal(formatBuilt('2026-12-13T15:05:00Z', 'Asia/Seoul'), '12월 14일 00:05');
  assert.equal(formatBuilt('', 'Asia/Seoul'), '');
  assert.equal(formatBuilt('엉뚱한 값', 'Asia/Seoul'), '');
});
