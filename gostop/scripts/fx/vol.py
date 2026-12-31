# 부피 있는 불덩이: 3차원 잡음 속을 빛줄기로 지나가며 불과 연기를 쌓는다
import numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
rng=np.random.default_rng(int(sys.argv[3]) if len(sys.argv)>3 else 21); N=320; FR=16; G=96
def hx(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)],np.float32)/255.
def ramp(t,st): p=[s[0] for s in st]; c=np.array([hx(s[1]) for s in st]); t=np.clip(t,0,1); return np.stack([np.interp(t,p,c[:,k]) for k in range(3)],-1).astype(np.float32)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def base(s): g=nd.gaussian_filter(rng.standard_normal((G,G,G)).astype(np.float32),s,mode='wrap'); return g/g.std()
A=base(5.); B=base(5.)
def smp(V,p): return nd.map_coordinates(V,(p*G/2.).reshape(3,-1)%G,order=1,mode='grid-wrap',prefilter=False).reshape(p.shape[1:])
def billow(p,t):                                                   # 뭉게뭉게: 접힌 잡음을 겹친다
    o=np.zeros(p.shape[1:],np.float32); a=1.; f=1.
    for k in range(4): v=smp(A if k%2==0 else B,p*f+np.array([.13*k,.7*k,-t*.35*(k+1)],np.float32).reshape(3,*[1]*(p.ndim-1))); o+=a*np.minimum(np.abs(v),1.9)*.95; a*=.46; f*=2.1
    return o/1.8
def field(p,t,R):
    r=np.sqrt((p**2).sum(0)); q=p/np.maximum(R,.05)*1.0; n=billow(q*.46+.12*p,t); return (R*(.60+.60*n)-r)/R,n,r
Y,X=np.mgrid[0:N,0:N].astype(np.float32); X=(X-N/2+.5)/(N/2); Y=(Y-N/2+.5)/(N/2); L=np.array([-.42,-.66,-.62],np.float32); L/=np.linalg.norm(L)
sheet=Image.new('RGBA',(N*4,N*4)); ST=52
for f in range(FR):
    t=(f+.4)/FR; R=.60*(1-(1-min(1,t*1.55))**3.4)*(1+.10*t); zs=np.linspace(-1.1,1.1,ST,dtype=np.float32); dz=2.2/ST
    C=np.zeros((N,N,3),np.float32); Tr=np.ones((N,N),np.float32); heatT=np.zeros((N,N),np.float32)
    cool=np.exp(-t*2.1)
    for z in zs:                                                   # 앞(-z)에서 뒤로
        act=(X*X+Y*Y+z*z<(R*1.75)**2)&(Tr>.02)
        if act.sum()<4: continue
        p=np.stack([X[act],Y[act],np.full(act.sum(),z,np.float32)]); d,n,r=field(p,t,R)
        hole=ss(.50,1.05,t)*1.15; dens=np.clip((d-hole*(1.0-n*.55))*9.,0,1)
        k=dens>0.004
        if not k.any(): continue
        # 그늘: 빛 쪽으로 몇 걸음
        sh=np.zeros(len(d),np.float32); pk=p[:,k]
        s=np.zeros(k.sum(),np.float32)
        for j in (1,2,4): dd,_,_=field(pk+L[:,None]*.07*j,t,R); s+=np.clip(dd*7,0,1)*.07*(1.3 if j==1 else 2.2)
        sh[k]=np.exp(-s*4.6)
        T=np.clip((.94+d*1.0-(n-.42)*1.5)*1.62*cool+.62*np.exp(-t*8),0,1.15)
        em=ramp(T/1.1,[(0,'#000000'),(.20,'#3a0802'),(.36,'#a81e02'),(.52,'#f05a08'),(.68,'#ffa820'),(.84,'#ffe27a'),(1,'#ffffff')])*(1.25+1.1*T[:,None])
        al=ramp(np.clip(.10+sh*.95,0,1),[(0,'#170d12'),(.3,'#40292a'),(.6,'#8f7262'),(.85,'#dcc6a6'),(1,'#fff3da')])
        w=ss(.20,.42,T)[:,None]; c=al*(1-w)*(.9)+em*w+em*.25*(1-w)
        a=1-np.exp(-dens*dz*(34-18*ss(.45,1,t))); tr=Tr[act]; C[act]+=(tr*a)[:,None]*c; Tr[act]=tr*(1-a); heatT[act]+=tr*a*T*w[:,0]
    al=1-Tr; col=np.where(al[...,None]>1e-3,C/np.maximum(al,1e-3)[...,None],0); col=1-np.exp(-col*1.35); col=col**.92
    g=np.clip(nd.gaussian_filter(heatT,13)*1.0*np.exp(-t*2.),0,.8); fade=1-ss(.80,1.03,t); al=al*fade; AA=al+g*(1-al); col=np.where(AA[...,None]>1e-4,(np.clip(col,0,1)*al[...,None]+hx('#ff8226')*(g*(1-al))[...,None])/np.maximum(AA,1e-4)[...,None],0)
    I=Image.fromarray((np.dstack([col,AA])*255+.5).clip(0,255).astype(np.uint8),'RGBA'); sheet.paste(I,(f%4*N,f//4*N)); print(f,end=' ',flush=True)
sheet.save(sys.argv[1]); b=Image.new('RGB',sheet.size,(9,58,47)); b.paste(sheet,(0,0),sheet); b.save(sys.argv[2])
