// 합친 사이트(dist)에 이번 배포의 버전을 새기고, 앱으로 설치에 필요한 파일이 다 있는지 검사한다.
// "업데이트" 버튼은 화면에 새겨진 버전과 dist/version.json 을 견주어 새 버전이 있는지 안다.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// 버전은 커밋 번호 앞 7자리. GitHub Actions 에서는 GITHUB_SHA, 내 컴퓨터에서는 git 에서 읽는다.
export function resolveVersion(env = process.env) {
  let sha = (env.GITHUB_SHA || '').trim();
  if (!sha) {
    try {
      sha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = '';
    }
  }
  return /^[0-9a-f]{7,40}$/i.test(sha) ? sha.slice(0, 7).toLowerCase() : `local-${Date.now().toString(36)}`;
}

const replaceOnce = (text, pattern, replacement, what) => {
  if (!pattern.test(text)) throw new Error(`버전을 새길 자리(${what})를 찾지 못했습니다.`);
  return text.replace(pattern, replacement);
};

export function stampVersion(dist, { version, builtAt }) {
  if (!/^[\w.-]+$/.test(version)) throw new Error(`버전 값이 이상합니다: ${version}`);
  const htmlPath = join(dist, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  html = replaceOnce(html, /(<meta\s+name="app-version"\s+content=")[^"]*(")/, `$1${version}$2`, 'index.html 의 app-version');
  html = replaceOnce(html, /(<meta\s+name="app-built"\s+content=")[^"]*(")/, `$1${builtAt}$2`, 'index.html 의 app-built');
  writeFileSync(htmlPath, html);

  const swPath = join(dist, 'sw.js');
  const sw = replaceOnce(readFileSync(swPath, 'utf8'), /const VERSION = '[^']*';/, `const VERSION = '${version}';`, 'sw.js 의 VERSION');
  writeFileSync(swPath, sw);

  writeFileSync(join(dist, 'version.json'), JSON.stringify({ version, builtAt }) + '\n');
}

// 앱으로 설치에 필요한 것이 dist 에 다 들어 있는지 본다. 빠진 것이 있으면 배포 전에 멈춘다.
export function checkInstallable(dist, base = '/card/') {
  const problems = [];
  const need = (file) => existsSync(join(dist, file)) || (problems.push(`${file} 이(가) 없습니다.`), false);
  if (need('index.html')) {
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    if (!html.includes(`rel="manifest" href="${base}manifest.webmanifest"`)) problems.push('index.html 에 앱 정보 파일(manifest) 연결이 없습니다.');
    if (!html.includes(`href="${base}icons/apple-touch-icon.png"`)) problems.push('index.html 에 아이폰용 아이콘 연결이 없습니다.');
    if (/name="app-version"\s+content="(dev)?"/.test(html)) problems.push('index.html 에 버전이 새겨지지 않았습니다.');
  }
  if (need('manifest.webmanifest')) {
    const m = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'));
    for (const key of ['name', 'short_name', 'start_url', 'scope', 'display', 'icons']) if (!m[key]) problems.push(`manifest 에 ${key} 이(가) 없습니다.`);
    if (m.start_url !== base || m.scope !== base) problems.push(`manifest 의 start_url·scope 는 ${base} 이어야 합니다.`);
    const sizes = new Set();
    for (const icon of m.icons || []) {
      sizes.add(icon.sizes);
      need(icon.src);
    }
    for (const s of ['192x192', '512x512']) if (!sizes.has(s)) problems.push(`manifest 에 ${s} 아이콘이 없습니다.`);
  }
  need('icons/apple-touch-icon.png');
  if (need('sw.js') && /const VERSION = 'dev';/.test(readFileSync(join(dist, 'sw.js'), 'utf8'))) problems.push('sw.js 에 버전이 새겨지지 않았습니다.');
  if (need('version.json') && !JSON.parse(readFileSync(join(dist, 'version.json'), 'utf8')).version) problems.push('version.json 에 버전이 없습니다.');
  if (problems.length) throw new Error('앱으로 설치 검사 실패:\n- ' + problems.join('\n- '));
}
