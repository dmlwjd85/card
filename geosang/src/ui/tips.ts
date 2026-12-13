import { isDhsApp } from '../variant';

/** 대행수: 눌러서 보는 설명 풍선. 거상 화면에는 붙이지 않는다. */
const esc = (s: string) => s.replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);

export function tip(text: string): string {
  return isDhsApp() ? ` data-tip="${esc(text)}"` : '';
}

let open: { text: string; x: number; y: number; up: boolean } | null = null;

/** 풍선을 그 글 아래(자리가 없으면 위)에 띄운다 */
export function openTip(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const up = r.bottom + 160 > innerHeight && r.top > 160;
  open = { text: el.dataset.tip ?? '', x: Math.min(Math.max(r.left + r.width / 2, 12), innerWidth - 12), y: up ? r.top - 8 : r.bottom + 8, up };
}

export function closeTip(): boolean {
  const was = !!open;
  open = null;
  return was;
}

export function tipHtml(): string {
  if (!open) return '';
  const w = Math.min(300, innerWidth - 24);
  const left = Math.min(Math.max(open.x - w / 2, 12), innerWidth - 12 - w);
  const arrow = Math.min(Math.max(open.x - left, 16), w - 16);
  return `<div class="tip-pop${open.up ? ' up' : ''}" role="tooltip" style="left:${left}px;width:${w}px;${open.up ? `bottom:${innerHeight - open.y}px` : `top:${open.y}px`};--ax:${arrow}px">${esc(open.text)}</div>`;
}
