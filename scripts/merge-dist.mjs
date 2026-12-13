// 첫 화면(dist)과 각 게임(gostop/dist, geosang/dist)을 한 폴더로 합친다.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';

// 게임 폴더 이름과 화면에 보일 이름. 새 게임을 더하면 여기에 한 줄을 더한다.
const games = [
  ['gostop', '고스톱'],
  ['geosang', '조선의 거상'],
];

if (!existsSync('dist/index.html')) throw new Error('첫 화면 빌드(dist/index.html)가 없습니다.');
for (const [dir, name] of games) {
  if (!existsSync(`${dir}/dist/index.html`)) throw new Error(`${name} 빌드(${dir}/dist/index.html)가 없습니다.`);
  rmSync(`dist/${dir}`, { recursive: true, force: true });
  mkdirSync(`dist/${dir}`, { recursive: true });
  cpSync(`${dir}/dist`, `dist/${dir}`, { recursive: true });
}
cpSync('dist/index.html', 'dist/404.html');
console.log(`합치기 완료: dist/ 에 첫 화면과 ${games.map(([dir]) => `dist/${dir}/`).join(', ')} 이 있습니다.`);
