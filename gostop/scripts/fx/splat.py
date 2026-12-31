# 먹물이 튀는 그림: 거리장으로 만든 방울을 옻칠처럼 반짝이게 칠한다 (8장)
import numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
S=2; N=320*S; rng=np.random.default_rng(31)
def hx(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)])/255.
def ramp(t,st): p=[s[0] for s in st]; c=np.array([hx(s[1]) for s in st]); t=np.clip(t,0,1); return np.stack([np.interp(t,p,c[:,k]) for k in range(3)],-1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
Y,X=np.mgrid[0:N,0:N]; X=(X-N/2)/(N/2); Y=(Y-N/2)/(N/2)
F=[]; k=17
for i in range(k):
    a=2*np.pi*(i+rng.uniform(-.32,.32))/k; F.append(dict(a=a,l=rng.uniform(.36,.86)*(1 if i%2 else .78),w=rng.uniform(.030,.062),h=rng.uniform(.040,.085)))
D=[dict(a=rng.uniform(0,2*np.pi),l=rng.uniform(.52,.95),r=rng.uniform(.010,.036)) for _ in range(46)]
nz=nd.gaussian_filter(rng.standard_normal((N,N)),26*S); nz/=nz.std(); n2=nd.gaussian_filter(rng.standard_normal((N,N)),(7*S,16*S)); n2/=n2.std()
sheet=Image.new('RGBA',(320*3,320*2)); T=[.10,.24,.42,.62,.82,1.]
for f,t in enumerate(T):
    fld=np.exp(-((X**2+Y**2)/(.235*(.35+.65*t))**2)*1.05)*1.35
    for q in F:                                                  # 뻗어 나가는 줄기: 끝에 맺힌 방울
        c,s=np.cos(q['a']),np.sin(q['a']); u=X*c+Y*s; v=-X*s+Y*c; L=q['l']*(1-(1-t)**2.2); w=q['w']*(1.15-.62*np.clip(u/L,0,1)); 
        fld+=np.exp(-(v/w)**2)*ss(-.04,.05,u)*(1-ss(L*.86,L,u))*.72; fld+=np.exp(-(((u-L)/q['h'])**2+(v/q['h'])**2))*1.05*min(1,t*1.6)
    for q in D:
        L=q['l']*(1-(1-min(1,t*1.15))**1.8); r=q['r']*(1.1 if t>.2 else .6); u=X-np.cos(q['a'])*L; v=Y-np.sin(q['a'])*L; c,s=np.cos(q['a']),np.sin(q['a']); st=1+1.6*(1-t); al=(u*c+v*s)/st; pe=-u*s+v*c; fld+=np.exp(-(al**2+pe**2)/r**2)*.98
    fld*=1+.05*nz
    m=fld>.42; dn=nd.distance_transform_edt(m); a=nd.gaussian_filter(ss(.36,.48,fld),.7*S)
    H=np.sqrt(np.clip(dn,0,22*S)/(22*S))*17*S; H=nd.gaussian_filter(H,2.0*S)+n2*.55*S*ss(8*S,26*S,dn); gy,gx=np.gradient(H); z=1/np.sqrt(1+gx**2+gy**2); nx,ny=-gx*z,-gy*z; ry=-2*z*ny; rx=2*z*nx
    e=.23+.20*np.tanh(ry*1.7)+.05*np.sin(rx*3+ry*4+n2*.6); hl=np.exp(-(((ry-.80)/.16)**2+((rx+.30)/.36)**2))+.5*np.exp(-(((ry-.35)/.05)**2+((rx-.62)/.3)**2))
    c=ramp(e,[(0,'#050209'),(.22,'#150926'),(.45,'#33195c'),(.75,'#6c44ad'),(1,'#b795ee')]); ir=.5+.5*np.cos(2*np.pi*(n2*.18+rx*.55+ry*.35)[...,None]+np.array([0,2.1,4.2])); fr=(1-z)**1.5; c=c+ir*fr[...,None]*.42; c=np.clip(c+hl[...,None]*np.array([1,.97,1.]),0,1)
    rim=ss(0,2.2*S,dn)*(1-ss(2.2*S,5*S,dn))*ss(0,.7,-ny); c=np.clip(c+rim[...,None]*np.array([.55,.45,.85]),0,1)
    sh=nd.gaussian_filter(nd.shift(a,(5*S,3*S),order=1),5*S)*.55; A=a+sh*(1-a); col=np.where(A[...,None]>1e-4,c*a[...,None]/np.maximum(A,1e-4)[...,None],0)
    I=Image.fromarray((np.dstack([col,A])*255+.5).astype(np.uint8),'RGBA').resize((320,320),Image.LANCZOS); sheet.paste(I,(f%3*320,f//3*320))
sheet.save(sys.argv[1]); b=Image.new('RGB',sheet.size,(9,58,47)); b.paste(sheet,(0,0),sheet); b.save(sys.argv[2])
