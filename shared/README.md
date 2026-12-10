# 보드게임월드 공통 이어하기 모듈 (`shared/resume-kit.js`)

게임 중 화면이 꺼지거나 새로고침·앱 전환으로 끊겨도, 다시 들어오면 **큰 "▶ 이어하기" 버튼 한 번**으로 원래 방·내 자리로 돌아오게 하는 공통 부품입니다.

## 하는 일과 안 하는 일
- 하는 일: 이 기기가 **어느 게임의 어느 방, 몇 번 자리**에 앉아 있었는지만 브라우저(localStorage)에 적어 둡니다. 3시간이 지나면 저절로 버립니다.
- 안 하는 일: 서버의 방 문서를 고치지 않습니다. 방이 아직 있는지 **공개 주소를 한 번 읽기만** 합니다.
- 자리를 되찾는 일(같은 사람인지 확인)은 **각 게임의 서버 규칙**(입장 표·로그인)이 맡습니다. 그래서 다른 학생 자리를 빼앗을 수 없습니다.

## 최소 사용법 (게임 3곳만 손보면 됩니다)
1. **자리에 앉을 때** 표를 남깁니다.
```js
import { makeTicket, saveTicket } from '../../shared/resume-kit.js';
saveTicket(localStorage, makeTicket({
  game: 'mafia',                 // 영문 소문자·숫자·- (게임마다 하나)
  label: '마피아 하우스',          // 화면에 보일 이름
  room: '1234', seat: 2, name: '하늘',
  url: '/bgw/mafia/?room=1234#play',          // 누르면 열 주소(내 자리로 가는 주소)
  phaseUrl: 'https://…/mafiaRooms/1234/public/phase.json', // 방 단계를 읽는 공개 주소(없으면 null)
  endedPhases: ['ended'],        // 이 값이면 "끝난 게임"
}));
```
2. **첫 화면에서** 방 상태를 확인해 카드를 보여 줍니다.
```js
import { readTicket, checkTicket, resumeView } from '../../shared/resume-kit.js';
const ticket = readTicket(localStorage, 'mafia');
if (ticket) {
  const status = await checkTicket(ticket, fetch);   // 'live' | 'ended' | 'gone' | 'unknown'
  const view = resumeView(ticket, status);           // { show, tone, title, detail, button, hint }
  // view.show가 참이면 큰 버튼(view.button)을 그리고, 누르면 ticket.url로 이동
  // status가 'gone'이면 clearTicket(localStorage, 'mafia') 로 지웁니다.
}
```
3. **나갈 때·끝났을 때** `clearTicket(localStorage, 'mafia')`.

여러 게임의 표를 한 번에 보려면 `listTickets(storage)`를 씁니다(허브 첫 화면이 이렇게 씁니다).

## 마피아 예시
`mafia/src/ui/resume-card.ts`(첫 화면 카드), `mafia/src/ui/player-view.ts`(자리 복귀·끊김 안내).

## 안전 규칙
- 표의 `url`은 `/`·`./`·`http(s)://`로 시작해야 하고 `javascript:`는 거절합니다.
- `phaseUrl`은 `https://` 또는 연습용 `http://127.0.0.1`·`http://localhost`만 허용합니다.
- 테스트: `node --test shared/resume-kit.test.js`

## 러시안 룰렛에 붙이려면
룰렛 방의 공개 단계 주소가 있어야 합니다. 이번에는 연결하지 않았고, 위 3단계를 룰렛의 자리 앉기·첫 화면·나가기에 넣으면 됩니다.
