"""Blender -b --python tools/blender/ruka.py -- assets/ruka/3d/familiar-blender.glb
One mesh, one nearest-filtered atlas. Units in metres before normalization.
"""
import bpy, math, random, sys
from math import sin, cos, pi
from mathutils import Vector
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(1879)
uniform = rng.uniform
# Rounded ends joined by straight walls. Front faces -Y (+Z after glTF export).
R, HALF, HEIGHT = 2.82, 1.97, 5.04
N = 96
verts, faces, tex = [], [], []
# Texture strips run parallel to fibres. Each strip uses a separate warm palette.
palette = [
    ['753e21','9e572a','b57337','cf9049','db9e51','edb96b','ffdc94'],
    ['3a2018','522c1a','673c21','80512c','925f32','ad7541','c48c50'],
    ['24161a','341e1b','45291e','56331e','70432a','8b5836','a8754c'],
    ['61371f','84522c','996738','b5834e','c9a368','dfbf85','f4d698'],
    ['100d16']*7,
]
W, H = 1024, 128
atlas = np.ones((H*len(palette), W, 4), dtype=np.float32)
noise = np.random.default_rng(1810)
for n, colors in enumerate(palette):
    rgb = np.array([list(bytes.fromhex(c)) for c in colors])/255
    y,x = np.indices((H,W))
    u = (x + np.rint(1.3*np.sin(y*.046+x*.05))).astype(int)%W
    level = (3 + noise.normal(0,.76,W)[u] + noise.normal(0,.65,W)[u//9]
             + noise.normal(0,.61,(12,W))[(y+u%20)//14,u//2])
    if n<2:
        level -= np.clip((y-89)/18,0,2.1)
        level -= np.clip((10-y)/5,0,2)
    atlas[H*n:H*(n+1),:,:3] = rgb[np.clip(np.rint(level).astype(int),0,6)]
image = bpy.data.images.new('Paja y madera',width=W,height=len(atlas))
image.pixels[:] = atlas.ravel()
image.pack()

def face(points,strip,uv):
    start=len(verts)
    verts.extend(points)
    faces.append(tuple(range(start,len(verts))))
    tex.extend((u,(strip+.02+.96*v)/len(palette)) for u,v in uv)

def quad(a,b,c,d,strip,u0=0,u1=1,v0=0,v1=1):
    face((a,b,c,d),strip,[(u0,v0),(u1,v0),(u1,v1),(u0,v1)])

def pole(a,b,r,strip=2,sides=7,top=.93):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized()*r
    v=axis.cross(u)
    ring=[u*cos(i*2*pi/sides)+v*sin(i*2*pi/sides) for i in range(sides)]
    start=uniform(0,.88)
    for i,p in enumerate(ring):
        q=ring[(i+1)%sides]
        quad(a+p,a+q,b+q*top,b+p*top,strip,start+i*.012,start+(i+1)*.012)
    for end,f,order in [(a,1,-1),(b,top,1)]:
        face([end+p*f for p in ring[::order]],strip,[(start+i*.008,.3) for i in range(sides)])

def ring(radius,z,fray=0,door=False,half=HALF):
    points=[]
    for i in range(N):
        j=i%48
        sign=1 if i<48 else -1
        angle=min(j,32)*pi/32
        x=-cos(angle)*radius
        y=-half-sin(angle)*radius if j<=32 else -half+(j-32)*half/8
        drift=.024*sin(i*.45)+.017*sin(i*.79)
        h=z+fray*(uniform(-.07,.07)+.035*sin(i*.39))
        if door and abs(i-16)<5: h+=.31*min(1,(5-abs(i-16))/2)
        points.append(Vector((sign*x*(1+drift*.4),sign*y*(1+drift*.45),h)))
    return points

def band(lo,hi,strip,opening=False,v0=0,v1=1):
    for i in range(N):
        if opening and 14<=i<18: continue
        j=(i+1)%N
        quad(lo[i],lo[j],hi[j],hi[i],strip,i/N,(i+1)/N,v0,v1)

# Reed panels and an inset, dark entry.
base=ring(R,0)
wall=ring(R-.17,2.21)
band(base,wall,1,True)
quad((-.72,-4.44,0),(.72,-4.44,0),(.72,-4.44,2.24),(-.72,-4.44,2.24),4)
for i in (14,18):
    p=base[i]
    quad(p,(p.x,-4.4,0),(p.x,-4.4,2.2),wall[i],2)
for i in [0,5,10,14,18,22,27,32,36,40,44,48,53,58,64,70,75,80,84,88,92]:
    p,q=base[i],wall[i]
    pole(p*1.035,(q.x*1.02,q.y*1.02,2.22),.102 if i in (14,18) else uniform(.073,.098))
for z in (.38,1.18,1.86):
    r=R-z*.075+.035
    band(ring(r,z),ring(r,z+.066),2,True)
for x in (-.595,.595):
    pole((x,-4.84,0),(x*.98,-4.72,2.23),.103)
    for z in (1.84,1.92): pole((x,-4.74,z),(x,-4.74,z+.06),.125,3,8,1)
pole((-.88,-4.76,2.04),(.88,-4.76,2.04),.117)
# Four overlapping coats, with projecting ragged lips and individual straw tufts.
for layer,(r,z,r2,z2) in enumerate([(3.16,1.82,2.52,2.86),(2.66,2.56,1.89,3.56),(2.04,3.28,1.2,4.13),(1.39,3.94,.44,4.63)]):
    lip=ring(r,z,1,layer==0)
    inner=ring(r-.39,z+.04,.45,layer==0)
    mid=ring(r-.08,z+.32,.4,layer==0)
    upper=ring(r2,z2,.4)
    band(inner,lip,1)
    band(lip,mid,0,v1=.32)
    band(mid,upper,0,v0=.32)
    for i,p in enumerate(lip):
        q=lip[(i+1)%N]
        for k in range(2):
            f=uniform(.04,.54)
            a=p.lerp(q,f)
            b=a.lerp(upper[i],uniform(.16,.43))
            a.z-=uniform(.02,.14)
            side=(q-p).normalized()*uniform(.026,.07)
            a.xy*=1.013
            b.xy*=1.04
            face((a-side,a+side,b),0,[(i/N,.12),(i/N+.003,.12),(i/N,.4)])
# Rounded ridge roll with rope lashings.
pole((0,-2.06,4.51),(0,2.06,4.51),.51,0,14,1)
for y in [-2,-1.28,-.57,.2,.96,1.73,2.02]:
    pole((0,y-.045,4.51),(0,y+.045,4.51),.535,2,14,1)
for x in [-.49,.49]:
    pole((x,-2.22,4.36),(x,2.22,4.36),.061,2)
for sign in [-1,1]:
    for k in range(4):
        y=sign*(2.06+.117*k)
        pole((0,y,4.51),(0,y+sign*.117,4.51),.51*cos(k*pi/8),0,12,max(.02,cos((k+1)*pi/8)/cos(k*pi/8)))

mesh=bpy.data.meshes.new('Ruka familiar')
mesh.from_pydata([tuple(v/HEIGHT for v in p) for p in verts],[],faces)
mesh.update()
uv=mesh.uv_layers.new()
for loop in mesh.loops: uv.data[loop.index].uv=tex[loop.vertex_index]
obj=bpy.data.objects.new('Ruka familiar',mesh)
bpy.context.collection.objects.link(obj)
mat=bpy.data.materials.new('Coirón, junco y madera')
mat.use_nodes=True
mat.use_backface_culling=False
nodes=mat.node_tree.nodes
sampler=nodes.new('ShaderNodeTexImage')
sampler.image=image
sampler.interpolation='Closest'
mat.node_tree.links.new(sampler.outputs['Color'],nodes.get('Principled BSDF').inputs['Base Color'])
obj.data.materials.append(mat)
print('Triangles:',sum(len(f)-2 for f in faces))
bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format='GLB',export_yup=True)
