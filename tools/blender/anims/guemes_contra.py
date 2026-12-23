"""Counter at 24 fps. Catch the incoming sabre at 10, riposte at 19."""
from guemes_tajo import READY, arm_pose, ease
from keyframes import plant, turn, ahead

# Draw the blade across the chest, yield under the blow, roll the point
# under the opposing guard and open the right arm in a rising backhand.
GUARD = ((.68,-.26,-.91), (1,.11,.35), (.20,1,.85))
KEYS = [
    (0, READY),
    (2, ((.19,-.65,-.87), (.94,-.23,-.28), (1,.4,.24))),
    (5, GUARD),
    (9, ((.74,-.26,-.86), (1,.11,.39), (.20,1,.89))),
    (10, GUARD),
    (12, ((.36,-.41,-1), (.85,.49,.18), (.06,1,.51))),
    (14, ((.79,.21,-.8), (.49,.89,.14), (.34,1,.03))),
    (16, ((.5,.64,-.86), (-.07,1,-.62), (.48,1,-.8))),
    (17, ((.73,.45,-.74), (.15,1,-.71), (.79,.86,-.65))),
    (18, ((.97,.26,-.52), (.61,.85,-.58), (1,.52,-.31))),
    (19, ((1,-.12,-.32), (.98,.16,-.37), (1,-.08,.28))),
    (20, ((.85,-.79,-.05), (.97,-.11,.18), (.65,-.76,.9))),
    (21, ((.31,-1,.12), (.89,-.26,.54), (.08,-1,1))),
    (23, ((-.06,-1,.06), (.74,-.45,.71), (-.26,-1,.87))),
    (26, ((.04,-1,-.31), (.89,-.44,.54), (.29,-1,.78))),
    (30, ((.12,-.72,-.79), (.91,-.36,-.32), (.85,-1,.1))),
    (35, READY),
]


def bake(rig):
    act = rig.action('contraataque')
    for f in range(36):
        arm, forearm, sabre = arm_pose(f, KEYS)
        guard = ease(0,5,f)*(1-ease(10,16,f))
        catch = ease(10,12.5,f)*(1-ease(13,18,f))
        load = ease(10,15,f)*(1-ease(16,21,f))
        push = ease(14,19,f)*(1-ease(21,33,f))
        open_arm = ease(17,22,f)*(1-ease(23,35,f))
        cloth = ease(18,24,f)*(1-ease(25,35,f))
        hips = 8*guard + 15*load - 16*push
        chest = 7*guard + 28*load - 38*open_arm
        rig.key(act,f,{
            'Hip': [('move', (.003+.015*guard-.047*catch+.074*push,
                              .034*catch-.045*push,
                              -.021-.024*guard-.053*catch-.032*load-.035*push+.019*open_arm)),
                    turn('z', 10+hips)],
            'R_Thigh': plant(.086,-.135,.025,knee=(1,-.3,0)),
            'L_Thigh': plant(-.055,.114,.023,knee=(1,.62,0)),
            'R_Foot': ahead(1,-.25,-.17), 'L_Foot': ahead(1,.58,-.17),
            'Waist': [turn('z', .37*chest), turn('y', 6*guard-6*catch+11*push)],
            'Spine01': [turn('z', 5+.63*chest),turn('y', -3+11*load+9*push-7*open_arm)],
            'Spine02': [turn('x', 10*load-9*open_arm),turn('y', -2+4*push)],
            'NeckTwist01': turn('z', -6-.35*(hips+chest)),
            'Head': [turn('z', -3-.52*(hips+chest)),turn('y', -3-8*load-12*push+6*open_arm)],
            'L_Upperarm': plant(.064+.06*guard-.09*load+.065*open_arm,
                                .133+.09*load+.08*open_arm,
                                .573+.077*guard+.056*load+.11*open_arm,
                                knee=(-.5-.5*load,1-.67*load,-.4*open_arm)),
            'R_Clavicle': [turn('x',-9*open_arm),turn('z',12*load-8*open_arm)],
            'R_Upperarm': arm, 'R_Forearm': forearm, 'sabre': sabre,
            'Poncho_Pelvis': [turn('x', -13*load+16*cloth),turn('y', 17*cloth-8*catch)],
            'Poncho_Spine02': [turn('x', -7*load+9*open_arm),turn('y', 9*push)],
        })
