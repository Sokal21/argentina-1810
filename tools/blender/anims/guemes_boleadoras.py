"""Left-handed throw. Keep the sabre drawn and brace on the forward right leg."""
from math import cos, sin, tau
from keyframes import ahead, plant, turn


def ease(t):
    x = max(0., min(t, 1.))
    return x*x*(3-2*x)


def bake(rig):
    # Wind-up 0..12, repeating orbit 12..24. The other clip blends from
    # any point of that orbit and lets go at frame three.
    for name, throwing in [('boleadoras', False), ('soltar_boleadoras', True)]:
        action = rig.action(name)
        for f in range(19 if throwing else 25):
            rise = 1 if throwing else ease((f-2)/10)
            phase = tau*((f-12)/12 if not throwing else min(f, 3)/12)
            drive = ease(f/3.5) if throwing else 0
            follow = ease((f-2.5)/4) if throwing else 0
            recover = ease((f-7)/11) if throwing else 0
            # Hips lead the wrist. Let the knee absorb the weight after
            # release, then let the cloth catch up on the way back.
            brace = ease(f/2.5)*(1-ease((f-5)/10)) if throwing else 0
            sink = ease((f-2)/4)*(1-ease((f-6)/9)) if throwing else 0
            drag = ease((f-3)/5)*(1-ease((f-8)/10)) if throwing else 0
            coil = rise*(1-drive)
            reach = drive*(1-recover)
            fall = follow*(1-recover)
            beat = cos(phase)*coil
            # Start over the belt, take the arm outside the shoulder, then
            # sling across the body. The elbow leads the wrist on release.
            x = .066 + coil*(.035*sin(phase)-.085) + .385*reach - .16*fall
            y = .122 + coil*(.046+.033*cos(phase)) + .12*sin(rise*3.14159) - .118*fall
            z = .585 + coil*(.453+.012*sin(phase)) + .27*reach - .35*fall
            twist = 20*coil - 32*reach - 12*brace + 3*beat
            pose = {
                'Hip': [('move', (.003-.019*coil+.036*reach+.024*brace, .012*coil-.043*reach,
                                  -.021-.014*coil-.035*reach-.026*sink+.004*beat)), turn('z', 10+twist*.27)],
                'R_Thigh': plant(.086,-.135,.025,knee=(1,-.3,0)),
                'L_Thigh': plant(-.055,.114,.023,knee=(1,.62,0)),
                'R_Foot': ahead(1,-.25,-.17), 'L_Foot': ahead(1,.58,-.17),
                'Waist': [turn('z', twist*.32), turn('y', 5*coil+10*reach+5*brace)],
                'Spine01': [turn('z', 5+twist*.41), turn('y', -3+5*coil+12*reach+9*sink)],
                'Spine02': [turn('y', -2+3*beat),turn('x', 7*coil-8*reach)],
                'Head': [turn('z', -9-twist*.88),turn('y', -3-6*coil-15*reach-7*sink)],
                'L_Clavicle': [turn('x', 14*coil),turn('z', -12*reach)],
                'L_Upperarm': plant(x,y,z,knee=(-.55,1,-.55-.7*reach)),
                'R_Upperarm': ahead(.05-.15*coil-.51*reach,-.39-.21*coil-.3*reach,-1),
                'R_Forearm': ahead(.32-.16*coil-.05*reach,-.1-.2*reach,-1),
                'sabre': ahead(.84,-.68-.35*reach,-.64+.14*coil+.18*reach+.04*beat),
                'Poncho_Pelvis': [turn('x', -5*beat+14*drag),turn('y', 7*coil+19*drag)],
                'Poncho_Spine02': turn('y', 5*coil+12*reach),
            }
            rig.key(action, f, pose)
