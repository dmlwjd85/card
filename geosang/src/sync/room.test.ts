import { describe, expect, it } from 'vitest';
import { act, createGame } from '../game/engine';
import { publicView } from './room';

describe('남에게 보이는 판', () => {
  it('더미 순서와 몰래 찜한 카드는 숨긴다', () => {
    let g = createGame(
      [
        { id: 'a', name: 'A', bot: false },
        { id: 'b', name: 'B', bot: false },
      ],
      9,
    );
    const top = g.decks[2][0];
    g = act(g, 0, { type: 'reserve', tier: 3 }).state;
    const view = publicView(g);
    expect(view.players[0].reserved).toEqual(['h3']);
    expect(JSON.stringify(view)).not.toContain(top);
    expect(view.decks[2].every((x) => x === '?')).toBe(true);
    expect(view.decks[2].length).toBe(g.decks[2].length);
  });
});
