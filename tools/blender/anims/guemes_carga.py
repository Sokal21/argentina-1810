"""Güemes gives the order across his left shoulder, then points on frame 20."""
from guemes_tajo import arm_pose, ease
from keyframes import plant, turn, ahead

# Forward, left, up. Keep the right shoulder leading, low guard clear of
# the front boot. The point travels outside the face as the elbow folds.
LOW = ((.25,.02,-1), (.36,-.14,-1), (.34,-.61,-1))
CROSS = ((.65,-.97,-1), (.85,.06,-1.10), (-.39,.76,.55))
# Keep the elbow outside and just below the shoulder-to-wrist line.
# The whole arm dips through the stop, rather than folding the joint back.
POINT = ((1,-.23,-.19), (1,-.12,-.09), (1,.024,.45))
KEYS = [
    (0, LOW),
    (5, LOW),
    (7, ((.28,-.24,-1), (.64,-.38,-.82), (.92,-.81,-.31))),
    (9, ((.26,-.55,-1), (1,-.19,-.43), (.96,-.01,.79))),
    (11, ((.50,-.94,-1), (1,.16,-.68), (-.06,.93,1))),
    (13, CROSS),
    (16, CROSS),
    (18, ((.80,-.28,-.39), (.98,.25,-.33), (.60,.72,.55))),
    (19, ((1,-.24,-.24), (1,.034,-.13), (.93,.29,.49))),
    (20, POINT),
    (22, ((1,-.24,-.26), (1,-.13,-.17), (1,.013,.37))),
    (26, POINT),
    (43, ((1,-.23,-.21), (1,-.12,-.11), (1,.024,.43))),
    (54, ((.74,-.14,-.68), (1,-.17,-.69), (1,-.13,-.12))),
    (66, ((.26,.01,-1), (.42,-.19,-1), (.48,-.72,-.91))),
    (72, LOW),
]


def bake(rig):
    act = rig.action('orden_carga')
    for f in range(73):
        arm, forearm, blade = arm_pose(f, KEYS)
        draw = ease(4,13,f)*(1-ease(15,20,f))
        point = ease(15,20,f)*(1-ease(43,69,f))
        settle = ease(18,22,f)*(1-ease(22,29,f))
        cloth = ease(16,23,f)*(1-ease(23,36,f))
        hips = 61-11*draw+2*point
        chest = 81-45*draw+point+2*settle
        # Counter-rotate neck and head so the gaze stays along the charge.
        rig.key(act,f,{
            'Hip': [('move', (-.017*draw+.032*point,0,-.018-.017*draw-.008*point-.010*settle)), turn('z',hips)],
            'R_Thigh': plant(.146,-.052,.025,knee=(1,.14,0)),
            'L_Thigh': plant(-.133,.059,.023,knee=(-.22,1,0)),
            'R_Foot': ahead(1,.09,-.17), 'L_Foot': ahead(-.18,1,-.17),
            'Waist': [turn('z',.4*(chest-hips)),turn('y',-2+5*point)],
            'Spine01': [turn('z',.6*(chest-hips)),turn('y',-4+4*draw+3*settle)],
            'Spine02': [turn('x',-2*draw),turn('y',-3+2*point)],
            'NeckTwist01': turn('z',-.41*chest),
            'Head': [turn('z',-.59*chest),turn('y',-1-4*point)],
            'L_Upperarm': plant(-.119+.077*draw-.037*point,.091+.040*draw,
                                .563+.026*draw,knee=(-1,-.16,.02)),
            'R_Clavicle': [turn('x',-7*point),turn('z',4*point-6*draw)],
            'R_Upperarm': arm, 'R_Forearm': forearm, 'sabre': blade,
            'Poncho_Pelvis': [turn('x',9*draw-14*cloth),turn('y',18*cloth+5*point)],
            'Poncho_Spine02': [turn('x',4*draw-8*settle),turn('y',9*settle+3*point)],
        })
