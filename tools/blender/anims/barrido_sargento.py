"""Use the central cut from golpe_pesado.py, with a planted windup and recovery.

Blender -b --python tools/blender/anims/barrido_sargento.py -- assets/tropa/sargento3d OUT.glb
Use OUT as MAIN for prepare_rigged.py with reposo_guardia, caminata_guardia, grito,
muerte_mixamo, --front +x. Decimate with --faces 2598 --keep 400.
"""
import sys
from math import floor, pi, radians, sin
from pathlib import Path
import bpy
from mathutils import Vector, Matrix, Quaternion

sys.path.append(str(Path(__file__).resolve().parents[1]))
import props
from keyframes import Rig

root, dst = sys.argv[sys.argv.index('--')+1:]
base = Path(root)
rig = Rig(str(next((base/'tripo').glob('b9c20acf*_model_url.glb'))))
arm = rig.arm
bones = arm.pose.bones


def read(name):
    before = set(bpy.data.objects)
    old = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(base/'anims'/(name+'.glb')))
    for o in set(bpy.data.objects)-before:
        bpy.data.objects.remove(o, do_unlink=True)
    return next(a for a in bpy.data.actions if a not in old)


idle = read('reposo_mixamo')
pole = props.halberd_in_hands(arm)
bpy.data.actions.remove(idle)
guard = read('reposo_guardia')
swing = read('barrido')
local = arm.matrix_world.inverted()


def sample(action, frame):
    arm.animation_data.action = action
    arm.animation_data.action_slot = action.slots[0]
    bpy.context.scene.frame_set(floor(frame),subframe=frame-floor(frame))
    bpy.context.view_layer.update()
    return {b.name: b.matrix_basis.copy() for b in bones}


def smooth(a,b,f):
    t = min(1,max(0,(f-a)/(b-a)))
    return t*t*(3-2*t)


def joint(name):
    return bones[name].matrix.to_translation()


def turn(b, q):
    pivot = b.matrix.to_translation()
    b.matrix = Matrix.Translation(pivot) @ q.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ b.matrix
    bpy.context.view_layer.update()


rest = sample(guard,0)
feet = {s:bones[s+'_Foot'].matrix.copy() for s in 'LR'}
initial = (local @ pole.matrix_world).to_quaternion()
# Align the guard to the direction of travel, then let the blade carry
# through and hang low before rolling the point up, well clear of the feet.
directions = [
    (8,(-.32,-.88,.37),(.4,.22,.87)),
    (11,(-.19,-.96,.19),(.97,-.1,.29)),
    (13,(.36,-.93,.06),(.92,.38,-.2)),
    (15,(.948,-.216,-.22),(.04,.89,-.49)),
    (17,(.66,.68,-.32),(-.56,.52,-.7)),
    (20,(.23,.94,-.25),(-.69,.04,-.72)),
    (23,(.29,.94,-.13),(-.68,.15,-.72)),
    (28,(.95,.24,.17),(-.1,.87,-.45)),
    (33,(.46,-.36,.81),(.1,.91,.4)),
]


def orient(axis,edge):
    x = Vector(axis).normalized()
    z = x.cross(-Vector(edge)).normalized()
    return Matrix((x,z.cross(x),z)).transposed().to_quaternion()


# The point rolls slightly past vertical as the wrists settle into guard.
settle = Quaternion((0,1,0), radians(-3)) @ initial
keys = [(0,initial)]+[(f,orient(a,e)) for f,a,e in directions]+[(37,settle),(39,initial)]


# Keep all logarithms on the shortest branch at quaternion sign changes.
for i in range(1,len(keys)):
    if keys[i][1].dot(keys[i-1][1]) < 0:
        keys[i][1].negate()


def angle(f):
    # Cubic rotation interpolation, with a soft stop at full extension.
    for i, ((a, q), (b, r)) in enumerate(zip(keys, keys[1:])):
        if f > b:
            continue
        if a == 37:
            return q.slerp(r, smooth(a,b,f))
        t = (f-a)/(b-a)
        p = keys[max(0,i-1)][1]
        s = keys[min(i+2,len(keys)-1)][1]
        def tangent(a,b,c):
            return b @ Quaternion(-.25*((b.inverted() @ a).to_exponential_map()+
                                        (b.inverted() @ c).to_exponential_map()))
        u = q if a == 0 else tangent(p,q,r)
        # Ease to zero velocity before the last small settling motion.
        v = r @ Quaternion(-.5*(r.inverted() @ q).to_exponential_map()) if b == 37 else tangent(q,r,s)
        return q.slerp(r,t).slerp(u.slerp(v,t),2*t*(1-t))


def align(target):
    now = (local @ pole.matrix_world).to_quaternion()
    turn(bones['R_Hand'],target @ now.inverted())


def grip(side):
    return props.held_at(arm,side+'_Hand')


def reach(side, at, elbow):
    upper = bones[side+'_Upperarm']
    wrist = joint(side+'_Hand')
    target = wrist+at-grip(side)
    rig.reach(upper,target,(elbow-(upper.matrix.to_translation()+target)/2).normalized())


# Capture the hip drive, elbows and torso torque from the original two-hand swing.
poses = []
for f in range(40):
    frame = 7.7 + 1.15*smooth(5,12,f) + 2.32*smooth(12,16.2,f) + 2.46*smooth(15,20,f)
    poses.append(sample(swing,frame))
arm.animation_data.action = None
for a in [guard,swing]:
    bpy.data.actions.remove(a)
action = rig.action('barrido')
last = {}
for f, source in enumerate(poses):
    arm.animation_data.action = None
    load = smooth(0,9,f)*(1-smooth(20,38,f))
    brace = smooth(0,8,f)*(1-smooth(27,39,f))
    sink = smooth(12,20,f)*(1-smooth(20,30,f))
    # The hips brake first. The shoulders keep turning under the weight
    # of the head, then unwind while the blade is still finishing its arc.
    carry = smooth(16,21,f)*(1-smooth(21,29,f))
    for b in bones:
        b.matrix_basis = rest[b.name].lerp(source[b.name],load)
    bpy.context.view_layer.update()
    hips = bones['Hip']
    hips.matrix = Matrix.Translation((.018*sink,.026*sink,-.024*sink)) @ hips.matrix
    bpy.context.view_layer.update()
    turn(bones['Waist'],Quaternion((0,0,1), radians(7)*carry))
    for side, sign in [('R',-1),('L',1)]:
        foot = bones[side+'_Foot']
        target = feet[side].to_translation().copy()
        if side == 'L':
            target += Vector((.094*brace,.082*brace,.038*sin(pi*brace)))
        rig.reach(bones[side+'_Thigh'],target,Vector((1,sign*.58,0)))
        turn(foot,feet[side].to_quaternion() @ foot.matrix.to_quaternion().inverted())

    q = angle(f)
    axis = q @ Vector((1,0,0))
    right = grip('R')
    right.z += .025*smooth(4,10,f)*(1-smooth(10,15,f))
    right.z += .045*smooth(19,24,f)*(1-smooth(24,31,f))
    right.x += .035*smooth(18,26,f)*(1-smooth(26,35,f))
    elbows = {s: joint(s+'_Forearm') for s in 'RL'}
    spread = .124+.026*smooth(0,9,f)*(1-smooth(26,39,f))-.018*smooth(11,16,f)*(1-smooth(22,30,f))
    align(q)
    for _ in range(4):
        reach('R',right,elbows['R'])
        align(q)
        reach('L',grip('R')-axis*spread,elbows['L'])
    print('CONTACT',f,'off %.4f' % ((grip('L')-grip('R')).cross(axis).length),
          'tip',tuple(round(x,3) for x in (grip('R')+axis*.955)))
    arm.animation_data.action = action
    for b in bones:
        if b.name in last and b.rotation_quaternion.dot(last[b.name]) < 0:
            b.rotation_quaternion.negate()
        last[b.name] = b.rotation_quaternion.copy()
        b.keyframe_insert('location',frame=f)
        b.keyframe_insert('rotation_quaternion',frame=f)
rig.export(dst)
