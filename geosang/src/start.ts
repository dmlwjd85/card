import { THEME } from './theme';
import { boot } from './ui/app';
import '@fontsource/gowun-batang/400.css';
import '@fontsource/gowun-batang/700.css';
import { installStaleGuard } from './stale';
import './style.css';

/** 첫 화면 띄우기 (거상·대행수 공용) */
export function start(hero: string) {
  installStaleGuard();
  const rootStyle = document.documentElement.style;
  THEME.colors.forEach((c, i) => {
    rootStyle.setProperty(`--g${i}`, c.hex);
    rootStyle.setProperty(`--g${i}-ink`, c.ink);
  });
  rootStyle.setProperty('--g5', THEME.goldHex);
  rootStyle.setProperty('--g5-ink', '#fff3d6');
  document.title = THEME.title;
  rootStyle.setProperty('--hero', `url('${hero}')`);

  const root = document.querySelector<HTMLElement>('#app');
  if (root) boot(root);
}
