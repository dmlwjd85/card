# 구운 그림을 게임에 넣을 webp로 묶는다.  python3 export.py <구운 폴더> <gostop/src/art>
import os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); src, art = sys.argv[1:3]; out = f'{art}/fx'; os.makedirs(out+'/word', exist_ok=True); tot = 0


def put(im, n, q=82):
    global tot
    im.save(f'{out}/{n}.webp', quality=q, method=6, alpha_quality=88); s = os.path.getsize(f'{out}/{n}.webp'); tot += im.width*im.height*4; print(f'{n:14}{im.width:5}x{im.height:<5}{s//1024:4} KB')


def lift(im, gain=1.0):                                         # 검은 바탕의 빛 그림을 투명한 그림으로 (screen 섞기를 안 써도 되게)
    a = np.asarray(im.convert('RGB')).astype(float)/255; k = np.clip(a.max(-1)*gain, 0, 1); c = np.where(k[..., None] > .004, a/np.maximum(a.max(-1), .004)[..., None], 0); k = np.clip((k-.06)/.94, 0, 1); return np.dstack([c, k])


def img(x): return Image.fromarray((np.clip(x, 0, 1)*255+.5).astype(np.uint8), 'RGBA')


for n in ('boom', 'splat', 'crack', 'star', 'ring', 'rays', 'wind', 'flame', 'ember'): put(Image.open(f'{src}/{n}.png'), n, 80 if n == 'boom' else 84)
S = Image.new('RGBA', (96*12, 96)); [S.paste(Image.open(f'{src}/o/coin{i:02d}.png').resize((96, 96), Image.LANCZOS), (i*96, 0)) for i in range(12)]; put(S, 'coin', 88)
S = Image.new('RGBA', (96*6, 96)); [S.paste(Image.open(f'{src}/o/petal{i}.png').resize((96, 96), Image.LANCZOS), (i*96, 0)) for i in range(6)]; put(S, 'petal', 88)
b = Image.open(f'{src}/o/broom.png'); put(b.crop(b.getbbox()).resize((round(b.crop(b.getbbox()).width*.8), round(b.crop(b.getbbox()).height*.8)), Image.LANCZOS), 'broom', 86)
put(Image.open(f'{src}/o/bomb.png').resize((224, 224), Image.LANCZOS), 'bomb', 88)
put(img(lift(Image.open(f'{HERE}/powder.webp').resize((512, 512), Image.LANCZOS), 1.05)), 'powder', 66)
a = Image.open(f'{HERE}/seasons.webp'); T = 320; S = Image.new('RGBA', (T*4, T*3)); y, x = np.mgrid[0:T, 0:T]; r = np.hypot((x-T/2)/(T/2), (y-T/2)/(T/2))
m = np.interp(r, [0, .354, .622, .948, 1.018], [0, 0, 1, 1, 0])                                                                                     # 예전 mask-image와 같은 모양
for i in range(12):
    cx = i % 4*362; cy = [0, 346.5, 698.9][i//4]; t = lift(a.crop((cx, int(cy), cx+362, int(cy)+350)).resize((T, T), Image.LANCZOS)); t[..., 3] *= m; S.paste(img(t), (i % 4*T, i//4*T))
put(S, 'season', 68)
for f in sorted(os.listdir(src+'/words')): put(Image.open(f'{src}/words/{f}'), 'word/'+f[:-4], 84)
print('모두', round(sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(out) for f in fs)/1024), 'KB, 다 풀면', round(tot/2**20, 1), 'MB')
