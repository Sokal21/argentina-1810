"""Güemes surveying the pass. Blender -- RIG.glb OUT.glb"""
import os
import sys
from math import cos, sin, tau

import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from keyframes import Rig, ahead, plant, turn
from props import hand

src, dst, *library = sys.argv[sys.argv.index('--')+1:]
sys.path.insert(0, os.path.dirname(__file__))
import guemes_boleadoras
import guemes_tajo
import guemes_contra
import guemes_carga
import guemes_quite
if library:
    import guemes_sable
    clips = guemes_sable.sources(library[0])
rig = Rig(src)
# Secondary motion follows the existing back and hip weights. The two pivots
# are in the hanging cloth, behind the body, not at the centre of the spine.
bpy.context.view_layer.objects.active = rig.arm
bpy.ops.object.mode_set(mode='EDIT')
# The hem hangs from the shoulder panel, independent of the legs when strafing.
for parent, height in [('Spine02', .695), ('Pelvis', .535)]:
    bones = rig.arm.data.edit_bones
    bone = bones.new('Poncho_' + parent)
    bone.parent = bones['Spine02' if parent == 'Spine02' else 'Poncho_Spine02']
    bone.head = (-.077, 0, height)
    bone.tail = (-.077, 0, height-.08)
    rig.order.append(bone.name)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()
# Track the actual grip axis without baking a second weapon into the clip.
wrist, way, _, palm, _, _ = hand(rig.arm, 'R_Hand')
blade = way.cross(palm).normalized()
if blade.x < 0:
    blade.negate()
proxy = bpy.data.objects.new('Axis', None)
bpy.context.collection.objects.link(proxy)
proxy.parent = rig.arm
proxy.parent_type = 'BONE'
proxy.parent_bone = 'R_Hand'
proxy.matrix_world = Matrix.Translation(wrist) @ Vector((1,0,0)).rotation_difference(blade).to_matrix().to_4x4()
rig.held['sabre'] = proxy
act = rig.action('mando')

def ease(a, b, t):
    k = min(1, max(0, (t-a)/(b-a)))
    return k*k*k*(10-15*k+6*k*k)

# Eyes lead the shoulders, then the sword follows with a short overshoot.
for frame in range(193):
    t = frame/24
    phase = tau*t/8
    breath = sin(2*phase-.3) + .13*sin(4*phase)
    gaze = ease(.8,1.75,t) - ease(4.65,5.85,t)
    chest = ease(1,2.3,t) - ease(4.9,6.15,t)
    load = ease(1.8,2.35,t) - ease(2.35,2.95,t)
    lift = ease(2.32,3.22,t) - ease(4.27,5.42,t)
    sweep = ease(2.44,3.37,t) - ease(4.4,5.66,t)
    settle = ease(3.04,3.36,t) - ease(3.36,3.98,t)
    weight = .009*sin(phase-.65) - .016*lift
    # A small breeze moves through the lower folds after the shoulders settle.
    gust = sin(3*phase) + .32*sin(7*phase-.4)
    pose = {
        'Poncho_Spine02': [turn('x', 1.4*gust),turn('y', 2.5+1.3*breath)],
        'Poncho_Pelvis': [turn('x', 3*sin(3*phase-.54)+1.2*sin(7*phase-1.35)),
                           turn('y', 3+2*sin(4*phase-1)+2*lift)],
        'Hip': [('move', (.003 + .009*lift,weight,-.021+.002*breath-.005*load)), turn('z', 10)],
        'R_Thigh': plant(.086,-.135,.025,knee=(1,-.3,0)),
        'L_Thigh': plant(-.055,.114,.023,knee=(1,.62,0)),
        'R_Foot': ahead(1,-.25,-.17), 'L_Foot': ahead(1,.58,-.17),
        'Waist': turn('z', -5*chest),
        'Spine01': [turn('y', -3-1.6*breath+4*load),turn('z', 5-8*chest)],
        'Spine02': [turn('y', -2-1.5*breath),turn('x', 2*sin(phase))],
        'NeckTwist01': turn('z', -7-9*gaze),
        'Head': [turn('z', 4-19*gaze),turn('y', -3+2*breath-5*gaze+4*load)],
        'L_Upperarm': plant(.064,.133,.573+.003*breath,knee=(-.5,1,0)),
        'R_Clavicle': turn('x', -2*breath-6*lift),
        'R_Upperarm': ahead(.05+.42*lift-.13*load,-.39-.18*lift,-1),
        'R_Forearm': ahead(.32+.67*lift,-.1-.26*lift,-1+.96*lift+.04*breath),
        'sabre': ahead(.84,-.68-.12*sweep,-.64+1.45*sweep+.14*settle+.055*sin(2*phase-1)),
    }
    rig.key(act, frame, pose)

# One stride in 28 frames. During stance the boot travels 0.028 units/frame
# backwards. Match world travel to 0.784 character heights per cycle.
act = rig.action('marcha')

def boot(p):
    # Heel strike, flat support, toe-off, then swing past the planted boot.
    if p <= 14:
        return .196-.028*p, .026+.012*ease(3,0,p)+.032*ease(10,14,p), -.22+.44*ease(3,0,p)-.58*ease(10,15,p)
    # Hermite interpolation preserves the stance velocity at both contacts.
    k = (p-14)/14
    x = -.196-.392*k+.784*k*k*(3-2*k)
    z = .058+.050*ease(14,18,p)-.064*ease(18,25,p)-.006*ease(25,28,p)
    pitch = -.8-.35*ease(14,18,p)+1.37*ease(18,27,p)
    return x,z,pitch

for frame in range(29):
    phase = tau*frame/28
    stride = cos(phase)
    swing = cos(phase-.38)
    sway = sin(phase-.18)
    bob = cos(2*phase-.65)
    pose = {
        'Hip': [('move', (0,-.027*sway,-.033-.017*bob)), turn('z', 8*stride),turn('x',-3*sway)],
        'Waist': [turn('y', 9), turn('z',-7*stride)],
        'Spine01': [turn('y', 4+1.4*bob),turn('z',-8*swing)],
        'Spine02': [turn('x',5*sway),turn('z',-3*swing)],
        'NeckTwist01': [turn('y', -7), turn('z',5*swing)],
        'Head': [turn('z',4*swing),turn('x',-2*sway),turn('y',-10-1.1*cos(2*phase-1))],
        'L_Upperarm': ahead(-.13+.39*swing,.32,-1),
        'L_Forearm': ahead(.26+.53*cos(phase-.64),-.12,-1),
        'R_Upperarm': ahead(-.05-.24*swing,-.42,-1),
        'R_Forearm': ahead(.46-.30*cos(phase-.65),-.10,-1),
        'sabre': ahead(.94,-.60+.08*sway,-.56-.19*cos(phase-.94)+.05*sin(2*phase)),
        # Lateral drag once per stride, lift on both footfalls. The hem
        # follows the upper folds about two frames later.
        'Poncho_Spine02': [turn('x', 5*sin(phase-.55)), turn('y', 10+2*cos(2*phase-1.4))],
        'Poncho_Pelvis': [turn('x', 8*sin(phase-1)), turn('y', 9+5*cos(2*phase-2.3))],
    }
    for side, sign, offset in [('R_',-1,0), ('L_',1,14)]:
        x,z,pitch = boot((frame+offset)%28)
        pose[side+'Thigh'] = plant(.055+x,sign*.076,z,knee=(1,sign*.19,0))
        pose[side+'Foot'] = ahead(1,sign*.14,pitch)
    rig.key(act, frame, pose)

if library:
    guemes_sable.bake(rig, clips)

guemes_boleadoras.bake(rig)
guemes_tajo.bake(rig)
guemes_contra.bake(rig)
guemes_carga.bake(rig)
guemes_quite.bake(rig)
bpy.data.objects.remove(proxy,do_unlink=True)
rig.export(dst)
