# 첫 화면 카드 그림 세 장을 부채꼴로 펼쳐 앱 아이콘을 만든다. 쓰는 법: python3 scripts/make-icons.py public/hub public/icons (Pillow 필요)
import sys
from PIL import Image, ImageDraw, ImageFilter
hub, out = sys.argv[1], sys.argv[2]
S = 1024

def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0]-1, im.size[1]-1], r, fill=255)
    im = im.convert('RGBA'); im.putalpha(m); return im

def background():
    bg = Image.new('RGB', (S, S), '#04251f')
    px = bg.load()
    cx, cy = S/2, S*0.30
    for y in range(S):
        for x in range(S):
            d = min(1.0, (((x-cx)/(S*0.75))**2 + ((y-cy)/(S*0.75))**2) ** 0.5)
            px[x, y] = (int(11+(4-11)*d), int(59+(37-59)*d), int(48+(31-48)*d))
    return bg.convert('RGBA')

def fan(scale):
    canvas = background()
    ch = int(S*0.56*scale); 
    specs = [('moon.webp', -15, -0.20, 0.035), ('phoenix.webp', 15, 0.20, 0.035), ('hak.webp', 0, 0, -0.01)]
    for name, ang, dx, dy in specs:
        im = Image.open(f'{hub}/{name}').convert('RGB')
        cw = int(ch*480/727)
        im = rounded(im.resize((cw, ch), Image.LANCZOS), int(cw*0.07))
        rot = im.rotate(-ang, expand=True, resample=Image.BICUBIC)
        x = int(S/2 + dx*S*scale - rot.size[0]/2); y = int(S/2 + dy*S*scale - rot.size[1]/2)
        sh = Image.new('RGBA', canvas.size, (0,0,0,0))
        blk = Image.new('RGBA', rot.size, (0,0,0,150)); blk.putalpha(rot.getchannel('A').point(lambda a: a*150//255))
        sh.paste(blk, (x+6, y+14), blk)
        canvas = Image.alpha_composite(canvas, sh.filter(ImageFilter.GaussianBlur(14)))
        canvas.paste(rot, (x, y), rot)
    return canvas

any_ = fan(1.02)      # 일반 아이콘: 그림을 크게
mask = fan(0.82)      # 마스커블: 가운데 80% 안전 구역 안에 들어오게
any_.convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/icon-512.png', optimize=True)
any_.convert('RGB').resize((192, 192), Image.LANCZOS).save(f'{out}/icon-192.png', optimize=True)
mask.convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/icon-maskable-512.png', optimize=True)
mask.convert('RGB').resize((180, 180), Image.LANCZOS).save(f'{out}/apple-touch-icon.png', optimize=True)
