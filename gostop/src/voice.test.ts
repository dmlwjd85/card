import { expect, it } from 'vitest';
import { cast } from './cast';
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
