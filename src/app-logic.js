// 앱으로 설치·업데이트 버튼의 판단 부분. 화면을 만지지 않는 순수 함수만 둔다. (테스트: app-logic.test.js)

// 지금 쓰는 기기와 브라우저를 알아낸다. ua 는 navigator.userAgent, touchPoints 는 navigator.maxTouchPoints.
export function detectPlatform(ua = '', touchPoints = 0) {
  const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|BAND\//i.test(ua);
  // 아이패드는 맥으로 자기를 소개하므로 터치 여부로 가려낸다.
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
  const android = /Android/i.test(ua);
  const os = ios ? 'ios' : android ? 'android' : 'desktop';
  let browser = 'other';
  if (inApp) browser = 'inapp';
  else if (ios) browser = /CriOS|FxiOS|EdgiOS|OPiOS|Whale/i.test(ua) ? 'other' : 'safari';
  else if (/SamsungBrowser/i.test(ua)) browser = 'samsung';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'firefox';
  else if (/Edg\//i.test(ua)) browser = 'edge';
  else if (/Chrome|Chromium|Whale/i.test(ua)) browser = 'chrome';
  else if (/Safari/i.test(ua)) browser = 'safari';
  return { os, browser };
}

// 설치 창을 바로 띄울 수 없는 브라우저에 보여 줄 안내. { title, steps[] }
export function installGuide({ os, browser }) {
  if (browser === 'inapp') {
    return {
      title: '다른 브라우저로 열어 주세요',
      steps: [
        '카카오톡·네이버 같은 앱 안에서 연 화면에서는 설치할 수 없습니다.',
        '화면의 메뉴(⋮ 또는 공유 버튼)에서 "다른 브라우저로 열기"를 누릅니다.',
        'Chrome이나 Safari에서 열리면 "앱으로 설치"를 다시 누릅니다.',
      ],
    };
  }
  if (os === 'ios') {
    return {
      title: '아이폰·아이패드에 설치하기',
      steps: [
        browser === 'safari'
          ? '화면 아래(아이패드는 위)의 공유 버튼(네모에서 화살표가 올라가는 모양)을 누릅니다.'
          : '주소창 옆의 공유 버튼을 누릅니다. 메뉴에 아래 항목이 없으면 Safari로 이 주소를 열어 주세요.',
        '목록을 내려 "홈 화면에 추가"를 누릅니다.',
        '오른쪽 위의 "추가"를 누르면 홈 화면에 아이콘이 생깁니다.',
      ],
    };
  }
  if (os === 'android') {
    if (browser === 'samsung') {
      return {
        title: '삼성 인터넷에서 설치하기',
        steps: ['아래 메뉴(≡)를 누릅니다.', '"현재 페이지 추가"를 누른 뒤 "홈 화면"을 고릅니다.', '"추가"를 누르면 홈 화면에 아이콘이 생깁니다.'],
      };
    }
    return {
      title: '안드로이드에 설치하기',
      steps: [
        '브라우저 메뉴(⋮)를 누릅니다.',
        '"홈 화면에 추가" 또는 "앱 설치"를 누릅니다.',
        '"설치"를 누르면 홈 화면에 아이콘이 생깁니다. 이미 설치했다면 홈 화면의 아이콘으로 열어 주세요.',
      ],
    };
  }
  if (browser === 'safari') {
    return {
      title: '맥 Safari에서 설치하기',
      steps: ['위쪽 메뉴에서 "파일"을 누릅니다(또는 공유 버튼).', '"Dock에 추가"를 누릅니다.', '"추가"를 누르면 Dock에 아이콘이 생깁니다.'],
    };
  }
  if (browser === 'firefox') {
    return {
      title: '이 브라우저에서는 설치가 어렵습니다',
      steps: ['Firefox에는 앱으로 설치하는 기능이 없을 수 있습니다.', 'Chrome이나 Edge에서 이 주소를 열고 "앱으로 설치"를 눌러 주세요.'],
    };
  }
  return {
    title: '컴퓨터에 설치하기',
    steps: [
      '주소창 오른쪽 끝의 설치 아이콘을 누르거나, 브라우저 메뉴(⋮)에서 "카드게임 라운지 설치"(또는 "앱으로 설치")를 고릅니다.',
      '"설치"를 누르면 바탕 화면이나 시작 메뉴에 아이콘이 생깁니다.',
      '이미 설치했다면 그 아이콘으로 열어 주세요. 메뉴가 안 보이면 Chrome이나 Edge에서 열어 주세요.',
    ],
  };
}

// 지금 화면의 버전(mine)과 서버의 최신 버전(latest: version.json 내용)을 견준다.
// 'new' 새 버전 있음, 'same' 최신, 'unknown' 알 수 없음(개발 중이거나 정보가 없음).
export function compareVersion(mine, latest) {
  const theirs = latest && typeof latest.version === 'string' ? latest.version : '';
  if (!theirs || !mine || mine === 'dev') return 'unknown';
  return theirs === mine ? 'same' : 'new';
}

// 만든 시각(ISO 문자열)을 "12월 13일 23:10"처럼 보여 준다. 알 수 없으면 빈 글자.
export function formatBuilt(iso, timeZone) {
  const d = new Date(iso || '');
  if (!iso || Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.month}월 ${p.day}일 ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}
