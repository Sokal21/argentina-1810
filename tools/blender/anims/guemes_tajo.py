"""Güemes' basic diagonal forehand. Right shoulder to left hip, at 24 fps."""
from math import exp
from keyframes import ahead, plant, turn


def ease(a, b, f):
    t = min(1., max(0., (f-a)/(b-a)))
    return t*t*(3-2*t)


def recoil(f, start):
    # One rounded pulse with no sign reversal
    # or sudden change of velocity where the body starts braking.
    t = max(0., f-start) / 2.55
    return t*t*exp(2*(1-t))*(1-ease(19,25,f))


# Upper arm, forearm and blade directions in the rig's forward / left / up axes.
# The wrist leads, the point overtakes it at full extension. Return low,
# outside the front knee, rather than cutting backwards on the way up.
READY = ((.05,-.39,-1), (.32,-.1,-1), (.84,-.68,-.64))
KEYS = [
    (0, READY),
    (3, ((-.16,-.73,-.68), (.82,-.45,-.18), (.8,-.95,.07))),
    (5, ((-.34,-.98,-.10), (.54,-.22,.95), (-.20,-.72,1))),
    (7, ((.03,-.96,.12), (.43,.12,.96), (-.68,-.59,.86))),
    (8, ((.56,-.87,.03), (.81,.02,.79), (-.25,-.76,1))),
    (9, ((1,-.37,-.23), (1,.14,.26), (.65,-.59,.72))),
    (10, ((1,.10,-.53), (.83,.53,-.36), (1,.04,.06))),
    (11, ((.70,.42,-.80), (.23,.93,-.71), (.99,.65,-.46))),
    (12, ((.47,.65,-.88), (-.06,1,-.62), (.61,1,-.73))),
    (13, ((.38,.74,-.86), (-.16,1,-.61), (.39,1,-.79))),
    (16, ((.45,.50,-.90), (-.02,1,-.71), (.55,1,-.80))),
    (20, ((.27,-.06,-1), (.31,.47,-1), (.98,.09,-.61))),
    (25, READY),
]


def arm_pose(f, keys=KEYS):
    # Continuous velocity through the recovery keys. Stop only at an
    # actual reversal (the tip changing direction) or at the end.
    def slope(i, joint, axis):
        if i == 0 or i == len(keys)-1:
            return 0.
        def rate(j):
            a, u = keys[j]
            b, v = keys[j+1]
            return (v[joint][axis]-u[joint][axis])/(b-a)
        left, right = rate(i-1), rate(i)
        return 2*left*right/(left+right) if left*right > 0 else 0.

    i = next(j for j in range(len(keys)-1) if f <= keys[j+1][0])
    a, start = keys[i]
    b, end = keys[i+1]
    t = (f-a)/(b-a)
    def component(j, k):
        v = start[j][k]
        return (v + (end[j][k]-v)*ease(a,b,f)
                + (b-a)*t*(1-t)*((1-t)*slope(i,j,k)-t*slope(i+1,j,k)))
    return [ahead(*(component(j,k) for k in range(3))) for j in range(3)]


def bake(rig):
    act = rig.action('sablazo')
    # Compress the 25-frame pose timeline into 23 frames at 24 fps.
    for frame in range(24):
        f = frame*25/23
        arm, forearm, blade = arm_pose(f)
        # Push from the back foot before the arm moves, then catch the
        # forward weight on the flexed right knee as the blade passes.
        wind = ease(0,5,f) * (1-ease(6,10,f))
        drive = ease(5,10,f) * (1-ease(12,23,f))
        swing = ease(7,12,f) * (1-ease(13,24,f))
        sink = ease(8,12,f) * (1-ease(12,21,f))
        brace = .30*recoil(f, 11.5)
        chest = .29*recoil(f, 12.3)
        cloth = ease(9,14,f) * (1-ease(15,25,f))
        # The free elbow swings behind the torso before the wrist follows.
        # Keep the arm slightly bent even at the limit of the shoulder turn.
        counter = ease(4,8,f) * (1-ease(14,24,f))
        trail = ease(7,12,f) * (1-ease(13,23,f))
        hips = -14*wind + 19*drive - 7*brace
        twist = -37*wind + 16*drive + 19*swing - 13*chest
        rig.key(act, frame, {
            'Hip': [('move', (.003-.038*wind+.079*drive-.021*brace, .03*wind-.048*drive,
                              -.021-.034*wind-.018*drive-.053*sink+.031*brace)), turn('z', 10+hips)],
            'R_Thigh': plant(.086,-.135,.025,knee=(1,-.3,0)),
            'L_Thigh': plant(-.055,.114,.023,knee=(1,.62,0)),
            'R_Foot': ahead(1,-.25,-.17), 'L_Foot': ahead(1,.58,-.17),
            'Waist': [turn('z', .4*twist), turn('y', 12*drive-5*brace)],
            'Spine01': [turn('z', 5+.6*twist), turn('y', -3+5*wind+14*sink-9*chest)],
            'Spine02': [turn('x', -10*wind+13*swing-7*chest),turn('y', -2+7*swing)],
            'NeckTwist01': turn('z', -6-.37*(hips+twist)),
            'Head': [turn('z', -3-.5*(hips+twist)), turn('y', -3-3*wind-18*swing+5*chest)],
            'L_Upperarm': plant(.064+.15*wind-.105*trail, .133+.095*wind+.080*trail,
                                .573+.14*wind+.06*swing-.035*chest,
                                knee=(-.5-.55*counter,1-.77*counter,-.28*wind)),
            'R_Clavicle': [turn('x',-14*wind+5*sink), turn('z',15*drive-6*chest)],
            'R_Upperarm': arm, 'R_Forearm': forearm, 'sabre': blade,
            'Poncho_Pelvis': [turn('x', 12*wind-19*cloth+5*recoil(f,15)),turn('y', 20*cloth-4*recoil(f,16))],
            'Poncho_Spine02': [turn('x', 6*wind-11*swing+2.8*recoil(f,14)),turn('y', 12*swing)],
        })
