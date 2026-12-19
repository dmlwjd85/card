import { expect, it, vi } from 'vitest';
import { defaults } from './engine';
import { isFullscreen, toggleFullscreen } from './fullscreen';
import { create, practiceView, start } from './room';
import { home, lobby, play } from './ui';

it('첫 화면, 대기실, 대국과 정산에 전체 화면 바로 가기를 하나씩 표시한다', () => {
  const room = create('123456', 'me', '나', 'normal', 2, defaults);
  const screens = [home('ivory', true, ''), lobby(practiceView(room, 'me'), '')];
  start(room);
  screens.push(play(practiceView(room, 'me'), 'ivory'));
  room.game!.phase = 'end';
  room.game!.winner = -1;
  screens.push(play(practiceView(room, 'me'), 'ivory'));
  for (const html of screens) {
    expect(html.match(/data-cmd="full"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="전체 화면"');
  }
});

it.each([
  ['requestFullscreen', 'fullscreenElement', 'exitFullscreen'],
  ['webkitRequestFullscreen', 'webkitFullscreenElement', 'webkitExitFullscreen'],
])('문서 전체에 %s을 요청하고 브라우저 상태에 따라 종료한다', async (request, element, exit) => {
  const enter = vi.fn(), leave = vi.fn(), notify = vi.fn();
  const root = { [request]: enter };
  const doc = { documentElement: root, [exit]: leave } as unknown as Document;
  await toggleFullscreen(notify, doc);
  expect(enter).toHaveBeenCalledOnce();
  expect(isFullscreen(doc)).toBe(false);
  Object.assign(doc, { [element]: root });
  expect(isFullscreen(doc)).toBe(true);
  await toggleFullscreen(notify, doc);
  expect(leave).toHaveBeenCalledOnce();
  expect(notify).not.toHaveBeenCalled();
});

it('전체 화면 미지원, 진입 거절 및 종료 실패를 사용자에게 알린다', async () => {
  const notify = vi.fn();
  const doc = { documentElement: {} } as Document;
  await toggleFullscreen(notify, doc);
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining('홈 화면'));
  doc.documentElement.requestFullscreen = async () => { throw new Error('denied'); };
  await toggleFullscreen(notify, doc);
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining('열지 못했어요'));
  Object.assign(doc, { fullscreenElement: doc.documentElement, exitFullscreen: () => { throw new Error('denied'); } });
  await toggleFullscreen(notify, doc);
  expect(notify).toHaveBeenLastCalledWith(expect.stringContaining('종료하지 못했어요'));
});
