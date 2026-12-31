// 시끌벅적한 판의 대사를 사람마다 {이름: 글} 파일로 뽑는다. 쓰는 법: README의 "시끌벅적한 판 녹음"
import { mkdirSync, writeFileSync } from 'node:fs';
import { members, scriptOf } from '../src/banter.ts';

const out = process.argv[2] ?? 'voice-lines';
mkdirSync(out, { recursive: true });
for (const member of members) {
  const script = scriptOf(member);
  writeFileSync(`${out}/${member}.json`, JSON.stringify(script, null, 1));
  console.log(member, Object.keys(script).length + '줄');
}
