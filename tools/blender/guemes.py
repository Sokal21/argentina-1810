"""Run on the normalized Güemes GLB. Split the poncho along existing edges,
keeping the shared bind positions intact for later skinning."""
import bpy, sys
import bmesh
import numpy as np
from collections import defaultdict

from mathutils import Vector, Matrix


def split_poncho(body):
    height = lambda v: (body.matrix_world @ v).z
    low = min(height(v.co) for v in body.data.vertices)
    tall = max(height(v.co) for v in body.data.vertices) - low
    body.name='Guemes'
    mesh=body.data
    img=next(n.image for n in body.active_material.node_tree.nodes if n.type=='TEX_IMAGE')
    w,h=img.size
    pixels=np.array(img.pixels[:]).reshape(h,w,4)
    uv=mesh.uv_layers.active.data
    edges=defaultdict(list)
    cloth=set()
    for f in mesh.polygons:
        for edge in f.edge_keys:
            edges[edge].append(f.index)
        if .3 < (height(f.center) - low) / tall < .89:
            u,v=np.mean([uv[i].uv[:] for i in f.loop_indices],axis=0)
            r,g,b=pixels[int(v*h)%h,int(u*w)%w,:3]
            if r>2.25*g and r>1.7*b and b>=g*.9:
                cloth.add(f.index)
    neighbors=[{i for e in f.edge_keys for i in edges[e]}-{f.index} for f in mesh.polygons]
    for _ in range(3):
        cloth={i for i,adj in enumerate(neighbors) if len(adj & cloth)>=2 or (i in cloth and adj & cloth)}
    print('Poncho faces',len(cloth))
    assert len(cloth)>300

    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    bpy.context.view_layer.objects.active=body
    bpy.context.tool_settings.mesh_select_mode=(False,False,True)
    for f in mesh.polygons:
        f.select=f.index in cloth
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    poncho=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o!=body)
    poncho.name='Poncho'
    if body.parent and 'Poncho_Pelvis' in body.parent.data.bones:
        # Tripo left an isolated sliver of red on the free elbow. It must
        # not stretch across the gap when that arm throws the boleadoras.
        remove_sliver(poncho)
        close_elbow(body)
        verts = poncho.data.vertices
        panel = {tuple(verts[i].co) for face in poncho.data.polygons for i in face.vertices}
        weight_poncho(poncho, panel)
        weight_poncho(body, panel)
        soften_seams(body, poncho)
        grip_poncho(body.parent, body, poncho)


def grip_poncho(arm, body, poncho):
    """Unfold the existing cloth from the left hand. Both extra joints
    inherit the drape unchanged outside the two dodges."""
    actions = [a for a in bpy.data.actions if a.name in ('quite_derecha', 'quite_izquierda')]
    if not actions:
        return
    parents = ('Poncho_Pelvis', 'Poncho_Spine02')
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    bones = arm.data.edit_bones
    for key in parents:
        parent = bones[key]
        fold = bones.new(key + '_Grip')
        fold.head = parent.head
        fold.tail = parent.tail
        fold.roll = parent.roll
        fold.parent = parent
    bpy.ops.object.mode_set(mode='OBJECT')

    def ramp(t):
        t = min(1., max(0., t))
        return t*t*(3-2*t)

    # Split only the fabric weights. The neck and stitched shoulder keep
    # their original skinning, as does the drape over the sword arm.
    for piece in (poncho, body):
        groups = piece.vertex_groups
        for key in parents:
            groups.new(name=key + '_Grip')
        for v in piece.data.vertices:
            _,y,z = piece.matrix_world @ v.co
            pull = ramp((y+.118)/.245)*ramp((.745-z)/.226)*ramp((z-.265)/.24)
            if not pull:
                continue
            weights = {groups[g.group].name: g.weight for g in v.groups}
            if not any(key in weights for key in parents):
                continue
            for key in parents:
                if key in weights:
                    weights[key + '_Grip'] = weights[key]*pull
                    weights[key] *= 1-pull
            # Keep at most four influences without skipping a vertex at
            # the cuff. Merge tiny contributions with their partner joint.
            keep = sorted(weights, key=weights.get, reverse=True)[:4]
            for name in weights.keys() - set(keep):
                partner = name.removesuffix('_Grip') if name.endswith('_Grip') else name+'_Grip'
                if partner in keep:
                    weights[partner] += weights[name]
            total = sum(weights[name] for name in keep)
            for index in [g.group for g in v.groups]:
                groups[index].remove([v.index])
            for name in keep:
                if weights[name] > 0:
                    groups[name].add([v.index],weights[name]/total,'REPLACE')

    # Pick up the striped edge just above the hip, before the arm sweeps.
    pin = Vector((-.055,.128,.528))
    for action in actions:
        arm.animation_data.action = action
        arm.animation_data.action_slot = action.slots[0]
        for f in range(20):
            bpy.context.scene.frame_set(f)
            grip = ramp((f-1)/2.5)*(1-ramp((f-8.5)/5))
            wrist = arm.pose.bones['L_Hand']
            target = wrist.head + .15*(wrist.tail-wrist.head) + Vector((-.028,.006,-.021))
            curl = ramp((f-3)/5)*(1-ramp((f-8)/5))
            swing = Matrix.Rotation(.68*curl, 3, 'X')
            for key in parents:
                parent = arm.pose.bones[key]
                fold = arm.pose.bones[key+'_Grip']
                local = parent.bone.matrix_local.inverted() @ pin
                # As the hand lifts, the pleat turns with it. Let the
                # trailing corner drop rather than winding round the arm.
                rest = parent.bone.matrix_local.to_3x3()
                basis = rest.inverted() @ swing @ rest
                fold.rotation_quaternion = basis.to_quaternion()
                fold.location = grip*(parent.matrix.inverted() @ target - local) + local - basis @ local
                fold.keyframe_insert('rotation_quaternion', frame=f)
                fold.keyframe_insert('location', frame=f)
        arm.animation_data.action = None
        for joint in arm.pose.bones:
            joint.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()


def elbow(piece, v):
    p = piece.matrix_world @ v.co
    return p.y > .147 and .585 < p.z < .655 and p.x < -.028


def remove_sliver(piece):
    bm = bmesh.new()
    bm.from_mesh(piece.data)
    # Follow the connected fabric across UV seams. The little red island
    # on the cuff shares no edges with the real poncho.
    neighbours = defaultdict(set)
    for e in bm.edges:
        if not e.link_faces:
            continue
        a, b = (tuple(v.co) for v in e.verts)
        neighbours[a].add(b)
        neighbours[b].add(a)
    stack = [min(neighbours, key=lambda v: (piece.matrix_world @ Vector(v)).z)]
    fabric = set(stack)
    while stack:
        attached = neighbours[stack.pop()] - fabric
        stack.extend(attached)
        fabric.update(attached)
    remove = [v for v in bm.verts if not v.link_faces or tuple(v.co) not in fabric]
    assert len(fabric) > .95 * len(neighbours)
    bmesh.ops.delete(bm, geom=remove, context='VERTS')
    bm.to_mesh(piece.data)
    bm.free()


def close_elbow(piece):
    """Close the sleeve with a small patch sampled from the same uniform."""
    bm = bmesh.new()
    bm.from_mesh(piece.data)
    uv = bm.loops.layers.uv.active
    verts = [v for v in bm.verts if elbow(piece, v)]
    bmesh.ops.remove_doubles(bm, verts=verts, dist=.00001)
    edges = [e for e in bm.edges if e.is_boundary and all(elbow(piece, v) for v in e.verts)]
    corners = {v for e in edges for v in e.verts}
    assert edges and all(sum(e in edges for e in v.link_edges) == 2 for v in corners)
    target = Vector((.025,.145,.65))
    sample = min(bm.faces, key=lambda f: (piece.matrix_world @ f.calc_center_median()-target).length)
    colour = sum((loop[uv].uv for loop in sample.loops),Vector((0,0))) / len(sample.loops)
    patch = bmesh.ops.holes_fill(bm,edges=edges,sides=0)['faces']
    for f in patch:
        f.smooth = True
        for loop in f.loops:
            loop[uv].uv = colour
    bmesh.ops.triangulate(bm,faces=patch)
    bm.to_mesh(piece.data)
    bm.free()


def weight_poncho(body, cloth):
    # Both sides of the cloth and the dark border need the same weights.
    # Blend across folds at the shoulders and sleeves, never across the legs.
    def smooth(x):
        t = max(0, min(1, x))
        return t*t*(3-2*t)

    groups = body.vertex_groups
    for name in ('Poncho_Pelvis', 'Poncho_Spine02'):
        if name not in groups:
            groups.new(name=name)
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        if not .315 < p.z < .80 or p.x >= -.014:
            continue
        if tuple(v.co) not in cloth:
            continue
        panel = smooth((-p.x-.014)/.024)*smooth((.80-p.z)/.114)
        if not panel:
            continue
        # The drape over the sword arm follows the upper arm smoothly;
        # the narrow edge on his free side falls clear of the elbow.
        right = smooth((-p.y-.078)/.122)*smooth((p.z-.485)/.130)
        left = smooth((p.y-.080)/.065)*smooth((p.z-.589)/.126)
        hang = panel*(1-left-right)
        lower = smooth((.62-p.z)/.19)
        swing = smooth((.735-p.z)/.115)
        weights = {groups[g.group].name: g.weight*(1-panel) for g in v.groups}
        for bone, influence in [('L_UpperarmTwist02',left),('R_UpperarmTwist02',right)]:
            weights[bone] = weights.get(bone,0) + panel*influence
        weights['Spine02'] = weights.get('Spine02',0) + hang*(1-swing)
        weights['Poncho_Spine02'] = hang*swing*(1-lower)
        weights['Poncho_Pelvis'] = hang*lower
        top = sorted(weights.items(),key=lambda pair: -pair[1])[:4]
        total = sum(w for _,w in top)
        for name in weights:
            groups[name].remove([v.index])
        for name,w in top:
            if w > 0:
                groups[name].add([v.index],w/total,'REPLACE')


def soften_seams(body, poncho):
    """Share the arm's pull across adjacent folds and UV seams."""
    near = defaultdict(set)
    copies = defaultdict(list)
    for piece in (body, poncho):
        mesh = piece.data
        keys = {}
        for v in mesh.vertices:
            p = piece.matrix_world @ v.co
            if .49 < p.z < .79 and .06 < abs(p.y) and p.x < .012:
                key = tuple(v.co)
                keys[v.index] = key
                copies[key].append((piece, v))
        for start,end in {edge for f in mesh.polygons for edge in f.edge_keys}:
            a,b = keys.get(start), keys.get(end)
            if a and b and a != b:
                near[a].add(b)
                near[b].add(a)

    weights = {}
    for key,items in copies.items():
        piece,v = items[0]
        weights[key] = {piece.vertex_groups[g.group].name:g.weight for g in v.groups}
    for _ in range(3):
        updated = weights.copy()
        for key,adj in near.items():
            p = body.matrix_world @ Vector(key)
            if p.x > -.018 or not .53 < p.z < .785:
                continue
            avg = defaultdict(float)
            for bone,w in weights[key].items():
                avg[bone] += w*.5
            for other in adj:
                for bone,w in weights[other].items():
                    avg[bone] += w*.5/len(adj)
            updated[key] = avg
        weights = updated
    for key,items in copies.items():
        strongest = sorted(weights[key].items(),key=lambda pair:-pair[1])[:4]
        total = sum(w for _,w in strongest)
        for piece,v in items:
            groups = piece.vertex_groups
            for index in [g.group for g in v.groups]:
                groups[index].remove([v.index])
            for name,w in strongest:
                if w > 0:
                    groups[name].add([v.index],w/total,'REPLACE')


def carry(arm, blade):
    """Adjust the two relaxed captures only. Keep the right arm clear of the hip."""
    for action in bpy.data.actions:
        if action.name not in ('reposo_mixamo', 'caminata_mixamo'):
            continue
        arm.animation_data.action = action
        arm.animation_data.action_slot = action.slots[0]
        shoulder = arm.pose.bones['R_Upperarm']
        wrist = arm.pose.bones['R_Hand']
        local = (arm.matrix_world @ wrist.bone.matrix_local).to_3x3().inverted() @ blade
        keys = []
        for frame in range(int(action.frame_range[0]), int(action.frame_range[1])+1):
            bpy.context.scene.frame_set(frame)
            # Swing the arm slightly away from the belt.
            def rotate(bone, rot):
                space = (arm.matrix_world @ bone.matrix).to_quaternion()
                bone.rotation_quaternion = bone.rotation_quaternion @ space.inverted() @ rot @ space
                bpy.context.view_layer.update()
            rotate(shoulder, Matrix.Rotation(-.18, 3, 'X').to_quaternion())
            direction = (arm.matrix_world @ wrist.matrix).to_3x3() @ local
            # Lower the tip without cancelling the natural swing.
            desired = Vector((1, -.54, -.36 + .38 * direction.z)).normalized()
            delta = direction.rotation_difference(desired)
            delta.angle = min(delta.angle, .88)
            rotate(wrist, delta)
            keys.append((frame, shoulder.rotation_quaternion.copy(), wrist.rotation_quaternion.copy()))
        for frame, q1, q2 in keys:
            for bone, q in ((shoulder, q1), (wrist, q2)):
                bone.rotation_quaternion = q
                bone.keyframe_insert('rotation_quaternion', frame=frame)
        arm.animation_data.action = None
        for bone in arm.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()


def equip(arm, props):
    body = props.body_of(arm)
    wrist, way, length, palm, _, _ = props.hand(arm, 'R_Hand')
    print("HAND", wrist, way, length, palm)
    grip = wrist + length * (way * .42 + palm * .18)
    props.fist(arm)
    # The blade extends along local Z. The bow on -X wraps the knuckles.
    blade = way.cross(palm).normalized()
    if blade.x < 0:
        blade.negate()

    def anchor(name, bone, point, frame):
        obj = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(obj)
        obj.parent = arm
        obj.parent_type = 'BONE'
        obj.parent_bone = bone
        obj.matrix_world = Matrix.Translation(point) @ frame.transposed().to_4x4()

    anchor('Empunadura', 'R_Hand', grip, Matrix((-way, blade.cross(-way), blade)))
    bounds = [body.matrix_world @ Vector(c) for c in body.bound_box]
    print('BOUNDS', bounds[0],bounds[6])
    anchor('Cinto', 'Waist', Vector((.083,.074,min(p.z for p in bounds)+.59)),
           Matrix(((0,1,0),(-1,0,0),(0,0,1))))
    carry(arm, blade)
    split_poncho(body)


if __name__ == '__main__':
    src,dst=sys.argv[-2:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    split_poncho(next(o for o in bpy.context.scene.objects if o.type=='MESH'))
    bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB')
