"""Bake the Infernal and his lance onto Western Horse. Run from the repo root with Blender."""
import math
from math import sin, cos, pi
import bpy
import bmesh
from mathutils import Vector, Quaternion

folder = 'assets/infernal/3d/'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 50
for file in ['caballo', 'infernal']:
    bpy.ops.import_scene.gltf(filepath=folder + file + '.glb')
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
horse = next(o for o in scene.objects if o.parent == arm and o.type == 'MESH')
man = next(o for o in scene.objects if o.name.startswith('tripo_node'))
man.name = 'Infernal'
for o in list(scene.objects):
    if o not in (arm, horse, man):
        bpy.data.objects.remove(o, do_unlink=True)
# Measurements in horse heights. Coordinates are lateral, upward, forward.
def v(x, h, f):
    return Vector((x, -f, h))

def ease(a, b, x):
    t = max(0, min(1, (x-a)/(b-a)))
    return t*t*(3-2*t)

scale = arm.scale.x
height = 94 / 111
K = height / scale
sides = [-1, 1]
clips = {'Idle':0, 'Walk': .18, 'Trot':.55, 'Gallop':1}
actions = [bpy.data.actions[name] for name in clips]
STRIDE_FRAMES = 22
PANELS = 12

def retime_gallop(act):
    # Two identical strides leave room for a slower, seamless gust of wind.
    end = act.frame_range[1]
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    stride = [curve.evaluate(end*j/STRIDE_FRAMES) for j in range(STRIDE_FRAMES)]
                    keys = curve.keyframe_points
                    keys.clear()
                    keys.add(2*STRIDE_FRAMES+1)
                    for i,key in enumerate(keys):
                        key.co = (i, stride[i%STRIDE_FRAMES])
                        key.interpolation = 'LINEAR'
                    curve.update()

retime_gallop(bpy.data.actions['Gallop'])
arm.animation_data_clear()
for bone in arm.pose.bones:
    bone.matrix_basis.identity()
bpy.context.view_layer.update()
# Sample actual leather vertices, including the weighted contributions of both
# Spine and Chest. The stirrup leathers swing independently of the seat.
def anchor(target):
    return min(horse.data.vertices, key=lambda a: (a.co*scale-target).length_squared).index

anchors = [anchor(v(0,.74,-.04))]
anchors += [anchor(v(s*.174,.349,-.004)) for s in sides]
anchors += [anchor(v(s*.09,.75,.28)) for s in sides]
print('SADDLE', [tuple(round(x,3) for x in horse.data.vertices[i].co*scale) for i in anchors])
ad = arm.animation_data_create()
samples = {}
for act in actions:
    ad.action = act
    frames = []
    for i in range(int(act.frame_range[1])):
        scene.frame_set(i)
        posed = horse.evaluated_get(bpy.context.evaluated_depsgraph_get())
        frames.append([posed.matrix_world @ posed.data.vertices[j].co for j in anchors])
    samples[act.name] = frames
ad.action = None
scene.frame_set(0)

# Tripo joined the long lower back of the poncho directly to the trousers.
# Keep the collar, remove that panel, and give the new cloth independent ribs.
bm = bmesh.new()
bm.from_mesh(man.data)
remove = []
for face in bm.faces:
    x, y, h = face.calc_center_median()
    if .285 < h < .685 and abs(x)<.16 and y > (.049 if h<.44 else .061):
        remove.append(face)
bmesh.ops.delete(bm, geom=remove, context='FACES')
bm.to_mesh(man.data)
bm.free()
man.data.update()
man.data.materials[0].use_backface_culling = False
def skin(obj):
    obj.parent = arm
    obj.modifiers.new('Ride', 'ARMATURE').object = arm

skin(man)
pivots = {'Seat':v(0,.501,0),'Coat':v(0,.535,0),'Hat':v(0,.809,.005),'Lance':v(0,0,0)}
for s in sides:
    for name, xyz in [('Thigh',(.058,.493,0)), ('Shin',(.073,.26,0)), ('Boot',(.082,.055,0)),
                      ('Sleeve',(.112,.751,0)), ('Cuff',(.195,.608,-.012)), ('Fist',(.249,.515,0))]:
        pivots[name+str(s)] = v(xyz[0]*s,*xyz[1:])
    pivots['Rein'+str(s)] = v(0,0,0)
def cloth_name(j,s):
    return f'Cloth{j}_{s}'

for j in range(PANELS+2):
    for s in sides:
        pivots[cloth_name(j,s)] = v(0,0,-.04*j)
for j in range(4):
    pivots['Ribbon'+str(j)] = v(0,0,-.06*j)

bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for name, point in pivots.items():
    b = arm.data.edit_bones.new(name)
    b.head = point*K
    b.tail = b.head + Vector((0,.05,0))
bpy.ops.object.mode_set(mode='OBJECT')

def weight(obj, index, name, amount=1.):
    if amount > .00001:
        g = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        g.add([index], amount, 'REPLACE')

def blend(obj, index, a, b, t):
    weight(obj,index,a,1-t)
    weight(obj,index,b,t)

for vert in man.data.vertices:
    x,y,h = vert.co
    a = abs(x)
    s = str(1 if x>0 else -1)
    i = vert.index
    if a > max(.101, .103+(.73-h)*.43) and .43 < h < .8:
        if h>.67:
            blend(man,i,'Coat','Sleeve'+s,ease(.098,.15,a))
        elif h>.55:
            blend(man,i,'Sleeve'+s,'Cuff'+s,ease(.645,.577,h))
        else:
            blend(man,i,'Cuff'+s,'Fist'+s,ease(.539,.49,h))
            # Fingers curl around a small grip rather than projecting through it.
            if h<.49:
                vert.co.z = .49 + (h-.49)*.52
                vert.co.x = int(s)*(.259 + (a-.259)*.78)
                vert.co.y *= .81
    elif h<.55:
        if h>.32:
            blend(man,i,'Seat','Thigh'+s,ease(.517,.396,h)*ease(.004,.045,a))
        elif h>.134:
            blend(man,i,'Thigh'+s,'Shin'+s,ease(.31,.215,h))
        else:
            blend(man,i,'Shin'+s,'Boot'+s,ease(.105,.035,h))
    elif h>.773:
        blend(man,i,'Coat','Hat',ease(.79,.836,h))
    else:
        blend(man,i,'Seat','Coat',ease(.55,.67,h))
    vert.co *= K

# A single small colour strip for the rein leather, lance and woven cloth.
verts, faces, inks, joints = [], [], [], []
def pt(p, name):
    joints.append(name)
    verts.append(p/scale + pivots[name]*K)
    return len(verts)-1

def face(ids, ink):
    faces.append(ids)
    inks.append(ink)

def strip(rows, colours):
    for j,(one,two) in enumerate(zip(rows,rows[1:])):
        for k in range(len(one)-1):
            face([one[k],one[k+1],two[k+1],two[k]],colours[j])

def pole(name, rings, colours, count=7):
    rows=[]
    for z,rx,ry in rings:
        rows.append([pt(v(rx*cos(i*2*pi/count), ry*sin(i*2*pi/count),z),name) for i in range(count)])
        rows[-1].append(rows[-1][0])
    strip(rows,colours)

pole('Lance',[(-.45,.013,.013),(-.41,.013,.013),(.753,.011,.011),(.786,.015,.015),
              (.803,.013,.035),(.83,.013,.037),(.93,.0004,.0004)],[4,3,4,5,5,5],8)
for s in sides:
    pole('Rein'+str(s),[(0,.004,.004),(1,.004,.004)],[6],4)
    # A metal stirrup at the ball of each boot. Its tread shares the boot bone.
    loop = [(-.042,.022),(-.042,-.04),(-.032,-.049),(.032,-.049),
            (.042,-.04),(.042,.022),(0,.058),(-.042,.022)]
    strip([[pt(v(x,h,.064+d),'Boot'+str(s)) for d in [-.012,.012]]
           for x,h in loop],[4,5,5,5,4,4,4])
# Woven poncho, narrower around the neck, pleats and a double border.
cloth_weights = {}
def cloth_pt(j,u,dx=0,dy=0):
    t = min(1,j/PANELS)
    w = .103+.026*ease(0,.2,t)+.06*t
    h = -u*u*(.027+.042*t)+.008*sin((u+1)*14.4+2.1*t)
    i = pt(v(w*u+dx,h,.022*u*u+dy),cloth_name(j,-1))
    cloth_weights[i] = (j, (u+1)/2)
    return i

strip([[cloth_pt(j,k/9) for k in range(-9,10)] for j in range(PANELS+1)],
      [0]*(PANELS-3)+[1,0,1])
for k in range(26):
    u = k/25*2-1
    strip([[cloth_pt(PANELS+j,u,d,z) for d in [-.005,.005]]
           for j,z in enumerate([.005,-.009*sin(k)])],[1])
for side in [0,1]:
    strip([[pt(v(.007*d,.015*d-.012*side*j,.018*side*j),'Ribbon'+str(j)) for d in [-1,1]]
           for j in range(4)],[2]*3)

mesh = bpy.data.meshes.new('Recado')
mesh.from_pydata(verts,[],faces)
gear = bpy.data.objects.new('Recado',mesh)
scene.collection.objects.link(gear)
skin(gear)
for i,name in enumerate(joints):
    if i in cloth_weights:
        j,t = cloth_weights[i]
        blend(gear,i,name,cloth_name(j,1),t)
    else:
        weight(gear,i,name)
palette = ['ca1c22','20161a','ff3622','ae6b39','462215','f5f4ee','482717']
image = bpy.data.images.new('Tejido',width=len(palette),height=1)
image.pixels[:] = [q for c in palette for q in [*((f/255)**2.2 for f in bytes.fromhex(c)),1.]]
image.pack()
mat = bpy.data.materials.new('Paño y asta')
if mat.node_tree is None:
    mat.use_nodes = True
tree=mat.node_tree
tex=tree.nodes.new('ShaderNodeTexImage')
tex.image=image
tex.interpolation='Closest'
tree.links.new(tex.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
mesh.materials.append(mat)
uv=mesh.uv_layers.new()
for p,ink in zip(mesh.polygons,inks):
    p.use_smooth = p.vertices[0] in cloth_weights
    for i in p.loop_indices:
        uv.data[i].uv=((ink+.5)/len(palette),.5)

pitch = lambda r: Quaternion((1,0,0),r)
forward = v(0,0,1)
# Pose each section in horse space. The projected lengths close each chain at
# its fixed hand/foot contact even when the leather shifts under load.
def pose(name, target, rot, size=1.):
    bone=arm.pose.bones[name]
    bone.location=target/scale - pivots[name]*K
    bone.rotation_quaternion=rot
    bone.scale=(size,size,size) if isinstance(size,float) else size
    for prop in ['location','rotation_quaternion','scale']:
        bone.keyframe_insert(data_path=prop, frame=frame, group=name)

def limb(first,second,a,b):
    old=(pivots[second]-pivots[first])*height
    new=b-a
    pose(first,a,old.rotation_difference(new),new.length/old.length)

def charge_elbow(shoulder, wrist):
    # At the charge the upper arm opens out, the forearm folds back in.
    # Keep both sleeve lengths as the rider pitches over the saddle.
    upper = (pivots['Cuff-1'] - pivots['Sleeve-1']).length * height
    lower = (pivots['Fist-1'] - pivots['Cuff-1']).length * height
    reach = wrist - shoulder
    axis = reach.normalized()
    along = (upper**2 - lower**2 + reach.length_squared) / (2*reach.length)
    pole = v(-1, .12, -.47)
    outward = (pole - axis*pole.dot(axis)).normalized()
    return shoulder + axis*along + outward*math.sqrt(upper**2 - along**2)

def wind_poncho(point, speed, phase, cycle):
    # Integrate fixed-length sections from the collar. The shoulder motion
    # travels down the cloth, while a slower gust twists the two edges.
    for j in range(PANELS+2):
        t = j/PANELS
        roll = t*((.04+.11*speed)*sin(phase+1.22-4.6*t)+.08*speed*sin(cycle-.9-3.2*t))
        curl = .09*speed*t*sin(phase+cycle-6*t)
        for s in sides:
            pose(cloth_name(j,s),point,Quaternion((0,1,0),roll+s*curl))
        if j > PANELS:
            break
        u = (j+.5)/PANELS
        angle = .43+speed*(.54+.51*ease(0,.5,u))
        angle += (.045+speed*(.24+.28*u))*cos(phase+.32-4.6*u)
        angle += speed*u*(.16*sin(cycle-3.2*u)+.09*sin(phase+cycle-6.8*u))
        length = .434/PANELS if j<PANELS else .029
        point += v(.08*speed*sin(cycle-3*u),-cos(angle),-sin(angle)).normalized()*length

for act in actions:
    ad.action=act
    frames=samples[act.name]
    speed=clips[act.name]
    for frame in range(len(frames)+1):
        i=frame%len(frames)
        seat,bootL,bootR,reinL,reinR=frames[i]
        cycle=2*pi*i/len(frames)
        phase=2*cycle if act.name=='Gallop' else cycle
        rise=sin(phase-.2) if act.name=='Gallop' else sin(2*phase)
        lag=cos(phase-.45) if act.name=='Gallop' else cos(2*phase-.45)
        lift=.015*speed*(1+rise)
        hip=seat+v(.004*sin(phase),.052+lift,-.019+.012*speed*lag)
        bend=.105+speed*(.48+.119*lag-.046*rise)
        rot=pitch(bend)
        pose('Seat',hip,pitch(.3*bend))
        back=hip+v(0,.033,.005)
        pose('Coat',back,rot)
        def chest(name):
            return back+rot@((pivots[name]-pivots['Coat'])*height)
        pose('Hat',chest('Hat'),pitch(.025+speed*(.05+.052*lag)))
        charging = act.name == 'Gallop'
        if charging:
            grip=chest('Sleeve-1')+v(-.019,-.13+.006*lag,.057+.008*rise)
            aim=v(.018,.105+.038*lag,1).normalized()
        else:
            grip=hip+v(-.19,.147-.024*speed+.016*lag*speed,.135+.081*speed)
            aim=v(-.07,.97-.81*speed+.054*lag*speed, .32+.65*speed).normalized()
        left=hip+v(.045,.119+.008*rise*speed,.227+.053*speed)
        for side,foot,rein in [(-1,bootL,reinL),(1,bootR,reinR)]:
            s=str(side)
            ankle=foot+v(side*.006,.046,-.063)
            knee=ankle+v(.013*side,.197-.008*rise*speed,.12+.022*speed+.012*lag*speed)
            thigh=hip+v(.054*side,-.006,0)
            limb('Thigh'+s,'Shin'+s,thigh,knee)
            limb('Shin'+s,'Boot'+s,knee,ankle)
            pose('Boot'+s,ankle,Quaternion((0,0,1),side*.16)@pitch(.07))
            shoulder=chest('Sleeve'+s)
            hand=left if side==1 else grip
            wrist=hand+v(.012*side,.004,-.037)
            elbow=shoulder+v(.051*side,-.138,.003+.02*speed+.015*lag*speed)
            if side>0:
                elbow+=v(-.016,0,.055)
            elif charging:
                wrist=grip+v(-.016,.006,-.003)
                elbow=charge_elbow(shoulder,wrist)
            limb('Sleeve'+s,'Cuff'+s,shoulder,elbow)
            limb('Cuff'+s,'Fist'+s,elbow,wrist)
            palm = v(-.014,-.029,0) if charging and side<0 else v(.01*side,-.04,0)
            pose('Fist'+s,wrist,palm.rotation_difference(hand-wrist))
            pose('Rein'+s,rein,forward.rotation_difference(left-rein),(1.,(left-rein).length,1.))
        pose('Lance',grip,forward.rotation_difference(aim))
        tip=grip+aim*.755
        for j in range(4):
            pose('Ribbon'+str(j),tip,Quaternion())
            tip+=v(.014*sin(phase*2-j),-.04*(1-speed)-.03+.016*sin(phase*2-j),-.063)
        wind_poncho(chest('Hat')+rot@v(0,-.019,-.045),speed,phase,cycle)
    print('RIDING',act.name,len(frames))
ad.action=None
for act in actions:
    tr=ad.nla_tracks.new()
    tr.name=act.name
    tr.strips.new(act.name,0,act)
bpy.ops.export_scene.gltf(filepath=folder+'montado.glb',export_format='GLB',
    export_animation_mode='NLA_TRACKS',export_optimize_animation_size=True,
    export_copyright='Horse adapted from Western Horse by vinish.dev (https://vinish.dev/free-3d-models/horses), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ — mesh, colours, reins and mounted animation adapted for 1810.')
