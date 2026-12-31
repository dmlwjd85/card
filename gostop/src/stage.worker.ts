import { run, setup, type Call } from './stage-core';

// 첫 소식으로 캔버스를 넘겨받고, 그다음부터는 그릴 것만 듣는다.
self.onmessage = (event: MessageEvent<{ canvas: OffscreenCanvas } | Call>) => {
  const data = event.data;
  if ('canvas' in data) setup(data.canvas, (busy) => self.postMessage(busy));
  else run(data);
};
