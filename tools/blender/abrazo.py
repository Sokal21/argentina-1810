"""Blender -b --python tools/blender/abrazo.py -- normalized.glb mother.glb"""
import math
import sys
import bpy

src, dst = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.object.armature_add(enter_editmode=True)
rig = bpy.context.object
base = rig.data.edit_bones[0]
base.name = 'Apoyo'
base.head, base.tail = (0, 0, 0), (0, 0, .26)
chest = rig.data.edit_bones.new('Abrazo')
chest.head, chest.tail, chest.parent = base.tail, (0, 0, .90), base
head = rig.data.edit_bones.new('CabezaMadre')
head.head, head.tail, head.parent = (.018, .014, .722), (.018, .014, .93), chest
for name, x, z in [('OjoD', .023, .851), ('OjoI', .093, .829)]:
    eye = rig.data.edit_bones.new(name)
    eye.head, eye.tail, eye.parent = (x, -.05, z), (x, -.05, z+.02), head
bpy.ops.object.mode_set(mode='OBJECT')

def smooth(a, b, x):
    t = min(1, max(0, (x-a)/(b-a)))
    return t*t*(3-2*t)

# The closed lids are painted on the original face. Fit the open eyes to
# its surface, in coordinates from the 0.60-unit orthographic portrait.
face = meshes[0]
for name, cx, cy in [('OjoD', 323, 199), ('OjoI', 393, 221)]:
    verts, faces, pupil = [], [], []
    for iris in (False, True):
        for i in range(11):
            u = (i-5)/5 * (8 if iris else 18)
            h = (1-(u/18)**2)**.5 * (7 if iris else 6)
            for dv in (-h, h):
                x, z = (cx+u-300)/1000, 1.05-(cy+u*.30+dv)/1000
                hit, pt, _, _ = face.ray_cast((x, -1, z), (0, 1, 0))
                assert hit
                verts.append((x, pt.y-(.003 if iris else .0015), z))
            if i:
                n = len(verts)
                faces.append((n-4, n-3, n-1, n-2))
                pupil.append(iris)
    geo = bpy.data.meshes.new(name+'Mesh')
    geo.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name+'Mesh', geo)
    bpy.context.scene.collection.objects.link(obj)
    for colour in [(.59,.39,.25), (.021,.008,.004)]:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*colour, 1)
        geo.materials.append(mat)
    for poly, iris in zip(geo.polygons, pupil):
        poly.material_index = int(iris)
    obj.parent = rig
    obj.modifiers.new('Mirada', 'ARMATURE').object = rig
    obj.vertex_groups.new(name=name).add(list(range(len(verts))), 1, 'REPLACE')

for mesh in meshes:
    mesh.parent = rig
    mesh.modifiers.new('Balanceo', 'ARMATURE').object = rig
    lower = mesh.vertex_groups.new(name='Apoyo')
    upper = mesh.vertex_groups.new(name='Abrazo')
    neck = mesh.vertex_groups.new(name='CabezaMadre')
    # Feet and dress hem stay fixed. The infant and both arms move as a unit.
    for v in mesh.data.vertices:
        t = min(1, max(0, (v.co.z - .17) / .21))
        w = t * t * (3 - 2*t)
        lower.add([v.index], 1-w, 'REPLACE')
        x, y, z = v.co
        # Follow the diagonal seam between her cheek and the swaddled child.
        seam = .677 + .13*smooth(.04, .128, x) + .037*smooth(.06, .15, y)
        mask = smooth(seam-.026, seam+.061, z)
        upper.add([v.index], w*(1-mask), 'REPLACE')
        neck.add([v.index], w*mask, 'REPLACE')

scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 241
torso = rig.pose.bones['Abrazo']
torso.rotation_mode = 'XYZ'
for frame in range(1, 242):
    phase = math.tau * (frame - 1) / 240
    sway = phase * 3 + .14 * math.sin(phase)
    breath = math.sin(phase * 2 - .4)
    torso.rotation_euler = (.04 + .022 * math.cos(sway) + .014 * breath,
                            .012 * math.sin(sway - .4), .065 * math.sin(sway))
    torso.keyframe_insert(data_path='rotation_euler', frame=frame)
rig.animation_data.action.name = 'Arrullo'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True,
                          export_animations=True, export_frame_range=True)
