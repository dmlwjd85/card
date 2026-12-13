/** 조선 대행수: 판을 넘어 이어지는 내 기록 (이 기기에만 저장) */
const KEY = 'dhs-records';

export interface DhsRecords {
  /** 끝까지 한 판 수 */
  plays: number;
  /** 대행수에 오른 횟수 */
  wins: number;
  /** 도(특산물 색)마다 대행수에 오른 횟수 */
  byProv: Record<string, number>;
  /** 가장 빨리 대행수에 오른 바퀴 */
  best?: number;
  /** 지금까지 가장 높이 오른 신분 (0~3, 대행수는 4) */
  top: number;
  /** 마지막으로 적은 판 (같은 판을 두 번 세지 않게) */
  last?: number;
}

const empty = (): DhsRecords => ({ plays: 0, wins: 0, byProv: {}, top: 0 });

export function readRecords(): DhsRecords {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...(JSON.parse(raw) as Partial<DhsRecords>) } : empty();
  } catch {
    return empty();
  }
}

/** 끝난 판을 적는다. 새 기록이면 무엇이 새로운지 돌려준다 */
export function addRecord(game: { seed: number; won: boolean; prov?: number; round: number; rank: number }): { rec: DhsRecords; firstWin: boolean; bestRound: boolean } {
  const rec = readRecords();
  if (rec.last === game.seed) return { rec, firstWin: false, bestRound: false };
  rec.last = game.seed;
  rec.plays += 1;
  rec.top = Math.max(rec.top, game.won ? 4 : game.rank);
  let firstWin = false;
  let bestRound = false;
  if (game.won) {
    firstWin = rec.wins === 0;
    rec.wins += 1;
    if (game.prov !== undefined) rec.byProv[game.prov] = (rec.byProv[game.prov] ?? 0) + 1;
    if (rec.best === undefined || game.round < rec.best) {
      bestRound = rec.best !== undefined;
      rec.best = game.round;
    }
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(rec));
  } catch {
    /* 사생활 보호 모드 */
  }
  return { rec, firstWin, bestRound };
}
