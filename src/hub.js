import './hub.css';
import { games, imageUrl } from './games.js';

const card = (g) => {
  const imgs = g.images.map((f, i) => `<img src="${imageUrl(f)}" alt="" loading="lazy" decoding="async" style="--i:${i}" />`).join('');
  const inner = `<span class="stack n${g.images.length}">${imgs}</span>
    <span class="meta"><strong>${g.name}</strong><small>${g.blurb}</small></span>
    <span class="go">${g.ready ? '입장' : '준비 중'}</span>`;
  return g.ready
    ? `<a class="game ready" href="${g.href}" data-id="${g.id}">${inner}</a>`
    : `<div class="game soon" aria-disabled="true" data-id="${g.id}">${inner}</div>`;
};

document.getElementById('app').innerHTML = `
  <header class="top">
    <p class="eyebrow">CARD LOUNGE</p>
    <h1>카드게임 라운지</h1>
    <p class="sub">어른 취향으로 즐기는 카드게임 모음</p>
  </header>
  <section class="list" aria-label="게임 목록">${games.map(card).join('')}</section>
  <footer class="note">
    <p>실제 돈은 오가지 않습니다. 환전할 수 없는 가상 점수(전)만 사용합니다.</p>
    <p>어른 취향의 디자인과 정식 규칙(광박·피박 등)을 담았고, 학생용 보드게임월드와는 별개의 사이트입니다.</p>
  </footer>`;
