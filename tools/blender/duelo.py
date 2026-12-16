"""Blender -b --python tools/blender/duelo.py -- normalized.glb cacique.glb"""
import math
import sys
import bpy

src, dst = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
# Fit narrow eyelids, irises and angled brows to the low-poly face.
# Landmarks are measured on a 500px front ortho with a 0.25-unit span.
face = meshes[0]
def features(name, colour, strips, offset):
    verts, faces = [], []
    for strip in strips:
        samples = []
        for a, b in zip(strip, strip[1:]):
            for j in range(4):
                samples.append(tuple(x + (y-x)*j/4 for x,y in zip(a,b)))
        for i, (u, top, bottom) in enumerate(samples + [strip[-1]]):
            for v in (top, bottom):
                x, z = (u-250)/2000, .9+(250-v)/2000
                hit, pt, _, _ = face.ray_cast((x, -1, z), (0, 1, 0))
                assert hit
                verts.append((x, pt.y - offset, z))
            if i:
                n = len(verts)
                faces.append((n-4, n-3, n-1, n-2))
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, geo)
    bpy.context.scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*colour, 1)
    mat.diffuse_color = (*colour, 1)
    geo.materials.append(mat)
    meshes.append(obj)

features('Ojos', (.67,.47,.32), [
    [(244,254,255),(262,254,265),(279,257,267),(294,262,263)],
    [(337,261,262),(354,256,266),(370,252,264),(389,250,251)]], .0015)
features('Expresion', (.016,.006,.005), [
    [(230,244,247),(254,228,244),(280,234,251),(306,246,261)],
    [(328,245,261),(359,233,249),(387,225,241),(402,233,236)],
    [(263,253,265),(272,254,268),(280,255,267)],
    [(352,256,266),(361,253,267),(370,251,264)],
    [(274,374,376),(298,362,369),(320,361,369),(341,362,369),(353,370,373)]], .003)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.object.armature_add(enter_editmode=True)
rig = bpy.context.object
base = rig.data.edit_bones[0]
base.name = 'Apoyo'
base.tail = (0, 0, .44)

def bone(name, start, end, parent):
    b = rig.data.edit_bones.new(name)
    b.head, b.tail, b.parent = (0, 0, start), (0, 0, end), parent
    return b

chest = bone('Pecho', .44, .81, base)
bone('Mirada', .81, 1, chest)
bone('Poncho', .71, .72, chest)
arm = bone('BrazoIzq', .75, .80, chest)
arm.head.x = arm.tail.x = .145
elbow = bone('CodoIzq', .555, .605, arm)
elbow.head.x = elbow.tail.x = .199
hip = bone('Muslo', .43, .48, base)
knee = bone('Rodilla', .22, .27, hip)
bone('Bota', .05, .10, knee)
bpy.ops.object.mode_set(mode='OBJECT')

def smooth(lo, hi, x):
    t = min(1, max(0, (x-lo)/(hi-lo)))
    return t*t*(3-2*t)

for mesh in meshes:
    mesh.parent = rig
    mesh.modifiers.new('Duelo', 'ARMATURE').object = rig
    groups = [mesh.vertex_groups.new(name=n) for n in ('Apoyo', 'Pecho', 'Mirada', 'Poncho', 'Muslo', 'Rodilla', 'Bota', 'BrazoIzq', 'CodoIzq')]
    for v in mesh.data.vertices:
        x, y, z = v.co
        head = smooth(.80, .88, z)
        # Let the free hem move while the hand pins the fabric at the sternum.
        hem = smooth(.25, .35, z)*(1-smooth(.41, .67, z))*smooth(.11, .21, math.hypot(x, y))
        trunk = smooth(.33, .60, z)
        leg = smooth(.025, .065, x)*(1-smooth(.26, .37, z))
        thigh = smooth(.15, .24, z)
        foot = 1-smooth(.05, .13, z)
        weights = ((1-trunk)*(1-hem)*(1-leg), (trunk*(1-hem)-head)*(1-leg),
                   head, hem*(1-leg), leg*thigh, leg*(1-thigh-foot), leg*foot)
        # Sleeve follows the shoulder; blend across the elbow and into the loose edge.
        sleeve = smooth(.115, .202, x)*smooth(.31, .395, z)*(1-smooth(.70, .815, z))
        forearm = 1-smooth(.495, .615, z)
        weights = tuple(w*(1-sleeve) for w in weights) + (sleeve*(1-forearm), sleeve*forearm)
        for group, weight in zip(groups, weights):
            if weight > 0:
                group.add([v.index], weight, 'REPLACE')

scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start, scene.frame_end = 0, 240
torso = rig.pose.bones['Pecho']
torso.rotation_mode = 'XYZ'
for frame in range(241):
    t = math.tau * frame / 240
    breath = math.sin(2*t + .24*math.sin(t))
    torso.rotation_euler = (-.055 - .014*breath, .005*math.sin(t), .004*math.cos(t))
    torso.scale.y = 1 + .024*breath
    for prop in ('rotation_euler', 'scale'):
        torso.keyframe_insert(data_path=prop, frame=frame)
rig.animation_data.action.name = 'Duelo'
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_yup=True,
                          export_animations=True, export_frame_range=True)
