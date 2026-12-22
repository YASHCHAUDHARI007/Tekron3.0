"""Builds the genie: sculpted from signed distance fields (skin), swept curves (beard, turban) and
surface-fitted lathes (ornaments).

  Blender -b --python genie.py -- [--out FILE.glb] [--render DIR] [--views a,b] [--portrait FILE.webp]

Authoring space is glTF space: Y up, +Z front, origin at the tail tip.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def arg(name, default=None):
    return ARGS[ARGS.index(name) + 1] if name in ARGS else default


RNG = np.random.default_rng(7)


def V(*p):
    return np.array(p, dtype=np.float64)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def smooth01(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- distance fields
class Field:
    """A grid SDF. Each primitive only touches its own bounding box."""

    def __init__(self, lo, hi, h):
        self.lo, self.h = V(*lo), h
        n = (np.ceil((V(*hi) - self.lo) / h) + 1).astype(int)
        self.ax = [self.lo[i] + h * np.arange(n[i]) for i in range(3)]
        self.f = np.full(tuple(n), 1.0, np.float32)
        self.warp = False

    def _box(self, lo, hi):
        sl = []
        for i in range(3):
            a = max(int((lo[i] - self.lo[i]) / self.h), 0)
            b = min(int((hi[i] - self.lo[i]) / self.h) + 2, len(self.ax[i]))
            if a >= b:
                return None
            sl.append(slice(a, b))
        sl = tuple(sl)
        g = np.meshgrid(*[self.ax[i][sl[i]] for i in range(3)], indexing="ij", sparse=True)
        return sl, [a.astype(np.float32) for a in g]

    def apply(self, fn, lo, hi, k=0.02, sub=False, margin=0.1):
        m = k + margin
        lo, hi = V(*lo), V(*hi)
        if self.warp:
            pad = V(0.36, 0, 1.0)
            lo, hi = np.minimum(lo, lo * (1 + pad)), np.maximum(hi, hi * (1 + pad * V(1, 0, 0.2)))
        box = self._box(lo - m, hi + m)
        if box is None:
            return
        sl, (x, y, z) = box
        if self.warp:  # heroic build: broaden and deepen, most at the chest and neck
            x = x / np.interp(y, [2.1, 2.3, 2.5, 2.75, 3.1, 3.4], [1.08, 1.10, 1.20, 1.34, 1.32, 1.20]).astype(np.float32)
            z = z / np.interp(y, [2.1, 2.5, 2.8, 3.1, 3.4], [1.08, 1.12, 1.18, 1.18, 1.12]).astype(np.float32)
        d = fn(x, y, z).astype(np.float32)
        a = self.f[sl]
        k = max(k, 1e-5)
        if sub:
            h = np.clip(0.5 - 0.5 * (a + d) / k, 0, 1)
            self.f[sl] = a * (1 - h) - d * h + k * h * (1 - h)
        else:
            h = np.clip(0.5 + 0.5 * (a - d) / k, 0, 1)
            self.f[sl] = a * (1 - h) + d * h - k * h * (1 - h)

    def ell(self, c, r, k=0.02, sub=False, rot=None):
        c, r = V(*c), V(*r)
        R = np.eye(3) if rot is None else rot

        def fn(x, y, z):
            px, py, pz = x - c[0], y - c[1], z - c[2]
            q = [(R[0, i] * px + R[1, i] * py + R[2, i] * pz) for i in range(3)]
            k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3)))
            k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3)))
            return k0 * (k0 - 1) / (k1 + 1e-9)

        m = r.max()
        self.apply(fn, c - m, c + m, k, sub)

    def cap(self, a, b, ra, rb=None, k=0.02, sub=False, sz=1.0):
        """Tapered capsule. sz > 1 flattens it front-to-back."""
        a, b = V(*a), V(*b)
        rb = ra if rb is None else rb
        S = V(1, 1, sz)
        A, B = a * S, b * S
        ab = B - A
        L2 = ab @ ab + 1e-12

        def fn(x, y, z):
            px, py, pz = x - A[0], y - A[1], z * sz - A[2]
            t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / L2, 0, 1)
            d = np.sqrt((px - t * ab[0]) ** 2 + (py - t * ab[1]) ** 2 + (pz - t * ab[2]) ** 2)
            return (d - (ra + (rb - ra) * t)) / max(1.0, (1 + sz) / 2)

        m = max(ra, rb)
        self.apply(fn, np.minimum(a, b) - m, np.maximum(a, b) + m, k, sub)

    def chain(self, pts, radii, k=0.01, sub=False):
        for i in range(len(pts) - 1):
            self.cap(pts[i], pts[i + 1], radii[i], radii[i + 1], k, sub)

    # sampling
    def sample(self, p):
        q = (p - self.lo) / self.h
        n = np.array(self.f.shape)
        q = np.clip(q, 0, n - 1.001)
        i = q.astype(int)
        t = q - i
        out = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (t[..., 0] if dx else 1 - t[..., 0]) * (t[..., 1] if dy else 1 - t[..., 1])
                    w = w * (t[..., 2] if dz else 1 - t[..., 2])
                    out = out + w * self.f[i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz]
        return out

    def normal(self, p):
        e = self.h
        g = np.stack(
            [self.sample(p + V(*d) * e) - self.sample(p - V(*d) * e) for d in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], -1
        )
        return unit(g)

    def project(self, p, off=0.0, it=8):
        for _ in range(it):
            p = p - self.normal(p) * ((self.sample(p) - off) * 0.8)[..., None]
        return p

    def march(self, o, d, tmax=0.8, n=320):
        """Distance from inside point o along d to the first exit."""
        t = np.linspace(0, tmax, n)
        o = np.broadcast_to(o, d.shape)
        s = self.sample(o[..., None, :] + d[..., None, :] * t[:, None])
        out = s > 0
        idx = np.argmax(out, axis=-1)
        return np.where(out.any(-1), t[idx], 0.0)

    def surface(self):
        """Naive surface nets."""
        f = self.f
        inside = f < 0
        cells = tuple(n - 1 for n in f.shape)
        acc = np.zeros(cells + (3,), np.float64)
        cnt = np.zeros(cells, np.int32)
        edges = []
        for a in range(3):
            b, c = (a + 1) % 3, (a + 2) % 3
            s0 = [slice(None)] * 3
            s1 = [slice(None)] * 3
            s0[a], s1[a] = slice(0, -1), slice(1, None)
            idx = np.nonzero(inside[tuple(s0)] != inside[tuple(s1)])
            i = np.stack(idx, 1)
            j = i.copy()
            j[:, a] += 1
            f0 = f[tuple(i.T)].astype(np.float64)
            f1 = f[tuple(j.T)].astype(np.float64)
            p = i.astype(np.float64)
            p[:, a] += f0 / (f0 - f1)
            ok = (i[:, b] > 0) & (i[:, b] < cells[b]) & (i[:, c] > 0) & (i[:, c] < cells[c])
            i, p, f0 = i[ok], p[ok], f0[ok]
            quad = []
            for db, dc in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
                q = i.copy()
                q[:, b] += db
                q[:, c] += dc
                quad.append(q)
                np.add.at(acc, tuple(q.T), p)
                np.add.at(cnt, tuple(q.T), 1)
            edges.append((quad, f0 < 0))
        used = cnt > 0
        ids = np.full(cells, -1)
        ids[used] = np.arange(used.sum())
        verts = self.lo + self.h * acc[used] / cnt[used][:, None]
        faces = []
        for quad, fwd in edges:
            q = np.stack([ids[tuple(c.T)] for c in quad], 1)
            q[~fwd] = q[~fwd][:, ::-1]
            faces.append(q)
        return verts, np.concatenate(faces)


def taubin(v, faces, it):
    e = np.concatenate([faces[:, [i, (i + 1) % faces.shape[1]]] for i in range(faces.shape[1])])
    e = np.concatenate([e, e[:, ::-1]])
    n = np.bincount(e[:, 0], minlength=len(v))[:, None]
    for _ in range(it):
        for lam in (0.55, -0.57):
            s = np.zeros_like(v)
            np.add.at(s, e[:, 0], v[e[:, 1]])
            v = v + lam * (s / np.maximum(n, 1) - v)
    return v


# ---------------------------------------------------------------- mesh bins
def to_bl(p):
    p = np.asarray(p)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


class Bin:
    def __init__(self):
        self.v, self.f, self.c, self.uv, self.n = [], [], [], [], 0

    def add(self, v, f, col=(1, 1, 1), uv=None):
        v = np.asarray(v, np.float64).reshape(-1, 3)
        col = np.broadcast_to(np.asarray(col, np.float64), (len(v), 3))
        self.v.append(v)
        self.c.append(col)
        self.f += [[int(i) + self.n for i in face] for face in f]
        if uv is not None:
            self.uv.append(uv)
        self.n += len(v)


def make_obj(name, verts, faces, cols, mat, pivot=(0, 0, 0), sharp=None, fuv=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata((to_bl(verts) - to_bl(V(*pivot))).tolist(), [], faces)
    me.update()
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    rgba = np.ones((len(verts), 4), np.float32)
    rgba[:, :3] = cols
    attr.data.foreach_set("color", rgba.ravel())
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0
    if fuv is not None:
        uvl = me.uv_layers.new(name="UVMap")
        uvl.data.foreach_set("uv", np.asarray(fuv, np.float32).ravel())
    me.materials.append(mat)
    me.shade_smooth()
    if sharp:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = to_bl(V(*pivot))
    return ob


def decimate(verts, faces, tris):
    me = bpy.data.meshes.new("tmp")
    me.from_pydata(verts.tolist(), [], faces.tolist())
    ob = bpy.data.objects.new("tmp", me)
    bpy.context.collection.objects.link(ob)
    cur = len(faces) * 2
    if cur > tris:
        m = ob.modifiers.new("d", "DECIMATE")
        m.ratio = tris / cur
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(ev)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    v = np.array([p.co[:] for p in bm.verts])
    f = [[p.index for p in face.verts] for face in bm.faces]
    bm.free()
    bpy.data.objects.remove(ob)
    return v, f


def sculpt(field, tris, smooth=3):
    v, f = field.surface()
    v = taubin(v, f, smooth)
    return decimate(v, f, tris)


def ao(field, p):
    n = field.normal(p)
    occ = 0
    for i, t in enumerate((0.012, 0.028, 0.055, 0.1)):
        occ = occ + np.clip((t - field.sample(p + n * t)) / t, 0, 1) * (0.55, 0.4, 0.3, 0.22)[i]
    return np.clip(1 - occ, 0.12, 1)


# ---------------------------------------------------------------- sweeps and lathes
def catmull(pts, n):
    pts = np.asarray(pts, float)
    P = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    m = len(pts) - 1
    u = np.linspace(0, m, n)
    i = np.minimum(u.astype(int), m - 1)
    t = (u - i)[:, None]
    p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3)


def grid_faces(nu, nv, wrap_u=False, wrap_v=False):
    f = []
    for i in range(nu if wrap_u else nu - 1):
        i2 = (i + 1) % nu
        for j in range(nv if wrap_v else nv - 1):
            j2 = (j + 1) % nv
            f.append((i * nv + j, i2 * nv + j, i2 * nv + j2, i * nv + j2))
    return f


def frames(path, out=None):
    t = unit(np.gradient(path, axis=0))
    if out is None:
        out = np.tile(V(0, 0, 1), (len(path), 1))
    n = out - t * np.sum(out * t, 1, keepdims=True)
    bad = np.linalg.norm(n, axis=1) < 1e-3
    n[bad] = np.cross(t[bad], V(1, 0, 0))
    n = unit(n)
    return t, n, np.cross(t, n)


def sweep(bin, path, rw, rt=None, sides=8, out=None, col=(1, 1, 1), ridges=0, depth=0.18, twist=0.0, closed=False):
    """rw: half width across the surface, rt: half thickness along `out`."""
    n = len(path)
    rw = np.broadcast_to(rw, n)
    rt = rw if rt is None else np.broadcast_to(rt, n)
    t, nn, bb = frames(path, out)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    s = np.linspace(0, 1, n)[:, None]
    mod = 1.0 + (depth * (np.abs(np.cos((a[None, :] + twist * s) * ridges / 2)) - 0.6) if ridges else 0 * a[None, :] * s)
    v = path[:, None, :] + bb[:, None, :] * (np.cos(a)[None, :] * rw[:, None] * mod)[..., None]
    v = v + nn[:, None, :] * (np.sin(a)[None, :] * rt[:, None] * mod)[..., None]
    f = grid_faces(n, sides, wrap_u=closed, wrap_v=True)
    if not closed:
        f.append(tuple(range(sides))[::-1])
        f.append(tuple((n - 1) * sides + j for j in range(sides)))
    # winding: cross(b, n) = -t, flip so normals point outwards
    bin.add(v, [face[::-1] for face in f], col)


def lathe(bin, centre, axis, profile, sides=24, col=(1, 1, 1), sx=1.0, side=None):
    """profile: [(radius, height)] bottom to top."""
    axis = unit(V(*axis))
    side = unit(np.cross(axis, V(0, 0, 1) if abs(axis[2]) < 0.9 else V(1, 0, 0))) if side is None else unit(V(*side))
    other = np.cross(axis, side)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    p = np.asarray(profile, float)
    v = (
        V(*centre)
        + axis * p[:, 1][:, None, None]
        + side * (p[:, 0][:, None] * np.cos(a)[None, :] * sx)[..., None]
        + other * (p[:, 0][:, None] * np.sin(a)[None, :])[..., None]
    )
    bin.add(v, grid_faces(len(p), sides, wrap_v=True), col)


def gem(bin, c, normal, rx, ry, depth):
    """Domed cabochon."""
    prof = [(1.0, 0.0), (0.93, 0.4), (0.72, 0.75), (0.4, 0.95), (0.001, 1.0)]
    n = unit(V(*normal))
    side = unit(np.cross(V(0, 1, 0), n))
    lathe(bin, c, n, [(r * ry, h * depth) for r, h in prof], 14, (1, 1, 1), rx / ry, side)


def setting(bin, c, normal, rx, ry, w, depth, sides=28):
    """Bevelled bezel ring around a cabochon."""
    n = unit(V(*normal))
    side = unit(np.cross(V(0, 1, 0), n))
    up = np.cross(n, side)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    path = V(*c) + side * (np.cos(a) * (rx + w * 0.7))[:, None] + up * (np.sin(a) * (ry + w * 0.7))[:, None]
    sweep(bin, path, w, depth, 8, np.tile(n, (sides, 1)), closed=True)


# ---------------------------------------------------------------- anatomy
NECK_PIVOT = V(0, 3.18, 0.0)
HEAD_C = V(0, 3.515, 0.055)
HS = 1.1  # heroic head scale
TILT = math.radians(9)
_c, _s = math.cos(TILT), math.sin(TILT)
ROT = np.array([[1, 0, 0], [0, _c, -_s], [0, _s, _c]])  # nods the face down


def head_world(p):
    """Head-local (origin between the eyes' height, z = 0 at the ears) to world."""
    w = np.asarray(p, float) * HS + HEAD_C
    return (w - NECK_PIVOT) @ ROT.T + NECK_PIVOT


def head_local(w):
    return ((np.asarray(w, float) - NECK_PIVOT) @ ROT + NECK_PIVOT - HEAD_C) / HS


SH = {s: V(s * 0.66, 2.95, -0.04) for s in (-1, 1)}
ELBOW = {-1: V(-1.01, 2.50, -0.03), 1: V(0.97, 2.45, 0.12)}
WRIST = {-1: V(-1.36, 2.55, 0.35), 1: V(0.53, 2.62, 0.52)}
# fingers direction, palm normal
HAND = {-1: (V(-0.62, 0.10, 0.78), V(0.05, 1.0, -0.05)), 1: (V(-0.85, 0.52, 0.02), V(0.0, 0.05, -1.0))}
WAIST_Y = 2.16


def torso_field():
    F = Field((-1.6, 1.96, -0.55), (1.32, 3.46, 0.70), 0.0090)
    F.warp = True
    # core
    F.cap((0, 2.02, -0.01), (0, 2.45, -0.01), 0.232, 0.215, 0.05, sz=1.3)
    F.cap((0, 2.45, -0.01), (0, 2.68, -0.03), 0.215, 0.25, 0.08, sz=1.3)
    F.ell((0, 2.80, -0.045), (0.36, 0.31, 0.215), 0.09)
    # neck and trapezius
    F.cap((0, 2.98, -0.03), (0, 3.30, 0.0), 0.128, 0.108, 0.05)
    for s in (-1, 1):
        F.cap((s * 0.045, 3.24, -0.05), (s * 0.38, 3.02, -0.06), 0.082, 0.095, 0.06)
        F.cap((s * 0.10, 3.24, -0.02), (s * 0.025, 2.98, 0.12), 0.028, 0.02, 0.025)  # sternomastoid
        F.cap((s * 0.03, 3.00, 0.14), (s * 0.34, 3.035, 0.08), 0.024, 0.028, 0.03)  # clavicle
        F.cap((s * 0.22, 3.0, -0.06), (s * 0.50, 2.96, -0.03), 0.12, 0.105, 0.07)  # shoulder girdle
        # pectorals: two fanned masses with a clean lower edge
        F.ell((s * 0.158, 2.855, 0.105), (0.19, 0.125, 0.10), 0.028)
        F.cap((s * 0.09, 2.84, 0.135), (s * 0.40, 2.945, 0.02), 0.07, 0.05, 0.04)
        # lats
        F.cap((s * 0.34, 2.83, -0.06), (s * 0.17, 2.34, -0.055), 0.115, 0.062, 0.05)
        F.cap((s * 0.30, 2.68, -0.02), (s * 0.20, 2.42, 0.02), 0.06, 0.045, 0.04)
        # serratus
        for i, y in enumerate((2.70, 2.625, 2.55)):
            F.cap((s * (0.285 - i * 0.03), y, 0.03), (s * (0.19 - i * 0.015), y - 0.045, 0.135), 0.022, 0.014, 0.028)
        # obliques
        F.cap((s * 0.155, 2.56, 0.055), (s * 0.165, 2.22, 0.06), 0.06, 0.066, 0.035)
        # abdominals
        for i, (y, w) in enumerate(((2.595, 0.068), (2.485, 0.064), (2.375, 0.062), (2.25, 0.058))):
            F.ell((s * 0.061, y, 0.122 + (0.012 if i < 2 else 0.006)), (w + 0.006, 0.058, 0.05), 0.026)
        # back
        F.ell((s * 0.17, 2.87, -0.19), (0.13, 0.17, 0.07), 0.05)
        F.cap((s * 0.055, 2.75, -0.22), (s * 0.055, 2.25, -0.165), 0.045, 0.04, 0.04)
    # grooves
    F.cap((0, 2.99, 0.228), (0, 2.76, 0.232), 0.012, 0.012, 0.022, sub=True)  # sternum
    F.cap((0, 2.66, 0.215), (0, 2.22, 0.212), 0.010, 0.010, 0.020, sub=True)  # linea alba
    F.ell((0, 2.29, 0.19), (0.014, 0.022, 0.03), 0.015, sub=True)  # navel
    for s in (-1, 1):
        F.chain([(s * 0.015, 2.73, 0.245), (s * 0.16, 2.712, 0.245), (s * 0.30, 2.77, 0.17)], [0.013] * 3, 0.02, sub=True)

    # flat cut under the sash so nothing shows through the smoke
    F.warp = False
    F.apply(lambda x, y, z: y - 2.04, (-0.5, 1.96, -0.4), (0.5, 2.04, 0.4), 0.02, sub=True)
    # arms
    for s in (-1, 1):
        S, E, W = SH[s], ELBOW[s], WRIST[s]
        u = unit(E - S)
        fa = unit(W - E)
        front = unit(V(0, 0, 1) - u * u[2])
        K = 1.33  # arm girth
        F.ell(tuple(S + V(s * 0.03, -0.015, 0.0)), (0.195, 0.215, 0.195), 0.030)  # deltoid
        F.cap(tuple(S - V(s * 0.19, -0.03, 0)), tuple(S), 0.155, 0.16, 0.06)
        F.cap(tuple(S + V(s * 0.07, 0.02, 0)), tuple(S + u * 0.30 + V(s * 0.02, 0, 0)), 0.145, 0.065, 0.03)
        F.cap(tuple(S), tuple(E), 0.112 * K, 0.082 * K, 0.03)
        F.cap(tuple(S + u * 0.19 + front * 0.050), tuple(S + u * 0.44 + front * 0.036), 0.098 * K, 0.066 * K, 0.02)  # biceps
        F.cap(tuple(S + u * 0.11 - front * 0.060), tuple(S + u * 0.42 - front * 0.042), 0.092 * K, 0.062 * K, 0.02)  # triceps
        F.cap(tuple(E), tuple(W), 0.086 * K, 0.052 * 1.2, 0.028)
        side = unit(np.cross(fa, V(0, 1, 0)))
        L = np.linalg.norm(W - E)
        F.cap(tuple(E + fa * 0.04 + side * 0.038), tuple(E + fa * L * 0.55 + side * 0.013), 0.082 * K, 0.040 * K, 0.022)
        F.cap(tuple(E + fa * 0.04 - side * 0.038), tuple(E + fa * L * 0.55 - side * 0.013), 0.076 * K, 0.038 * K, 0.022)
        F.ell(tuple(E - front * 0.045), (0.06, 0.06, 0.06), 0.03)
    return F


def hand_frame(s):
    u, w = HAND[s]
    u = unit(u)
    w = unit(w - u * (w @ u))
    t = np.cross(u, w) if s < 0 else np.cross(w, u)  # towards the thumb
    return u, t, w


def hand_field(s):
    u, t, w = hand_frame(s)
    W = WRIST[s]

    def P(a, b=0.0, c=0.0):
        return tuple(W + u * a + t * b + w * c)

    F = Field(W - 0.45, W + 0.45, 0.0042)
    fa = unit(W - ELBOW[s])
    F.cap(tuple(W - fa * 0.07), P(0.015), 0.048, 0.048, 0.02)
    # metacarpals (index .. little)
    base = [(0.034, 0.168), (0.010, 0.176), (-0.015, 0.168), (-0.038, 0.150)]
    for (b, a) in base:
        F.cap(P(0.01, b * 0.6), P(a, b * 1.25), 0.033, 0.025, 0.022)
    F.ell(P(0.07, 0.0, -0.004), (0.05, 0.05, 0.05), 0.04)
    # palm mounds and hollow
    F.cap(P(0.025, 0.04, 0.014), P(0.095, 0.072, 0.012), 0.033, 0.022, 0.022)  # thenar
    F.cap(P(0.03, -0.038, 0.01), P(0.12, -0.048, 0.006), 0.025, 0.018, 0.022)  # hypothenar
    F.ell(P(0.098, 0.002, 0.043), (0.03, 0.03, 0.03), 0.028, sub=True)
    curl = [0.14, 0.26, 0.40, 0.52] if s < 0 else [0.14, 0.20, 0.25, 0.30]
    lens = [(0.070, 0.048, 0.040), (0.078, 0.053, 0.042), (0.073, 0.050, 0.041), (0.057, 0.040, 0.036)]
    for i, ((b, a), ln) in enumerate(zip(base, lens)):
        p = W + u * a + t * (b * 1.27)
        ang = curl[i] * 0.6
        spread = (b * 1.25) * (0.9 if s < 0 else 0.35)
        pts, rad = [p], [0.0245 if i < 3 else 0.021]
        for j, seg in enumerate(ln):
            d = unit(u * math.cos(ang) + w * math.sin(ang) + t * spread)
            p = p + d * seg
            pts.append(p)
            rad.append(rad[0] * (0.88, 0.80, 0.68)[j])
            ang += curl[i] * (0.8, 0.6, 0.0)[j]
        for j in range(3):
            F.cap(pts[j], pts[j + 1], rad[j] * 0.94, rad[j + 1] * 0.94, 0.0045)
        for j in (1, 2):  # knuckle swell
            F.ell(tuple(pts[j]), (rad[j] * 0.99,) * 3, 0.006)
        # nail bed
        d = unit(pts[3] - pts[2])
        nw = unit(-w - d * (-w @ d))
        F.cap(pts[2] + d * 0.012 + nw * rad[2] * 0.62, pts[3] - d * 0.004 + nw * rad[3] * 0.62, rad[3] * 0.55, rad[3] * 0.45, 0.002)
    # thumb
    p0 = V(*P(0.025, 0.04, 0.008))
    d1 = unit(u * 0.66 + t * 0.70 + w * 0.22)
    p1 = p0 + d1 * 0.085
    d2 = unit(u * 0.85 + t * 0.44 + w * 0.30)
    p2 = p1 + d2 * 0.062
    d3 = unit(u * 0.93 + t * 0.20 + w * 0.34)
    p3 = p2 + d3 * 0.048
    F.cap(p0, p1, 0.038, 0.029, 0.018)
    F.cap(p1, p2, 0.028, 0.024, 0.008)
    F.cap(p2, p3, 0.024, 0.017, 0.005)
    return F


EYE = {s: V(s * 0.064, 0.0, 0.130) for s in (-1, 1)}
ER = 0.030


def head_field(h=0.0031):
    """Built in head-local coordinates."""
    F = Field((-0.22, -0.36, -0.27), (0.22, 0.26, 0.29), h)
    # skull and face masses
    F.ell((0, 0.055, -0.035), (0.148, 0.165, 0.175), 0.04)
    F.ell((0, 0.072, 0.062), (0.118, 0.078, 0.105), 0.035)  # forehead
    F.ell((0, -0.055, 0.045), (0.116, 0.14, 0.118), 0.045)
    F.cap((0, -0.09, -0.04), (0, -0.33, -0.055), 0.112, 0.128, 0.045)  # neck
    for s in (-1, 1):
        F.cap((s * 0.112, -0.075, 0.0), (s * 0.085, -0.175, 0.05), 0.040, 0.040, 0.035)  # jaw angle
        F.cap((s * 0.085, -0.175, 0.05), (s * 0.028, -0.212, 0.132), 0.040, 0.036, 0.03)
    F.ell((0, -0.212, 0.138), (0.052, 0.042, 0.044), 0.025)  # chin
    for s in (-1, 1):
        # cheekbones, hollow beneath
        F.ell((s * 0.094, -0.040, 0.100), (0.046, 0.030, 0.050), 0.028)
        F.cap((s * 0.10, -0.034, 0.105), (s * 0.140, -0.02, 0.005), 0.024, 0.018, 0.025)
        F.ell((s * 0.108, -0.115, 0.115), (0.036, 0.048, 0.034), 0.04, sub=True)
        # temples
        F.ell((s * 0.170, 0.045, 0.085), (0.04, 0.06, 0.05), 0.04, sub=True)
        # eye sockets
        F.ell((s * 0.064, 0.002, 0.182), (0.047, 0.033, 0.050), 0.016, sub=True)
    # nasal root, brow: heavy and knit, outer ends swept up
    for s in (-1, 1):
        F.chain([(s * 0.012, 0.038, 0.163), (s * 0.058, 0.052, 0.163), (s * 0.108, 0.036, 0.122)],
                [0.022, 0.024, 0.015], 0.016)
        F.cap((s * 0.006, 0.042, 0.175), (s * 0.012, 0.082, 0.165), 0.003, 0.002, 0.012, sub=True)  # frown line
    for y, w in ((0.084, 0.06), (0.108, 0.05)):
        F.chain([(-w, y - 0.004, 0.160), (0, y, 0.177), (w, y - 0.004, 0.160)], [0.0022] * 3, 0.008, sub=True)
    # eyes: ball cavity, lids with an almond opening
    for s in (-1, 1):
        c = EYE[s]
        F.ell(tuple(c), (ER + 0.0015,) * 3, 0.004, sub=True)

        def lid(x, y, z, c=c, s=s):
            px, py, pz = x - c[0], y - c[1], z - c[2]
            r = np.sqrt(px * px + py * py + pz * pz)
            shell = np.maximum(r - (ER + 0.0092), (ER + 0.0004) - r)
            uu = px / 0.0345
            prof = np.clip(1 - uu * uu, 0, None)
            yy = py - 0.10 * px * s  # outer corner lifted
            opening = np.maximum(yy - 0.0128 * prof ** 0.8, -yy - 0.0098 * prof)
            opening = np.maximum(opening, (np.abs(uu) - 1) * 0.02)
            front = np.maximum(shell, -opening)
            return np.maximum(front, -pz - 0.002)

        F.apply(lid, c - 0.045, c + 0.045, 0.007)
        # upper lid crease and under-eye bag
        F.chain([(s * 0.030, 0.014, 0.160), (s * 0.064, 0.030, 0.165), (s * 0.104, 0.015, 0.140)], [0.0035] * 3, 0.007, sub=True)
        F.chain([(s * 0.032, -0.022, 0.157), (s * 0.064, -0.031, 0.162), (s * 0.096, -0.020, 0.142)], [0.0028] * 3, 0.008, sub=True)
    # nose: aquiline bridge, hooked tip, flared wings
    F.chain([(0, 0.022, 0.166), (0, -0.022, 0.199), (0, -0.052, 0.219), (0, -0.082, 0.232)],
            [0.0165, 0.0165, 0.0170, 0.0195], 0.014)
    F.cap((0, -0.082, 0.232), (0, -0.103, 0.220), 0.0185, 0.009, 0.008)
    F.cap((0, -0.01, 0.150), (0, -0.085, 0.188), 0.022, 0.032, 0.022)
    for s in (-1, 1):
        F.ell((s * 0.027, -0.091, 0.192), (0.019, 0.017, 0.022), 0.009)
        F.chain([(s * 0.026, -0.070, 0.196), (s * 0.045, -0.088, 0.183), (s * 0.038, -0.108, 0.183)], [0.0032] * 3, 0.007, sub=True)
        F.ell((s * 0.0155, -0.108, 0.204), (0.0085, 0.0065, 0.013), 0.004, sub=True)  # nostril
        F.chain([(s * 0.042, -0.095, 0.180), (s * 0.058, -0.130, 0.166), (s * 0.068, -0.168, 0.146)], [0.0052, 0.005, 0.003], 0.012, sub=True)
    # mouth with a faint smile
    F.ell((0, -0.142, 0.138), (0.060, 0.044, 0.040), 0.028)
    F.cap((0, -0.112, 0.183), (0, -0.130, 0.180), 0.0045, 0.0045, 0.007, sub=True)  # philtrum
    F.chain([(-0.048, -0.139, 0.165), (-0.017, -0.1435, 0.1825), (0, -0.146, 0.1815), (0.017, -0.1435, 0.1825), (0.048, -0.139, 0.165)],
            [0.0035, 0.0078, 0.0072, 0.0078, 0.0035], 0.006)
    F.chain([(-0.043, -0.145, 0.164), (-0.018, -0.164, 0.178), (0, -0.166, 0.180), (0.018, -0.164, 0.178), (0.043, -0.145, 0.164)],
            [0.004, 0.0108, 0.0118, 0.0108, 0.004], 0.006)
    F.chain([(-0.054, -0.137, 0.168), (-0.026, -0.1535, 0.188), (0, -0.1535, 0.191), (0.026, -0.1535, 0.188), (0.054, -0.137, 0.168)],
            [0.0022, 0.0030, 0.0030, 0.0030, 0.0022], 0.0035, sub=True)
    F.cap((-0.022, -0.185, 0.182), (0.022, -0.185, 0.182), 0.006, 0.006, 0.014, sub=True)
    # ears, tapering to a slight point
    for s in (-1, 1):
        F.ell((s * 0.149, -0.030, -0.030), (0.016, 0.052, 0.033), 0.012)
        F.cap((s * 0.152, -0.005, -0.035), (s * 0.178, 0.062, -0.075), 0.019, 0.004, 0.014)
        F.ell((s * 0.168, -0.022, -0.022), (0.011, 0.030, 0.017), 0.006, sub=True)
        F.ell((s * 0.158, -0.070, -0.022), (0.014, 0.018, 0.017), 0.008)
    return F


# ---------------------------------------------------------------- hair
def surf_path(F, ctrl, n, off, world=False):
    p = catmull(ctrl, n)
    return F.project(p, off)


def lock(bin, path, r0, r1, normals=None, col=(1, 1, 1), flat=0.6, sides=7, twist=2.5):
    s = np.linspace(0, 1, len(path))
    r = (r0 + (r1 - r0) * s) * np.clip(np.minimum(s * 4 + 0.35, (1 - s) * 3 + 0.12), 0, 1)
    sweep(bin, path, r, r * flat, 8, normals, col, ridges=4, depth=0.30, twist=twist)


def shade():
    k = RNG.uniform(0.7, 1.25)
    return (0.022 * k, 0.030 * k, 0.062 * k)


def beard(F, hair):
    """All in head-local space."""
    # base volume hugging the jaw, then locks combed over it
    B = Field((-0.22, -0.47, -0.08), (0.22, 0.0, 0.30), 0.006)
    for s in (-1, 1):
        B.chain([(s * 0.128, -0.075, 0.022), (s * 0.110, -0.130, 0.062), (s * 0.072, -0.19, 0.11), (s * 0.02, -0.225, 0.145)],
                [0.010, 0.032, 0.040, 0.038], 0.03)
        B.cap((s * 0.075, -0.20, 0.09), (s * 0.040, -0.345, 0.125), 0.055, 0.032, 0.04)
        B.cap((s * 0.045, -0.20, 0.135), (s * 0.015, -0.30, 0.165), 0.040, 0.025, 0.03)
    B.ell((0, -0.265, 0.095), (0.095, 0.085, 0.072), 0.04)
    B.ell((0, -0.150, 0.155), (0.075, 0.060, 0.065), 0.03, sub=True)  # keep the mouth clear
    v, f = sculpt(B, 1800, 2)
    hair.add(v, f, (0.016, 0.022, 0.046))

    def on(p, off):
        return B.project(p, off)

    for s in (-1, 1):
        # three ranks of locks: sideburn and cheek line down into the fork
        starts = catmull([(s * 0.140, -0.02, 0.01), (s * 0.122, -0.092, 0.075), (s * 0.085, -0.135, 0.140), (s * 0.052, -0.178, 0.170), (s * 0.012, -0.190, 0.182)], 16)
        for i, a in enumerate(starts):
            for rank in range(2):
                a2 = a + V(RNG.uniform(-0.006, 0.006), -rank * 0.040, -rank * 0.006)
                end = V(s * (0.035 + 0.035 * (1 - i / 15) * RNG.uniform(0.3, 1.2)), -0.355 + 0.06 * (1 - i / 15) * RNG.uniform(0, 1), 0.125 + RNG.uniform(-0.02, 0.025))
                mid = a2 * 0.5 + end * 0.5 + V(s * 0.026, 0.0, 0.022)
                p = catmull([a2, mid, end], 11)
                wave = np.sin(np.linspace(0, 3 * math.pi, 11) + i * 1.7) * 0.0085
                p[:, 0] += wave
                p = on(p, 0.007 + 0.004 * rank + 0.003 * RNG.random())
                p = catmull(p[::2], 11)
                lock(hair, p, 0.0150, 0.0045, B.normal(p), shade(), flat=0.78)
        # sides and under the jaw
        for i in range(12):
            t = i / 11
            a = V(s * (0.135 - 0.02 * t), -0.05 - 0.11 * t, -0.015 + 0.03 * t)
            end = V(s * (0.09 - 0.05 * t), -0.20 - 0.14 * t, 0.04 + 0.06 * t)
            p = catmull([a, (a + end) / 2 + V(s * 0.03, -0.01, 0.01), end], 10)
            p = on(p, 0.009)
            lock(hair, p, 0.015, 0.0045, B.normal(p), shade(), flat=0.75)
    # sideburns falling from the turban over the jaw corner
    for s in (-1, 1):
        for i in range(7):
            t = i / 6
            a = V(s * (0.140 - 0.006 * t), 0.075, -0.045 + 0.085 * t)
            m = V(s * (0.152 - 0.012 * t), -0.035 - 0.015 * t, -0.020 + 0.095 * t)
            end = V(s * (0.118 - 0.022 * t), -0.145 - 0.02 * t, 0.030 + 0.095 * t)
            q = catmull([a, m, end], 12)
            q[:, 2] += 0.006 * np.sin(np.linspace(0, 2.6 * math.pi, 12) + i * 0.9)
            q = F.project(q, 0.009)
            lock(hair, q, 0.0185, 0.0045, F.normal(q), shade(), flat=0.6, twist=0.6)
    # front centre below the lip
    for x in np.linspace(-0.028, 0.028, 6):
        p = catmull([(x, -0.183, 0.185), (x * 1.5, -0.25, 0.18), (x * 1.9, -0.34, 0.15)], 13)
        p = on(p, 0.008)
        lock(hair, p, 0.012, 0.003, B.normal(p), shade())
    # soul patch
    for x in np.linspace(-0.012, 0.012, 3):
        p = catmull([(x, -0.176, 0.187), (x * 1.3, -0.200, 0.192), (x * 0.6, -0.232, 0.190)], 9)
        lock(hair, p, 0.0075, 0.002, None, shade())


def moustache(F, hair):
    for s in (-1, 1):
        for i in range(7):
            t = i / 6
            y = -0.117 - 0.014 * t
            p = catmull(
                [
                    (s * (0.004 + 0.010 * t), y, 0.205 - 0.004 * t),
                    (s * (0.036 + 0.006 * t), y - 0.012 - 0.004 * t, 0.198 - 0.004 * t),
                    (s * (0.068 + 0.006 * t), -0.148 - 0.012 * t, 0.176),
                    (s * (0.096 + 0.010 * t), -0.180 - 0.020 * t, 0.158 + 0.012 * RNG.random()),
                ],
                18,
            )
            lock(hair, p, 0.0108, 0.0022, None, shade(), flat=0.8, twist=4.0)
        # long drooping tips
        p = catmull([(s * 0.040, -0.128, 0.196), (s * 0.088, -0.175, 0.176), (s * 0.108, -0.255, 0.170), (s * 0.128, -0.31, 0.175), (s * 0.155, -0.318, 0.175)], 24)
        lock(hair, p, 0.0095, 0.001, None, shade(), flat=0.8, twist=6.0)


def brows(F, hair):
    for s in (-1, 1):
        for i in range(11):
            t = i / 10
            a = V(s * (0.014 + 0.086 * t), 0.047 + 0.017 * math.sin(math.pi * min(t * 1.05, 1)) - 0.008 * t, 0.20 - 0.055 * t * t)
            b = a + V(s * 0.030, 0.012 - 0.012 * t, -0.008)
            c = a + V(s * 0.056, 0.010 - 0.022 * t + 0.012 * (i == 10), -0.022)
            p = F.project(catmull([a, b, c], 9), 0.004)
            lock(hair, p, 0.0088, 0.0028, F.normal(p), shade(), flat=0.7)


def scalp_hair(F, hair):
    """Wavy locks falling from under the turban behind the ears, ends flicking out."""
    for s in (-1, 1):
        for i in range(9):
            a = math.radians(101 + i * 9.5)
            x, z = s * 0.148 * math.sin(a), -0.03 + 0.17 * math.cos(a)
            drop = RNG.uniform(-0.035, 0.035)
            p = catmull([(x * 0.98, 0.05, z), (x * 1.09, -0.07, z * 1.07), (x * 1.0, -0.17, z * 1.0),
                         (x * 1.16, -0.255 + drop, z * 1.05), (x * 1.42, -0.245 + drop, z * 1.16)], 17)
            out = unit(p * V(1, 0, 1))
            side = unit(np.cross(out, V(0, 1, 0)))
            u = np.linspace(0, 1, 17)
            p = p + side * (0.015 * u * np.sin(u * 9 + i * 2.1))[:, None]
            lock(hair, p, 0.026, 0.004, out, shade(), flat=0.6, twist=1.4)


def braids(hair, gold, gems):
    """The forked beard: two three-strand plaits, built in world space then moved into head space."""
    for s in (-1, 1):
        ctrl = [head_world(V(s * 0.040, -0.315, 0.128)), V(s * 0.085, 3.055, 0.385), V(s * 0.125, 2.93, 0.415), V(s * 0.145, 2.815, 0.405)]
        n = 52
        c = catmull(ctrl, n)
        t, nn, bb = frames(c)
        u = np.linspace(0, 1, n)
        size = 0.030 * (1 - 0.45 * u)
        for k in range(3):
            ph = u * 2 * math.pi * 3.6 + k * 2 * math.pi / 3
            p = c + bb * (np.sin(ph) * size * 0.85)[:, None] + nn * (np.sin(2 * ph) * size * 0.34)[:, None]
            sweep(hair, head_local(p), size * 0.68 / HS, size * 0.62 / HS, 8, None, shade(), ridges=4, depth=0.3, twist=9)
        # gold bands
        for frac, rad in ((0.05, 0.047), (0.86, 0.032)):
            i = int(frac * (n - 1))
            a = head_local(c[i])
            axis = unit(head_local(c[i - 2 if i > 2 else 0]) - head_local(c[min(i + 3, n - 1)]))
            lathe(gold, a, axis, [(rad * 0.8, -0.028), (rad, -0.026), (rad * 1.12, -0.018), (rad * 0.93, -0.012), (rad * 0.96, 0.012),
                                  (rad * 1.12, 0.018), (rad, 0.026), (rad * 0.8, 0.028)], 20)
        # tuft
        end, d = c[-1], unit(c[-1] - c[-6])
        for k in range(9):
            a = k * 2 * math.pi / 9
            o = V(math.cos(a), 0, math.sin(a))
            p = catmull([end - d * 0.02 + o * 0.006, end + d * 0.045 + o * 0.022, end + d * 0.10 + o * 0.012], 9)
            lock(hair, head_local(p), 0.010, 0.001, None, shade(), flat=0.7, sides=6)


# ---------------------------------------------------------------- turban
IVORY = (0.72, 0.64, 0.47)
INDIGO = (0.018, 0.022, 0.115)
DEEP = (0.010, 0.012, 0.065)
TZ = -0.028  # turban axis in head space

_PY = np.array([0.02, 0.09, 0.17, 0.25, 0.33, 0.40, 0.455, 0.49])
_PR = np.array([0.150, 0.178, 0.212, 0.222, 0.200, 0.152, 0.090, 0.012])


def turban_pt(th, y, out=0.0):
    r = np.interp(y, _PY, _PR) + out
    lean = -0.16 * np.clip(y - 0.1, 0, None)  # the crown rakes back
    return np.stack([r * np.sin(th) * 1.02, y, TZ + lean + r * np.cos(th) * 1.10], -1)


def turban(cloth, gold):
    # core so no gaps show between wraps
    th = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    ys = np.linspace(0.085, 0.49, 20)
    v = turban_pt(th[None, :], ys[:, None] + 0 * th[None, :], -0.004)
    cloth.add(v, grid_faces(20, 48, wrap_v=True), DEEP)
    n = 64
    th = np.linspace(0, 2 * math.pi, n, endpoint=False)

    def band(y0, tilt, phase, w, t, col, out=0.004, trim=False, front_lift=0.0):
        y = y0 + tilt * np.sin(th - phase) + front_lift * np.cos(th) + 0.004 * np.sin(5 * th + phase * 3)
        y = np.clip(y, 0.03, 0.475)
        p = turban_pt(th, y, out + 0.004 * np.sin(3 * th + phase))
        normal = unit(p - V(0, 0.2, TZ))
        ww = w * (1 + 0.18 * np.sin(2 * th + phase * 2))
        sweep(cloth, p, ww, t, 14, normal, col, ridges=7, depth=0.22, twist=0, closed=True)
        if trim:
            yy = np.clip(y + w * 0.78, 0.03, 0.48)
            q = turban_pt(th, yy, out + t * 0.9)
            sweep(gold, q, 0.0042, 0.0042, 6, None, closed=True)

    # rolled base, then crossing wraps that form a V over the brow
    band(0.088, 0.0, 0.0, 0.026, 0.019, DEEP, 0.004, front_lift=0.028)
    band(0.150, 0.040, 0.0, 0.040, 0.020, INDIGO, 0.006, True, 0.012)
    band(0.150, -0.040, 0.0, 0.040, 0.019, INDIGO, 0.001, False, 0.012)
    band(0.215, 0.058, 0.25, 0.034, 0.019, IVORY, 0.008, True)
    band(0.228, -0.062, 0.1, 0.038, 0.018, INDIGO, 0.003)
    band(0.285, 0.055, -0.15, 0.042, 0.020, INDIGO, 0.006, True)
    band(0.300, -0.052, -0.3, 0.036, 0.017, INDIGO, 0.005, True)
    band(0.352, 0.048, 1.3, 0.040, 0.019, INDIGO, 0.004)
    band(0.375, -0.046, 1.9, 0.036, 0.018, INDIGO, 0.004, True)
    band(0.425, 0.030, 2.6, 0.034, 0.016, DEEP, 0.003)
    band(0.455, -0.018, 0.6, 0.026, 0.014, INDIGO, 0.002)
    lathe(cloth, turban_pt(0.0, 0.47, -0.012) * V(0, 1, 0) + V(0, 0, TZ - 0.06), (0, 1, -0.25),
          [(0.070, -0.02), (0.062, 0.012), (0.040, 0.034), (0.001, 0.044)], 24, INDIGO)
    # hanging end of the cloth behind the right shoulder
    s = np.linspace(0, 1, 24)
    p = catmull([turban_pt(math.radians(212), 0.16, -0.004), V(-0.17, 0.0, -0.19), V(-0.185, -0.15, -0.175), V(-0.255, -0.27, -0.15), V(-0.245, -0.38, -0.10)], 24)
    sweep(cloth, p, 0.040 + 0.022 * np.sin(s * 3.0), 0.014, 18, unit(p * V(1, 0, 1)), INDIGO, ridges=4, depth=0.35, twist=2)


def head_jewels(F, gold, gems, cloth):
    n = 120
    th = np.linspace(0, 2 * math.pi, n, endpoint=False)
    y = 0.074 + 0.030 * np.cos(th)
    p = turban_pt(th, y, 0.020)
    normal = unit(p * V(1, 0, 1) - V(0, 0, TZ))
    sweep(gold, p, 0.0125, 0.0085, 10, normal, closed=True)
    for dy in (-0.014, 0.014):
        sweep(gold, turban_pt(th, y + dy, 0.027), 0.0036, 0.0036, 6, None, closed=True)
    for k in range(1, 16):
        a = k * 2 * math.pi / 16
        yy = 0.074 + 0.030 * math.cos(a)
        c = turban_pt(a, yy, 0.028)
        nrm = unit(c * V(1, 0, 1) - V(0, 0, TZ))
        gem(gems, c, nrm, 0.008, 0.008, 0.008)
    # sapphire brooch
    c = turban_pt(0.0, 0.135, 0.036)
    nrm = unit(V(0, 0.12, 1))
    setting(gold, c, nrm, 0.033, 0.046, 0.011, 0.012)
    setting(gold, c - nrm * 0.006, nrm, 0.052, 0.066, 0.006, 0.006, 40)
    lathe(gold, c - nrm * 0.02, nrm, [(0.066, 0.0), (0.064, 0.008), (0.035, 0.016), (0.001, 0.018)], 32)
    gem(gems, c, nrm, 0.033, 0.046, 0.028)
    for k in range(14):
        a = k * 2 * math.pi / 14
        q = c + V(math.sin(a) * 0.063, math.cos(a) * 0.078, -0.008)
        lathe(gold, q, nrm, [(0.009, -0.006), (0.0095, 0.002), (0.006, 0.008), (0.001, 0.010)], 10)
    # plume: quill with barbs
    q = catmull([c + V(0, 0.06, -0.025), V(0.0, 0.33, 0.215), V(0.006, 0.47, 0.165), V(0.015, 0.585, 0.055), V(0.03, 0.62, -0.075)], 34)
    sweep(gold, q[:12], np.linspace(0.006, 0.003, 12), None, 8)
    lathe(gold, q[2], unit(q[7] - q[2]), [(0.010, -0.02), (0.022, 0.0), (0.017, 0.02), (0.026, 0.05), (0.030, 0.075), (0.018, 0.078), (0.001, 0.07)], 14)
    sweep(cloth, q[3:], np.linspace(0.0035, 0.001, 31), None, 6, None, IVORY)
    t = unit(np.gradient(q, axis=0))
    for i in range(3, 33):
        u = (i - 3) / 30
        ln = 0.085 * math.sin(math.pi * (0.12 + u * 0.86)) + 0.01
        for s in (-1, 1):
            side = V(s, 0, 0)
            for j in (0.0, 0.5):
                a = q[i] * (1 - j) + q[min(i + 1, 33)] * j
                tip = a + side * ln * 0.62 + t[i] * ln * 0.80 + V(0, -0.012 * u, -0.004)
                mid = a + side * ln * 0.38 + t[i] * ln * 0.34
                bp = catmull([a, mid, tip], 6)
                col = IVORY if u < 0.62 else (0.05, 0.09, 0.30)
                sweep(cloth, bp, np.linspace(0.0062, 0.0006, 6), 0.0012, 4, np.tile(V(0, 0, 1), (6, 1)), col)
    # earrings
    for s in (-1, 1):
        a = V(s * 0.166, -0.085, -0.022)
        ang = np.linspace(0, 2 * math.pi, 28, endpoint=False)
        ring = a + np.stack([np.zeros(28), -0.030 + 0.030 * np.cos(ang), 0.030 * np.sin(ang)], 1)
        sweep(gold, ring, 0.0055, 0.0055, 8, np.tile(V(1, 0, 0), (28, 1)), closed=True)
        lathe(gold, a + V(0, -0.078, 0), (0, 1, 0), [(0.001, -0.006), (0.011, 0.002), (0.012, 0.010), (0.004, 0.018)], 12)
        gem(gems, a + V(s * 0.009, -0.072, 0), (s, 0, 0), 0.008, 0.009, 0.006)


def eyes_mesh(bin):
    """Balls with a painted iris and pupil (vertex colour drives the glow)."""
    for s in (-1, 1):
        c = EYE[s]
        ns = 26
        # poles on the view axis, rings concentrated at the front
        a = np.concatenate([np.linspace(0.001, 0.14, 2), np.linspace(0.27, 0.30, 2), np.linspace(0.37, 0.47, 3), np.linspace(0.62, math.pi - 0.001, 7)])
        ph = np.linspace(0, 2 * math.pi, ns, endpoint=False)
        axis = unit(V(-s * 0.02, -0.07, 1))
        sx = unit(np.cross(V(0, 1, 0), axis))
        sy = np.cross(axis, sx)
        v = c + ER * 0.965 * (
            axis * np.cos(a)[:, None, None]
            + sx * (np.sin(a)[:, None] * np.cos(ph))[..., None]
            + sy * (np.sin(a)[:, None] * np.sin(ph))[..., None]
        )
        col = np.zeros((len(a), ns, 3))
        r = a[:, None] + 0 * ph
        col[:] = (0.075, 0.15, 0.17)  # sclera
        col[r < 0.46] = (0.02, 0.50, 0.46)  # iris
        col[(r < 0.46) & (r > 0.38)] = (0.004, 0.07, 0.11)  # limbal ring
        col[r < 0.29] = (0.12, 0.95, 0.75)
        col[r < 0.135] = (0.002, 0.012, 0.02)
        bin.add(v, grid_faces(len(a), ns, wrap_v=True), col.reshape(-1, 3))
        glint = c + ER * 0.98 * unit(axis + sx * 0.16 + sy * 0.20)
        gem(bin, glint - axis * 0.001, axis, 0.0036, 0.0036, 0.002)


# ---------------------------------------------------------------- smoke tail shape
def tail_centre(t):
    """S curve: hangs under the sash, curls more towards the tip."""
    env = np.sin(math.pi * t) ** 0.8
    x = 0.40 * np.sin(t * math.pi * 2.25 + 0.75 * math.pi) * env * (1 - 0.92 * smooth01(0.45, 0.95, t))
    z = -0.24 * np.sin(t * math.pi * 1.6) * env * (1 - smooth01(0.72, 1.0, t)) - 0.01
    return np.stack([x, t * (WAIST_Y + 0.02), z], -1)


def tail_radius(t):
    ts = np.linspace(0, 1, 400)
    rs = np.interp(ts, [0, 0.05, 0.14, 0.28, 0.44, 0.60, 0.74, 0.86, 0.93, 1.0],
                   [0.003, 0.022, 0.058, 0.112, 0.172, 0.228, 0.272, 0.268, 0.250, 0.235])
    rs = np.convolve(np.pad(rs, 20, mode="edge"), np.ones(41) / 41, "valid")
    rs[0] = 0.003
    return np.interp(t, ts, rs)


def tail_front(y):
    t = np.clip(y / (WAIST_Y + 0.02), 0, 1)
    return tail_centre(t)[..., 2] + tail_radius(t) * 0.86 * 1.12


# ---------------------------------------------------------------- ornaments on the body
def collar(F, gold, gems):
    C = V(0, 2.80, -0.03)
    nth = 120
    th = np.linspace(0, 2 * math.pi, nth, endpoint=False)
    front = np.cos(th)
    phi0 = np.radians(23)
    phi1 = np.radians(np.where(front > 0, 52 + 24 * np.clip(front, 0, 1) ** 1.6, 52 + 8 * front))

    def pts(s, off):
        s = np.broadcast_to(s, (nth,))
        phi = phi0 + (phi1 - phi0) * s
        d = np.stack([np.sin(phi) * np.sin(th), np.cos(phi), np.sin(phi) * np.cos(th)], -1)
        r = F.march(C, d)
        p = C + d * r[:, None]
        return p + F.normal(p) * off

    # profile across the collar: (position, lift)
    prof = [(0.0, -0.006), (0.0, 0.020), (0.03, 0.032), (0.07, 0.020), (0.10, 0.015), (0.13, 0.026), (0.17, 0.027), (0.20, 0.015),
            (0.30, 0.017), (0.40, 0.019), (0.50, 0.017), (0.55, 0.012), (0.60, 0.028), (0.64, 0.028), (0.68, 0.012),
            (0.76, 0.018), (0.84, 0.019), (0.89, 0.014), (0.92, 0.031), (0.97, 0.034), (1.0, 0.020), (1.01, -0.006)]
    rows = np.stack([pts(s, o) for s, o in prof])
    gold.add(rows, [f[::-1] for f in grid_faces(len(prof), nth, wrap_v=True)])
    # repousse petals and inlaid stones
    mid = pts(0.34, 0.022)
    nm = F.normal(mid)
    for k in range(0, nth, 4):
        gem(gems if (k // 4) % 2 == 0 else gold, mid[k], nm[k], 0.0105, 0.020, 0.012)
    a, b = pts(0.70, 0.020), pts(0.90, 0.018)
    for k in range(0, nth, 3):
        sweep(gold, np.stack([a[k], (a[k] + b[k]) / 2 + nm[k] * 0.006, b[k]]), np.array([0.004, 0.009, 0.003]), 0.006, 8, np.tile(nm[k], (3, 1)))
    dr = pts(1.03, 0.014)
    nd = F.normal(dr)
    for k in range(0, nth, 4):
        if front[k] < 0.1:
            continue
        down = unit(dr[k] - mid[k])
        lathe(gold, dr[k] - down * 0.004, down, [(0.004, -0.006), (0.006, 0.006), (0.004, 0.012), (0.012, 0.028), (0.013, 0.038), (0.001, 0.056)], 10)
    # central medallion, below the braids
    p = pts(0.80, 0.030)[0]
    n = unit(F.normal(p[None])[0] + V(0, 0, 0.3))
    setting(gold, p, n, 0.038, 0.046, 0.014, 0.014)
    lathe(gold, p - n * 0.02, n, [(0.072, 0.0), (0.07, 0.008), (0.05, 0.016), (0.001, 0.018)], 32)
    gem(gems, p, n, 0.038, 0.046, 0.030)


def limb_band(F, bin, a, b, t0, t1, profile, sides=72, engrave=0.0, spikes=None):
    """Lathe around a limb axis whose radius follows the sculpted skin."""
    d = unit(b - a)
    L = np.linalg.norm(b - a)
    side = unit(np.cross(d, V(0, 1, 0)))
    up = np.cross(side, d)
    ang = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rad = unit(np.cos(ang)[:, None] * side + np.sin(ang)[:, None] * up)
    ts = np.linspace(0, 1, 12)
    base = np.stack([F.march(a + d * L * (t0 + (t1 - t0) * t), rad, 0.34, 270) for t in ts])
    base = np.minimum(base, 0.19)
    # fit a smooth cone so the metal does not copy every muscle
    base = base.mean(1) * 0.45 + base.max(1) * 0.55
    fit = np.polyval(np.polyfit(ts, base, 2), ts) + 0.004
    rows = []
    for u, lift in profile:
        r = np.interp(u, ts, fit) + lift
        rr = np.full(sides, r)
        if engrave and 0.18 < u < 0.82:
            v = (u - 0.18) / 0.64
            pat = np.sin(ang * 12 + v * 9) * np.sin(ang * 12 - v * 9)
            rr = rr + engrave * np.clip(pat * 3, -1, 1) * math.sin(math.pi * v) ** 0.5
        if spikes is not None and u == profile[-2][0]:
            u = u + spikes * np.clip(np.cos(ang * 6), 0, 1)[:, None] ** 2
        uu = np.broadcast_to(np.asarray(u, float).reshape(-1, 1) if np.ndim(u) else u, (sides, 1))
        rows.append(a + d * L * (t0 + (t1 - t0) * uu) + rad * rr[:, None])
    rows = np.stack(rows)
    bin.add(rows, grid_faces(len(rows), sides, wrap_v=True))
    return lambda u, ang_, lift: (
        a + d * L * (t0 + (t1 - t0) * u)
        + unit(side * math.cos(ang_) + up * math.sin(ang_)) * (np.interp(u, ts, fit) + lift),
        unit(side * math.cos(ang_) + up * math.sin(ang_)),
    )


def arm_ornaments(F, gold, gems):
    bracer = [(0.0, -0.01), (0.005, 0.016), (0.03, 0.026), (0.07, 0.024), (0.09, 0.008), (0.12, 0.018), (0.15, 0.010)]
    bracer += [(u, 0.010) for u in np.linspace(0.18, 0.82, 24)]
    bracer += [(0.85, 0.010), (0.88, 0.019), (0.91, 0.009), (0.93, 0.028), (0.97, 0.030), (0.995, 0.018), (1.0, -0.01)]
    armb = [(0.0, -0.01), (0.02, 0.012), (0.12, 0.020), (0.20, 0.008), (0.30, 0.013), (0.50, 0.015), (0.70, 0.013), (0.80, 0.008), (0.88, 0.020), (0.98, 0.012), (1.0, -0.01)]
    for s in (-1, 1):
        at = limb_band(F, gold, ELBOW[s], WRIST[s], 0.36, 1.02, bracer, 72, engrave=0.0036)
        front = None
        best = -9
        for k in range(48):
            a = k * 2 * math.pi / 48
            p, n = at(0.5, a, 0.02)
            score = n @ unit(V(s * 0.1, 0.45, 1))
            if score > best:
                best, front = score, a
        p, n = at(0.5, front, 0.016)
        setting(gold, p, n, 0.022, 0.034, 0.009, 0.01)
        gem(gems, p, n, 0.022, 0.034, 0.02)
        at = limb_band(F, gold, SH[s], ELBOW[s], 0.50, 0.70, armb, 56)
        front = max((k * 2 * math.pi / 48 for k in range(48)), key=lambda a: at(0.5, a, 0)[1] @ unit(V(s * 0.45, 0.2, 1)))
        p, n = at(0.5, front, 0.020)
        setting(gold, p, n, 0.020, 0.028, 0.008, 0.009)
        gem(gems, p, n, 0.020, 0.028, 0.016)
        for off in (-0.5, 0.5):
            p, n = at(0.5, front + off, 0.018)
            gem(gems, p, n, 0.009, 0.009, 0.008)


def sash(F, cloth, gold, gems):
    n = 128
    th = np.linspace(0, 2 * math.pi, n, endpoint=False)
    d = np.stack([np.sin(th), 0 * th, np.cos(th)], 1)
    y0, y1 = 2.015, 2.285

    def radius(y):
        r = F.march(V(0, max(y, 2.09), -0.01), d, 0.5, 260)
        for _ in range(3):
            r = (r + np.roll(r, 1) + np.roll(r, -1)) / 3
        return r

    R = {y: radius(y) for y in np.linspace(y0, y1, 9)}
    ys = np.array(list(R))
    Rm = np.stack(list(R.values()))

    def ring(u, lift, tilt=True):
        y = y0 + (y1 - y0) * u
        r = np.array([np.interp(y, ys, Rm[:, i]) for i in range(n)])
        yy = y - (0.035 * np.cos(th) if tilt else 0)
        return V(0, 0, -0.01) + d * (r + lift)[:, None] + np.stack([0 * th, yy, 0 * th], 1)

    rows, cols = [], []
    us = np.linspace(0, 1, 60)
    for u in us:
        env = smooth01(0, 0.08, u) * smooth01(1, 0.92, u)
        fold = 0.011 * np.abs(np.sin(u * 13 + 1.3 * np.sin(th * 2 + u * 3))) + 0.004 * np.sin(u * 41 + th * 5)
        rows.append(ring(u, -0.004 + env * (0.024 + fold)))
        c = IVORY if 0.36 < u < 0.64 else INDIGO
        cols.append(np.tile(c, (n, 1)))
    cloth.add(np.stack(rows), [f[::-1] for f in grid_faces(len(us), n, wrap_v=True)], np.concatenate(cols))
    for u, w in ((0.02, 0.012), (0.36, 0.0065), (0.64, 0.0065), (0.98, 0.012)):
        sweep(gold, ring(u, 0.036), w, w * 0.8, 8, d, closed=True)
    # buckle
    p = ring(0.5, 0.062)[0]
    nrm = V(0, 0.08, 1)
    setting(gold, p, nrm, 0.052, 0.062, 0.018, 0.018, 40)
    lathe(gold, p - V(0, 0, 0.03), nrm, [(0.105, 0.0), (0.104, 0.012), (0.08, 0.022), (0.001, 0.026)], 40, sx=1.1, side=(1, 0, 0))
    gem(gems, p, nrm, 0.052, 0.062, 0.036)
    for k in range(16):
        a = k * 2 * math.pi / 16
        gem(gold, p + V(math.sin(a) * 0.095, math.cos(a) * 0.092, -0.008), nrm, 0.010, 0.010, 0.010)
    # two hanging ends
    for s, length in ((1, 0.55), (-1, 0.40)):
        top = V(s * 0.05, 2.07, 0.25)
        path = catmull([top, top + V(s * 0.05, -length * 0.35, 0.075), top + V(s * 0.10, -length * 0.70, 0.06), top + V(s * 0.19, -length, 0.085)], 36)
        u = np.linspace(0, 1, 36)
        w = 0.045 + 0.045 * u
        out = np.stack([0.3 * np.sin(u * 4), 0 * u, 1 + 0 * u], 1)
        t, nn, bb = frames(path, out)
        a = np.linspace(-1, 1, 24)
        folds = 0.016 * np.sin(a[None, :] * 7 + u[:, None] * 2.5 * s)
        v = path[:, None] + bb[:, None] * (a[None, :] * w[:, None])[..., None] + nn[:, None] * folds[..., None]
        col = np.tile(INDIGO, (36, 24, 1))
        col[:, 8:16] = IVORY
        col[-5:-2, :] = IVORY
        back = v - nn[:, None] * 0.006
        v[..., 2] = np.maximum(v[..., 2], tail_front(v[..., 1]) + 0.012 + folds * 0.5)
        cloth.add(v, grid_faces(36, 24), col.reshape(-1, 3))
        cloth.add(back, [f[::-1] for f in grid_faces(36, 24)], col.reshape(-1, 3))
        for j in (0, 23):
            sweep(gold, v[:, j] - nn * 0.003, 0.0055, 0.0055, 6)
        sweep(gold, v[-1] - nn[-1] * 0.003, 0.008, 0.008, 6, np.tile(nn[-1], (24, 1)))
        for j in range(1, 24, 3):
            q = v[-1, j]
            lathe(gold, q, unit(t[-1]), [(0.004, 0), (0.008, 0.012), (0.004, 0.02), (0.011, 0.045), (0.001, 0.05)], 8)


# ---------------------------------------------------------------- smoke tail
def tail_mesh(mat):
    nu, nv = 64, 88
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)  # 0 tip, 1 waist

    c = tail_centre(v)
    t = unit(np.gradient(c, axis=0))
    nx = unit(np.cross(t, V(0, 0, 1)))
    nz = np.cross(nx, t)
    r = tail_radius(v)
    a = u * 2 * math.pi
    A, Vv = np.meshgrid(a, v, indexing="xy")
    calm = smooth01(0.95, 0.72, Vv)  # smooth where it meets the sash
    tw = A + Vv * 7.5 + 0.5 * np.sin(Vv * 9)
    bill = (
        0.17 * (np.abs(np.sin(tw * 2.0)) ** 0.7 - 0.62)
        + 0.070 * np.sin(A * 7 + Vv * 17 + 1.5 * np.sin(Vv * 8))
        + 0.040 * np.sin(Vv * 21 + 1.5 * np.sin(A * 2))
    )
    rr = r[:, None] * (1 + bill * calm)
    zk = 0.78 + 0.08 * smooth01(0.85, 0.55, Vv)
    P = c[:, None, :] - nx[:, None, :] * (np.cos(A) * rr)[..., None] + nz[:, None, :] * (np.sin(A) * rr * zk)[..., None]
    P[0] = 0
    verts = P.reshape(-1, 3)
    faces = []
    fuv = []
    w = nu + 1
    for j in range(nv):
        for i in range(nu):
            q = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
            faces.append([a_ * w + b_ for a_, b_ in q])
            fuv += [(u[b_], 1 - v[a_]) for a_, b_ in q]  # exporter flips V back
    # check winding against the centre line and flip if inward
    f = faces[nv // 2 * nu]
    pa, pb, pc = verts[f[0]], verts[f[1]], verts[f[2]]
    if np.cross(pb - pa, pc - pa) @ (pa - c[nv // 2]) < 0:
        faces = [f[::-1] for f in faces]
        fuv = [x for k in range(0, len(fuv), 4) for x in fuv[k : k + 4][::-1]]
    ob = make_obj("tail", verts, faces, np.ones((len(verts), 3)), mat, fuv=fuv)
    return ob


# ---------------------------------------------------------------- materials
def material(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0, vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    if vcol:
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Color"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
        if emit:
            nt.links.new(a.outputs["Color"], b.inputs["Emission Color"])
    return m


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    M = {
        "skin": material("genie_skin", (0.035, 0.21, 0.36), 0.0, 0.42),
        "smoke": material("genie_smoke", (0.03, 0.22, 0.40), 0.0, 0.7),
        "cloth": material("genie_cloth", (1, 1, 1), 0.0, 0.68, vcol=True),
        "gold": material("genie_gold", (0.83, 0.52, 0.16), 1.0, 0.30),
        "gem": material("genie_gem", (0.008, 0.07, 0.42), 0.35, 0.06, (0.01, 0.10, 0.75), 0.55),
        "eyes": material("genie_eyes", (1, 1, 1), 0.0, 0.15, (1, 1, 1), 1.7, vcol=True),
        "beard": material("genie_beard", (1, 1, 1), 0.15, 0.36, vcol=True),
    }
    gold, gems, cloth, hgold, hgems, hcloth, hair, eyeb = (Bin() for _ in range(8))

    TF = torso_field()
    parts = []
    v, f = sculpt(TF, 17000, 3)
    parts.append((v, f, ao(TF, v)))
    for s in (-1, 1):
        HF = hand_field(s)
        v, f = sculpt(HF, 4400, 3)
        occ = ao(HF, v)
        parts.append((WRIST[s] + (v - WRIST[s]) * 1.28, f, occ))
    body = Bin()
    for v, f, occ in parts:
        g = smooth01(2.16, 2.72, v[:, 1])
        g = np.where(np.abs(v[:, 0]) > 0.6, 1.0, g)
        body.add(v, f, np.stack([occ, g, occ], 1))
    collar(TF, gold, gems)
    arm_ornaments(TF, gold, gems)
    sash(TF, cloth, gold, gems)

    HF = head_field()
    hv, hf = sculpt(HF, 20000, 2)
    occ = ao(HF, hv)
    # warmer shade in the lips is left to the runtime; only occlusion and mask are stored
    head_cols = np.stack([occ, np.ones(len(hv)), occ], 1)
    beard(HF, hair)
    moustache(HF, hair)
    brows(HF, hair)
    scalp_hair(HF, hair)
    braids(hair, hgold, hgems)
    turban(hcloth, hgold)
    head_jewels(HF, hgold, hgems, hcloth)
    eyes_mesh(eyeb)

    for key in ("skin", "smoke"):  # closed, outward-wound surfaces: keep them single sided
        M[key].use_backface_culling = True
    pivot = tuple(NECK_PIVOT)
    head = bpy.data.objects.new("head", None)
    bpy.context.collection.objects.link(head)
    head.location = to_bl(NECK_PIVOT)

    def emit(name, b, mat, sharp=None, in_head=False):
        verts = np.concatenate(b.v)
        cols = np.concatenate(b.c)
        if in_head:
            verts = head_world(verts)
        ob = make_obj(name, verts, b.f, cols, mat, pivot if in_head else (0, 0, 0), sharp)
        if in_head:
            ob.parent = head
            ob.location = (0, 0, 0)
        return ob

    emit("body", body, M["skin"])
    hb = Bin()
    hb.add(hv, hf, head_cols)
    emit("head_skin", hb, M["skin"], in_head=True)
    emit("cloth", cloth, M["cloth"], 55)
    emit("gold", gold, M["gold"], 38)
    emit("gems", gems, M["gem"], 50)
    emit("head_cloth", hcloth, M["cloth"], 60, True)
    emit("head_gold", hgold, M["gold"], 38, True)
    emit("head_gems", hgems, M["gem"], 50, True)
    emit("eyes", eyeb, M["eyes"], None, True)
    emit("beard", hair, M["beard"], 65, True)
    tail_mesh(M["smoke"])
    for name, ratio in (("gold", 0.37), ("head_gold", 0.55), ("cloth", 0.55), ("head_cloth", 0.59), ("beard", 0.62), ("gems", 0.8)):
        m = bpy.data.objects[name].modifiers.new("d", "DECIMATE")
        m.ratio = ratio
    total = 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            n = sum(len(p.vertices) - 2 for p in me.polygons)
            total += n
            print(f"TRIS {o.name}: {n}")
    print("TRIS total", total)
    return M


# ---------------------------------------------------------------- renders
def aim(ob, pos, target):
    p, t = Vector(to_bl(V(*pos))), Vector(to_bl(V(*target)))
    ob.location = p
    ob.rotation_euler = (t - p).to_track_quat("-Z", "Y").to_euler()


def area(name, pos, target, power, color, size):
    l = bpy.data.lights.new(name, "AREA")
    l.energy, l.color, l.size = power, color, size
    o = bpy.data.objects.new(name, l)
    bpy.context.collection.objects.link(o)
    aim(o, pos, target)
    return o


def setup_render(w, h, samples, bg):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:
        print("cpu render", e)
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    wd = bpy.data.worlds.new("w")
    wd.use_nodes = True
    bgn = wd.node_tree.nodes["Background"]
    bgn.inputs["Color"].default_value = (*bg, 1)
    bgn.inputs["Strength"].default_value = 1.0
    sc.world = wd
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(co)
    sc.camera = co
    return sc, co


def shoot(sc, cam, pos, target, lens, path):
    cam.data.lens = lens
    aim(cam, pos, target)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def shade_skin(M, clay):
    """Preview-only skin: subsurface sapphire-teal darkened by the baked occlusion."""
    for key in ("skin", "smoke"):
        nt = M[key].node_tree
        b = nt.nodes["Principled BSDF"]
        if key == "skin":
            a = nt.nodes.new("ShaderNodeVertexColor")
            a.layer_name = "Color"
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            mix = nt.nodes.new("ShaderNodeMixRGB")
            nt.links.new(a.outputs["Color"], sep.inputs["Color"])
            nt.links.new(sep.outputs["Red"], mix.inputs["Fac"])
            mix.inputs["Color1"].default_value = (0.004, 0.035, 0.09, 1)
            mix.inputs["Color2"].default_value = (0.020, 0.205, 0.33, 1)
            nt.links.new(mix.outputs["Color"], b.inputs["Base Color"])
            b.inputs["Subsurface Weight"].default_value = 0.45
            b.inputs["Subsurface Scale"].default_value = 0.025
            b.inputs["Subsurface Radius"].default_value = (0.5, 1.0, 1.4)
            b.inputs["Roughness"].default_value = 0.40
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 120
            noise.inputs["Detail"].default_value = 3
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = 0.12
            bump.inputs["Distance"].default_value = 0.01
            tc = nt.nodes.new("ShaderNodeTexCoord")
            nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
            nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])


def renders(M, out):
    views = (arg("--views") or "front,quarter,side,face,face34,player").split(",")
    sc, cam = setup_render(900, 1000, int(arg("--samples", "24")), (0.06, 0.065, 0.075))
    V_ = {
        "front": ((0, 2.3, 9.4), (-0.12, 2.15, 0), 70),
        "quarter": ((5.6, 2.8, 7.0), (-0.1, 2.15, 0), 70),
        "side": ((9.0, 2.4, 0.2), (0, 2.15, 0), 70),
        "back": ((-3.0, 2.8, -8.0), (-0.1, 2.15, 0), 70),
        "torso": ((0.6, 2.75, 3.9), (-0.12, 2.75, 0), 70),
        "face": ((0, 3.40, 2.2), (0, 3.44, 0), 105),
        "face34": ((1.3, 3.45, 1.9), (0, 3.43, 0.05), 105),
        "crown": ((0.5, 4.2, 1.6), (0, 3.85, 0.1), 105),
        "profile": ((2.4, 3.46, 0.15), (0, 3.45, 0.05), 105),
        "handr": ((-1.5, 3.5, 2.1), (-1.5, 2.55, 0.48), 100),
        "handl": ((0.9, 2.95, 2.4), (0.36, 2.68, 0.45), 100),
        "player": ((0.0, 1.35, 6.4), (-0.1, 2.3, 0), 52),
    }
    clay = "--clay" in ARGS
    if clay:
        cm = material("clay", (0.45, 0.43, 0.41), 0, 0.55)
        bpy.context.view_layer.material_override = cm
        area("k", (-3, 5, 4), (0, 2.6, 0), 260, (1, 0.97, 0.92), 2.0)
        area("f", (4, 2.5, 4), (0, 2.6, 0), 60, (0.85, 0.9, 1), 3.0)
        area("r", (2.5, 4, -4), (0, 3, 0), 220, (1, 1, 1), 1.5)
    else:
        shade_skin(M, clay)
        area("k", (-3.5, 4.5, 3.5), (0, 2.6, 0), 260, (1.0, 0.68, 0.38), 1.6)
        area("f", (3.5, 2.2, 4), (0, 2.6, 0), 70, (0.55, 0.65, 1.0), 3.0)
        area("r", (3.0, 3.6, -2.8), (0, 2.8, 0), 320, (0.15, 0.95, 0.9), 1.2)
        area("r2", (-3.0, 2.0, -3.0), (0, 2.0, 0), 160, (0.55, 0.3, 1.0), 1.2)
    for name in views:
        pos, tgt, lens = V_[name]
        if name.startswith("face") or name == "profile":
            sc.render.resolution_x, sc.render.resolution_y = 900, 900
        elif name.startswith("hand") or name == "torso":
            sc.render.resolution_x, sc.render.resolution_y = 900, 800
        else:
            sc.render.resolution_x, sc.render.resolution_y = 900, 1000
        shoot(sc, cam, pos, tgt, lens, os.path.join(out, f"{'clay' if clay else 'shaded'}_{name}.png"))


def portrait(M, path):
    sc, cam = setup_render(512, 512, 96, (0.0045, 0.0055, 0.009))
    sc.view_settings.look = "AgX - High Contrast"
    shade_skin(M, False)
    M["eyes"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 2.8
    area("k", (-2.2, 4.1, 1.9), (0, 3.4, 0), 75, (1.0, 0.66, 0.30), 0.9)
    area("f", (0.7, 3.2, 3.0), (0, 3.45, 0), 36, (0.75, 0.82, 1.0), 2.0)
    area("r", (1.9, 3.9, -1.3), (0, 3.45, 0), 130, (0.08, 0.95, 0.88), 0.6)
    area("r2", (-1.6, 2.9, -1.7), (0, 3.3, 0), 28, (0.1, 0.45, 1.0), 0.8)
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.quality = 90
    shoot(sc, cam, (0.42, 3.37, 3.2), (0.0, 3.475, 0.05), 134, path)


def export(path):
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_materials="EXPORT",
    )


if __name__ == "__main__":
    M = build()
    if arg("--out"):
        export(arg("--out"))
    if arg("--render"):
        renders(M, arg("--render"))
    if arg("--portrait"):
        portrait(M, arg("--portrait"))
