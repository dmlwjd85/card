# 패의 그림은 그대로 두고 빛깔만 실제 화투에 맞춘다: 흰 바탕, 붉은 테, 검은 잎과 줄기, 빨강·노랑 꽃과 짐승.
#   python3 recolor.py <원래 그림 폴더(ivory 등이 든 곳)> <결과 폴더> [스킨 ...]
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as N


def st(x, a, b): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)


def hsv(a):
    mx = a.max(-1); mn = a.min(-1); d = np.maximum(mx-mn, 1e-6); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, (g-b)/d % 6, np.where(mx == g, (b-r)/d+2, (r-g)/d+4))*60; return h, np.where(mx > 0, (mx-mn)/np.maximum(mx, 1e-6), 0), mx


def ramp(L, *stops):
    p = [s[0] for s in stops]; return np.stack([np.interp(L, p, [int(s[1][i:i+2], 16)/255 for s in stops]) for i in (1, 3, 5)], -1)


INK = ((0, '#08070a'), (.35, '#1b191d'), (.7, '#3b383f'), (1, '#77727a'))
RED = ((0, '#3a0404'), (.3, '#a50d10'), (.6, '#dc1f1d'), (.85, '#f0564a'), (1, '#ffd9cf'))
PINK = ((0, '#5a0716'), (.35, '#c91f3c'), (.65, '#f0607a'), (.88, '#fb98a8'), (1, '#ffd3d9'))
VIOLET = ((0, '#14081f'), (.4, '#4a2390'), (.75, '#7a4fc4'), (1, '#d9c8f4'))
GOLD = ((0, '#2c1500'), (.3, '#a85a00'), (.6, '#f0a512'), (.85, '#ffcf3a'), (1, '#fff0b0'))
ORANGE = ((0, '#220a00'), (.3, '#8f3a04'), (.55, '#dd7312'), (.8, '#f6a53a'), (1, '#ffe6bd'))
PAPER = {'ivory': '#f7f1e3', 'modern': '#fbf5e6', 'folk': '#f4e9cf'}


class Card:
    def __init__(s, path, skin):
        s.a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)/255; s.o = s.a.copy(); s.skin = skin; s.h, s.w = s.a.shape[:2]; s.H, s.S, s.V = hsv(s.a); s.L = s.a @ np.array([.30, .59, .11], np.float32); s.k = s.w/282

    def poly(s, *pts, soft=1.5):                                 # 눈금(가로·세로 0~10)으로 그린 울타리
        im = Image.new('L', (s.w, s.h)); ImageDraw.Draw(im).polygon([(x*s.w/10, y*s.h/10) for x, y in pts], fill=255); return N.gaussian_filter(np.asarray(im).astype(np.float32)/255, soft*s.k)

    def box(s, x0, y0, x1, y1): return s.poly((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    def hue(s, a, b, lo=.16, hi=.28, f=9): m = st(s.H, a-f, a+f)*(1-st(s.H, b-f, b+f)); return m*st(s.S, lo, hi)
    def green(s):
        if s.skin != 'folk': return s.hue(78, 196)
        return np.maximum(s.hue(64, 200, .08, .18, 7), st(s.H, 40, 50)*(1-st(s.H, 110, 130))*(1-st(s.V, .50, .60)))      # 바랜 잎은 누런빛이 돈다
    def red(s): return np.maximum(1-st(s.H, 14, 24), st(s.H, 336, 346))*st(s.S, .42, .58)
    def gold(s): return st(s.H, 24, 32)*(1-st(s.H, 58, 68))*st(s.S, .34, .46)*st(s.V, .42, .56)
    def cream(s):
        if s.skin == 'folk': return st(s.H, 22, 28)*(1-st(s.H, 52, 60))*(1-st(s.S, .46, .56))*st(s.V, .68, .78)
        return np.maximum(st(s.H, 20, 26)*(1-st(s.H, 66, 80)), 1-st(s.S, .05, .09))*(1-st(s.S, .26, .34))*st(s.V, .80, .88)

    def warm(s): return np.maximum(1-st(s.H, 46, 56), st(s.H, 336, 346))*st(s.S, .44, .56)*st(s.V, .40, .52)      # 단풍의 주홍과 노랑
    def rest(s): m = 1-np.maximum.reduce([s.red(), s.gold(), s.cream(), s.warm()]); m = m*st(N.gaussian_filter(m, 3.2*s.k), .22, .38); lab, n = N.label(m > .4); size = N.sum(m > .4, lab, range(n+1)); return m*(size[lab] > 70*s.k*s.k)          # 바탕에 흩어진 티는 뺀다
    def fill(s, m, grow=1.6): r = max(1, round(grow*s.k)); g = N.grey_closing(m, footprint=disk(r)); return np.clip(g, 0, 1)          # 조각난 자개 사이의 빈틈 메우기
    def paint(s, m, stops, L=None, keep=0.): c = ramp(s.L if L is None else L, *stops); c = c*(1-keep)+s.o*keep; m = np.clip(N.gaussian_filter(m, .45*s.k), 0, 1)[..., None]; s.a = s.a*(1-m)+c*m

    def frame(s):                                                # 붉은 테
        y, x = np.mgrid[0:s.h, 0:s.w]; r = .055*s.w; t = .031*s.w; dx = np.maximum(np.abs(x-(s.w-1)/2)-(s.w/2-r), 0); dy = np.maximum(np.abs(y-(s.h-1)/2)-(s.h/2-r), 0); inner = r-np.hypot(dx, dy)
        d = np.minimum.reduce([x+.5, s.w-x-.5, y+.5, s.h-y-.5]).astype(np.float32); d = np.where((dx > 0) & (dy > 0), inner, d); m = 1-st(d, t-.9*s.k, t+.4*s.k); lit = .86+.20*(1-y/s.h)+.10*np.exp(-((d-t*.55)/(t*.2))**2)
        c = np.array([0xb8, 0x16, 0x14])/255; edge = np.exp(-((d-t)/(1.0*s.k))**2)[..., None]*.55; s.a = s.a*(1-m[..., None])+np.clip(c*lit[..., None], 0, 1)*m[..., None]; s.a = s.a*(1-edge)+np.array([.13, .02, .02])*edge

    def paper(s):                                                # 바탕을 실제 화투처럼 희게
        m = s.cream()*(1-np.clip(np.abs(s.a-s.o).sum(-1)*6, 0, 1)); b = np.median(s.o[(s.cream() > .9)], 0) if (s.cream() > .9).sum() > 500 else None
        if b is None: return
        t = np.array([int(PAPER[s.skin][i:i+2], 16)/255 for i in (1, 3, 5)]); g = np.clip(s.o*(t/b), 0, 1); s.a = s.a*(1-m[..., None])+g*m[..., None]

    def save(s, path): Image.fromarray((np.clip(s.a, 0, 1)*255+.5).astype(np.uint8)).save(path, quality=88, method=6)


def disk(r): y, x = np.mgrid[-r:r+1, -r:r+1]; return x*x+y*y <= r*r+.5


CRANE = [(5.6, 2.7), (9.2, 2.4), (8.9, 3.3), (7.9, 3.4), (8.1, 4.6), (7.0, 6.2), (5.2, 6.7), (5.0, 9.1), (3.9, 9.1), (3.9, 6.9), (2.4, 7.9), (.3, 7.9), (.6, 6.0), (2.6, 4.6), (4.6, 4.2), (6.3, 4.5), (6.1, 3.6)]
BIRD2 = [(6.0, 2.2), (8.6, 1.3), (9.4, 1.9), (8.9, 2.6), (8.6, 4.2), (7.2, 4.9), (5.2, 5.2), (2.4, 7.4), (1.0, 6.9), (3.0, 4.6), (3.8, 3.4)]
BIRD4 = [(1.4, 1.8), (3.6, 2.9), (5.2, 4.4), (6.2, 3.7), (7.6, 3.4), (8.4, 4.0), (7.4, 4.9), (9.9, 6.6), (9.7, 7.6), (7.8, 7.5), (4.8, 7.0), (3.9, 8.3), (2.6, 9.8), (.6, 9.6), (.2, 8.0), (2.0, 6.4), (2.4, 5.0), (.2, 3.4)]
FLY = [(.2, .5), (3.6, .8), (5.1, 2.0), (6.4, .8), (9.8, .5), (9.7, 3.0), (8.4, 4.1), (8.9, 5.5), (7.6, 5.0), (5.2, 4.4), (2.4, 5.0), (1.2, 5.5), (1.4, 4.0), (.4, 3.0)]
BOAR = [(.1, 4.0), (2.2, 3.1), (4.2, 2.6), (6.0, 2.6), (8.4, 3.4), (9.9, 3.8), (9.6, 5.0), (8.9, 6.7), (7.8, 6.5), (6.4, 5.8), (3.8, 6.1), (1.9, 7.2), (0, 7.5)]
DEER = [(3.4, .7), (9.9, .9), (9.0, 3.2), (8.8, 5.2), (7.5, 6.2), (7.4, 8.9), (4.8, 8.9), (4.6, 6.4), (3.0, 6.4), (2.6, 8.9), (.4, 8.9), (.6, 4.6), (4.6, 4.0), (4.8, 3.0)]
FACE = [(4.0, 2.7), (7.2, 2.7), (7.2, 4.6), (4.0, 4.6)]
ROBE = [(4.6, 4.0), (6.9, 4.0), (8.8, 6.0), (8.0, 8.8), (1.2, 8.9), (.0, 7.6), (1.4, 5.4), (4.0, 4.6)]
BROLLY = [(.0, 3.0), (2.2, 1.6), (5.6, 1.2), (7.6, 2.0), (6.6, 3.0), (3.6, 3.6), (1.0, 4.4), (0, 4.3)]
SWAL = [(1.6, 1.6), (5.6, 3.2), (7.4, 3.3), (9.2, 2.8), (9.2, 4.0), (8.6, 5.0), (9.7, 7.6), (9.2, 8.7), (6.4, 6.0), (5.0, 6.1), (.2, 9.1), (.0, 7.4), (2.0, 5.6), (4.8, 5.0), (2.2, 3.0)]
PHX = [(0, 0), (10, 0), (10, 3.6), (6.6, 4.2), (6.0, 5.4), (6.0, 7.0), (7.9, 9.2), (7.0, 9.5), (4.6, 8.9), (2.6, 8.5), (.9, 9.1), (0, 8.4), (0, 4.0)]


# 모던 벚꽃은 꽃잎과 바탕이 같은 색이라 꽃술 자리를 짚어 준다.
HEARTS = {8: [(4.0, 1.1), (6.6, .55), (7.9, 2.4), (2.3, 3.7), (4.9, 4.5), (7.8, 5.5)], 9: [(6.8, 1.2), (5.6, 3.2), (8.2, 4.5), (3.4, 8.3), (7.0, 7.2)], 10: [(4.4, 1.7), (2.0, 3.9), (7.4, 4.7), (4.7, 7.8)]}


def leaves(s, but=0): s.paint(s.fill(s.green(), 1.8)*(1-but), INK)
def dark(s, but=0):                                             # 바탕·금선·붉은 꽃을 뺀 나머지(줄기·바위)를 검게
    m = s.fill(s.rest(), 1.2) if s.skin != 'folk' else np.maximum(s.green(), 1-st(s.V, .60, .70))
    s.paint(m*(1-but), INK)


def recolor(s, c):
    m = c//4+1; k = c % 4; seal = s.poly((0, 8.5), (2.1, 8.5), (2.1, 10), (0, 10)) if c in (0, 8, 28, 44) else 0
    if m == 1:
        dark(s, np.maximum(s.poly(*CRANE), seal) if c == 0 else ribbon(s) if k == 1 else 0)
        if c == 0: s.paint(s.poly(*CRANE)*s.hue(200, 262, .4, .55), INK)
    elif m == 2:
        keep = s.poly(*BIRD2) if c == 4 else ribbon(s) if k == 1 else 0; dark(s, np.maximum(keep, st(N.gaussian_filter(s.V, 1.8*s.k), .60, .70)*st(N.gaussian_filter(s.red(), 5*s.k), .04, .12) if s.skin != 'folk' else 0))
    elif m == 3:
        keep = np.maximum(seal, ribbon(s) if k == 1 else 0); flower = petals(s, c)*(s.poly((0, 0), (10, 0), (10, 5.4), (9, 6.4), (5, 6.5), (0, 6.6)) if c == 8 else 1)
        stem = s.fill(s.rest(), 1.2) if s.skin != 'folk' else 1-st(s.V, .58, .68); s.paint(stem*(1-flower)*(1-keep), INK); s.paint(flower*(1-s.gold()*.8)*(1-keep)*(1-s.red()), PINK, L=np.clip(np.maximum(s.L, .52 if s.skin == 'ivory' else 0)*.99-.02, 0, 1))
    elif m == 4:
        bird = s.poly(*BIRD4) if c == 12 else 0; keep = np.maximum(bird, ribbon(s) if k == 1 else 0); vio = s.fill(np.maximum.reduce([s.hue(200, 345, .05, .12), s.green(), s.rest()]), 1.6); s.paint(vio*(1-keep), INK, L=s.L*.80)
        if c == 12: s.paint(bird*(1-s.gold()*.8)*feather(s, bird), ORANGE)
    elif m == 5:
        keep = ribbon(s) if k == 1 else 0; leaves(s, keep)
        if s.skin == 'modern': s.paint(s.hue(205, 262, .4, .55)*(1-keep)*s.box(0, 0, 10, 8.4), VIOLET, L=np.clip(s.L*1.6+.05, 0, 1))
    elif m == 6:
        fly = s.poly(*FLY) if c == 20 else 0; leaves(s, np.maximum(fly, ribbon(s) if k == 1 else 0))
        if c == 20: s.paint(fly*feather(s, fly), GOLD, L=np.clip(s.L*1.05, 0, 1)); s.paint(fly*s.fill(s.hue(195, 262, .45, .6), .8), RED, L=np.clip(s.L*1.5+.12, 0, 1))
    elif m == 7:
        boar = s.poly(*BOAR) if c == 24 else 0; keep = np.maximum(boar, ribbon(s) if k == 1 else 0); leaves(s, keep if s.skin != 'modern' or k == 1 else 0); core = np.maximum(s.red(), s.hue(318, 359, .16, .30)); near = st(N.gaussian_filter(core, 4.5*s.k), .06, .14); white = rounds(s, limit=.008)*(1 if c == 24 else 0)*(1-s.gold())*(1-s.green()) if s.skin == 'modern' else near*inside(s, np.ones_like(s.L), .012)*st(s.V, .62, .74)*(1-s.gold())*(1-s.green()); s.paint(s.fill(np.maximum(blooms(s), white), 1.4)*(1-keep)*(1-s.red())*(1-s.green()), RED, L=np.clip(s.L*.72, 0, 1))
        if c == 24: s.paint(boar*np.maximum(feather(s, boar), s.hue(200, 345, .05, .1))*(1-(s.green() if s.skin == 'modern' else 0)), ORANGE, L=np.clip(s.L*1.25+.04, 0, 1))
    elif m == 8: moon(s, c)
    elif m == 9:
        keep = ribbon(s) if k == 1 else 0; leaves(s, keep); s.paint(mum(s, c)*(1-keep), RED, L=np.clip(s.L*.80, 0, 1))
    elif m == 10: dark(s, np.maximum(s.poly(*DEER) if c == 36 else 0, ribbon(s) if k == 1 else 0)); 
    elif m == 11:
        if c == 40:
            bird = s.poly(*PHX); leaves(s, bird); tail = bird*s.fill(np.maximum(s.green(), s.hue(190, 330, .10, .2)), 1.0); s.paint(tail, GOLD, L=np.clip(s.L*1.1, 0, 1))
        else:
            leaf = s.poly((0, 4.4), (10, 4.4), (10, 7.4), (6.4, 9.8), (3.6, 9.8), (0, 7.4)); leaves(s)
            if c == 41 and s.skin != 'ivory': s.paint(leaf*np.maximum(s.gold(), st(s.H, 30, 38)*(1-st(s.H, 58, 66))*st(s.S, .5, .62)), INK, L=s.L*.62)
        s.paint(s.hue(255, 335, .10, .2)*(1-(s.poly(*PHX) if c == 40 else 0)), VIOLET)
    elif m == 12:
        if c == 44:
            robe = s.poly(*ROBE); br = s.poly(*BROLLY); leaves(s, np.maximum(robe, seal)); s.paint(robe*s.fill(s.hue(185, 265, .22, .36) if s.skin != 'folk' else s.hue(150, 290, .06, .14), 1.0), RED, L=np.clip(s.L*1.45+.10, 0, 1)); s.paint(br*s.red()*(1-robe), GOLD, L=np.clip(s.L*1.7+.12, 0, 1))
        elif c == 45:
            bird = s.poly(*SWAL); leaves(s, bird); s.paint(bird*feather(s, bird), GOLD, L=np.clip(s.L*1.0+.22, 0, 1)); s.paint(bird*s.poly((0, 5.2), (5.4, 5.0), (5.4, 6.4), (0, 9.4))*s.fill(s.hue(185, 265, .22, .36), 1.0), RED, L=np.clip(s.L*1.5+.16, 0, 1))
        else: leaves(s, ribbon(s) if k == 1 or c == 46 else 0)
    s.paper(); s.frame()


def ribbon(s):                                                  # 띠: 넉넉한 울타리 안에서 가장 큰 붉거나 푸른 덩어리. 글자 구멍은 메운다
    area = s.poly((0, 0), (3.2, 0), (8.4, 8.9), (5.4, 10), (4.2, 10), (0, 1.6), soft=.6); z = 4; blue = s.hue(204, 256, .45, .58)*(1-st(s.V, .97, 1.2)); red = np.maximum(1-st(s.H, 14, 22), st(s.H, 338, 348))*st(s.S, .55, .68); body = (np.maximum(red, 0) if (red*area).sum() > (blue*area).sum() else blue)*area
    t = N.zoom(N.gaussian_filter(body, 1.2*s.k), 1/z, order=1) > .45; t = np.pad(t, 12, mode='edge'); t = N.binary_closing(t, disk(max(2, round(7*s.k/z*2)))); t = N.binary_opening(t, disk(max(2, round(9*s.k/z)))); t = t[12:-12, 12:-12]; lab, n = N.label(t)
    if not n: return area
    t = (lab == 1+int(np.argmax(N.sum(t, lab, range(1, n+1))))).astype(np.float32); m = np.asarray(Image.fromarray((t*255).astype(np.uint8)).resize((s.w, s.h), Image.BILINEAR)).astype(np.float32)/255
    return np.clip(N.gaussian_filter(N.grey_dilation(m, footprint=disk(max(1, round(1.4*s.k)))), .5*s.k)*1.25, 0, 1)
def petals(s, c):                                                  # 벚꽃잎
    if s.skin == 'modern': return (1-(s.poly((0, 8.2), (2.2, 8.2), (2.9, 9.3), (4.4, 10), (0, 10)) if c == 9 else 0))*s.fill(np.maximum(rounds(s, hearts=HEARTS[c]), np.maximum(st(s.H, 325, 338), 1-st(s.H, 20, 28))*st(s.S, .10, .18)*st(s.V, .72, .82)), 1.0)
    b = N.gaussian_filter(s.a, (1.6*s.k, 1.6*s.k, 0)); h, sat, v = hsv(b); pink = np.maximum(st(h, 250, 285), 1-st(h, 20, 30))
    if s.skin == 'ivory': m = pink*st(sat, .035, .075)*st(v, .70, .80); near = st(N.gaussian_filter(s.red(), 11*s.k), .010, .03); m = s.fill(np.clip(m, 0, 1), 5.5); return m*st(N.gaussian_filter(s.V, 3*s.k), .62, .70)*np.maximum(near, pink)*(1-s.cream()*st(h, 22, 32)*(1-st(h, 200, 240))*(1-N.gaussian_filter(m, 3*s.k)))
    m = np.maximum((1-st(sat, .20, .265))*st(v, .84, .90), pink*st(sat, .12, .2)*st(v, .7, .8)); return s.fill(m*st(N.gaussian_filter(m, 3*s.k), .3, .5), 2.0)
def rounds(s, limit=.16, hearts=None):                                         # 검은 테로 둘러싸이고 가운데 붉은 꽃술이 있는 칸 = 꽃 한 송이
    pale = (s.cream() > .5) & (s.L > .6); gap = max(1, round((3 if limit > .1 else .1)*s.k)); core = N.binary_erosion(pale, disk(gap)) if limit > .1 else pale; lab, n = N.label(core); out = np.zeros_like(s.L)          # 테에 난 작은 틈으로 바탕과 이어지지 않게 살짝 줄여서 나눈다
    red = s.red() > .5; red &= ~N.binary_dilation(N.binary_opening(red, disk(max(2, round(3*s.k)))), disk(round(4*s.k))); near = N.gaussian_filter(red.astype(np.float32), 5*s.k)          # 꽃술만 남긴다. 꽃봉오리의 붉은 덩어리는 뺀다
    if hearts:
        y, x = np.mgrid[0:s.h, 0:s.w]; close = np.minimum.reduce([np.hypot(x-p*s.w/10, y-q*s.h/10) for p, q in hearts]); near = (close < {4: .135, 5: .100, 6: .096}[len(hearts)]*s.w)*1.
    for i, box in enumerate(N.find_objects(lab), 1):
        t = lab[box] == i; area = t.sum()
        if hearts and near[box][t].any() and area < limit*s.w*s.h: out[box] = np.maximum(out[box], t)
        if hearts: continue
        if area < 30*s.k**2 or area > limit*s.w*s.h or near[box][t].max() < .10: continue
        if box[0].start < .04*s.h and box[1].start < .05*s.w or area > .02*s.w*s.h and (near[box][t] > .02).mean() < .5: continue
        out[box] = np.maximum(out[box], t)
    if limit > .1: out = (N.binary_dilation(out > 0, disk(gap+1)) & pale).astype(np.float32)
    return N.gaussian_filter(out, .4*s.k)
def blooms(s): b = N.gaussian_filter(s.a, (.8*s.k, .8*s.k, 0)); h, sat, v = hsv(b); return s.fill(np.maximum(st(h, 285, 305), 1-st(h, 20, 28))*st(sat, .05, .12)*st(v, .55, .7)*(1-s.gold()), 1.2)
def feather(s, area): return np.clip(1-s.red()*.0-s.cream()*(1-inside(s, area)), 0, 1)
def inside(s, area, limit=.02):                                             # 울타리 안에서 바탕과 이어지지 않은 곳만 몸으로 본다
    rim = s.box(.42, .28, 9.58, 9.72) < .5; out = (area < .5) | rim; bg = (s.cream() > .5) & ~(s.L < (.60 if s.skin == 'folk' else .45)) | out; lab, n = N.label(bg); size = N.sum(bg, lab, range(n+1)); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))); big = [i for i in range(1, n+1) if i in edge or size[i] > limit*s.w*s.h]; out = np.isin(lab, big); return N.gaussian_filter((~out).astype(np.float32), .6*s.k)
def mum(s, c):                                                  # 흰 국화
    box = {32: [(0, 5.4), (7.2, 5.4), (7.2, 9.8), (0, 9.8)], 33: [(1.4, 3.2), (10, 3.2), (10, 8.2), (1.4, 8.2)], 34: [(2.6, 3.2), (10, 3.2), (10, 9.0), (2.6, 9.0)]}[c]; area = s.poly(*box); body = inside(s, area, .2)*area
    if s.skin == 'folk': _, sat, v = hsv(N.gaussian_filter(s.a, (1.6*s.k, 1.6*s.k, 0))); body = np.maximum(body, s.fill((1-st(sat, .20, .265))*st(v, .72, .82), 1.5))*area
    return body*(1-s.green())*(1-st(s.S, .46, .60)*st(s.V, .5, .6))*st(s.V, .5, .66)
def moon(s, c):
    if c == 28:
        if s.skin == 'modern': s.paint(s.hue(196, 262, .3, .45)*(1-st(s.V, .36, .46)), INK)
        if s.skin == 'folk': s.paint(s.poly((0, 5), (10, 5), (10, 10), (0, 10))*(1-s.red())*(1-s.gold())*(1-st(s.V, .55, .7)), INK, L=s.L*.6)
        return
    if s.skin == 'ivory': leaves(s); return
    navy = s.hue(196, 262, .3, .45)*(1-st(s.V, .36, .46)) if s.skin == 'modern' else s.box(0, 5.4, 10, 10)*(1-st(s.V, .42, .54))*(1-s.red()) if c == 30 else 0
    red = s.fill(s.red(), 1.0); hill = s.poly((0, 5.2), (10, 5.2), (10, 10), (0, 10)) if s.skin == 'folk' and c == 29 else 0; sky = red*(1-hill); t = tuple(int(PAPER[s.skin][i:i+2], 16)/255 for i in (1, 3, 5)); g = (s.L/np.median(s.L[red > .8]))[..., None]**.35
    m = sky[..., None]; pam = (1-red)*s.poly((3, 0), (10, 0), (10, 6.4), (0, 6.4), (0, 2)) if c == 30 else (1-red)*s.poly((4.2, 5.0), (10, 5.0), (10, 6.6), (4.2, 6.6)) if s.skin == 'modern' else 0
    s.a = s.a*(1-m)+np.clip(np.array(t)*g, 0, 1)*m
    if np.ndim(pam): s.paint(pam*st(s.V, .5, .7), GOLD, L=np.clip(s.L*.62, 0, 1))
    if np.ndim(hill): s.paint(red*hill, INK, L=s.L*.55)
    leaves(s)
    if np.ndim(navy): s.paint(navy, INK, L=s.L*.6)


if __name__ == '__main__':
    src, out = sys.argv[1:3]; skins = sys.argv[3:] or ['ivory', 'modern', 'folk']
    for skin in skins:
        os.makedirs(f'{out}/{skin}', exist_ok=True)
        for f in sorted(os.listdir(f'{src}/{skin}')):
            if f[:-5].isdigit(): s = Card(f'{src}/{skin}/{f}', skin); recolor(s, int(f[:-5])); s.save(f'{out}/{skin}/{f}')
        print(skin, '끝')
