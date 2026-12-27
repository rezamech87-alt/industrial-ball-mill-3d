"""Step 3. Builds the Blender scene, saves it as a .blend file and renders it.
python scene.py WORK_FOLDER SHOT [--frames 1 192] [--out FOLDER] [--blend FILE] [--samples 5] [--size 1280 720] [--step 1]
SHOT: outside, cutaway, inside, gears (whole machine) or speeds (three mill speeds side by side)"""
import argparse, os, sys, math, struct, numpy as np, bpy, addon_utils
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geometry as G
a = argparse.ArgumentParser(); a.add_argument('work'); a.add_argument('shot')
a.add_argument('--frames', type=int, nargs=2); a.add_argument('--out'); a.add_argument('--blend'); a.add_argument('--step', type=int, default=1)
a.add_argument('--samples', type=int, default=5); a.add_argument('--size', type=int, nargs=2, default=[1280, 720]); a.add_argument('--threads', type=int, default=0)
a.add_argument('--start', type=int, default=100, help='first physics frame shown')
o = a.parse_args()
bpy.ops.wm.read_factory_settings(use_empty=True); addon_utils.enable('cycles', default_set=True)
FPS, N, SHOT = 24, 192, o.shot
s = bpy.context.scene; s.render.fps = FPS; s.frame_start, s.frame_end = 1, N
d = G.load(os.path.join(o.work, 'machine.json')); L, c, D = d['layout'], d['config'], d['design']
AY = L['axisY']; TAU = 2 * math.pi
coll = {n: bpy.data.collections.new(n) for n in ('Machine', 'Balls', 'Lights and cameras')}
for q in coll.values(): s.collection.children.link(q)

# ------------------------------------------------------------------ materials
KIND = dict(  # colour, roughness, metal
  shell=('#77828a', .5, .55), painted=('#4f606b', .45, .2), housing=('#2f5f7c', .38, .15), motorPaint=('#4c6b59', .4, .15), aux=('#c48e1c', .4, .1), steel=('#c2c7ca', .28, 1), gear=('#a9afb2', .3, 1),
  gearBody=('#666f75', .5, .6), liner=('#77716a', .42, .9), liner2=('#6c6e70', .4, .9), slot=('#0c0e10', .9, 0), bolt=('#c7cccf', .32, 1), bronze=('#b0843c', .35, 1), copper=('#c4693a', .3, 1), lamination=('#8f979c', .5, .6),
  rubber=('#1c1e20', .85, 0), sheet=('#8d979c', .45, .5), guard=('#d0a21c', .45, .1), yellow=('#e0ab12', .5, 0), concrete=('#8b8b87', .95, 0), floor=('#4b4f52', .8, 0), frame=('#46525a', .55, .3), cabinet=('#c3c8c8', .45, 0),
  dark=('#1f2427', .6, .3), oil=('#3f93c4', .15, 0), pipe=('#3e7390', .35, .3), lubricant=('#14120d', .2, 0), water=('#3a97cc', .3, .1), hiVis=('#ec6a12', .8, 0), trousers=('#2c3843', .9, 0), skin=('#c29a7c', .7, 0), helmet=('#f3f3ee', .35, 0), lamp=('#5fd890', .4, 0))
NOISY = {'shell': .35, 'liner': .5, 'liner2': .5, 'concrete': .3, 'floor': .35, 'sheet': .2, 'painted': .15, 'frame': .15, 'gearBody': .2}
def lin(h): return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)
mats = {}
WIPE = ((14, -4.0), (62, 18.0))  # the cut opens from the inlet to the outlet: frame, x
REAL_CUT = not o.blend  # rendering here: the geometry is cut (fast). In a saved .blend: the material hides the cut side (works without this script).
def material(kind, cut=None):
    """cut: 'long' or 'cross'. The cut stands still in the room while the mill turns through it."""
    key = (kind, cut)
    if key in mats: return mats[key]
    col, rough, metal = KIND[kind]; m = bpy.data.materials.new(kind + (' cut' if cut else '')); mats[key] = m
    m.use_nodes = True; t = m.node_tree; n, l = t.nodes, t.links
    b = next(q for q in n if q.type == 'BSDF_PRINCIPLED'); out = next(q for q in n if q.type == 'OUTPUT_MATERIAL')
    b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if kind in NOISY:
        tc = n.new('ShaderNodeTexCoord'); no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .9 if kind == 'floor' else 2.2; no.inputs['Detail'].default_value = 8; no.inputs['Roughness'].default_value = .65
        l.new(tc.outputs['Object'], no.inputs['Vector']); r = n.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7
        r.inputs['To Min'].default_value = 1 - NOISY[kind]; r.inputs['To Max'].default_value = 1 + NOISY[kind] * .4; l.new(no.outputs[0], r.inputs['Value'])
        mx = n.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; mx.inputs[0].default_value = lin(col)[:3]; l.new(r.outputs[0], mx.inputs['Scale']); l.new(mx.outputs[0], b.inputs['Base Color'])
        r2 = n.new('ShaderNodeMapRange'); r2.inputs['To Min'].default_value = min(1, rough + .18); r2.inputs['To Max'].default_value = max(.05, rough - .12); l.new(no.outputs[0], r2.inputs['Value']); l.new(r2.outputs[0], b.inputs['Roughness'])
    if kind in ('lamp',): b.inputs['Emission Color'].default_value = lin(col); b.inputs['Emission Strength'].default_value = 3
    if cut:
        geo = n.new('ShaderNodeNewGeometry'); xyz = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Position'], xyz.inputs[0])
        if not REAL_CUT:
            less = n.new('ShaderNodeMath'); less.operation = 'LESS_THAN'; l.new(xyz.outputs['X'], less.inputs[0]); less.inputs[1].default_value = 1.5; less.name = 'CutX'
            side = n.new('ShaderNodeMath'); side.operation = 'LESS_THAN'; l.new(xyz.outputs['Y'], side.inputs[0]); side.inputs[1].default_value = 0.0 if cut == 'long' else 99
            both = n.new('ShaderNodeMath'); both.operation = 'MULTIPLY'; l.new(less.outputs[0], both.inputs[0]); l.new(side.outputs[0], both.inputs[1])
        # inside of a cut solid = orange cut face
        face = n.new('ShaderNodeEmission'); face.inputs[0].default_value = lin('#d9661a'); face.inputs[1].default_value = .55
        m1 = n.new('ShaderNodeMixShader'); l.new(geo.outputs['Backfacing'], m1.inputs[0]); l.new(b.outputs[0], m1.inputs[1]); l.new(face.outputs[0], m1.inputs[2])
        if REAL_CUT: l.new(m1.outputs[0], out.inputs[0]); return m
        tr = n.new('ShaderNodeBsdfTransparent'); m2 = n.new('ShaderNodeMixShader'); l.new(both.outputs[0], m2.inputs[0]); l.new(m1.outputs[0], m2.inputs[1]); l.new(tr.outputs[0], m2.inputs[2]); l.new(m2.outputs[0], out.inputs[0])
        if SHOT == 'cutaway':  # the cut opens from the inlet to the outlet
            for f, x in WIPE: less.inputs[1].default_value = x; less.inputs[1].keyframe_insert('default_value', frame=f)
    return m

def ball_material():
    m = bpy.data.materials.new('Steel balls'); m.use_nodes = True; t = m.node_tree; n, l = t.nodes, t.links; b = next(q for q in n if q.type == 'BSDF_PRINCIPLED')
    b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = .3
    inf = n.new('ShaderNodeAttribute'); inf.attribute_name = 'shade'; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = lin('#76716b'); r.color_ramp.elements[1].color = lin('#c9c6c0'); l.new(inf.outputs['Fac'], r.inputs[0])
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'tracer'
    mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; l.new(at.outputs['Fac'], mix.inputs['Factor']); l.new(r.outputs[0], mix.inputs[6]); mix.inputs[7].default_value = lin('#ff5a08'); l.new(mix.outputs[2], b.inputs['Base Color'])
    neg = n.new('ShaderNodeMath'); neg.operation = 'SUBTRACT'; neg.inputs[0].default_value = 1; l.new(at.outputs['Fac'], neg.inputs[1]); l.new(neg.outputs[0], b.inputs['Metallic'])
    return m

# ------------------------------------------------------------------ helpers
def put(ob, where): coll[where].objects.link(ob); return ob
def smooth(me, angle=32): me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle))
def spin(ob, start, per_frame):
    """constant speed about the shaft axis"""
    ob.rotation_mode = 'XYZ'
    for f in (0, N + 2): ob.rotation_euler.x = start + per_frame * f; ob.keyframe_insert('rotation_euler', index=0, frame=f)
    linear(ob)
def linear(ob):
    ad = ob.animation_data
    for layer in ad.action.layers:
        for st in layer.strips:
            for bag in st.channelbags:
                for fc in bag.fcurves:
                    for k in fc.keyframe_points: k.interpolation = 'LINEAR'
def empty(name, loc): e = bpy.data.objects.new(name, None); e.empty_display_size = .3; e.location = loc; return put(e, 'Machine')

def write_pc2(path, pos):
    with open(path, 'wb') as f: f.write(struct.pack('<12siiffi', b'POINTCACHE2\0', 1, pos.shape[1], 1.0, 1.0, pos.shape[0])); pos.astype('<f4').tofile(f)

ballmat = None
def ball_nodes():
    """turns every point into a sphere with the right radius"""
    g = bpy.data.node_groups.new('Balls on points', 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    n, l = g.nodes, g.links; i, out = n.new('NodeGroupInput'), n.new('NodeGroupOutput')
    pt = n.new('GeometryNodeMeshToPoints'); mt = n.new('GeometryNodeSetMaterial'); mt.inputs['Material'].default_value = ballmat
    ra = n.new('GeometryNodeInputNamedAttribute'); ra.data_type = 'FLOAT'; ra.inputs['Name'].default_value = 'radius'
    l.new(i.outputs[0], pt.inputs['Mesh']); l.new(ra.outputs['Attribute'], pt.inputs['Radius']); l.new(pt.outputs[0], mt.inputs[0]); l.new(mt.outputs[0], out.inputs[0])
    return g

class Charge:
    def __init__(self, name, tracers):
        z = np.load(os.path.join(o.work, name + '.npz')); self.z = {k: z[k] for k in z.files}; self.name = name
        self.pc2 = os.path.join(o.work, name + '.pc2'); p = self.z['pos']; self.frames = len(p)
        if not os.path.exists(self.pc2) or os.path.getmtime(self.pc2) < os.path.getmtime(os.path.join(o.work, name + '.npz')): write_pc2(self.pc2, p)
        r = self.z['radii']; self.tr = np.zeros(len(r), np.float32)
        if tracers: self.tr[np.random.default_rng(8).choice(len(r), tracers, replace=False)] = 1
        self.first = p[0]
    def add(self, x, y, z, first, mirror, tracer=True):
        """first = physics frame (from 0) shown at scene frame 1"""
        me = bpy.data.meshes.new(self.name); me.vertices.add(len(self.first)); me.vertices.foreach_set('co', self.first.ravel())
        me.attributes.new('shade', 'FLOAT', 'POINT').data.foreach_set('value', np.random.default_rng(1).random(len(self.first)).astype(np.float32)); me.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', self.z['radii'].astype(np.float32)); me.attributes.new('tracer', 'FLOAT', 'POINT').data.foreach_set('value', self.tr if tracer else self.tr * 0)
        ob = put(bpy.data.objects.new('Balls ' + self.name, me), 'Balls'); ob.location = (x, y, z); ob.scale.x = -1 if mirror else 1
        m = ob.modifiers.new('Physics result', 'MESH_CACHE'); m.cache_format = 'PC2'; m.filepath = self.pc2; m.forward_axis, m.up_axis = 'POS_Y', 'POS_Z'; m.frame_start = 1 - first; m.interpolation = 'LINEAR'
        g = ob.modifiers.new('Balls', 'NODES'); g.node_group = bpy.data.node_groups.get('Balls on points') or ball_nodes()
        return ob

def light(name, kind, loc, at, power, size=1.0, color=(1, 1, 1)):
    q = bpy.data.lights.new(name, kind); q.energy = power; q.color = color
    if kind == 'AREA': q.shape = 'RECTANGLE'; q.size = size; q.size_y = size * .6
    if kind == 'SUN': q.angle = .06
    ob = put(bpy.data.objects.new(name, q), 'Lights and cameras'); ob.location = loc; ob.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return ob

def camera(name, keys, lens):
    """keys: (frame, eye, target). Positions in Blender axes."""
    cam = bpy.data.cameras.new(name); cam.lens = lens; cam.clip_start = .05; cam.clip_end = 300; ob = put(bpy.data.objects.new(name, cam), 'Lights and cameras'); ob.rotation_mode = 'QUATERNION'; last = None
    f0, f1 = keys[0][0], keys[-1][0]
    for f in range(1, N + 1, 4 if len(keys) > 1 else N):
        i = max(j for j in range(len(keys)) if keys[j][0] <= max(f, f0)); k = keys[i]; q = keys[min(i + 1, len(keys) - 1)]
        u = 0 if q is k else (f - k[0]) / (q[0] - k[0]); u = u * u * (3 - 2 * u)
        eye, at = Vector(k[1]).lerp(Vector(q[1]), u), Vector(k[2]).lerp(Vector(q[2]), u)
        rot = (at - eye).to_track_quat('-Z', 'Y')
        if last: rot.make_compatible(last)
        last = rot.copy(); ob.location = eye; ob.rotation_quaternion = rot; ob.keyframe_insert('location', frame=f); ob.keyframe_insert('rotation_quaternion', frame=f)
    s.camera = ob; return ob

# ------------------------------------------------------------------ world
w = bpy.data.worlds.new('World'); s.world = w; w.use_nodes = True; bg = next(q for q in w.node_tree.nodes if q.type == 'BACKGROUND')
tc = w.node_tree.nodes.new('ShaderNodeTexCoord'); sx = w.node_tree.nodes.new('ShaderNodeSeparateXYZ'); rp = w.node_tree.nodes.new('ShaderNodeValToRGB'); mr = w.node_tree.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.3
w.node_tree.links.new(tc.outputs['Generated'], sx.inputs[0]); w.node_tree.links.new(sx.outputs[2], mr.inputs[0]); w.node_tree.links.new(mr.outputs[0], rp.inputs[0]); w.node_tree.links.new(rp.outputs[0], bg.inputs[0])
rp.color_ramp.elements[0].color = lin('#3a4147'); rp.color_ramp.elements[1].color = lin('#aebcc6'); bg.inputs[1].default_value = .55

ballmat = ball_material()
CUT = {'shell', 'heads', 'liner1', 'liner2', 'diaphragm', 'dischargeDiaphragm'}
if SHOT != 'speeds':
    # ---------------------------------------------------------------- whole machine
    c1 = Charge('c1', 60 if SHOT == 'inside' else 0); omega = float(c1.z['omega']); step = omega / FPS / (10 if SHOT == 'gears' else 1); a0 = float(c1.z['angle'][o.start]) - step  # mill angle at scene frame 0
    nodes = {'root': None}
    slope = d['train']
    for g, p in d['groups'].items():
        if g in ('root', 'broken', 'pits', 'teeth1', 'oilFilm') or g.endswith('2'): continue
        e = empty(g, (p[0], -p[2], p[1])); nodes[g] = e
        if g == 'mill': spin(e, -a0, -step)
        for key, q in (('pinion1', 'pinion'), ('inter1', 'inter'), ('motor1', 'motor')):
            if g == key: spin(e, slope[q][0] % TAU + slope[q][1] * a0, slope[q][1] * step)
        if g == 'cage1': spin(e, 0, slope['pinion'][1] * .42 * step)
    nodes['teeth1'] = nodes['pinion1']
    HIDE = {'cutaway': {'gearGuard'}, 'gears': {'gearGuard'}, 'inside': {'feed', 'mainBearings', 'platforms', 'filter', 'fan', 'separator', 'returnLine', 'elevator', 'lube', 'foundation', 'cabinet', 'starter'}}.get(SHOT, set())
    cutrule = {'cutaway': 'long', 'inside': 'cross'}.get(SHOT)
    longcut = []
    for i, p in enumerate(d['parts']):
        if p['hidden'] or p['part'] in HIDE or p['group'] in ('broken', 'pits', 'pinion2', 'cage2', 'inter2', 'motor2'): continue
        if SHOT == 'gears' and p['part'] == 'spray': continue  # the spray nozzles hang on the guard that is taken off here
        v, f = G.weld(*G.expand(p))
        if cutrule == 'cross' and p['part'] in CUT and REAL_CUT: v, f = G.clip(v, f, (1, 0, 0), 1.5)
        if not len(f): continue
        me = G.mesh(bpy, f"{p['part']} {p['kind']}", G.to_blender(v), f); smooth(me)
        me.materials.append(material(p['kind'], cutrule if p['part'] in CUT else None)); ob = put(bpy.data.objects.new(me.name, me), 'Machine'); ob.parent = nodes.get(p['group'])
        if cutrule == 'long' and p['part'] in CUT and REAL_CUT: longcut.append((ob, G.to_blender(v).astype(np.float64), f))
        if p['kind'] == 'floor': ob.scale = (3, 3, 1)
    if SHOT in ('cutaway', 'inside'):
        # The slice is repeated along the mill. Each copy shows another moment; 33 frames are 14 liner plates, so balls and liners still fit.
        for i in range(8):
            if SHOT == 'inside' and i < 3: continue
            c1.add(.25 + .5 * i, 0, AY, o.start + 33 * [0, 3, 1, 4, 2, 0, 3, 1][i], i % 2 == 1, i == 3)
        if SHOT == 'cutaway':
            c2 = Charge('c2', 0); w2 = float(c2.z['width']); g = np.random.default_rng(3); mix, flip = g.integers(0, 5, 99), g.integers(0, 2, 99)
            for i in range(round(c['L2'] / w2)): c2.add(L['x2'] + w2 * (i + .5), 0, AY, o.start + 33 * int(mix[i]), bool(flip[i]))
    if SHOT == 'inside':
        camera('Inside', [(1, (-5.4, .15, AY + .5), (3, 0, AY - .1)), (N, (-4.3, -.25, AY + .1), (3, 0, AY - .3))], 27)
        light('Key', 'AREA', (-3.5, -4, AY + 4), (1.5, 0, AY - .5), 1300, 3, (1, .94, .86)); light('Fill', 'AREA', (-3, 4, AY + 1), (1.5, 0, AY), 420, 3, (.8, .9, 1)); light('Deep', 'POINT', (3.0, 0, AY + 1.0), (0, 0, 0), 120, color=(1, .85, .7))
    else:
        light('Sun', 'SUN', (15, -20, 30), (6, 2, 3), 2.6, color=(1, .93, .84)); light('Sky side', 'AREA', (-6, -18, 14), (7, 0, 4), 2600, 10, (.85, .92, 1)); light('Rim', 'AREA', (14, 14, 14), (8, 0, 4), 2200, 8, (.8, .9, 1))
        if SHOT == 'cutaway': light('Work light', 'AREA', (6, -11, 6.5), (6, 1, AY - 1), 1500, 14, (1, .92, .8))
        if SHOT == 'outside': camera('Outside', [(1, (-7.5, -23, 9.5), (7.2, 0, 4.0)), (N, (21, -22, 8.5), (8.6, -.4, 3.7))], 33)
        if SHOT == 'cutaway': camera('Cutaway', [(1, (7.2, -21, 8.2), (7.3, 0, 4.2)), (76, (7.0, -20, 7.8), (7.0, 0, 4.2)), (N, (3.6, -7.6, 6.0), (3.0, .3, 3.7))], 34)
        if SHOT == 'gears': camera('Gears', [(1, (9.3, -7.6, 5.0), (12.7, -3.0, 3.2)), (N, (10.6, -6.3, 4.3), (12.8, -3.15, 3.05))], 42)
        if SHOT == 'gears': light('Gear light', 'AREA', (9.5, -8.5, 6.5), (12.7, -3, 3), 900, 3, (1, .94, .85))
else:
    # ---------------------------------------------------------------- three speeds
    for k, name in enumerate(('slow', 'c1', 'fast')):
        q = Charge(name, 60); first = q.frames - N - 1 if name != 'c1' else o.start; x0, dy = 0, (1 - k) * 5.15
        st = float(q.z['omega']) / FPS; e = empty(name, (x0, dy, AY)); spin(e, -(float(q.z['angle'][first]) - st), -st)
        ring = next(p for p in d['parts'] if p['part'] == 'liner1' and p['inst'] is not None); n = int(np.sum(np.abs(ring['inst'][:, 0, 3] - ring['inst'][0, 0, 3]) < 1e-3))
        v, f = G.expand(ring, slice(0, n)); v = v.copy(); v[:, 0] = (v[:, 0] - ring['inst'][0, 0, 3]) / .975; me = G.mesh(bpy, 'Liners', G.to_blender(v), f); smooth(me); me.materials.append(material('liner')); ob = put(bpy.data.objects.new('Liners', me), 'Machine'); ob.parent = e
        bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=L['shellOut'], depth=.5, end_fill_type='NOTHING', rotation=(0, math.pi / 2, 0)); sh = bpy.context.object; bpy.ops.object.transform_apply(rotation=True)
        m = sh.modifiers.new('Thickness', 'SOLIDIFY'); m.thickness = L['shellT']; m.offset = -1; sh.data.materials.append(material('shell')); sh.parent = e; smooth(sh.data)
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=L['shellIn'], depth=.04, location=(.27, 0, 0), rotation=(0, math.pi / 2, 0)); bk = bpy.context.object; bk.data.materials.append(material('dark')); bk.parent = e
        q.add(x0, dy, AY, first, False)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, AY - 2.75)); bpy.context.object.data.materials.append(material('floor'))
    light('Key', 'AREA', (-9, -5, AY + 7), (0, 0, AY), 3000, 6, (1, .94, .86)); light('Fill', 'AREA', (-9, 9, AY + 2), (0, 0, AY), 1100, 6, (.8, .9, 1))
    camera('Speeds', [(1, (-20.5, 0, AY + .5), (0, 0, AY - .22))], 47)

def open_mill(f):
    """cuts away the drive side (y < 0) up to the wipe position. The mill turns, the cut stands still."""
    (f0, x0), (f1, x1) = WIPE; x = x0 + (x1 - x0) * min(1, max(0, (f - f0) / (f1 - f0)))
    t = nodes['mill'].matrix_world.to_euler().x; n = np.array((0, math.cos(t), -math.sin(t)))  # world y axis in mill axes
    for ob, v, tri in longcut:
        far = G.clip(v, tri, n, 0); near = G.clip(*G.clip(v, tri, -n, 0), (1, 0, 0), x)
        old = ob.data; me = G.mesh(bpy, old.name, np.concatenate([far[0], near[0]]), np.concatenate([far[1], near[1] + len(far[0])])); smooth(me)
        me.materials.append(old.materials[0]); ob.data = me; bpy.data.meshes.remove(old)

# ------------------------------------------------------------------ render settings
r = s.render; r.engine = 'CYCLES'; cy = s.cycles; cy.device = 'CPU'; cy.samples = o.samples; cy.use_adaptive_sampling = False; cy.use_denoising = True
cy.max_bounces = 3; cy.diffuse_bounces = 1; cy.glossy_bounces = 2; cy.transparent_max_bounces = 24; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 4
r.use_motion_blur = True; r.motion_blur_shutter = .45; r.use_persistent_data = SHOT not in ('cutaway',)
r.resolution_x, r.resolution_y = o.size; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 95
if o.threads: r.threads_mode = 'FIXED'; r.threads = o.threads
s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .35
if o.blend:  # the .pc2 files with the ball positions must stay in the same folder as the .blend file
    import shutil
    folder = os.path.dirname(os.path.abspath(o.blend)); os.makedirs(folder, exist_ok=True)
    for ob in coll['Balls'].objects:
        m = ob.modifiers['Physics result']; shutil.copy(m.filepath, folder) if not os.path.exists(os.path.join(folder, os.path.basename(m.filepath))) else None; m.filepath = '//' + os.path.basename(m.filepath)
    cy.samples = 64; s.render.filepath = '//render_'
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(o.blend), compress=True, relative_remap=False)
if o.out:
    os.makedirs(o.out, exist_ok=True); f0, f1 = o.frames or (1, N)
    for f in range(f0, f1 + 1, o.step):
        fp = os.path.join(o.out, f'{SHOT}_{f:04d}.jpg')
        if os.path.exists(fp): continue
        s.frame_set(f)
        if SHOT == 'cutaway': open_mill(f)
        r.filepath = fp; bpy.ops.render.render(write_still=True)
