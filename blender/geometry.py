"""Reads the machine that export_machine.mjs has written. Model axes (x, y up, z drive side) become Blender axes (x, -z, y)."""
import base64, json, numpy as np

def load(path):
    d = json.load(open(path))
    for p in d['parts']:
        p['pos'] = np.frombuffer(base64.b64decode(p['pos']), np.float32).reshape(-1, 3).copy()
        p['idx'] = np.frombuffer(base64.b64decode(p['idx']), np.uint32).reshape(-1, 3).copy()
        if p['inst']: p['inst'] = np.frombuffer(base64.b64decode(p['inst']), np.float32).reshape(-1, 4, 4).transpose(0, 2, 1).copy()
    return d

def expand(p, sel=slice(None)):
    """Vertices and triangles of a part, with all its repeated copies."""
    v, f = p['pos'], p['idx']
    if p['inst'] is None: return v, f
    m = p['inst'][sel]
    vv = np.einsum('nij,kj->nki', m[:, :3, :3], v) + m[:, None, :3, 3]
    ff = f[None] + (np.arange(len(m)) * len(v))[:, None, None]
    return vv.reshape(-1, 3), ff.reshape(-1, 3)

def to_blender(v): return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)

def weld(v, f, eps=1e-5):
    """Joins vertices that lie at the same place."""
    _, first, inv = np.unique(np.round(v / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]; ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return v[first], f[ok]

def mesh(bpy, name, v, f):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index', np.asarray(f, np.int32).ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32))
    me.update(calc_edges=True); me.validate()
    return me

def clip(v, f, normal, offset):
    """Keeps the part of a triangle mesh where v·normal >= offset. The cut stays open."""
    q = v @ np.asarray(normal, np.float64) - offset; inside = q[f] >= 0; k = inside.sum(1)
    keep, vs, n = [f[k == 3]], [v], len(v)
    for want in (1, 2):
        t, ins = f[k == want], inside[k == want]
        if not len(t): continue
        odd = np.argmax(ins if want == 1 else ~ins, 1); r = np.arange(len(t))
        a, b, c = t[r, odd], t[r, (odd + 1) % 3], t[r, (odd + 2) % 3]  # a stands alone on its side
        cut = lambda i, j: v[i] + (v[j] - v[i]) * (q[i] / (q[i] - q[j]))[:, None]
        ab, ac = n + r, n + len(t) + r; vs += [cut(a, b), cut(a, c)]; n += 2 * len(t)
        keep += [np.stack([a, ab, ac], 1)] if want == 1 else [np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]
    f = np.concatenate(keep).astype(np.int64); used, inv = np.unique(f, return_inverse=True)
    return np.concatenate(vs)[used], inv.reshape(-1, 3)
