# 조커 원화 두 장(전통 나전 화풍)을 네 벌의 바탕과 테에 맞춘다.
#   python3 joker.py <쌍피.png> <쓰리피.png> <gostop/src/art>
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
import recolor as R

two, three, art = sys.argv[1:4]
for name, path in (('joker2', two), ('joker3', three)):
    big = Image.open(path).convert('RGB').resize((564, 908), Image.LANCZOS); big.save('/tmp/joker-src.png')
    for skin in ('ivory', 'modern', 'folk', 'pearl'):
        s = R.Card('/tmp/joker-src.png', 'ivory'); s.skin = skin if skin != 'pearl' else 'ivory'
        bg = (s.S < .24) & (s.V > .74) & ((s.H > 12) & (s.H < 75) | (s.S < .06)); lab, n = N.label(N.binary_opening(bg, R.disk(2))); size = N.sum(bg, lab, range(n+1)); near = N.binary_dilation(np.isin(lab, [i for i in range(1, n+1) if size[i] > .012*s.w*s.h]), R.disk(3)) & bg          # 흰 배와 이빨은 바탕이 아니다
        m = N.gaussian_filter(near.astype(np.float32), .8)[..., None]
        if skin == 'modern':
            a = s.a
            for _ in range(2): a = np.stack([N.median_filter(a[..., i], 3) for i in range(3)], -1)
            q = np.round(a*7)/7; q = N.gaussian_filter(q, (.4, .4, 0)); g = q.mean(-1, keepdims=True); s.a = np.clip(g+(q-g)*1.18, 0, 1)*(1-m)+np.array([.984, .961, .902])*m
        elif skin == 'folk':
            f = np.asarray(Image.open(f'{art}/folk/2.webp').convert('RGB').resize((s.w, s.h), Image.LANCZOS)).astype(np.float32)/255; rough = np.random.default_rng(2).normal(0, 1, (s.h, s.w)); rough = N.gaussian_filter(rough, 1.1)*.05+N.gaussian_filter(rough, 9)*.35; g = s.a.mean(-1, keepdims=True); s.a = np.clip((g+(s.a-g)*.78)*(1+rough[..., None]*.8)*np.array([1., .975, .92]), 0, 1)*(1-m)+np.clip(np.array([.957, .914, .812])*(1+rough[..., None]*.7), 0, 1)*m
        elif skin == 'pearl': s.a = s.a*(1-m)+np.array([.035, .03, .035])*m
        if skin != 'pearl': s.frame()
        Image.fromarray((np.clip(s.a, 0, 1)*255+.5).astype(np.uint8)).resize((282, 454), Image.LANCZOS).save(f'{art}/{skin}/{name}.webp', quality=90, method=6)
