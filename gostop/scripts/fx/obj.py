# 엽전, 꽃잎, 싸리비, 폭탄을 3차원으로 빚어 굽는다.  python(bpy) obj.py coin|petal|broom|bomb
import bpy, os, sys, math, random
from mathutils import Vector, Matrix
K=sys.argv[1]; random.seed(4); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; col=bpy.context.collection
FONT=os.path.abspath(os.environ.get('FONT','YeonSung-Regular.ttf')); OUT=os.path.abspath('o')
def s2l(h): h=h.lstrip('#'); return tuple((lambda v: v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in (0,2,4))
def mat(c,metal=0,rough=.4,coat=0,emit=0,sss=0,bump=0,scale=20,c2=None):
    m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; I=b.inputs; I['Base Color'].default_value=(*s2l(c),1); I['Metallic'].default_value=metal; I['Roughness'].default_value=rough; I['Coat Weight'].default_value=coat
    if emit: I['Emission Color'].default_value=(*s2l(c),1); I['Emission Strength'].default_value=emit
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.3,.12,.1)
    if bump or c2:
        t=nt.nodes.new('ShaderNodeTexCoord'); n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=8; nt.links.new(t.outputs['Object'],n.inputs[0])
        if bump: u=nt.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; nt.links.new(n.outputs[0],u.inputs['Height']); nt.links.new(u.outputs[0],I['Normal'])
        if c2: r=nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.36; r.color_ramp.elements[1].position=.66; r.color_ramp.elements[0].color=(*s2l(c2),1); r.color_ramp.elements[1].color=(*s2l(c),1); nt.links.new(n.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],I['Base Color'])
    return m
def obj(me,m,name='o'):
    o=bpy.data.objects.new(name,me); col.objects.link(o)
    if m: me.materials.append(m)
    return o
def light(loc,e,size,c=(1,1,1),at=(0,0,0)):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; l.color=c; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); col.objects.link(o)
def cam(w,h,scale,loc=(0,0,10),at=(0,0,0)):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=scale; o=bpy.data.objects.new('c',c); o.location=loc; o.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); col.objects.link(o); sc.camera=o; sc.render.resolution_x=w; sc.render.resolution_y=h
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; bg=wd.node_tree.nodes['Background']; bg.inputs[0].default_value=(.42,.47,.55,1) if K!='bomb' else (.10,.11,.14,1); bg.inputs[1].default_value=.7
sc.render.engine='CYCLES'; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.file_format='PNG'
def shot(n): sc.render.filepath=f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True); print('구움',n,flush=True)
light((-4,5,6),420,3,(1,.95,.86)); light((5,1,4),160,3,(1,.85,.65)); light((0,-5,3),120,4,(.75,.86,1))
if K=='coin':
    gold=mat('#f2b43c',1,.24,bump=.12,scale=9,c2='#b8741a'); dark=mat('#7a4510',1,.42)
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'
    def ring(r,n=72,sq=False):
        s=c.splines.new('POLY'); P=[(r,r),(r,-r),(-r,-r),(-r,r)] if sq else [(r*math.cos(i/n*2*math.pi),r*math.sin(i/n*2*math.pi)) for i in range(n)]; s.points.add(len(P)-1); s.use_cyclic_u=True
        for p,(x,y) in zip(s.points,P): p.co=(x,y,0,1)
    root=bpy.data.objects.new('r',None); col.objects.link(root)
    def plate(rs,ext,m):
        global c; c=bpy.data.curves.new('c','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=ext; c.bevel_depth=.018; c.bevel_resolution=2
        for r,q in rs: ring(r,sq=q)
        o=obj(c,m); o.parent=root
    plate([(1,0),(.27,1)],.05,dark); plate([(1,0),(.86,0)],.10,gold); plate([(.36,1),(.27,1)],.10,gold)
    F=bpy.data.fonts.load(FONT)
    for sgn in (1,-1):
        for t,(x,y) in zip('화투대길',((0,.61),(0,-.61),(.61,0),(-.61,0))):
            q=bpy.data.curves.new('t','FONT'); q.font=F; q.body=t; q.size=.52; q.align_x='CENTER'; q.align_y='CENTER'; q.extrude=.03; q.bevel_depth=.012; o=obj(q,gold); o.parent=root; o.location=(x*sgn,y,.075*sgn); o.rotation_euler=(0,0 if sgn>0 else math.pi,0)
    cam(192,192,2.25)
    for f in range(12): root.rotation_euler=(.32,f/12*math.pi+.06,.10); shot(f'coin{f:02d}')
if K=='petal':
    def petal(n,cols,w,l,notch,curl,sc_=1):
        U,V=22,30; vs=[];fs=[]
        for j in range(V+1):
            t=j/V; hw=w*math.sin(math.pi*min(1,t**.78))**.72*(1 if t<.97 else .9)
            for i in range(U+1):
                s=i/U*2-1; x=s*hw; y=(t-.5)*l+(-notch*(1-abs(s))**1.6*max(0,(t-.72)/.28) if notch else 0); z=curl*(s*s*.55+(t-.35)**2*1.1)-.06*math.sin(t*9)*abs(s); vs.append((x,y,z))
        for j in range(V):
            for i in range(U): a=j*(U+1)+i; fs.append((a,a+1,a+U+2,a+U+1))
        me=bpy.data.meshes.new('p'); me.from_pydata(vs,[],fs); me.shade_smooth(); m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.38; b.inputs['Subsurface Weight'].default_value=.35; b.inputs['Subsurface Radius'].default_value=(.4,.2,.2); b.inputs['Coat Weight'].default_value=.25
        t=nt.nodes.new('ShaderNodeTexCoord'); s=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-l/2; mr.inputs[2].default_value=l/2; r=nt.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].color=(*s2l(cols[0]),1); e[1].color=(*s2l(cols[2]),1); q=e.new(.45); q.color=(*s2l(cols[1]),1); L=nt.links.new; L(t.outputs['Object'],s.inputs[0]); L(s.outputs['Y'],mr.inputs[0]); L(mr.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Base Color']); L(r.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=.18
        w_=nt.nodes.new('ShaderNodeTexWave'); w_.inputs['Scale'].default_value=2.6; w_.inputs['Distortion'].default_value=1.2; bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.12; L(t.outputs['Object'],w_.inputs[0]); L(w_.outputs[0],bu.inputs['Height']); L(bu.outputs[0],b.inputs['Normal']); return obj(me,m)
    cam(192,192,2.3)
    J=[('#a3123a',"#ef3f68",'#ffb0c0',.62,1.45,0,.5),('#e86f9c','#ffc1d6','#fff3f7',.60,1.55,.34,.45),('#5a2aa8','#9a6be8','#dcc8ff',.50,1.75,0,.7),('#c97a10','#ffca3e','#fff3b8',.34,1.85,0,.5),('#c21d10','#ff5a2a','#ffc06a',.56,1.6,0,.6),('#0f7a55','#4cd39a','#d8ffe9',.40,1.75,0,.55)]
    for i,(a,b_,c_,w,l,no,cu) in enumerate(J): o=petal(i,(a,b_,c_),w,l,no,cu); o.rotation_euler=(.35,.28,.5); shot(f'petal{i}'); bpy.data.objects.remove(o)
if K=='broom':
    bam=mat('#c99a4e',0,.35,.4,bump=.1,scale=6,c2='#94652a'); st=[mat('#e0b765',0,.6,c2='#a87a35',scale=3),mat('#c79a4a',0,.6),mat('#f1d08a',0,.55)]; red=mat('#c42016',0,.4,.3)
    def cyl(p,q,r,m):
        v=Vector(q)-Vector(p); bpy.ops.mesh.primitive_cylinder_add(vertices=28,radius=r,depth=v.length,location=(Vector(p)+Vector(q))/2); o=bpy.context.object; o.rotation_euler=v.to_track_quat('Z','Y').to_euler(); o.data.materials.append(m); o.data.shade_smooth(); return o
    cyl((0,.4,0),(0,4.1,0),.105,bam)
    for y in (1.2,2.0,2.8,3.6): cyl((0,y-.025,0),(0,y+.025,0),.122,bam)
    for k in range(900):
        c=bpy.data.curves.new('s','CURVE'); c.dimensions='3D'; c.bevel_depth=random.uniform(.010,.019); s=c.splines.new('NURBS'); s.points.add(3); s.use_endpoint_u=True; s.order_u=4; a=random.uniform(0,2*math.pi); r=random.random()**.5; x0,z0=.17*r*math.cos(a),.17*r*math.sin(a); x1=x0*6.6+random.gauss(0,.10); z1=z0*3.4; L=random.uniform(1.75,2.25)-abs(x1)*.35
        for p,(x,y,z) in zip(s.points,((x0,.95,z0),(x0*1.25,.35,z0),(x1*.62,-.55*L*.6,z1*.7),(x1+random.gauss(0,.07)+.24,-L*.85,z1))): p.co=(x,y,z,1)
        obj(c,random.choice(st))
    for y,r in ((.78,.225),(.62,.235),(.44,.262)): 
        bpy.ops.mesh.primitive_torus_add(major_radius=r-.02,minor_radius=.048,location=(0,y,0),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(red); bpy.context.object.data.shade_smooth()
    cam(420,640,6.7,(0,1.05,10),(0,1.05,0)); shot('broom')
if K=='bomb':
    lac=mat('#0d0a10',.1,.12,1); gold=mat('#f0b03a',1,.22); rope=mat('#d9b67a',0,.8,bump=.5,scale=40,c2='#8d6a35')
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=40,radius=1); o=bpy.context.object; o.data.materials.append(lac); o.data.shade_smooth()
    for rx,ry in ((math.pi/2+.35,0),):
        bpy.ops.mesh.primitive_torus_add(major_radius=1.0,minor_radius=.045,major_segments=80,rotation=(1.15,.18,0)); bpy.context.object.data.materials.append(gold); bpy.context.object.data.shade_smooth()
    # 자개 매화 문양
    na=bpy.data.materials.new('n'); na.use_nodes=True; nt=na.node_tree; b=nt.nodes['Principled BSDF']; v=nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=9; h=nt.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=.5; h.inputs['Value'].default_value=1.7; nt.links.new(v.outputs['Color'],h.inputs['Color']); nt.links.new(h.outputs[0],b.inputs['Base Color']); nt.links.new(h.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=.3; b.inputs['Roughness'].default_value=.12; b.inputs['Metallic'].default_value=.4
    d=Vector((-.12,-.18,1)).normalized(); Q=d.to_track_quat('Z','Y')
    for i in range(6):
        a=i*2*math.pi/5+math.pi/2; p=Vector((math.cos(a)*.27,math.sin(a)*.27,0)) if i<5 else Vector(); w=(Q@Vector((p.x,p.y,math.sqrt(max(0,1.0-p.length**2))))); bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=.185 if i<5 else .08,location=w); q=bpy.context.object; q.scale=(1,1,.16 if i<5 else .5); q.rotation_euler=w.to_track_quat('Z','Y').to_euler(); q.data.materials.append(na if i<5 else gold); q.data.shade_smooth()
    n=Vector((.55,.75,.30)).normalized(); bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.27,depth=.34,location=n*1.08); q=bpy.context.object; q.rotation_euler=n.to_track_quat('Z','Y').to_euler(); q.data.materials.append(gold); q.data.shade_smooth(); mo=q.modifiers.new('b','BEVEL'); mo.width=.04; mo.segments=3
    c=bpy.data.curves.new('f','CURVE'); c.dimensions='3D'; c.bevel_depth=.062; s=c.splines.new('NURBS'); s.points.add(3); s.use_endpoint_u=True
    for p,x in zip(s.points,(n*1.2,n*1.55,n*1.62+Vector((.32,.12,0)),n*1.5+Vector((.62,.02,.1)))): p.co=(*x,1)
    obj(c,rope); cam(288,288,3.5,(.3,.32,10),(.3,.32,0)); shot('bomb')
