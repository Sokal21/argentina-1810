"""Prepare Western Horse by vinish.dev (CC BY 4.0). See animals.md."""
import os
import sys
import bpy
from mathutils import Matrix

src, dst = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
# The durations include a 0.72s trot and a 0.5s gallop.
scene.render.fps = 50
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
body = next(o for o in scene.objects if o.type == 'MESH' and o.parent == arm)
arm.animation_data_clear()
for bone in arm.pose.bones:
    bone.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active = body
mesh = body.data
for o in list(scene.objects):
    if o not in (body, arm):
        bpy.data.objects.remove(o, do_unlink=True)
for op in ['WELD','DECIMATE']:
    mod = body.modifiers.new(op,op)
    if op == 'WELD':
        mod.merge_threshold = 0.000001
    else:
        # Keep the narrow reins outside the neck and visible at the game's pixel size.
        leather = mesh.materials.find('Leather')
        reins = {i for p in mesh.polygons if p.material_index == leather for i in p.vertices
                 if -1.12 < mesh.vertices[i].co.y < -.28 and mesh.vertices[i].co.z > 1.4}
        for i in reins:
            v = mesh.vertices[i]
            v.co += v.normal * .007
            v.co.x *= 1.22
        mesh.update()
        mod.ratio = 7200 / len(mesh.polygons)
        mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
    bpy.ops.object.modifier_apply(modifier=mod.name)
mesh.validate()
mesh.update()
print('HORSE',len(mesh.polygons))
# The game reads colour maps, while the original coat is painted on vertices.
# Collapse all twelve materials into one strip of swatches for a single draw.
coat = ['24191a','39211b','512920','703724','904728','aa5a34','c37c4c','dfa56e','f4dfc3']
tack = {'Hair':'231a1a','Hoof':'352a25','Sole':'59453a','Shoe':'7b7369','Lash':'140f0f',
        'Eye_Brown':'161112','Leather':'613620','Leather_Dark':'311d15','Steel':'beaa89',
        'Blanket':'982629','Wool':'e9c99a'}
palette = coat + list(tack.values())
image = bpy.data.images.new('Caballo',width=len(palette),height=1)
image.pixels[:] = [v for c in palette for v in [*((x/255)**2.2 for x in bytes.fromhex(c)),1.]]
image.pack()
colors = mesh.color_attributes['Color'].data
uv = mesh.uv_layers.active.data
for p in mesh.polygons:
    name = mesh.materials[p.material_index].name
    if name == 'Coat':
        r = sum(colors[i].color[0] for i in p.loop_indices) / len(p.loop_indices)
        index = sum(r > stop for stop in [.014,.035,.065,.10,.145,.23,.39,.60])
    else:
        index = palette.index(tack[name])
    for i in p.loop_indices:
        uv[i].uv = ((index+.5)/len(palette), .5)
mesh.color_attributes.remove(mesh.color_attributes['Color'])
mesh.materials.clear()
mat = bpy.data.materials.new('Caballo')
if mat.node_tree is None:
    mat.use_nodes = True
tree = mat.node_tree
node = tree.nodes.new('ShaderNodeTexImage')
node.image = image
node.interpolation = 'Closest'
tree.links.new(node.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
mesh.materials.append(mat)
mesh.validate_material_indices()
z = [(body.matrix_world @ v.co).z for v in mesh.vertices]
arm.matrix_world = Matrix.Scale(1/(max(z)-min(z)),4) @ Matrix.Translation((0,0,-min(z))) @ arm.matrix_world
arm.animation_data_create()
for action in bpy.data.actions:
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    track.strips.new(action.name,0,action)
os.makedirs(os.path.dirname(os.path.abspath(dst)),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_animation_mode='NLA_TRACKS',
    export_optimize_animation_size=True,
    export_copyright='Western Horse by vinish.dev (https://vinish.dev/free-3d-models/horses), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ — simplified mesh, palette and scale for 1810.')
