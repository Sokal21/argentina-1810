"""Layer the CC0 KinemIQ sword guard onto two walks, after retargeting."""
from math import sin, cos, tau, radians
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector
from keyframes import ahead, turn

FRAMES = 26


def sample(path):
    # GLB import can reorient bone axes. Keep each joint's rotation relative
    # to rest in armature space, independent of that bone's local roll.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    first, last = arm.animation_data.action.frame_range
    frames = []
    for i in range(FRAMES):
        t = first + (last-first)*i/FRAMES
        bpy.context.scene.frame_set(int(t), subframe=t-int(t))
        delta = {b.name: b.matrix.to_quaternion() @ b.bone.matrix_local.to_quaternion().inverted()
                 for b in arm.pose.bones}
        hip = arm.pose.bones['Hip']
        frames.append((hip.head-hip.bone.head_local, delta))
    return frames


def sources(folder):
    return {name: sample(Path(folder) / (name + '.glb'))
            for name in ('Walk_forwards', 'Walk_formal', 'Idle_with_a_sword', 'caminata', 'retroceso')}


def bake(rig, clips):
    rest = {b.name: b.matrix_local.to_quaternion() for b in rig.arm.data.bones}
    # The reference skeleton leans further forward at the neck than Güemes.
    pitch = {b: Quaternion((0, 1, 0), radians(angle)) for b, angle in
             [('Waist', -5), ('Spine01', -6), ('Spine02', -6),
              ('NeckTwist01', -10), ('Head', -14)]}
    # Take out the constant lean towards the free arm, keeping the roll of each step.
    lift = Quaternion((0, 1, 0), radians(-5))
    upright = Quaternion((1, 0, 0), radians(8)) @ lift
    elbow_forward = Quaternion((0, 1, 0), radians(-19))
    for walk, name, guard in [('Walk_forwards', 'avance', .52), ('Walk_formal', 'escolta', .70),
                              ('caminata', 'caminata_mixamo', .52), ('retroceso', 'caminata_atras', .52)]:
        action = rig.action(name)
        combat_walk = walk in ('caminata', 'retroceso')
        for i in range(FRAMES+1):
            u = i % FRAMES
            phase = tau*u/FRAMES
            offset, base = clips[walk][u]
            if combat_walk:
                # Cabral's footwork beneath Güemes' own sword guard and poncho.
                _, upper = clips['Walk_forwards'][u]
                base = {joint: q if joint in ('Root','Hip','Pelvis') or joint.endswith(
                    ('Thigh','Calf','Foot','ToeBase')) else upper[joint] for joint,q in base.items()}
            _, armed = clips['Idle_with_a_sword'][u]
            pose = {}
            for joint, q in base.items():
                # Let twist bones and wrists inherit the blended arm. Rig.key
                # then shares the grip correction along the forearm.
                if joint.endswith('_Hand') or ('Twist' in joint and joint != 'NeckTwist01'):
                    continue
                if joint in pitch:
                    q = pitch[joint] @ q
                if joint.startswith('R_') and joint.endswith(('Upperarm', 'Forearm', 'Clavicle')):
                    q = q.slerp(armed[joint], guard)
                    if joint == 'R_Forearm':
                        q = Quaternion((0, 1, 0), radians(-17 if name != 'escolta' else -40)) @ q
                if combat_walk:
                    # The capture pulls both shoulders behind the neck. Keep
                    # the rig's natural span with a little swing relative to the chest.
                    if joint.endswith('_Clavicle'):
                        chest = upright @ pitch['Spine02'] @ base['Spine02']
                        q = q.slerp(chest, .84)
                    elif joint in ('Spine01', 'Spine02'):
                        q = upright @ q
                    elif joint in ('NeckTwist01', 'Head'):
                        q = lift @ q
                    elif joint == 'R_Upperarm':
                        q = elbow_forward @ q
                pose[joint] = ('set', q @ rest[joint])
            pose['Hip'] = [pose['Hip'], ('move', offset + Vector((0,.018*sin(phase-.15),0)))]
            pose['sabre'] = ahead(1, -.53, (-.48 if name != 'escolta' else .35)
                                  + .13*cos(phase-.7) + .04*sin(2*phase))
            pose['Poncho_Spine02'] = [turn('x', -3*sin(phase-.55)), turn('y', 7+1.8*cos(2*phase-1.4))]
            pose['Poncho_Pelvis'] = [turn('x', -5.5*sin(phase-1.38)), turn('y', 5+4*cos(2*phase-2.75))]
            rig.key(action, i, pose)
