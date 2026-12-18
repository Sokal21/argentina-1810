"""Finish the Baqueano's kneeling pose on the normalized, -Y facing character."""
import bpy, sys, math
from mathutils import Matrix, Vector

source, throw, retreat, knife, target = sys.argv[-5:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=source)
arm = next(o for o in scene.objects if o.type=='ARMATURE')
# Keep the original raised hand for the whistle. The throwing capture is separate.
bpy.data.actions['tiro'].name = 'silbido'
before = set(scene.objects)
bpy.ops.import_scene.gltf(filepath=throw)
bpy.ops.import_scene.gltf(filepath=retreat)
bpy.ops.import_scene.gltf(filepath=knife)
for ob in set(scene.objects) - before:
    bpy.data.objects.remove(ob, do_unlink=True)
arm.animation_data_clear()
arm.animation_data_create()
original = bpy.data.actions['rodillas']
arm.animation_data.action = original
bones = arm.pose.bones
scene.frame_set(0)
rest = {b.name:b.matrix_basis.copy() for b in bones}
arm.animation_data.action = None
bpy.data.actions.remove(original)
arm.animation_data.action = bpy.data.actions.new('rodillas')
def tilt(name, angle):
    b = bones[name]
    mat = arm.matrix_world @ b.matrix
    pos = mat.translation.copy()
    mat = Matrix.Rotation(math.radians(angle),4,'X') @ mat
    mat.translation = pos
    b.matrix = arm.matrix_world.inverted() @ mat
    bpy.context.view_layer.update()

for frame, amount, breath in [(0,0,0),(7,.15,0),(18,.94,0),(23,1,4),(36,1,0),(58,1,3),(80,1,0)]:
    for b in bones:
        b.matrix_basis = rest[b.name]
    bpy.context.view_layer.update()
    for side in ('L_', 'R_'):
        tilt(side+'Thigh', -15*amount)
        tilt(side+'Calf', 103*amount)
        tilt(side+'Foot', -14*amount)
    tilt('Waist', 18*amount + breath)
    tilt('Spine02', 12*amount)
    tilt('Head', 24*amount)
    tilt('L_Upperarm', 18*amount)
    tilt('R_Upperarm', 18*amount)
    floor = min((arm.matrix_world @ bones[s+n].head).z-r for s in ('L_', 'R_') for n,r in [('Calf',.045),('Foot',.04),('ToeBase',.02)])
    root = bones['Hip']
    root.matrix = arm.matrix_world.inverted() @ Matrix.Translation((0,0,-floor)) @ arm.matrix_world @ root.matrix
    for b in bones:
        for prop in ('location','rotation_quaternion','scale'):
            b.keyframe_insert(data_path=prop,frame=frame,group=b.name)
arm.animation_data.action = None
for action in bpy.data.actions:
    track = arm.animation_data.nla_tracks.new()
    track.name = action.name
    track.strips.new(action.name,0,action)
bpy.ops.export_scene.gltf(filepath=target,export_format='GLB',export_animation_mode='NLA_TRACKS',export_optimize_animation_size=True)
