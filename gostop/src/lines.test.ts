import { expect, it } from 'vitest';
import { lineFor, regions } from './lines';
import { kinds } from './cards';
it.each(regions)('%s 말투의 48장 대사를 모두 완성한다', (d) => {
  const lines = kinds.map((_, id) => lineFor(d, id));
  expect(new Set(lines).size).toBe(48);
  for (const line of lines) {
    expect(line).toMatch(/[가-힣]/);
    expect(line).not.toMatch(/@|undefined/);
  }
});
