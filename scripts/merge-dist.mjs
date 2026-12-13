// 첫 화면(dist)과 고스톱(gostop/dist)을 한 폴더로 합친다.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';

if (!existsSync('dist/index.html')) throw new Error('첫 화면 빌드(dist/index.html)가 없습니다.');
if (!existsSync('gostop/dist/index.html')) throw new Error('고스톱 빌드(gostop/dist/index.html)가 없습니다.');
rmSync('dist/gostop', { recursive: true, force: true });
mkdirSync('dist/gostop', { recursive: true });
cpSync('gostop/dist', 'dist/gostop', { recursive: true });
cpSync('dist/index.html', 'dist/404.html');
console.log('합치기 완료: dist/ 에 첫 화면과 dist/gostop/ 이 있습니다.');
