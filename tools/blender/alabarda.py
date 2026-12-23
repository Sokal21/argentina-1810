"""A socketed halberd. +X along the original shaft, cutting edge towards -Y."""
from math import cos, sin, tau

import bpy
import bmesh
from props import material


def forge(length):
    verts, faces, slots = [], [], []

    def vertex(x, y, z):
        verts.append((length*x, length*y, length*z))
        return len(verts)-1

    def face(slot, *indices):
        faces.append(indices)
        slots.append(slot)

    # Turned ash, long steel langets under the socket, brass ferrules.
    def turned(stations, sides=8):
        prev = None
        for x, r, slot in stations:
            ring = [vertex(x, r*cos(tau*i/sides), r*sin(tau*i/sides)) for i in range(sides)]
            if prev:
                for i in range(sides):
                    face(slot, prev[i-1], prev[i], ring[i], ring[i-1])
            else:
                face(slot, *ring)
            prev = ring
        face(slot, *ring)

    turned([(0,.010,1), (.015,.016,1), (.044,.014,1), (.055,.014,3), (.06,.011,1),
            (.31,.011,0), (.324,.012,3), (.332,.010,1), (.705,.010,0),
            (.72,.014,3), (.775,.014,1), (.788,.017,3), (.8,.016,1),
            (.938,.018,1), (.952,.019,3), (.96,.012,1)])
    # Forged crescent. Paired strips from socket to the bevel and edge.
    # The two beards sweep beyond the shoulder, leaving an open waist.
    def blade(rows):
        strips = []
        for inner, mid, outer in rows:
            strips.append([vertex(*inner,.012),vertex(*mid,.009),vertex(*outer,0),
                           vertex(*mid,-.009),vertex(*inner,-.012)])
        for a,b in zip(strips,strips[1:]):
            for i in range(5):
                face(2 if i in (1,2) else 1,a[i],a[(i+1)%5],b[(i+1)%5],b[i])
        for end in [strips[0], strips[-1]]:
            face(1,*end)

    blade([((.756,-.097),(.747,-.105),(.730,-.116)),
           ((.830,-.054),(.814,-.11),(.808,-.132)),
           ((.855,-.009),(.875,-.114),(.874,-.143)),
           ((.915,-.009),(.932,-.108),(.939,-.132)),
           ((.937,-.057),(.979,-.097),(.993,-.119)),
           ((1.,-.092),(1.01,-.095),(1.026,-.101))])
    blade([((.855,.011),(.867,.040),(.858,.050)),
           ((.919,.009),(.897,.059),(.868,.073)),
           ((.902,.052),(.874,.082),(.822,.092)),
           ((.864,.085),(.84,.094),(.800,.098))])
    # Diamond-section spear point; its four facets catch light separately.
    root = vertex(.924,0,0)
    tip = vertex(1.065,0,0)
    ridge = [vertex(.975,.031,0),vertex(.972,0,.018),vertex(.975,-.031,0),vertex(.972,0,-.018)]
    for i in range(4):
        face(2,root,ridge[i-1],ridge[i])
        face(2 if i%2 else 1,tip,ridge[i],ridge[i-1])

    # Brass peen through the cheek of the blade, visible from either side.
    for sign in [-1, 1]:
        centre = vertex(.884,-.042,sign*.018)
        border = [vertex(.884+.015*cos(tau*i/6),-.042+.015*sin(tau*i/6),sign*.010) for i in range(6)]
        for i in range(6):
            face(3,centre,border[i-1],border[i])

    mesh = bpy.data.meshes.new('Alabarda')
    mesh.from_pydata(verts,[],faces)
    for name, colour in [('madera',(.22,.08,.029,1)), ('hierro',(.125,.165,.215,1)),
                         ('acero',(.92,.94,.98,1)), ('bronce',(.83,.42,.095,1))]:
        mesh.materials.append(material(name, colour))
    for poly, slot in zip(mesh.polygons,slots):
        poly.material_index = slot
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    return mesh
