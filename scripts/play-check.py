# 배포된 사이트에서 고스톱 한 판(AI 상대)을 끝까지 진행하고 화면을 저장한다. 사용: python3 scripts/play-check.py [주소] [저장폴더]
import sys, time, re, glob
from playwright.sync_api import sync_playwright
base = sys.argv[1] if len(sys.argv) > 1 else 'https://dmlwjd85.github.io/card/'
out = sys.argv[2] if len(sys.argv) > 2 else 'shots'
import os; os.makedirs(out, exist_ok=True)
def run(name, vp, mobile):
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=(glob.glob('/home/box/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell') or [None])[-1])
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
        pg = ctx.new_page(); errs = []; fails = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('requestfailed', lambda r: fails.append(r.url))
        pg.on('response', lambda r: fails.append(str(r.status) + ' ' + r.url) if r.status >= 400 else None)
        pg.goto(base, wait_until='networkidle'); pg.wait_for_timeout(800)
        pg.screenshot(path=f'{out}/{name}-1-첫화면.png')
        pg.click('a[data-id=gostop]'); pg.wait_for_selector('[data-cmd=solo]'); pg.wait_for_timeout(800)
        pg.screenshot(path=f'{out}/{name}-2-고스톱홈.png')
        pg.click('[data-cmd=solo]'); pg.wait_for_selector('form[data-form=solo]'); pg.wait_for_timeout(300)
        pg.screenshot(path=f'{out}/{name}-3-연습설정.png')
        pg.click('form[data-form=solo] button.primary'); pg.wait_for_timeout(2500)
        pg.screenshot(path=f'{out}/{name}-4-판시작.png')
        t0 = time.time(); shot_mid = False; moves = 0; done = False
        while time.time() - t0 < 420:
            txt = pg.inner_text('body')
            if '다음 판' in txt: done = True; break
            for sel in ['[data-cmd="move:stop"]', '[data-cmd="move:go"]', '[data-cmd^="move:pick"]', '.held.match[data-cmd^="move:play"]', '[data-cmd^="move:play"]', '[data-cmd="move:stay"]']:
                el = pg.query_selector(sel)
                if el and el.is_enabled() and el.is_visible():
                    try: el.click(timeout=1500); moves += 1
                    except Exception: pass
                    break
            if moves == 6 and not shot_mid: pg.screenshot(path=f'{out}/{name}-5-진행중.png'); shot_mid = True
            pg.wait_for_timeout(600)
        pg.wait_for_timeout(1500)
        pg.screenshot(path=f'{out}/{name}-6-결과.png')
        print(name, '끝남' if done else '시간초과', '클릭', moves, '초', round(time.time() - t0), '오류', len(errs), errs[:3], '실패요청', fails[:5])
        res = pg.inner_text('body')[:300].replace('\n', ' | ')
        print(res)
        b.close()
run('phone', {'width': 390, 'height': 844}, True)
run('pc', {'width': 1280, 'height': 800}, False)
