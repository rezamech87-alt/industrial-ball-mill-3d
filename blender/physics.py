"""Step 2. Ball charge with Blender's rigid body physics: every ball collides with the liners and with the other balls.
A short slice (0.5 m) of the mill is calculated. The end walls have no friction.
python physics.py machine.json OUT.npz --chamber 1 --speed 0.74 --seconds 30"""
import argparse, sys, time, os, numpy as np, bpy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import geometry as G
a = argparse.ArgumentParser(); a.add_argument('machine'); a.add_argument('out')
a.add_argument('--chamber', type=int, default=1); a.add_argument('--speed', type=float, default=None, help='share of critical speed')
a.add_argument('--seconds', type=float, default=30); a.add_argument('--substeps', type=int, default=12); a.add_argument('--iterations', type=int, default=10); a.add_argument('--width', type=float, default=0.5, help='length of the slice, m')
a.add_argument('--friction', type=float, default=0.5); a.add_argument('--restitution', type=float, default=0.3); a.add_argument('--ball2', type=float, default=60)
o = a.parse_args()
FPS, RHO, G0 = 24, 7800.0, 9.81
SC = 10.0  # Bullet is tuned for objects of about 1 m. Everything is calculated 10 times larger with 10 times the gravity: same motion, better contacts.
d = G.load(o.machine); c, L, D = d['config'], d['layout'], d['design']
W, R = o.width, L['R']; rpm = D['millRpm'] if o.speed is None else o.speed * D['criticalRpm']
omega = rpm * 2 * np.pi / 60

s = bpy.context.scene
for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
s.gravity = (0, 0, -G0 * SC); s.render.fps = FPS; N = int(o.seconds * FPS); s.frame_start, s.frame_end = 1, N
bpy.ops.rigidbody.world_add(); w = s.rigidbody_world; w.substeps_per_frame, w.solver_iterations = o.substeps, o.iterations
w.collection = bpy.data.collections.new('Bodies'); w.point_cache.frame_start, w.point_cache.frame_end = 1, N
wc = w.collection

def body(ob, kind, shape, mu, e, mass=1.0, kinematic=False):
    s.collection.objects.link(ob) if ob.name not in s.collection.objects else None
    wc.objects.link(ob); r = ob.rigid_body; r.type, r.collision_shape = kind, shape
    r.friction, r.restitution, r.kinematic = mu, e, kinematic
    if kind == 'ACTIVE': r.mass, r.linear_damping, r.angular_damping, r.use_deactivation = mass, 0.0, 0.05, False
    else: r.use_margin, r.collision_margin = True, 0.0
    return r
# Blender multiplies the values of both bodies, so each one gets the square root
mu, e = np.sqrt(o.friction), np.sqrt(o.restitution)

# rotating liners: one ring of the real liner plates
name = 'liner1' if o.chamber == 1 else 'liner2'
ring = next(p for p in d['parts'] if p['part'] == name and p['inst'] is not None)
n = int(np.sum(np.abs(ring['inst'][:, 0, 3] - ring['inst'][0, 0, 3]) < 1e-3))
v, f = G.expand(ring, slice(0, n)); v = v.copy(); v[:, 0] = (v[:, 0] - ring['inst'][0, 0, 3]) / 0.975
drum = bpy.data.objects.new('Liners', G.mesh(bpy, 'Liners', *G.weld(G.to_blender(v) * SC, f, 1e-4)))
body(drum, 'PASSIVE', 'MESH', mu, e, kinematic=True)
# rest 0.8 s, then speed up for 2 s
t = np.arange(N + 1) / FPS; T0, TA = 0.8, 2.0
ang = np.where(t < T0, 0, np.where(t < T0 + TA, 0.5 * omega / TA * (t - T0) ** 2, omega * (t - T0 - TA / 2)))
drum.rotation_mode = 'XYZ'
for i in range(N + 1): drum.rotation_euler.x = -ang[i]; drum.keyframe_insert('rotation_euler', index=0, frame=i + 1)
for x in (-1, 1):  # smooth end walls
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x * (W / 2 + 0.25) * SC, 0, 0)); wall = bpy.context.object
    wall.scale = (0.5 * SC, 6 * SC, 6 * SC); bpy.ops.object.transform_apply(location=False, scale=True); body(wall, 'PASSIVE', 'BOX', 0.0, 0.1)

# balls: grading in mass % becomes a number of balls of each size
mass = np.pi / 4 * c['D'] ** 2 * W * c['J'] * c['bulkDensity'] * 1000
grading = {float(k): q for k, q in c['grading1'].items()} if o.chamber == 1 else {o.ball2: 100}
radii = np.concatenate([np.full(int(round(mass * q / 100 / (RHO * np.pi / 6 * (k / 1000) ** 3))), k / 2000) for k, q in grading.items()])
rng = np.random.default_rng(4); rng.shuffle(radii); B = len(radii); masses = RHO * 4 / 3 * np.pi * radii ** 3
p = radii.max() * 2.06; nx = int((W - 0.004) // p); px = (W - 0.004) / nx; ry = R - 0.14 - p / 2
cells = [(y, z) for z in np.arange(-ry, ry, p) for y in np.arange(-ry, ry, p) if y * y + z * z < ry * ry]
pts = np.array([((i + 0.5) * px - (W - 0.004) / 2, y, z) for y, z in cells for i in range(nx)])
if len(pts) < B: raise SystemExit(f'only {len(pts)} places for {B} balls')
pts = pts[:B] + rng.uniform(-1, 1, (B, 3)) * 0.0008
meshes = {r: None for r in np.unique(radii)}
for r in meshes:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r * SC); ob = bpy.context.object; meshes[r] = ob.data; bpy.data.objects.remove(ob)
balls = []
for i in range(B):
    ob = bpy.data.objects.new(f'b{i}', meshes[radii[i]]); ob.location = pts[i] * SC; body(ob, 'ACTIVE', 'SPHERE', mu, e, masses[i]); balls.append(ob)
print(f'chamber {o.chamber}: {B} balls, {masses.sum() / 1000:.2f} t in {W} m, {rpm:.2f} rpm, {N} frames', flush=True)

pos = np.zeros((N, B, 3), np.float32); t0 = time.time()
for k in range(N):
    s.frame_set(k + 1); dg = bpy.context.evaluated_depsgraph_get()
    pos[k] = [ob.evaluated_get(dg).matrix_world.translation[:] for ob in balls]
    pos[k] /= SC
    if k in (2, 10, 24) or k % 48 == 47: print(f'frame {k + 1}/{N}  {time.time() - t0:.0f} s  outside {int((np.hypot(pos[k, :, 1], pos[k, :, 2]) > R + 0.05).sum())}', flush=True)
    if k % 96 == 95: np.save(o.out + '.part.npy', pos[:k + 1])  # to look at the first results early
if os.path.exists(o.out + '.part.npy'): os.remove(o.out + '.part.npy')
np.savez(o.out, pos=pos, radii=radii, masses=masses, angle=ang[:N], omega=omega, rpm=rpm, width=W, fps=FPS)
# torque from the weight of the balls about the mill axis, averaged over the second half
h = N // 2; tq = (masses * G0 * -pos[h:, :, 1]).sum(1).mean() if h else 0
print(f'power {tq * omega / 1000 / W:.1f} kW per metre of mill')
