// 일부 Safari 버전에서는 접두사가 붙은 전체 화면 API만 제공한다.
type ScreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void | Promise<void>;
};
type ScreenRoot = HTMLElement & { webkitRequestFullscreen?: () => void | Promise<void> };

export function isFullscreen(doc: ScreenDocument = document) {
  return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function toggleFullscreen(notify: (message: string) => void, doc: ScreenDocument = document) {
  const root: ScreenRoot = doc.documentElement;
  const active = isFullscreen(doc);
  try {
    if (active) {
      const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen;
      if (!exit) return notify('브라우저의 뒤로 가기나 Esc로 전체 화면을 종료해 주세요.');
      await exit.call(doc);
    } else {
      const enter = root.requestFullscreen ?? root.webkitRequestFullscreen;
      if (!enter) return notify('전체 화면을 지원하지 않아요. 홈 화면에 추가해 앱으로 열어 보세요.');
      await enter.call(root);
    }
  } catch {
    notify(active ? '전체 화면을 종료하지 못했어요.' : '전체 화면을 열지 못했어요. 브라우저 권한을 확인해 주세요.');
  }
}
