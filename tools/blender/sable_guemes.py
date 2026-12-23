"""blender -b -t 4 --python tools/blender/sable_guemes.py
One unit per character height. Grip at origin, blade up in glTF.
"""
import bpy
from math import sin, cos, pi
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
verts, faces, slots = [], [], []

def sweep(rings, colors):
    start = len(verts)
    n = len(rings[0])
    for i, ring in enumerate(rings):
        verts.extend(ring)
        if i:
            for k in range(n):
                a = start + (i-1)*n
                b = (k+1)%n
                faces.append((a+k, a+b, a+b+n, a+k+n))
                slots.append(colors[k % len(colors)])
    faces.extend([tuple(reversed(range(start,start+n))), tuple(range(len(verts)-n,len(verts)))])
    slots.extend([colors[0]]*2)

# Six facets across the blade, tapering only near the point.
blade = []
for i in range(21):
    t = i/20
    w = (.014-.004*t) * max(.015, min(1,(1-t)*6))
    x = .080*t**2.6
    blade.append([(x+a*w,b*w,.048+.443*t) for a,b in
                  [(-1,0),(-.58,-.17),(.8,-.23),(1,0),(.8,.23),(-.58,.17)]])
sweep(blade,[0,1,2,2,1,0])

def lathe(profile, material):
    sweep([[(rx*cos(k*pi/6), ry*sin(k*pi/6),z) for k in range(12)]
           for z,rx,ry in profile], [material])

lathe([(-.045,.009,.008),(0,.011,.009),(.04,.009,.008)],4)
for i in range(8):
    z=-.035+.009*i
    lathe([(z,.010,.009),(z+.002,.0115,.010),(z+.003,.010,.009)],5)
lathe([(-.054,.006,.006),(-.048,.015,.013),(-.037,.013,.011)],3)
lathe([(.033,.012,.010),(.039,.014,.012),(.043,.038,.022),(.049,.037,.02),(.053,.014,.008)],3)

# Bow from pommel to guard, ending in a short rolled quillon.
path=[(-.006,-.046),(-.024,-.041),(-.035,-.026),(-.041,-.002),(-.041,.028),
      (-.036,.042),(-.026,.046),(.03,.046),(.043,.042),(.048,.035),(.045,.031)]
bow=[]
for i,(x,z) in enumerate(path):
    tangent=(Vector(path[min(i+1,len(path)-1)])-Vector(path[max(0,i-1)])).normalized()
    bow.append([(x+tangent.y*.004*cos(k*pi/4),.007*sin(k*pi/4),z-tangent.x*.004*cos(k*pi/4)) for k in range(8)])
sweep(bow,[3])
mesh=bpy.data.meshes.new('Sable')
mesh.from_pydata(verts,[],faces)
for name,color in [('Filo','fff6da'),('Acero','b5cadd'),('Lomo','657488'),('Bronce','e5a640'),('Cuero','341b14'),('Trenza','704329')]:
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=tuple((c/255)**2.2 for c in bytes.fromhex(color))+(1,)
    mat.use_nodes=True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value=mat.diffuse_color
    mesh.materials.append(mat)
for f,slot in zip(mesh.polygons,slots):
    f.material_index=slot
bpy.context.collection.objects.link(bpy.data.objects.new('Sable',mesh))
bpy.ops.export_scene.gltf(filepath=bpy.path.abspath('//assets/guemes/3d/sable.glb'),export_format='GLB')
