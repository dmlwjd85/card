import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mount } from './rooms';
const server = createServer(async (req, res) => {
  const path = (req.url ?? '').split('?')[0];
  if (path === '/card/') {
    res.writeHead(302, { location: 'https://dmlwjd85.github.io/card/' }).end();
    return;
  }
  if (path === '/' || path === '/card/gostop') {
    res.writeHead(302, { location: '/card/gostop/' }).end();
    return;
  }
  const file = path.replace(/^\/card\/gostop\//, '') || 'index.html';
  const types: Record<string, string> = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript',
    css: 'text/css',
    webp: 'image/webp',
    mp3: 'audio/mpeg',
    woff2: 'font/woff2',
    txt: 'text/plain; charset=utf-8',
  };
  try {
    if (!/^(assets\/)?[\w-]+\.\w+$/.test(file)) throw Error();
    const body = await readFile('dist/' + file);
    res
      .writeHead(200, { 'Content-Type': types[file.split('.').pop()!] || 'application/octet-stream' })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
});
mount(server);
server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
