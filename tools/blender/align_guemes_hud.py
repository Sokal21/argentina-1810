"""Face the five Temple recesses towards the same camera as the rest of the HUD."""
import bpy,sys
from mathutils import Vector
src,dst=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
obj, = [o for o in bpy.context.scene.objects if o.type=='MESH']
mesh=obj.data
mesh.transform(obj.matrix_world)
obj.matrix_world.identity()
# Blender coordinates: +X right, -Y towards camera, Z up. Gaps between disconnected meshes.
belt=[v for v in mesh.vertices if v.co.y < -.4]
# Follow the plank from its front edge across UV seams.
def key(i): return tuple(round(x,5) for x in mesh.vertices[i].co)
neighbors={}
for edge in mesh.edges:
    a,b=map(key,edge.vertices)
    neighbors.setdefault(a,set()).add(b)
    neighbors.setdefault(b,set()).add(a)
plank=set()
todo=[key(v.index) for v in mesh.vertices if -.31 < v.co.y < 0]
while todo:
    k=todo.pop()
    if k in plank: continue
    plank.add(k)
    todo.extend(neighbors[k]-plank)
slots=[v for v in mesh.vertices if key(v.index) in plank]
assert len(belt)==510 and len(slots)==351, (len(belt),len(slots))
for v in slots:
    x,y,z=v.co
    v.co=(x, -.05-(z-.0955), -.005+(y+.0822)*.385)
for v in belt:
    v.co += Vector((0,.508,-.249))
for v in mesh.vertices:
    v.co.z+=.249
    v.co/=1.249
mesh.update()
if mesh.has_custom_normals:
    bpy.context.view_layer.objects.active=obj
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_yup=True)
