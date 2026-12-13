import { card, noble } from '../game/cards';
import type { GameState, LogEntry } from '../game/types';
import { THEME, gemName } from '../theme';
import { nobleName } from '../art';
import { closedWhy, court, provinceOf, RANK_NAMES, rumor, RUMOR_INFO } from '../game/daehaengsu';

function josaIGa(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code % 28 ? '이' : '가';
}

function josaEulReul(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code % 28 ? '을' : '를';
}

export function cardLabel(id: string): string {
  const c = card(id);
  const pts = c.points ? ` ${c.points}점` : '';
  return `${THEME.tierNames[c.tier - 1]} ${gemName(c.color)}${pts} ${THEME.cardWord}`;
}

export function logText(state: GameState, entry: LogEntry): string {
  const who = state.players[entry.seat]?.name ?? '?';
  switch (entry.kind) {
    case 'take': {
      const names = entry.gems.map(gemName);
      return `${who}: ${THEME.token} ${names.join('·')} 가져옴`;
    }
    case 'reserve':
      return `${who}: ${entry.card ? cardLabel(entry.card) : `${THEME.tierNames[entry.tier - 1]} 더미 맨 위`} ${THEME.reserveWord}${entry.gold ? ` (+${THEME.gold})` : ''}`;
    case 'buy': {
      return `${who}: ${cardLabel(entry.card)} ${THEME.buyWord}`;
    }
    case 'sell':
      return `${who}: ${entry.gems.map(gemName).join('·')} 팔아 ${THEME.gold} 1개`;
    case 'line':
      return `${who}: ${court(entry.court).title}에게 줄대기 (명성 +${entry.fame})`;
    case 'event': {
      const r = rumor(entry.card);
      return `장날 · ${RUMOR_INFO[r.kind].name}: ${RUMOR_INFO[r.kind].text(gemName(r.color))}`;
    }
    case 'tax':
      return `${who}: 관아 세금으로 ${THEME.token} ${entry.gems.length}개`;
    case 'discard':
      return `${who}: ${THEME.token} ${entry.gems.length}개 내려놓음`;
    case 'noble':
      return `귀인 ${nobleName(entry.noble)}${josaIGa(nobleName(entry.noble))} ${who}${josaEulReul(who)} 방문 (명성 +${noble(entry.noble).points})`;
    case 'pass':
      return `${who}: 할 수 있는 게 없어 넘김`;
    case 'last':
      return state.variant === 'daehaengsu'
        ? `${who}${josaIGa(who)} 육의전 추천을 받았어요! 이번 바퀴가 마지막이에요`
        : `${who}가 ${state.goal}점! 이번 바퀴가 마지막이에요`;
    case 'prov': {
      const pv = provinceOf(entry.color);
      return `${who}: ${pv.name}(${pv.town}) 상인으로 시작 · ${gemName(entry.color)} 1개 덜 내요`;
    }
    case 'closing':
      return state.goal === 0 ? `${closedWhy(state)}! 이번 바퀴가 마지막이에요` : `${entry.round}바퀴째, 임금께서 부르셨어요! 이번 바퀴를 끝으로 가장 이름난 상인을 대행수로 세워요`;
    case 'rank':
      return `${who}${josaIGa(who)} ${RANK_NAMES[entry.rank]}${entry.rank === 3 ? '가' : '이'} 되었어요!`;
    case 'start':
      return '봇짐 하나 메고 한양 장터에 섰어요. 보부상에서 대행수까지!';
    case 'hold':
      return `${who}${josaIGa(who)} 찜한 ${state.variant === 'daehaengsu' ? '계약' : '카드'} ${entry.left}장을 아직 들고 있어요. 다 처리할 때까지 한 바퀴 더!`;
    case 'drop':
      return `${who}: 찜한 ${cardLabel(entry.card)} 내려놓음`;
    case 'timeout':
      return `${who}의 시간이 다 돼서 자동으로 뒀어요`;
  }
}
