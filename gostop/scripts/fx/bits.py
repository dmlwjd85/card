# 금 간 자리(금칠), 타격 별, 충격 고리, 빛살, 바람 자락, 불꽃 혀, 불씨
import numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
rng=np.random.default_rng(12)
def hx(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)])/255.
def ramp(t,st): p=[s[0] for s in st]; c=np.array([hx(s[1]) for s in st]); t=np.clip(t,0,1); return np.stack([np.interp(t,p,c[:,k]) for k in range(3)],-1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def save(n,c,a,w,h=None): I=Image.fromarray((np.dstack([np.clip(c,0,1),np.clip(a,0,1)])*255+.5).astype(np.uint8),'RGBA').resize((w,h or w),Image.LANCZOS); I.save(n); return I
def grid(N): Y,X=np.mgrid[0:N,0:N]; return (X-N/2+.5)/(N/2),(Y-N/2+.5)/(N/2)
def fb(h,w,s,ani=1.,mode='reflect'):
    o=np.zeros((h,w)); a=1
    for k in range(5): g=nd.gaussian_filter(rng.standard_normal((h,w)),(s,s*ani),mode=mode); o+=g/g.std()*a; a*=.55; s=max(.6,s/2.1)
    return o/o.std()
GOLD=[(0,'#5a2404'),(.3,'#c97814'),(.55,'#ffc84a'),(.8,'#fff0b0'),(1,'#ffffff')]
# 1) 판이 쩍 갈라지며 금이 스민다
import cv2
N=1024; L=np.zeros((N,N),np.float32)
def branch(x,y,a,l,w,d):
    n=int(l/16)
    for i in range(n):
        a+=rng.normal(0,.21); x2,y2=x+np.cos(a)*16,y+np.sin(a)*16; ww=w*(1-i/n*.75); cv2.line(L,(int(x*16),int(y*16)),(int(x2*16),int(y2*16)),1.,max(1,int(ww)),cv2.LINE_AA,4); x,y=x2,y2
        if d<3 and rng.random()<.17: branch(x,y,a+rng.choice([-1,1])*rng.uniform(.45,1.1),l*(1-i/n)*rng.uniform(.4,.75),ww*.65,d+1)
for i in range(13): a=2*np.pi*(i+rng.uniform(-.3,.3))/13; branch(N/2+np.cos(a)*30,N/2+np.sin(a)*30,a,rng.uniform(250,480),9.5,0)
X,Y=grid(N); r=np.hypot(X,Y); d=nd.distance_transform_edt(L>.4); core=ss(.35,.9,nd.gaussian_filter(L,1.2)); h=nd.gaussian_filter(np.minimum(d,6),1.5); gy,gx=np.gradient(h); e=.55-gy*.55-gx*.18+.16*fb(N,N,30)*.5
c=ramp(e,GOLD); gl=nd.gaussian_filter(L,14)*1.2+nd.gaussian_filter(L,4)*1.2; ga=np.clip(gl,0,.8)*(1-ss(.72,1.,r)); dark=nd.gaussian_filter(nd.shift(L,(5,3),order=1),3.2)*.9
A=core+(1-core)*np.clip(ga*.8+dark*.55*0,0,1); col=(c*core[...,None]+hx('#ffa63a')*((1-core)*np.clip(ga*.8,0,1))[...,None])/np.maximum(A,1e-4)[...,None]; save('crack.png',col,A*(1-ss(.86,1.,r)),512)
# 2) 타격 별: 길고 짧은 빛살이 한 점에서 터진다
N=768; X,Y=grid(N); r=np.hypot(X,Y)+1e-6; th=np.arctan2(Y,X); I=np.zeros((N,N))
for i in range(26):
    a=rng.uniform(-np.pi,np.pi); l=rng.choice([rng.uniform(.30,.55),rng.uniform(.68,.98)],p=[.62,.38]); w=rng.uniform(.018,.05)*(1.5 if l>.6 else 1); dd=np.angle(np.exp(1j*(th-a))); I=np.maximum(I,np.clip(1-np.abs(dd*r)/(w*(1-r/l).clip(0)*np.minimum(1,r*6)+1e-5),0,1)*(r<l))
I=nd.gaussian_filter(I,1.0); g=np.exp(-(r/.16)**2)*1.4+np.exp(-(r/.42)**2)*.55; e=I*1.05+g; c=ramp(np.clip(.32+e*.72-r*.30,0,1),[(0,'#e0400c'),(.4,'#ff9a1f'),(.7,'#ffe27c'),(1,'#ffffff')]); save('star.png',c,np.clip(I*1.0+g,0,1)*(1-ss(.9,1,r)),384)
# 3) 충격 고리: 먼지와 빛이 섞인 얇은 고리
N=768; X,Y=grid(N); r=np.hypot(X,Y); th=np.arctan2(Y,X); n=fb(N,N,22); rr=r+.018*n; ring=np.exp(-((rr-.80)/.030)**2)+.55*np.exp(-((rr-.70)/.10)**2)*(rr<.82)+.16*np.exp(-((rr-.5)/.22)**2)*(rr<.8); st=.72+.28*nd.gaussian_filter1d(rng.standard_normal(720),2.2,mode='wrap')[((th+np.pi)/(2*np.pi)*719).astype(int)]*2.; e=np.clip(ring*st,0,1.2); save('ring.png',ramp(.28+e*.7,[(0,'#b8541a'),(.4,'#ffb050'),(.75,'#fff0c0'),(1,'#ffffff')]),np.clip(e,0,1)*(1-ss(.93,1.,r)),384)
# 4) 뒤에서 뻗는 빛살(광·족보)
N=768; X,Y=grid(N); r=np.hypot(X,Y); th=np.arctan2(Y,X); K=48; b=np.zeros(1440)
for i in range(K): c0=rng.integers(1440); w=rng.integers(8,34); t=np.arange(1440); dd=np.minimum(np.abs(t-c0),1440-np.abs(t-c0)); b=np.maximum(b,ss(w,w*.25,dd)*rng.uniform(.35,1))
q=nd.map_coordinates(b,[((th+np.pi)/(2*np.pi)*1439)],order=1,mode='wrap'); f=(1-ss(.15,1.,r))**1.25; g=np.exp(-(r/.26)**2); e=q*f*.85+g*.8; save('rays.png',ramp(.45+e*.6,[(0,'#d98a1c'),(.5,'#ffce62'),(.8,'#fff2bc'),(1,'#ffffff')]),np.clip(e,0,1),384)
# 5) 바람 자락: 휘어지는 비단결
H,W=512,1536; yy,xx=np.mgrid[0:H,0:W]; u=xx/W; A=np.zeros((H,W)); C=np.zeros((H,W,3))
for i in range(34):
    y0=rng.uniform(.16,.84); am=rng.uniform(.04,.15); ph=rng.uniform(-.5,.7); w=rng.uniform(.0035,.020); s0,s1=rng.uniform(-.1,.45),rng.uniform(.62,1.08); y=y0+am*np.sin((u*1.35+ph)*np.pi)+.03*np.sin(u*9+i); env=ss(s0,s0+.28,u)*(1-ss(s1-.10,s1,u)); d=np.abs(yy/H-y); k=np.clip(1-d/(w*(.25+.75*env)),0,1)**.7*env*rng.uniform(.35,1.); col=[hx('#eafff4'),hx('#9ff5cf'),hx('#ffe9a6'),hx('#ffffff')][rng.integers(4)]; C=C*(1-k[...,None])+col*k[...,None]; A=A+k*(1-A)
bl=nd.gaussian_filter(A,(16,34))*.38; AA=A+bl*(1-A); C=(C*A[...,None]+hx('#8ff0c4')*(bl*(1-A))[...,None])/np.maximum(AA,1e-4)[...,None]; save('wind.png',C,AA,768,256)
# 6) 불씨
N=128; X,Y=grid(N); r=np.hypot(X,Y); g=np.exp(-(r/.20)**2)+.42*np.exp(-(r/.46)**2)*(1-ss(.8,1,r)); save('ember.png',ramp(np.clip(g,0,1),[(0,'#ff4a08'),(.45,'#ff8f1e'),(.8,'#ffe07a'),(1,'#ffffff')]),np.clip(g,0,1),48)
# 7) 불꽃 혀 여덟 장: 위로 솟는 잡음을 문턱으로 잘라 층을 칠한다
N=512; n1=fb(N*2,N,46,mode='wrap'); n2=fb(N*2,N,20,mode='wrap'); yy,xx=np.mgrid[0:N,0:N]; v=1-yy/N; u=(xx/N-.5)*2; S=Image.new('RGBA',(256*4,256*2))
for f in range(8):
    o=int(f/8*N*2); a=np.roll(n1,-o,0)[:N]; b=np.roll(n2,-o,0)[:N]          # 한 바퀴 돌면 이어진다
    wob=np.roll(np.roll(n1,-o,0),0)[:N]*.10*v; U=u+wob; base=1.28-v*1.75-np.abs(U*1.18)**2.4*1.5; e=base+(.34*a+.20*b)*(.35+v); k=ss(.0,.10,e); T=np.clip(e*.95,0,1.); c=ramp(T,[(0,'#c01a00'),(.18,'#f04a02'),(.42,'#ff9314'),(.68,'#ffd850'),(1,'#fffbe0')]); gl=nd.gaussian_filter(k,18)*.55; A=k+gl*(1-k); c=(c*k[...,None]+hx('#ff5a10')*(gl*(1-k))[...,None])/np.maximum(A,1e-4)[...,None]; A=A*ss(0,.03,v)*(1-ss(.90,1.,v))*(1-ss(.88,1.,np.abs(u)))
    S.paste(Image.fromarray((np.dstack([np.clip(c,0,1),A])*255+.5).astype(np.uint8),'RGBA').resize((256,256),Image.LANCZOS),(f%4*256,f//4*256))
S.save('flame.png')
