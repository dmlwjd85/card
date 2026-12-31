# 붓글씨 → 끌로 깎은 금속 글자. 거리장(SDF)으로 높이를 만들고 빛을 셈해 칠한다.
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
FONT=os.environ.get('FONT','YeonSung-Regular.ttf')  # Google Fonts Yeon Sung (SIL OFL 1.1)
rng=np.random.default_rng(7)
def hx(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)])/255.
def ramp(t,stops):
    p=[s[0] for s in stops]; c=np.array([hx(s[1]) for s in stops]); t=np.clip(t,0,1); return np.stack([np.interp(t,p,c[:,k]) for k in range(3)],-1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def noise(h,w,sy,sx): n=nd.gaussian_filter(rng.standard_normal((h,w)),(sy,sx)); return n/n.std()
STY={ # 얼굴색(아래→위), 옆면, 판, 테, 빛무리
 'gold': dict(face=[(0,'#7a3c05'),(.25,'#c97f17'),(.5,'#ffc948'),(.75,'#fff0a8'),(1,'#fffdf0')],side=('#6b0d08','#c3301c'),plate='#0d0504',rim='#ffcf6b',glow=('#ff9a2e',.55)),
 'fire': dict(face=[(0,'#8c0f00'),(.25,'#e63200'),(.5,'#ff8a00'),(.75,'#ffd84a'),(1,'#fffbe0')],side=('#3d0300','#a01403'),plate='#100201',rim='#ffb03a',glow=('#ff4a10',.9)),
 'ink':  dict(face=[(0,'#17062e'),(.25,'#3b1a78'),(.5,'#7a4fd0'),(.75,'#c9b0ff'),(1,'#fdf9ff')],side=('#0c0418','#35156a'),plate='#070310',rim='#b9a2ff',glow=('#5a2bd0',.7),nacre=.35),
 'pink': dict(face=[(0,'#9c0f46'),(.25,'#e23a7a'),(.5,'#ff85ae'),(.75,'#ffd0de'),(1,'#fffafb')],side=('#6a0830','#c42a62'),plate='#1a0410',rim='#ffd1a6',glow=('#ff5c96',.6)),
 'jade': dict(face=[(0,'#04392d'),(.25,'#0e8767'),(.5,'#3fd6a6'),(.75,'#c4ffe6'),(1,'#fbfffd')],side=('#5b3508','#c48a2c'),plate='#02100c',rim='#ffd98a',glow=('#27d79c',.55)),
 'blue': dict(face=[(0,'#071a63'),(.25,'#1b4fd0'),(.5,'#5a9bff'),(.75,'#cbe6ff'),(1,'#fcfeff')],side=('#5b3508','#c48a2c'),plate='#030717',rim='#ffd98a',glow=('#3d83ff',.6)),
 'red':  dict(face=[(0,'#5d0503'),(.25,'#b5140d'),(.5,'#f2452c'),(.75,'#ffc0a0'),(1,'#fffaf5')],side=('#5b3508','#c48a2c'),plate='#140202',rim='#ffd98a',glow=('#ff3a22',.6)),
 'green':dict(face=[(0,'#123b08'),(.25,'#3f8a1c'),(.5,'#93d84a'),(.75,'#e4ffb5'),(1,'#fdfff6')],side=('#5b3508','#c48a2c'),plate='#060f02',rim='#ffd98a',glow=('#8be04a',.5)),
 'pearl':dict(face=[(0,'#6a5560'),(.25,'#c9b2c4'),(.5,'#f6e9f4'),(.75,'#ffffff'),(1,'#ffffff')],side=('#6a3f08','#ffce61'),plate='#0b0303',rim='#ffe08c',glow=('#ffe9a0',.85),nacre=1.),
 'grey': dict(face=[(0,'#1e2725'),(.25,'#4c5a55'),(.5,'#93a49d'),(.75,'#dbe6e0'),(1,'#ffffff')],side=('#0b1110','#36423e'),plate='#050908',rim='#a9bcb3',glow=('#000000',.35)),
}
def make(text,style,size=430,S=2):
    st=STY[style]; F=ImageFont.truetype(FONT,size); pad=int(size*.34)
    x0,y0,x1,y1=F.getbbox(text); W=x1-x0+2*pad; H=y1-y0+2*pad
    im=Image.new('L',(W,H)); ImageDraw.Draw(im).text((pad-x0,pad-y0),text,font=F,fill=255)
    a=np.asarray(im)/255.; u=size/430.
    a=ss(.35,.65,nd.gaussian_filter(a,2.2*u)); m=nd.gaussian_filter(nd.binary_dilation(a>.5,iterations=max(1,int(7*u))).astype(float),2.6*u); m=ss(.32,.68,m)      # 획을 조금 살찌운다
    M=m>.5; din=nd.distance_transform_edt(M); dout=nd.distance_transform_edt(~M)
    b=17*u; h=np.clip(din,0,b); h=nd.gaussian_filter(h,1.5*u)*1.15+nd.gaussian_filter(np.minimum(din,46*u),5*u)*.28                                                 # 끌로 깎은 비탈 + 완만한 배
    grain=noise(H,W,1.1*u,20*u)*.55+noise(H,W,.8*u,6*u)*.3; h=h+grain*.05*u*M
    gy,gx=np.gradient(h); nz=1/np.sqrt(1+gx**2+gy**2); nx,ny=-gx*nz,-gy*nz                                                                                       # y는 아래로
    # 거울에 비친 가짜 방: 위는 밝은 하늘, 가운데 어두운 띠, 아래는 따뜻한 바닥
    ry=-2*nz*ny; rx=2*nz*nx; vert=np.linspace(1,0,H)[:,None]
    e=.50+.36*np.tanh(ry*2.1)+.10*np.sin(rx*3.1+ry*2)+.17*(vert-.5); e-=.30*np.exp(-((ry+.16)/.13)**2)*(np.abs(ny)>.05); e+=.55*np.exp(-(((ry-.78)/.2)**2+((rx+.25)/.55)**2)); e+=.018*grain
    face=ramp(e,st['face'])
    if st.get('nacre'):                                                                                                                                          # 자개: 조각마다 다른 무지갯빛
        n=int(W*H/(1500*u*u)); py,px=rng.uniform(0,H,n),rng.uniform(0,W,n); idx=np.zeros((H,W),int); seed=np.ones((H,W),bool); seed[py.astype(int),px.astype(int)]=False; lab=np.zeros((H,W),int); lab[py.astype(int),px.astype(int)]=np.arange(n); _,(iy,ix)=nd.distance_transform_edt(seed,return_indices=True); idx=lab[iy,ix]
        ph=rng.uniform(0,1,n)[idx]+noise(H,W,26*u,40*u)*.07+rx*.2; ir=.5+.5*np.cos(2*np.pi*(ph[...,None]+np.array([0,.33,.67]))); lum=rng.uniform(.8,1.12,n)[idx][...,None]; k=st['nacre']*.42; face=np.clip(face*(1-k)+face*(.55+.75*ir)*lum*k*1.35,0,1)
    edge=ss(0,3.2*u,din)*(1-ss(3.2*u,6.5*u,din)); up=ss(-.1,.8,-ny); face=np.clip(face+edge[...,None]*up[...,None]*.55,0,1)
    face*=(.62+.38*ss(0,5*u,din))[...,None]
    out=np.zeros((H,W,3)); al=np.zeros((H,W))
    def over(c,k):
        nonlocal out,al
        k=np.clip(k,0,1); na=k+al*(1-k); out=np.where(na[...,None]>1e-5,(c*k[...,None]+out*(al*(1-k))[...,None])/np.maximum(na,1e-5)[...,None],0); al=na
    sh=lambda x,dy,dx: nd.shift(x,(dy,dx),order=1)
    g,gs=st['glow']; ext=nd.gaussian_filter((dout<34*u).astype(float),30*u); over(np.ones((H,W,3))*hx(g),np.clip(ext*1.25-.12,0,1)**1.35*gs)
    plate=ss(.36,.64,nd.gaussian_filter((dout<27*u).astype(float),7*u)); low=np.maximum(plate,sh(plate,15*u,5*u))
    over(np.zeros((H,W,3)),nd.gaussian_filter(sh(low,17*u,7*u),11*u)*.62)
    pg=np.linspace(1.9,.55,H)[:,None,None]; body=np.clip(hx(st['plate'])*pg+noise(H,W,2*u,30*u)[...,None]*.006,0,1); over(body*.55,low)
    dp=nd.distance_transform_edt(plate>.5); shine=np.exp(-((dp-11*u)/(5*u))**2)*ss(.1,.9,vert+.25*np.sin(np.arange(W)/W*9)[None,:])*.35
    over(np.clip(body+shine[...,None],0,1),plate); rim=np.exp(-((dp-4.6*u)/(1.55*u))**2); rl=(.62+.5*vert+.25*np.sin(np.arange(W)[None,:]/(60*u)+np.arange(H)[:,None]/(38*u))); over(np.clip(hx(st['rim'])*rl[...,None],0,1),rim*plate)
    sd,sl=hx(st['side'][0]),hx(st['side'][1]); N=int(17*u)
    for k in range(N,0,-1): over(np.ones((H,W,3))*(sd+(sl-sd)*(1-k/N)**1.6),sh(m,k*.98,k*.30))                                                                       # 두께
    over(face,m)
    # 별 모양 반짝임 두세 개
    ys,xs=np.where((e>.98)&(din>8*u)); Y,X=np.mgrid[0:H,0:W]
    for j in range(3):
        if len(ys)<50: break
        i=rng.integers(len(ys)); cy,cx=ys[i],xs[i]; r=np.hypot(Y-cy,X-cx); L=rng.uniform(24,44)*u; s=np.exp(-r/(L*.16))+np.exp(-np.abs(X-cx)/(1.7*u))*np.exp(-np.abs(Y-cy)/(L*.55))+np.exp(-np.abs(Y-cy)/(1.7*u))*np.exp(-np.abs(X-cx)/(L*.55)); over(np.ones((H,W,3)),np.clip(s,0,1)*.95)
    A=(np.dstack([out,al])*255+.5).astype(np.uint8); I=Image.fromarray(A,'RGBA'); bb=Image.fromarray(((al>.03)*255).astype(np.uint8)).getbbox(); I=I.crop(bb)
    return I.resize((round(I.width/S),round(I.height/S)),Image.LANCZOS)
if __name__=='__main__':
    o=sys.argv[1]; os.makedirs(o,exist_ok=True)
    for j in sys.argv[2:]: n,t,s=j.split('='); I=make(t,s); I.save(f'{o}/{n}.png'); print(n,I.size)
