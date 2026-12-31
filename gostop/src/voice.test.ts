import { expect, it } from 'vitest';
import { cast } from './cast';
import { members, scriptOf, table } from './banter';
import { markOf, openPack } from './pack';
import { regions } from './lines';
import { kinds } from './cards';
import { readFileSync } from 'node:fs';

it('지역별 목소리가 중복되지 않는다', () => {
  expect(new Set(regions.map((region) => cast[region][0])).size).toBe(regions.length);
});

it.each(regions)('%s 48장에 실제 음성 파일이 있다', (region) => {
  const unique = new Set<string>();
  kinds.forEach((_, id) => {
    const bytes = readFileSync(new URL(`./voice/${region}/${id}.mp3`, import.meta.url));
    expect(bytes.length).toBeGreaterThan(4096);
    expect(bytes.toString('ascii', 0, 3) === 'ID3' || (bytes.readUInt16BE() & 0xffe0) === 0xffe0).toBe(true);
    unique.add(bytes.toString('base64'));
  });
  expect(unique.size).toBe(kinds.length);
});

it('네 사람이 하는 말은 하나도 겹치지 않는다', () => {
  const all = members.flatMap((id) => Object.values(scriptOf(id)));
  expect(new Set(all).size).toBe(all.length);
  for (const id of members) expect(new Set(table[id].cards).size).toBe(kinds.length);
});

it.each(members)('%s 대사마다 그 글로 녹음한 소리가 있다', (id) => {
  const file = readFileSync(new URL(`./voice/party/${id}.bin`, import.meta.url));
  const pack = openPack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
  const script = scriptOf(id);
  expect(pack.names.sort()).toEqual(Object.keys(script).sort());
  for (const [name, text] of Object.entries(script)) {
    expect(pack.index[name][2], `${name}: ${text} (글을 고쳤으면 다시 녹음한다)`).toBe(markOf(text));
    expect(pack.bytes(name)!.byteLength).toBeGreaterThan(1500);
  }
});
