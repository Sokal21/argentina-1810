"""El quite. Local Y is the rider's left. The game moves the root across
.92 body heights from frames 1 to 12, so key each foot against that travel."""
from math import sin, pi
from guemes_tajo import READY, arm_pose, ease
from keyframes import ahead, plant, turn


def bake(rig):
    for side, name in [(-1, 'quite_derecha'), (1, 'quite_izquierda')]:
        act = rig.action(name)
        # Pass the point low outside the knee, then bring it back on line.
        guard = [
            (0, READY),
            (3, ((.08,-.49,-.85), (.76,-.17,-.55), (.96,-.53,-.32))),
            (7, ((.18+.47*side,-.92,-.26), (.74,-.54,.14), (.72,-.87,.14))),
            (10, ((.28+.37*side,-.82,-.49), (.83,-.41,-.22), (.88,-.84,-.24))),
            (13, ((.37,-.46,-.76), (.85,-.15,-.40), (1,-.38,-.44))),
            (19, READY),
        ]
        # Scoop the loose fold from behind the hip. Give the elbow a
        # continuous arc even at full extension and when folding back in.
        free = [
            (0, ((-.13,.76,-.66), (.57,-.61,-.61), READY[2])),
            (3, ((-.68,.34,-.64), (-.4,-.28,-.92), READY[2])),
            (5, ((-.50,.92,-.18), (.06,.90,-.35), READY[2])),
            (7, ((-.35,.94,.20), (.08,.92,.26), READY[2])),
            (9, ((-.22,.98,.03), (.31,.86,.31), READY[2])),
            (12, ((-.25,.74,-.47), (.83,.20,-.21), READY[2])),
            (15, ((-.18,.64,-.75), (.68,-.40,-.56), READY[2])),
            (19, ((-.13,.76,-.66), (.57,-.61,-.61), READY[2])),
        ]
        for f in range(20):
            def pulse(a, b, c):
                return ease(a,b,f)*(1-ease(b,c,f))

            coil = pulse(0,2.5,5)
            push = pulse(1,5,10)
            pivot = pulse(2,7,16)
            catch = pulse(6,10.5,18)
            settle = pulse(12,16,19)
            reach = pulse(1,6,14)
            flare = pulse(2,7.5,15)
            hem = pulse(4,9,17)
            arm, forearm, blade = arm_pose(f, guard)
            upper, lower, _ = arm_pose(f, free)
            # Open the fabric to the free side on both steps. The chest
            # already turns it away from the hip on the sword-side dodge.
            spread = 29 if side < 0 else 23
            hips = side*(21*pivot-8*coil-5*settle)
            # When stepping into the free arm, let the hips lead and
            # shoulder the cloth behind the elbow before turning back in.
            twist = (-40*pivot+17*coil+10*settle if side < 0
                     else -28*pivot-9*coil+22*pulse(8,12,18))
            sweep = pulse(3,7.5,14)
            if side > 0:
                upper = [upper, turn('z', 18*sweep)]
                lower = [lower, turn('z', 16*sweep)]
            pose = {
                'Hip': [('move', (.003+.036*push+.045*catch, side*(.047*push-.025*coil+.02*catch),
                                  -.021-.078*coil-.090*push-.097*catch+.008*settle)), turn('z',10+hips)],
                'Waist': [turn('z', .43*twist), turn('y', 8*coil+10*catch), turn('x',-12*push*side)],
                'Spine01': [turn('z',5+.57*twist),turn('y',-3+14*push+8*catch)],
                'Spine02': [turn('x',side*(-10*push+9*catch)),turn('y',-2+5*coil)],
                'NeckTwist01': turn('z',-6-.4*(hips+twist)),
                'Head': [turn('z',-3-.47*(hips+twist)),turn('y',-3-10*push-10*catch),turn('x',side*9*push)],
                'L_Clavicle': turn('x', 8*reach),
                'L_Upperarm': upper, 'L_Forearm': lower,
                'R_Clavicle': turn('x',-7*push),
                'R_Upperarm': arm, 'R_Forearm': forearm, 'sabre': blade,
                # The loaded shoulder goes first. The hem lags behind the turn
                # and swings through once as the landing leg absorbs the weight.
                'Poncho_Spine02': [turn('x',spread*flare-5*settle),turn('y',3+18*flare)],
                'Poncho_Pelvis': [turn('x',14*hem-5*settle),turn('y',15*hem+5*settle)],
            }
            for leg, sign, x, y in [('R_',-1,.086,-.135),('L_',1,-.055,.114)]:
                leading = sign == side
                step = ease(1,10.5,f) if leading else ease(3,13,f)
                lift = sin(pi*step)
                along = side*.92*(step-ease(1,12,f))
                pose[leg+'Thigh'] = plant(x+.04*lift,y+along,.025+lift*(.074 if leading else .065),
                                          knee=(1,sign*(.45+.52*lift),0))
                pose[leg+'Foot'] = ahead(1,sign*(.25 if sign<0 else .58)+side*.35*lift,-.17-.32*lift)
            rig.key(act,f,pose)
