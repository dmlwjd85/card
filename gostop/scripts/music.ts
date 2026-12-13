// 제작용 도구. 게임이나 빌드에서는 Google API를 호출하지 않는다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const prompt = 'scripts/lyria.txt';
const cli = process.env.GEMINI_API_BIN || 'gemini-api';

function main() {
  if (!args.length) {
    console.log(readFileSync(prompt, 'utf8'));
    return;
  }
  const generate = args.length === 1 && args[0] === '--generate';
  if (!generate && !(args.length === 2 && args[0] === '--import')) {
    throw Error('npm run music -- --generate 또는 npm run music -- --import 음원파일');
  }
  // 음량을 조절할 도구가 없으면 유료 요청 전에 중단한다.
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  const input = generate ? undefined : realpathSync(args[1]);
  mkdirSync('music-drafts', { recursive: true });
  const dir = mkdtempSync('music-drafts/lyria-');
  const raw = input ?? join(dir, 'original.mp3');
  if (generate) {
    execFileSync(cli, ['music', '-m', 'lyria-3.5', '-f', prompt, '--out', raw], { stdio: 'inherit' });
  }
  const output = join(dir, 'preview.mp3');
  execFileSync('ffmpeg', [
    '-v', 'error', '-nostdin', '-n', '-xerror', '-protocol_whitelist', 'file',
    '-i', raw, '-map', '0:a:0', '-map_metadata', '-1',
    '-af', 'loudnorm=I=-20.5:TP=-3:LRA=7', '-ar', '44100', '-ac', '2', '-b:a', '192k', output,
  ], { stdio: 'inherit' });
  console.log('미리 듣기용 MP3 저장 완료', output);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : '음원 제작 실패');
  process.exitCode = 1;
}
