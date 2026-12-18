"""Adapt the two animated quadrupeds for the game. Run in Blender:
  blender -b --python tools/blender/prepare_animals.py -- dog|jaguar INPUT.glb OUTPUT.glb
"""
import os
import sys
import math
import bpy
import numpy as np
from mathutils import Matrix, Vector

kind, src, dst = sys.argv[sys.argv.index('--') + 1:]
dog = kind == 'dog'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=src)
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
body = next(o for o in scene.objects if o.type == 'MESH' and o.parent == arm)
arm.animation_data_clear()
for bone in arm.pose.bones:
    bone.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
bpy.context.view_layer.objects.active = body
# Collapse once across UV seams before posing.
for name, op in [('join', 'WELD'), ('light', 'DECIMATE')]:
    mod = body.modifiers.new(name, op)
    if op == 'WELD':
        mod.merge_threshold = .000001
    else:
        mod.ratio = (5200 if dog else 6000) / len(body.data.polygons)
        mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=name, index=0)
    bpy.ops.object.modifier_apply(modifier=name)
print('MESH', len(body.data.polygons))
if dog:
    # Broaden the chest, leaving the paws and joints on their original paths.
    for v in body.data.vertices:
        x, y, z = v.co
        v.co.x *= 1 + .16 * math.exp(-((y+.31)/.31)**2 - ((z-.81)/.29)**2)
for i, mat in enumerate(body.data.materials):
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    tex = shader.inputs['Base Color'].links[0].from_node
    img = tex.image
    size = 128 if i else 512
    img.scale(size, size)
    rgb = np.array(img.pixels[:], dtype=np.float32).reshape(-1,4)[:,:3]
    luma = np.sqrt(rgb @ [.299,.587,.114])
    if not i:
        # Keep the rosettes dark against the blue coat. Lift black fur in shade.
        palette = (['100e10','201e20','2b2828','363332','403c39','4c4946','605b53','81796c'] if dog
                   else ['081327','12233b','1f3957','315474','41749a','62a2bb','91ced7','d4f5ec'])
        ramp = np.array([list(bytes.fromhex(c)) for c in palette]) / 255
        print('LUMA',np.percentile(luma,[5,20,50,80,95]))
        rgb = ramp[np.clip((luma*8).astype(int),0,7)]
    else:
        rgb = np.sqrt(rgb)
    new = bpy.data.images.new(kind+str(i),size,size)
    new.pixels[:] = np.column_stack([rgb**2.2,np.ones(len(rgb))]).astype(np.float32).ravel()
    new.pack()
    tree.nodes.clear()
    bs = tree.nodes.new('ShaderNodeBsdfPrincipled')
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = new
    node.interpolation = 'Closest'
    tree.links.new(node.outputs[0],bs.inputs['Base Color'])
    tree.links.new(bs.outputs[0],tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
z = [(body.matrix_world @ v.co).z for v in body.data.vertices]
arm.animation_data_create()
if dog:
    from mathutils.bvhtree import BVHTree
    skin = body.data
    tree = BVHTree.FromPolygons([v.co for v in skin.vertices], [p.vertices[:] for p in skin.polygons])
    axis = Vector((0,-.74,.67)).normalized()
    verts, faces, weights = [], [], []
    # Fit a leather strap to the neck and inherit the skin weights under each rivet.
    for i in range(40):
        a = i*math.tau/40
        ray = Vector((math.cos(a),axis.z*math.sin(a),-axis.y*math.sin(a)))
        for j, offset in enumerate([-.05,-.039,-.018,.018,.039,.05]):
            hit, _, index, _ = tree.ray_cast(Vector((.009,-.49,1.01))+axis*offset,ray)
            v = min((skin.vertices[n] for n in skin.polygons[index].vertices),key=lambda v:(v.co-hit).length)
            verts.append(hit + ray*(.013 if j in (0,5) else .021))
            weights.append([(g.group,g.weight) for g in v.groups])
            if j:
                k = i*6+j
                faces.append((k-1,(k+5)%240,(k+6)%240,k))
    mesh = bpy.data.meshes.new('Collar')
    mesh.from_pydata(verts,[],faces)
    collar = bpy.data.objects.new('Collar',mesh)
    scene.collection.objects.link(collar)
    collar.parent = arm
    collar.matrix_world = body.matrix_world.copy()
    collar.modifiers.new('Skin','ARMATURE').object = arm
    for group in body.vertex_groups:
        collar.vertex_groups.new(name=group.name)
    for i, groups in enumerate(weights):
        for g,w in groups:
            collar.vertex_groups[g].add([i],w,'REPLACE')
    for name,color in [('Leather',(.26,.055,.015,1)),('Brass',(.93,.54,.16,1))]:
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value=color
        mesh.materials.append(mat)
    for p in mesh.polygons:
        p.material_index = int(p.index%20==2)
arm.matrix_world = Matrix.Scale(1/(max(z)-min(z)),4) @ Matrix.Translation((0,0,-min(z))) @ arm.matrix_world
for action in list(bpy.data.actions):
    if dog and action.name not in ['Idle','Walk','Trot','Gallop','Sniff','Bark','Attack','Bite','Lie_Down','Lie_Idle','Sit','Sit_Idle','Death_Fast']:
        bpy.data.actions.remove(action)
        continue
    if not dog:
        action.name = dict(idle='Idle',run='Gallop',walk='Walk',pounce='Attack').get(action.name,action.name)
    tr = arm.animation_data.nla_tracks.new()
    tr.name = action.name
    tr.strips.new(action.name,int(action.frame_range[0]),action)
os.makedirs(os.path.dirname(dst),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst,export_format='GLB',export_animation_mode='NLA_TRACKS',export_optimize_animation_size=True)
