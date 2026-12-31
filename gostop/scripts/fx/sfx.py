# 효과음: 모두 실제 녹음(CC0)을 잘라 겹친 것. 합성음은 쓰지 않는다.
#   python3 sfx.py <원본 폴더> <결과 폴더>
#   원본: bsb/<번호>.ogg = https://bigsoundbank.com/UPLOAD/ogg/<번호>.ogg (CC0)
#         oga/casino = Kenney casino audio, oga/{wet,bfh,rpg,mw} = OpenGameArt rubberduck 묶음 (모두 CC0)
import os, subprocess, sys
import numpy as np
from scipy import signal
SRC, OUT = sys.argv[1:3]; SR = 48000; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(3); C = {}


def rd(n):
    if n not in C:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{SRC}/{n}.ogg', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
        C[n] = np.frombuffer(b, np.float32).astype(float)
    return C[n]


def cut(n, at=None, dur=.3, rate=1., hp=0, lp=0, fade=.35, lead=.0015, head=0.):
    """소리가 터지는 바로 그 자리부터 자른다. at을 주면 그 뒤 첫 소리."""
    x = rd(n); s = int((at or 0)*SR); w = x[s:s+int(1.2*SR)] if at is not None else x; p = np.abs(w).max(); on = s+int(np.argmax(np.abs(w) > p*.10)); on = max(0, on-int((lead+head)*SR)); y = x[on:on+int(dur*rate*SR)+64].copy()
    if rate != 1: y = signal.resample(y, max(8, int(len(y)/rate)))
    if hp: y = signal.sosfilt(signal.butter(2, hp, 'high', fs=SR, output='sos'), y)
    if lp: y = signal.sosfilt(signal.butter(2, lp, 'low', fs=SR, output='sos'), y)
    y = y/max(1e-6, np.abs(y).max()); k = max(8, int(len(y)*fade)); y[-k:] *= np.cos(np.linspace(0, np.pi/2, k))**2; m = min(len(y), int(.0008*SR)); y[:m] *= np.linspace(0, 1, m)
    if head: m = int(head*SR); y[:m] *= np.linspace(0, 1, m)
    return y


def mix(*L):                                                    # (소리, 크기, 늦추기 초)
    n = max(len(x)+int(d*SR) for x, g, d in L); o = np.zeros(n)
    for x, g, d in L: i = int(d*SR); o[i:i+len(x)] += x*g
    return o


def room(x, wet=.18, t=.5, bright=5200):                         # 방 울림: 짧은 메아리 여러 개
    n = int(t*SR); ir = rng.standard_normal(n)*np.exp(-np.linspace(0, 6.5, n)); ir = signal.sosfilt(signal.butter(1, [180, bright], 'band', fs=SR, output='sos'), ir); ir /= np.sqrt((ir**2).sum()); w = signal.fftconvolve(x, ir)*wet; w[:len(x)] += x; return w


def squash(x, drive=1.6): return np.tanh(x*drive)/np.tanh(drive)


def save(n, x, loud, kbps=96):                                   # loud: 가장 센 0.05초의 크기
    k = int(.05*SR); e = np.sqrt(np.convolve(x**2, np.ones(k)/k, 'same')).max(); x = x*loud/max(e, 1e-6); p = np.abs(x).max()
    if p > .97: x = np.tanh(x/p*1.7)/np.tanh(1.7)*.97
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', f'{kbps}k', f'{OUT}/{n}.mp3'], input=x.astype(np.float32).tobytes(), check=True); print(f'{n:10}{len(x)/SR:5.2f}초  세기 {loud:.2f}  꼭대기 {min(p,.97):.2f}')


B = lambda n: f'bsb/{n}'; K = lambda n: f'oga/casino/{n}'; W = lambda n: f'oga/wet/{n}'; H = lambda n: f'oga/bfh/{n}'
SL = [1.10, 1.99, 2.89, 3.87, 4.76, 5.66, 6.54, 8.33, 9.20, 10.12]                       # 손뼉처럼 짝 붙는 소리들
DJ = [1.70, 3.20, 4.78, 6.27, 7.62, 8.83]                                                # 바닥이 울리는 몸통
pap = lambda i, r=1.: cut(B('0597'), SL[i], .075, r, hp=900)
thud = lambda i, r=.72: cut(B('0561'), DJ[i], .13, r, lp=900)

# 찰진 소리: 첫 2ms를 날카롭게 세우고(짝), 낮은 몸통은 짧게 받치고, 꼬리는 빨리 끊는다. 가운데 낮은 소리(200~800Hz)가 많으면 '퍽'으로 들린다.
clap_ = lambda i, r=1.: cut(B('0597'), SL[i % 10], .085, r, hp=700, head=0)
palm = lambda i, r=.5: cut(B('0597'), SL[(i+2) % 10], .07, r, hp=620, lp=3400)          # 같은 소리를 낮춰 두툼한 '짝'의 가운데를 채운다
tick = lambda i, r=1.: cut(H(['bfh1_hit_05', 'bfh1_hit_09', 'bfh1_hit_10', 'bfh1_hit_11'][i % 4]), None, .03, r, hp=2400)
edge = lambda i, r=1.: cut(K(['card-place-2', 'card-place-1', 'chip-lay-1', 'chip-lay-2'][i % 4]), None, .06, r, hp=1300)
belly = lambda i, r=.62: cut(B('0561'), DJ[i % 6], .085, r, lp=330)
drum = lambda r=.9: cut(B('2341'), None, .13, r, lp=210)


def snap(x, punch=2.2, hold=.012, tail=.034, drive=1.9):
    x = x/max(1e-6, np.abs(x).max()); t = np.arange(len(x))/SR; on = int(np.argmax(np.abs(x) > .10)); u = np.maximum(0, t-on/SR); y = x*(1+punch*np.exp(-u/.0021))*np.exp(-np.maximum(0, u-hold)/tail); y = np.tanh(y*drive/(1+punch*.55))/np.tanh(drive); return y[max(0, on-24):]


# 묵직함: 날카로운 시작은 그대로 두고, 120~700Hz 몸통이 더 오래 남아 받친다. 태블릿 스피커는 200Hz 아래를 거의 못 내므로
# 낮은 소리를 살짝 찌그러뜨려 그 위 배음(300~700Hz)으로도 무게가 들리게 한다. 몸통이 시작보다 커지면 다시 '퍽'이 된다.
def weigh(top, low, body=.8, hold=.018, tail=.055, bite=2.6):
    low = low/max(1e-6, np.abs(low).max()); t = np.arange(len(low))/SR; low = np.tanh(low*bite)/np.tanh(bite); low = signal.sosfilt(signal.butter(2, 760, 'low', fs=SR, output='sos'), low)*np.minimum(1, t/.0010)*np.exp(-np.maximum(0, t-hold)/tail)
    top = top/max(1e-6, np.abs(top).max()); n = max(len(top), len(low)); y = np.zeros(n); y[:len(top)] += top; y[:len(low)] += low*body; return np.tanh(y*1.25)/np.tanh(1.25)


wide = lambda i, r=.7: cut(B('0561'), DJ[i % 6], .20, r, hp=140, lp=680)          # 바닥이 받아 주는 몸통
desk = lambda r=.8: cut(B('2341'), None, .22, r, hp=130, lp=420)                   # 상이 울리는 소리
def small(x, wet=.10, t=.09): return room(np.concatenate([x, np.zeros(int(t*SR))]), wet, t, 8200)


for i in range(3): save(f'pick{i}', cut(K(f'card-slide-{i+1}'), None, .07, 1.35, hp=700), .035)
for i in range(3): save(f'throw{i}', mix((cut(B('0572'), [.05, 1.05, 6.5][i], .11, 1.6, hp=700, head=.012), .8, 0), (cut(K(f'card-slide-{i+4}'), None, .08, 1.35, hp=1400), .7, .004), (tick(i, 1.1), .25, .0)), .075)
for i in range(5): save(f'slap{i}', small(weigh(snap(mix((clap_(i, .98+.04*i), 1., 0), (palm(i, .46+.02*i), 1.3, .0002), (edge(i, .95), .36, .0004), (tick(i, .9), .16, 0), (clap_(i+3, 1.2), .36, .0085+.001*i)), 2.0, .014, .036), mix((wide(i, .68+.02*i), 1., 0), (desk(.95), .55, .0010)), .33, .015, .044), .10, .11), .30)
for i in range(4): save(f'smack{i}', small(weigh(snap(mix((clap_(i+4, .90), 1.15, 0), (palm(i+1, .41+.02*i), 1.7, .0002), (clap_(i, 1.12), .75, .0105), (tick(i+1, .8), .20, 0), (edge(i+1, .88), .42, .0006), (cut(B(['2949', '2951'][i % 2]), None, .08, 1.05, hp=700), .85, .0006)), 2.5, .018, .046, 2.2), mix((wide(i+1, .58+.02*i), 1., 0), (desk(.78+.04*i), .70, .0010)), .46, .021, .058, 2.9), .15, .19), .43)
for i in range(3): save(f'flip{i}', mix((cut(K(f'card-slide-{[7,8,6][i]}'), None, .20, 1.05, hp=500), 1, 0), (cut(K('card-fan-1'), None, .12, 1.3, hp=1500), .3, .05)), .06)
for i in range(2): save(f'gather{i}', mix((cut(K(f'card-shove-{i*2+2}'), None, .28, 1.1, hp=350), 1, 0), (cut(K('card-fan-2'), None, .22, 1.35, hp=900), .4, .05)), .085)
save('deal', mix(*[(cut(K(f'card-slide-{i%8+1}'), None, .10, 1.15+.04*(i % 3), hp=600), .7+.3*(i % 2), i*.062) for i in range(14)]), .09)
bell = lambda t, r=1., d=.5: cut(B('0920'), t, d, r, fade=.8)
save('bell', bell(.0, 1., .7), .07); save('wood', cut(B('0466'), .90, .10, 1.), .08); save('silk', cut(B('1798'), None, .20, 1.3, hp=700, head=.02), .06)
save('chime', cut(B('2089'), None, 1.1, .9, fade=.8), .07)
# 상황
kiss = cut(B('2202'), None, .18, .92, hp=500)
save('jjok', room(mix((kiss, .9, 0), (cut(B('0211'), 1.38, .10, 1.35, lp=5000), .8, .03), (pap(2, .9), .35, 0), (cut(B('2089'), None, .9, 1.25, fade=.8), .42, .07)), .16, .35), .17)
crack = lambda n, r=1., t=None: cut(B(n), t, .16, r, hp=250)
save('tta', small(weigh(snap(mix((clap_(7, .94), 1., 0), (palm(5, .44), 1.6, .0002), (crack('2949', 1.05), 1., 0), (tick(2, .85), .22, 0), (clap_(1, 1.18), .6, .010)), 2.5, .015, .040, 2.2), mix((wide(2, .60), 1., 0), (desk(.86), .70, .001)), .44, .018, .046, 2.8), .15, .18), .46)
save('dak', room(mix((weigh(snap(mix((clap_(8, .86), 1.1, 0), (palm(6, .39), 1.8, .0002), (clap_(5, 1.05), .8, .011), (crack('2951', .92), 1.05, 0), (tick(3, .8), .28, 0)), 2.9, .022, .062, 2.3), mix((wide(3, .52), 1., 0), (desk(.66), .85, .001)), .62, .028, .085, 3.1), 1., 0), (cut(B('2314'), None, .7, 1.1, hp=3000, fade=.9), .11, .006)), .17, .38, 6600), .50)
save('ppuk', room(mix((cut(W('splash_04'), None, .55, .72), 1., 0), (cut(W('slime_01'), None, .32, .66), .95, .0), (thud(4, .42), 1.1, 0), (cut(W('slime_09'), None, .5, .62), .5, .16), (cut(B('2341'), None, .55, .55, lp=700), .7, .02)), .12, .35), .27)
save('womp', mix((cut(B('2333'), None, .34, .80, lp=1500), 1, 0), (cut(B('2338'), None, .34, .80, lp=1500), 1, .24), (cut(B('2341'), None, .85, .72, lp=1500), 1.1, .50)), .13)
save('eat', room(mix((cut(W('splash_12'), None, .30, 1.15), .5, 0), (cut(K('chips-handle-1'), None, .4, 1.), .7, .05), (cut(B('0194'), 2.9, .55, 1.05, fade=.7), .75, .08), (cut(B('2089'), None, .9, 1.05, fade=.8), .35, .10)), .14, .4), .17)
boom = squash(mix((cut(B('1808'), None, .33, .62), 1.2, 0), (cut(B('1807'), None, .24, .42, lp=2600), 1.1, .004), (cut(B('2341'), None, 1.6, .38, lp=420, fade=.9), 1.25, 0), (cut(B('1138'), None, .7, .55, lp=5200, fade=.8), .6, .01), (cut(H('bfh1_breaking_02'), None, .6, .7), .4, .03)), 2.0)
save('bomb', mix((room(boom, .55, 1.7, 2600), 1, 0), (cut(H('bfh1_rock_falling_01'), None, .9, .85, fade=.8), .20, .26), (cut(H('bfh1_rock_falling_03'), None, .9, .8, fade=.8), .15, .48)), .46, 112)
save('fuse', cut(B('1138'), .0, .3, 1.6, hp=3000, head=.05), .05)
save('shake', mix(*[(cut(B('2528'), None, .16, 1.0+.05*(i % 2), hp=1200), .55+.05*i, i*.092) for i in range(8)], *[(cut(K('dice-shake-3'), [.2, .37][i % 2], .12, .95), .4, i*.092+.02) for i in range(8)], (cut(B('2406'), None, .95, 1., fade=.4), .45, 0)), .16)
sw = cut(B('0163'), 1.85, .55, 1., hp=500, head=.12)
save('sweep', mix((sw, 1., 0), (cut(B('0163'), 1.85, .55, 1.18, hp=700, head=.12), .8, .34), (cut(B('1796'), None, .5, .8, head=.1), .6, .02), (cut(B('1795'), None, .5, .9, head=.1), .5, .36), (cut(B('2089'), None, 1.0, 1.35, fade=.85), .30, .66)), .17)
ta = lambda r: cut(B('2341'), None, .7, r); go = lambda n: room(squash(mix(*[(ta(.95-.05*i), .85+.1*i, i*.13) for i in range(n)], (cut(B('1483'), None, 1.5, 1.25, fade=.9), .55, (n-1)*.13), (pap(3, .8), .6, (n-1)*.13)), 1.5), .16, .6)
save('go1', go(2), .28); save('go2', go(3), .32); save('go3', mix((go(4), 1, 0), (cut(B('1808'), None, .33, .8), .28, .39)), .38)
save('stop', room(squash(mix((cut(B('1485'), None, 2.2, 1.0, fade=.92), 1., 0), (ta(.62), 1.1, 0), (pap(5, .7), .7, 0), (cut(H('bfh1_wood_hit_02'), None, .2, .7), .6, 0)), 1.5), .14, .5), .38)
fill = cut(B('2406'), None, .42, 1.12, fade=.1)
save('set', room(mix((fill, .55, 0), (cut(B('1483'), None, 1.5, 1.5, fade=.9), .85, .36), (ta(.9), .9, .36), (cut(B('2089'), None, 1.2, 1.1, fade=.85), .5, .38), (cut(B('2314'), None, 1.2, 1.1, hp=2000, fade=.9), .35, .36)), .14, .5), .27)
save('gwang', room(mix((fill, .5, 0), (cut(B('1485'), None, 2.2, 1.2, fade=.9), 1., .36), (ta(.75), 1., .36), (cut(B('2089'), None, 1.4, .85, fade=.85), .55, .38), (cut(B('2089'), None, 1.4, 1.27, fade=.85), .45, .52), (cut(B('2314'), None, 1.5, 1., hp=2000, fade=.9), .4, .36)), .16, .6), .33)
save('coin', mix((cut(B('0194'), 4.15, .5, 1., fade=.7), 1, 0), (cut(B('0194'), 7.7, .45, 1.08, fade=.7), .9, .16), (cut(K('chips-handle-4'), None, .4), .6, .08), (cut(B('0194'), 2.9, .5, .95, fade=.7), .8, .30)), .14)
save('joker', room(mix((ta(1.25), .55, 0), (pap(4, 1.05), .6, 0), *[(cut(B('2089'), None, .8, r, fade=.85), .42, .02+i*.075) for i, r in enumerate((1.12, 1.41, 1.68, 2.24))], (cut(B('0194'), 2.9, .5, 1.12, fade=.7), .55, .26), (cut(B('2314'), None, .9, 1.25, hp=2400, fade=.9), .3, .02)), .16, .45), .19)
save('steal', mix((cut(K('card-slide-5'), None, .16, 1.4, hp=600), 1, 0), (cut(B('0340'), None, .3, 1.1, fade=.7), .5, .07)), .07)
save('fail', room(mix((cut(K('card-shuffle'), .45, .5, .9), .8, 0), (ta(.5), .8, .04), (cut(B('1482'), None, 1.2, .7, fade=.9), .7, .04)), .1, .4), .16)
save('turn', mix((cut(B('0466'), .90, .10, 1.), 1, 0), (cut(B('0466'), .90, .12, 1.33), 1, .12)), .06)
clap = rd(B('2363')); a = clap[int(.35*SR):int(2.6*SR)].copy(); a *= np.interp(np.arange(len(a))/SR, [0, .06, 1.1, 2.25], [0, 1, .9, 0]); b = rd(B('3518'))[int(2.0*SR):int(4.2*SR)].copy(); b *= np.interp(np.arange(len(b))/SR, [0, .08, 1.0, 2.2], [0, 1, .85, 0])
save('clap', mix((a/np.abs(a).max(), 1, 0), (b/np.abs(b).max(), .8, .03)), .12)
