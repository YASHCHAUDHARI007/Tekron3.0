"""Antique brass oil lamp -> public/models/arabian/oil_lamp.glb

    Blender -b --python scripts/blender/arabian/lamp.py -- [--out FILE] [--work DIR] [--render DIR] [--no-build]

High poly: lathed body and lid, swept spout and handle, voxel-remeshed into one
skin, joins filleted, then fluting, arabesque relief and hammering displaced in.
Low poly: decimated copy with baked normal / AO / cavity maps (2048).
Authored Z-up, spout +X, side profile toward -Y (glTF +Z).
"""
import math
import os
import subprocess
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


OUT = arg("--out", os.path.join(ROOT, "public/models/arabian/oil_lamp.glb"))
WORK = arg("--work", tempfile.mkdtemp(prefix="lamp_"))
RES = 2048
TRIS = 54000
VOXEL = 0.0007
SX = 1.07  # body is slightly longer than wide


# ------------------------------------------------------------------ curves
def catmull(pts, n):
    """Centripetal-ish Catmull-Rom through pts, n samples per span."""
    p = [np.array(q, float) for q in pts]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=False):
            a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                              + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-2])
    return np.array(out)


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lathe(name, profile, steps=180, sx=1.0):
    """profile = [(r, z)], first and last on the axis."""
    n = len(profile)
    verts, faces = [], []
    for s in range(steps):
        a = math.tau * s / steps
        for r, z in profile:
            verts.append((r * math.cos(a) * sx, r * math.sin(a), z))
    for s in range(steps):
        a, b = s * n, (s + 1) % steps * n
        for i in range(n - 1):
            faces.append((a + i, b + i, b + i + 1, a + i + 1))
    return mesh_object(name, verts, faces)


def sweep(name, path, ra, rb, sides=48):
    """Tube in the XZ plane: radius ra in-plane, rb along Y, rounded ends."""
    path = np.asarray(path, float)
    n = len(path)
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    side = np.array((0.0, 1.0, 0.0))
    rings = []
    for i in range(n):
        up = np.cross(tan[i], side)
        rings.append((path[i], up, ra[i], rb[i]))
    cap = lambda i, sgn: [(path[i] + tan[i] * sgn * min(ra[i], rb[i]) * math.sin(a),
                           np.cross(tan[i], side), ra[i] * math.cos(a), rb[i] * math.cos(a))
                          for a in np.linspace(0, math.pi / 2, 7)[1:]]
    rings = cap(0, -1)[::-1] + rings + cap(n - 1, 1)
    verts, faces = [], []
    for c, up, a_, b_ in rings:
        for s in range(sides):
            t = math.tau * s / sides
            verts.append(c + up * a_ * math.cos(t) + side * b_ * math.sin(t))
    for i in range(len(rings) - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides))[::-1])
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))
    return mesh_object(name, verts, faces)


# ------------------------------------------------------------------ parts
BODY = [(0, .007), (.050, .007), (.055, .000), (.070, .000), (.0735, .0035), (.0715, .0085),
        (.0650, .0100), (.0635, .0150), (.0575, .0165), (.0420, .0215), (.0300, .0305), (.0262, .0390),
        (.0335, .0420), (.0355, .0462), (.0310, .0495), (.0500, .0545), (.0750, .0640), (.0915, .0780),
        (.0975, .0970), (.0945, .1120), (.0845, .1260), (.0670, .1380), (.0510, .1440), (.0435, .1490),
        (.0425, .1570), (.0505, .1595), (.0535, .1640), (.0490, .1675), (0, .1675)]
LID = [(0, .1650), (.0465, .1655), (.0500, .1700), (.0465, .1735), (.0405, .1742), (.0405, .1782),
       (.0372, .1800), (.0355, .1870), (.0295, .1955), (.0200, .2018), (.0110, .2045), (.0125, .2075),
       (.0128, .2105), (.0065, .2135), (.0055, .2175), (.0108, .2235), (.0125, .2280), (.0090, .2335),
       (.0042, .2375), (.0028, .2425), (.0046, .2455), (.0030, .2490), (0, .2500)]


def dense_profile(pts, step=.0012):
    """Subdivide straight spans; soften by one Chaikin pass to keep mouldings crisp."""
    p = [np.array(q, float) for q in pts]
    q = [p[0]]
    for a, b in zip(p[:-1], p[1:]):
        q += [a * .82 + b * .18, a * .18 + b * .82]
    q.append(p[-1])
    out = [q[0]]
    for a, b in zip(q[:-1], q[1:]):
        k = max(1, int(np.linalg.norm(b - a) / step))
        out += [a + (b - a) * (j / k) for j in range(1, k + 1)]
    return [(max(0, float(r)), float(z)) for r, z in out]


SPOUT_CTRL = [(.055, 0, .088), (.095, 0, .087), (.132, 0, .097), (.163, 0, .117), (.188, 0, .142),
              (.209, 0, .163), (.231, 0, .1745)]
SPOUT = catmull(SPOUT_CTRL, 24)


def spout_radius(t):
    return np.interp(t, [0, .10, .22, .34, .46, .56, .66, .78, .87, .945, 1],
                     [.040, .0300, .0215, .0165, .0138, .0143, .0138, .0114, .0115, .0170, .0240])


def make_spout():
    """Outer skin, rolled lip, then an inner bore, so the mouth is really hollow."""
    path, n = SPOUT, len(SPOUT)
    tan = np.gradient(path, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    side = np.array((0.0, 1.0, 0.0))
    t = np.linspace(0, 1, n)
    rad = spout_radius(t)
    sides = 64
    rings = []  # centre, up, r_up, r_side, droop

    def ring(i, r, adv=0.0, droop=0.0):
        rings.append((path[i] + tan[i] * adv, np.cross(tan[i], side), r, r, droop, tan[i]))

    for i in range(n):
        ring(i, rad[i], droop=max(0, (t[i] - .86) / .14) ** 2)
    e = n - 1
    for a in np.linspace(0, math.pi, 9)[1:-1]:  # rolled lip
        ring(e, rad[e] - .0022 * (1 - math.cos(a)), adv=.0022 * math.sin(a), droop=1.0)
    for i in range(e, int(n * .62), -3):
        ring(i, max(.006, rad[i] - .0044), droop=max(0, (t[i] - .86) / .14) ** 2)
    verts, faces = [], []
    for c, up, ra, rb, droop, tg in rings:
        for s in range(sides):
            a = math.tau * s / sides
            v = c + up * ra * math.cos(a) + side * rb * math.sin(a)
            low = max(0, -math.cos(a))  # underside of the lip pulls down and forward
            v = v + (tg * .006 - up * .0075) * droop * low ** 3
            verts.append(v)
    for i in range(len(rings) - 1):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides))[::-1])
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))
    return mesh_object("spout", verts, faces)


def scroll(name, centre, r0, turns, a0, ccw, radius0, radius1, sides=24):
    """Volute curling inward from angle a0."""
    n = 90
    k = np.linspace(0, 1, n)
    a = a0 + (1 if ccw else -1) * k * turns * math.tau
    r = r0 * (1 - .72 * k)
    path = np.stack([centre[0] + r * np.cos(a), np.zeros(n), centre[1] + r * np.sin(a)], 1)
    rad = radius0 + (radius1 - radius0) * k
    rad[-6:] *= np.linspace(1, 1.35, 6)  # bud at the eye
    return sweep(name, path, rad, rad * 1.25, sides)


def make_handle():
    ctrl = [(-.040, 0, .1500), (-.066, 0, .1760), (-.104, 0, .1905), (-.146, 0, .1845),
            (-.172, 0, .1600), (-.176, 0, .1290), (-.158, 0, .1020), (-.128, 0, .0815), (-.082, 0, .0700)]
    path = catmull(ctrl, 20)
    t = np.linspace(0, 1, len(path))
    ra = np.interp(t, [0, .1, .3, .55, .8, 1], [.0105, .0075, .0092, .0078, .0062, .0100])
    parts = [sweep("handle", path, ra, ra * 1.3, 40)]
    for s in (-1, 1):  # reed beads along both cheeks
        off = path.copy()
        off[:, 1] = s * ra * 1.22
        parts.append(sweep(f"reed{s}", off[14:-16], ra[14:-16] * .28, ra[14:-16] * .28, 12))
    # thumb rest: a pointed leaf flicked up from the crest of the handle
    leaf = catmull([(-.078, 0, .188), (-.102, 0, .198), (-.122, 0, .2015), (-.140, 0, .208), (-.149, 0, .218)], 14)
    s = np.linspace(0, 1, len(leaf))
    parts.append(sweep("thumb", leaf, np.interp(s, [0, .35, .7, 1], [.0050, .0046, .0032, .0017]),
                       np.interp(s, [0, .35, .7, 1], [.0085, .0150, .0085, .0018]), 40))
    # volutes: under the lower join and inside the upper bend
    parts.append(scroll("curl_low", (-.116, .0990), .0185, 1.35, -math.pi * .60, False, .0058, .0028))
    parts.append(scroll("curl_top", (-.0640, .1925), .0165, 1.30, -math.pi * .52, True, .0055, .0027))
    return parts


def make_hinge():
    parts = []
    for y, ln, r in ((-.0150, .011, .0060), (0, .016, .0068), (.0150, .011, .0060), (-.0222, .004, .0042),
                     (.0222, .004, .0042)):
        path = [(-.0525, y + d, .1690) for d in np.linspace(-ln / 2 + .0006, ln / 2 - .0006, 8)]
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=ln - .0006, location=path[0])
        o = bpy.context.object
        o.location = (-.0525, y, .1690)
        o.rotation_euler = (math.pi / 2, 0, 0)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
        mod = o.modifiers.new("b", "BEVEL")
        mod.width, mod.segments = .0012, 3
        bpy.ops.object.modifier_apply(modifier=mod.name)
        parts.append(o)
    strap = [(-.052, 0, .172), (-.044, 0, .179), (-.032, 0, .186)]
    path = catmull(strap, 10)
    s = np.linspace(0, 1, len(path))
    parts.append(sweep("strap", path, np.full(len(path), .0032), np.interp(s, [0, .6, 1], [.009, .007, .002]), 24))
    return parts


# ------------------------------------------------------------------ helpers
def activate(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3).astype(float)


def normals(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertex_normals.foreach_get("vector", a)
    return a.reshape(-1, 3).astype(float)


def adjacency(me):
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    i = np.concatenate([e[:, 0], e[:, 1]])
    j = np.concatenate([e[:, 1], e[:, 0]])
    return i, j, np.maximum(np.bincount(i, minlength=len(me.vertices)), 1)[:, None]


def smooth(p, adj, iters, w=None, lam=.6):
    i, j, deg = adj
    q = p.copy()
    for _ in range(iters):
        acc = np.stack([np.bincount(i, q[j, k], len(q)) for k in range(3)], 1) / deg
        q += (acc - q) * (lam if w is None else lam * w)
    return q


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def polyline_dist(u, v, pts):
    d = np.full(u.shape, 1e9)
    s = np.zeros(u.shape)
    n = len(pts) - 1
    for k in range(n):
        ax, ay = pts[k]
        bx, by = pts[k + 1]
        dx, dy = bx - ax, by - ay
        h = np.clip(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy + 1e-18), 0, 1)
        e = np.hypot(u - ax - dx * h, v - ay - dy * h)
        m = e < d
        d[m] = e[m]
        s[m] = (k + h[m]) / n
    return d, s


def rounded(d, w):
    return np.sqrt(np.clip(1 - (d / w) ** 2, 0, 1))


# ------------------------------------------------------------------ ornament
BELT_Z, BELT_H, BELT_N, BELT_R = .0985, .0150, 12, .0968
BELT_W = math.tau * BELT_R / BELT_N


def arabesque(u, v):
    """Interlaced vine with rosettes and tendrils; returns relief height 0..~1.3."""
    W = BELT_W
    x = np.mod(u, W)
    k = math.tau / W
    A = .0082
    h = np.zeros(u.shape)
    for sign in (1, -1):
        y = sign * A * np.sin(k * x)
        d = np.abs(v - y) / np.sqrt(1 + (A * k * np.cos(k * x)) ** 2)
        lift = .85 + .30 * sign * np.cos(k * x)  # over / under at the crossings
        strap = rounded(d, .00235) - .42 * rounded(d, .00075)
        h = np.maximum(h, strap * lift)
    for cx in (W / 4, 3 * W / 4):  # eight-petal rosettes in the lenses
        dx, dy = x - cx, v
        r, f = np.hypot(dx, dy), np.arctan2(dy, dx)
        R0 = .0058 * (.70 + .30 * np.abs(np.cos(4 * f)) ** .5)
        petal = rounded(r, R0) * (.75 + .25 * np.abs(np.cos(4 * f)))
        petal -= .5 * np.exp(-((r - .0024) / .0004) ** 2)
        h = np.maximum(h, np.where(r < R0, petal, 0))
        h = np.maximum(h, 1.15 * rounded(r, .0017))
    for cx in (0, W / 2, W):
        for side in (1, -1):  # curled tendrils above and below each crossing
            t = np.linspace(0, 1, 34)
            a = -side * math.pi / 2 + side * t * math.tau * 1.25
            r = .0052 * (1 - .75 * t)
            for mir in (1, -1):
                px = cx + mir * (.0046 - .0046 * 0 + r * np.cos(a))
                py = side * .0088 + r * np.sin(a)
                d, s = polyline_dist(x, v, list(zip(px, py)))
                wd = .00135 * (1 - .5 * s)
                h = np.maximum(h, .75 * rounded(d, wd))
            # leaf bud pointing to the belt edge
            lx, ly = x - cx, (v - side * .0115)
            d = (lx / .0017) ** 2 + (ly / .0034) ** 2
            h = np.maximum(h, .85 * np.sqrt(np.clip(1 - d, 0, 1)) * (1 - .35 * np.exp(-(lx / .0003) ** 2)))
    return h


def leaf_relief(a, b, length, width):
    """Five-lobed acanthus: a across, b along (0 at stem, +length at tip)."""
    t = b / length
    env = np.where((t > -.05) & (t < 1), np.sin(np.clip(t * .93 + .05, 0, 1) * math.pi) ** .6, 0)
    lobes = .72 + .28 * np.abs(np.sin(t * math.pi * 3.5 - np.abs(a) / width * 2.2))
    half = width * env * lobes * (1 - .5 * np.clip(t, 0, 1) ** 3)
    q = np.abs(a) / (half + 1e-9)
    h = np.where(q < 1, .55 + .45 * np.clip(1 - q ** 4, 0, 1), 0) * (env > 0)
    h -= .45 * np.exp(-(a / (width * .06)) ** 2) * (h > 0)
    vein = np.abs(np.mod(t * 5 - np.abs(a) / width * 1.8, 1) - .5)
    h -= .22 * np.exp(-(vein / .08) ** 2) * (h > 0) * (q < .85)
    return np.clip(h, 0, 1)


def worley(p, cell, seed):
    rng = np.random.default_rng(seed)
    tab = rng.random((4096, 3))
    q = p / cell
    base = np.floor(q).astype(np.int64)
    best = np.full(len(p), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = base + (dx, dy, dz)
                h = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791) & 4095
                d = np.linalg.norm(q - (c + tab[h]), axis=1)
                best = np.minimum(best, d)
    return best


def displace(me, part):
    """part: index of the source part nearest each vertex (0 body, 1 lid, 2 spout, 3 other)."""
    p, n = coords(me), normals(me)
    x, y, z = p.T
    th = np.arctan2(y, x / SX)
    r = np.hypot(x / SX, y)
    d = np.zeros(len(p))
    groove = np.zeros(len(p))
    body = (part == 0) & (r > .02)
    wall = body & (np.abs(n[:, 2]) < .97)

    # gadroons: 24 rounded ribs with tight valleys, dying out top and bottom
    rib = np.abs(np.sin(12 * th)) ** .45 - .62
    lo = sstep(.0525, .068, z) * (1 - sstep(.0785, .0815, z))
    hi = sstep(.1160, .1190, z) * (1 - sstep(.126, .141, z))
    flute = rib * (lo + hi) * .0052

    # leaves at the handle and spout joins
    du = np.angle(np.exp(1j * (th - math.pi))) * .09
    leaf_h = leaf_relief(du, z - .050, .046, .024) * (np.abs(du) < .04)
    du0 = np.angle(np.exp(1j * th)) * .09
    leaf_s = leaf_relief(du0, .082 - z, .033, .021) * (np.abs(du0) < .04)
    leaves = np.maximum(leaf_h, leaf_s) * wall
    flute *= 1 - sstep(0, .25, leaves)
    d += flute * wall

    # belt: sunk field between two rounded mouldings, arabesque inside
    m = wall & (np.abs(z - BELT_Z) < BELT_H + .006) & (r > .06)
    u, v = th[m] * BELT_R, z[m] - BELT_Z
    inside = 1 - sstep(BELT_H - .0012, BELT_H, np.abs(v))
    orn = arabesque(u, v)
    rail = rounded(np.abs(np.abs(v) - (BELT_H + .0021)), .0024)
    belt = inside * (-.0026 + .0031 * orn) + .0021 * rail
    keep = 1 - np.minimum(1, sstep(0, .2, leaves[m]))
    d[m] += belt * keep
    groove[m] = np.maximum(groove[m], inside * (1 - sstep(.0, .35, orn)) * keep)
    d += leaves * .0029

    # beaded rows on foot and neck
    for zc, rad, cnt, amp in ((.0122, .064, 56, .0016), (.1532, .0428, 36, .0016), (.0045, .0725, 90, .0009)):
        du = (np.mod(th * cnt / math.tau, 1) - .5) * math.tau * rad / cnt
        bead = rounded(np.hypot(du, z - zc), min(.0031, math.pi * rad / cnt * .92))
        d += amp * bead * body
    # pointed arcade engraved round the foot flare and the shoulder
    for z0, z1, rad, cnt, amp in ((.1415, .1485, .047, 32, .0008),):
        sel = wall & (z > z0 - .002) & (z < z1 + .002)
        t = np.clip((z[sel] - z0) / (z1 - z0), 0, 1)
        du = np.abs(np.mod(th[sel] * cnt / math.tau, 1) - .5) * 2
        t = 1 - t
        edge = np.abs(du - (1 - t ** 1.7))
        line = np.exp(-(edge / .11) ** 2)
        mid = np.exp(-(du / .09) ** 2) * sstep(.05, .2, t) * (1 - sstep(.55, .75, t))
        d[sel] += amp * np.maximum(line, mid)

    foot = wall & (z > .0170) & (z < .0385)
    t = np.clip((z[foot] - .0170) / .0215, 0, 1)
    du = np.abs(np.mod(th[foot] * 16 / math.tau, 1) - .5) * 2
    half = .90 * np.clip(1 - t ** 2.2, 0, 1) ** .8 + 1e-6
    q = du / half
    petal = np.where(q < 1, np.sqrt(np.clip(1 - q ** 2, 0, 1)), 0)
    petal -= .55 * np.exp(-((q - .62) / .09) ** 2) * (q < 1)
    dart = rounded((1 - du) * .55, .16) * (t < .55)
    d[foot] += .0017 * np.maximum(petal, .7 * dart) * sstep(0, .12, t)

    # lid: sixteen petals on the dome
    lid = (part == 1) & (z > .1805) & (z < .2030)
    env = sstep(.1805, .185, z) * (1 - sstep(.196, .2030, z))
    d += lid * env * (np.abs(np.sin(8 * th)) ** .4 - .65) * .0034
    fin = (part == 1) & (z > .2150) & (z < .2340)
    d += fin * sstep(.215, .220, z) * (1 - sstep(.229, .234, z)) * (np.abs(np.sin(5 * th + z * 500)) ** .5 - .6) * .0016

    # spout: lip mouldings, two collars and a leaf sheath growing from the body
    sp = np.nonzero(part == 2)[0]
    if len(sp):
        t_all = np.linspace(0, 1, len(SPOUT))
        best = np.full(len(sp), 1e9)
        idx = np.zeros(len(sp), int)
        for k, c in enumerate(SPOUT):
            e = np.linalg.norm(p[sp] - c, axis=1)
            mm = e < best
            best[mm], idx[mm] = e[mm], k
        t = t_all[idx]
        tan = np.gradient(SPOUT, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        up = np.cross(tan, (0, 1, 0))
        rel = p[sp] - SPOUT[idx]
        ang = np.arctan2(rel[:, 1], (rel * up[idx]).sum(1))
        outer = np.linalg.norm(rel, axis=1) > spout_radius(t) - .0022
        col = .0021 * np.exp(-((t - .895) / .011) ** 2) + .0013 * np.exp(-((t - .862) / .006) ** 2)
        col += .0022 * np.exp(-((t - .52) / .010) ** 2) + .0012 * np.exp(-((t - .485) / .006) ** 2)
        col += .0012 * np.exp(-((t - .965) / .012) ** 2)
        ph = np.abs(np.mod(ang * 8 / math.tau, 1) - .5) * 2  # eight pointed leaves
        tip = .47 - .17 * ph ** .8
        inleaf = sstep(0, .012, tip - t)
        rim = np.exp(-((t - tip) / .009) ** 2)
        rib_ = np.exp(-(ph / .10) ** 2) * inleaf
        sheath = .0011 * inleaf + .0010 * rim + .0009 * rib_
        d[sp] += (col + sheath) * outer
        groove[sp] = np.maximum(groove[sp], np.exp(-((t - tip - .022) / .012) ** 2) * outer)

    # hammering: shallow dimples everywhere
    ham = worley(p, .0085, 3)
    d += -.00030 * np.clip(1 - ham * 1.25, 0, 1) + .00008
    p += n * d[:, None]
    me.vertices.foreach_set("co", p.astype(np.float32).ravel())
    me.update()
    return groove


# ------------------------------------------------------------------ build
def build_high():
    body = lathe("body", dense_profile(BODY), 240, SX)
    lid = lathe("lid", dense_profile(LID, .0008), 160)
    spout = make_spout()
    others = make_handle() + make_hinge()
    parts = [body, lid, spout] + others
    trees = []
    for o in (body, lid, spout):
        trees.append([BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())])
    trees.append([BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in others])

    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    for o in bpy.context.scene.objects:
        o.select_set(o in parts)
    bpy.ops.object.join()
    high = body
    high.name = "lamp_high"
    mod = high.modifiers.new("r", "REMESH")
    mod.mode, mod.voxel_size = "VOXEL", VOXEL
    bpy.ops.object.modifier_apply(modifier=mod.name)
    me = high.data

    p = coords(me)
    dist = np.full((len(p), 4), 1.0)
    vecs = [Vector(q) for q in p]
    for k, group in enumerate(trees):
        for tree in group:
            f = tree.find_nearest
            e = np.fromiter((f(v, .012)[3] or 1.0 for v in vecs), float, len(vecs))
            dist[:, k] = np.minimum(dist[:, k], e)
    part = dist.argmin(1)
    # fillet: relax only where two different parts meet
    two = np.sort(dist, axis=1)[:, 1]
    w = 1 - sstep(.0028, .0095, two)
    adj = adjacency(me)
    p = smooth(p, adj, 90, w[:, None])
    p = smooth(p, adj, 3)
    me.vertices.foreach_set("co", p.astype(np.float32).ravel())
    me.update()
    groove = displace(me, part)

    # cavity / edge attributes from mean curvature at two scales
    p, n = coords(me), normals(me)
    s1 = smooth(p, adj, 6)
    s2 = smooth(s1, adj, 30)
    c = ((s1 - p) * n).sum(1) / .00012 * .55 + ((s2 - p) * n).sum(1) / .0006 * .75
    col = np.ones((len(p), 4), np.float32)
    col[:, 0] = np.clip(c, 0, 1)      # concave
    col[:, 1] = np.clip(-c, 0, 1)     # convex
    col[:, 2] = np.clip(groove, 0, 1)  # engraved ground
    me.color_attributes.new("mask", "FLOAT_COLOR", "POINT").data.foreach_set("color", col.ravel())
    for poly in me.polygons:
        poly.use_smooth = True
    return high


def tri_count(me):
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def build_low(high):
    low = high.copy()
    low.data = high.data.copy()
    low.name = low.data.name = "lamp"
    bpy.context.scene.collection.objects.link(low)
    activate(low)
    low.data.color_attributes.remove(low.data.color_attributes["mask"])
    mod = low.modifiers.new("d", "DECIMATE")
    mod.ratio = TRIS / tri_count(low.data)
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in low.data.polygons:
        poly.use_smooth = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0025)
    bpy.ops.object.mode_set(mode="OBJECT")
    return low


def bake(high, low):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    mat = bpy.data.materials.new("brass_antique")
    mat.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(mat)
    nt = mat.node_tree
    target = nt.nodes.new("ShaderNodeTexImage")
    nt.nodes.active = target

    hm = bpy.data.materials.new("bake_src")
    hm.use_nodes = True
    high.data.materials.clear()
    high.data.materials.append(hm)
    h = hm.node_tree
    em = h.nodes.new("ShaderNodeEmission")
    out = h.nodes["Material Output"]
    h.links.new(em.outputs[0], out.inputs["Surface"])
    attr = h.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "mask"
    geo = h.nodes.new("ShaderNodeNewGeometry")

    def run(kind, samples=1):
        img = bpy.data.images.new(kind, RES, RES, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        target.image = img
        sc.cycles.samples = samples
        for o in sc.objects:
            o.select_set(o in (high, low))
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind if kind in ("NORMAL", "AO") else "EMIT", use_selected_to_active=True,
                            cage_extrusion=.0017, max_ray_distance=.005, margin=12, use_clear=True)
        a = np.empty(RES * RES * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(RES, RES, 4)

    low.hide_render = high.hide_render = False
    nrm = run("NORMAL")
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.light_settings.distance = .03
    low.visible_shadow = low.visible_diffuse = False  # the cage must not occlude its source
    ao = run("AO", 48)
    h.links.new(attr.outputs["Color"], em.inputs["Color"])
    mask = run("mask")
    h.links.new(geo.outputs["Position"], em.inputs["Color"])
    pos = run("position")
    return mat, nrm, ao, mask, pos


def noise3(p, scale, seed):
    rng = np.random.default_rng(seed)
    tab = rng.random(65536).astype(np.float32)
    q = p * scale
    i = np.floor(q).astype(np.int64)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)

    def h(a, b, c):
        return tab[((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 65535]

    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                wgt = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) \
                    * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + wgt * h(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz)
    return out


def fbm(p, scale, seed, octs=4):
    s, a, tot = 0, 1.0, 0.0
    for o in range(octs):
        s = s + a * noise3(p, scale * 2 ** o, seed + o)
        tot += a
        a *= .55
    return s / tot


def mix(a, b, t):
    return a + (np.asarray(b, np.float32) - a) * t[..., None]


def save_image(name, rgb, srgb, quality=92):
    a = np.ones((RES, RES, 4), np.float32)
    a[..., :3] = np.clip(rgb, 0, 1)
    img = bpy.data.images.new(name, RES, RES, alpha=False)
    if not srgb:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw = os.path.join(WORK, name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def textures(mat, nrm, ao, mask, pos):
    p = pos[..., :3].astype(float)
    occ = np.clip(ao[..., 0], 0, 1)
    cav, vex, ground = mask[..., 0], mask[..., 1], mask[..., 2]

    blot = fbm(p, 28, 11)
    fine = fbm(p, 190, 21, 3)
    grain = noise3(p, 1500, 31)
    # wear scratches: noise stretched along the direction a hand or cloth travels (round the lamp)
    th = np.arctan2(p[..., 1], p[..., 0])
    rr = np.hypot(p[..., 0], p[..., 1])
    sc = np.zeros(occ.shape)
    for k, (tilt, seed) in enumerate(((.25, 41), (-.55, 47), (1.1, 53))):
        q = np.stack([th * .09 * np.cos(tilt) + p[..., 2] * np.sin(tilt),
                      -th * .09 * np.sin(tilt) + p[..., 2] * np.cos(tilt), rr], -1) * (90, 2600, 60)
        n = noise3(q, 1, seed)
        gate = sstep(.52, .72, noise3(p, 45, seed + 5))
        sc = np.maximum(sc, sstep(.80, .93, n) * gate * (1 - .25 * k))

    grime = np.clip((1 - occ) * 1.7 + cav * 1.15 + ground * .85 + sstep(.50, .80, blot) * .42 - .13, 0, 1)
    grime = np.clip(grime * (.70 + .62 * fine) * (1 - .8 * vex), 0, 1)
    polish = np.clip(vex * 1.15 * occ + sstep(.62, .9, occ) * sstep(.55, .75, fbm(p, 17, 61)) * .35, 0, 1) * (1 - grime)

    brass = np.zeros(p.shape, np.float32) + np.array((.700, .545, .275), np.float32)
    brass = mix(brass, (.530, .355, .150), sstep(.38, .68, blot))           # tarnish clouds
    brass = mix(brass, (.470, .270, .125), sstep(.60, .82, fbm(p, 42, 71)) * .7)  # coppery flush
    brass = mix(brass, (.930, .790, .485), polish)
    brass *= (.93 + .14 * fine + .05 * (grain - .5))[..., None]
    dark = mix(np.zeros(p.shape, np.float32) + np.array((.120, .082, .038), np.float32),
               (.085, .125, .085), sstep(.46, .70, fbm(p, 75, 81)))
    base = mix(brass, dark, sstep(.05, .80, grime))
    base = mix(base, (.96, .82, .52), sc * .45 * (1 - grime))

    rough = .295 + .11 * (blot - .5) + .09 * (fine - .5) + .05 * (grain - .5)
    rough = rough + (.57 - rough) * sstep(.1, .85, grime) - .075 * polish + .10 * sc
    metal = .96 - .44 * sstep(.45, 1.0, grime)

    orm = np.stack([occ * .75 + .25, np.clip(rough, .2, .75), metal], -1)

    # hairline scratches and grain nudge the baked tangent normal
    nm = nrm[..., :3].astype(np.float32) * 2 - 1
    nm[..., 0] += (fbm(p, 420, 91, 2) - .5) * .10
    nm[..., 1] += (fbm(p, 420, 95, 2) - .5) * .10 + sc * .10
    nm /= np.maximum(np.linalg.norm(nm, axis=2), 1e-6)[..., None]

    return save_image("brass_base", base, True), save_image("brass_orm", orm, False), \
        save_image("brass_normal", nm * .5 + .5, False)


def wire(mat, base, orm, normal):
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs[0], out.inputs[0])

    def tex(img):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        return t

    nt.links.new(tex(base).outputs[0], b.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    o = tex(orm)
    nt.links.new(o.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs["Roughness"])
    nt.links.new(sep.outputs[2], b.inputs["Metallic"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex(normal).outputs[0], nm.inputs["Color"])
    nt.links.new(nm.outputs[0], b.inputs["Normal"])
    g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    gn = nt.nodes.new("ShaderNodeGroup")
    gn.node_tree = g
    nt.links.new(sep.outputs[0], gn.inputs[0])


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    high = build_high()
    print("high tris", tri_count(high.data))
    low = build_low(high)
    print("low tris", tri_count(low.data))
    mat, nrm, ao, mask, pos = bake(high, low)
    wire(mat, *textures(mat, nrm, ao, mask, pos))
    bpy.data.objects.remove(high)

    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    vol, com = 0.0, Vector()
    for f in bm.faces:
        a, b, c = (v.co for v in f.verts)
        v = a.dot(b.cross(c)) / 6
        vol += v
        com += (a + b + c) / 4 * v
    bm.free()
    com /= vol
    com.y = 0
    print("centre of mass", tuple(com), "volume", vol)
    p = coords(low.data)
    anchors = {"spout_tip": Vector(SPOUT[-1]), "foot": Vector((0, 0, float(p[:, 2].min())))}
    for v in low.data.vertices:
        v.co -= com
    for name, at in anchors.items():
        e = bpy.data.objects.new(name, None)
        e.empty_display_size = .01
        e.location = at - com
        bpy.context.scene.collection.objects.link(e)
        g = e.location
        print("anchor", name, "gltf", (round(g.x, 4), round(g.z, 4), round(-g.y, 4)))
    print("bounds", (p.min(0) - com).round(4), (p.max(0) - com).round(4))

    raw = os.path.join(WORK, "oil_lamp_raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", export_yup=True, export_tangents=False,
                              export_materials="EXPORT", export_cameras=False, export_lights=False)
    # `optimize` would prune the empties, so run only the steps that are needed
    a_, b_ = os.path.join(WORK, "a.glb"), os.path.join(WORK, "b.glb")
    gt = ["npx", "--yes", "@gltf-transform/cli"]
    for step in (["resize", raw, a_, "--pattern", "*orm*", "--width", "1024", "--height", "1024"],
                 ["webp", a_, b_, "--quality", "76"],
                 ["meshopt", b_, OUT, "--level", "high", "--quantize-normal", "10"]):
        subprocess.run(gt + step, check=True, cwd=ROOT)
    print("glb bytes", os.path.getsize(OUT))


# ------------------------------------------------------------------ previews
def preview(outdir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    raw = os.path.join(WORK, "oil_lamp_raw.glb")
    bpy.ops.import_scene.gltf(filepath=raw)
    sc = bpy.context.scene
    lamp = next(o for o in sc.objects if o.type == "MESH")
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 40
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    nt = w.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs[1].default_value, mr.inputs[2].default_value = -1, 1
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    stops = ((0, (.035, .020, .012)), (.42, (.16, .075, .030)), (.50, (1.25, .62, .24)), (.57, (.50, .33, .30)),
             (.75, (.13, .19, .38)), (1, (.045, .075, .20)))
    while len(cr.elements) < len(stops):
        cr.elements.new(.5)
    for el, (at, c) in zip(cr.elements, stops):
        el.position, el.color = at, (*c, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], mr.inputs[0])
    nt.links.new(mr.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], nt.nodes["Background"].inputs[0])
    sc.world = w

    def look(o, at):
        o.rotation_euler = (Vector(at) - o.location).to_track_quat("-Z", "Y").to_euler()

    for loc, e, size, col in (((.55, -.45, .30), 7, .22, (1, .70, .40)), ((-.6, -.25, .45), 3, .5, (.55, .70, 1)),
                              ((-.2, .55, .25), 6, .15, (1, .55, .25))):
        ld = bpy.data.lights.new("l", "AREA")
        ld.energy, ld.size, ld.color, ld.shape = e, size, col, "DISK"
        lo = bpy.data.objects.new("l", ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        look(lo, (0, 0, 0))
    foot = bpy.data.objects["foot"].location.z
    tip = bpy.data.objects["spout_tip"].location
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, foot - .0005))
    floor = bpy.context.object
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fb = fm.node_tree.nodes["Principled BSDF"]
    fb.inputs["Base Color"].default_value = (.055, .032, .022, 1)
    fb.inputs["Roughness"].default_value = .75
    floor.data.materials.append(fm)

    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    real = lamp.data.materials[0]
    clay = bpy.data.materials.new("clay")
    clay.use_nodes = True
    cb = clay.node_tree.nodes["Principled BSDF"]
    cb.inputs["Base Color"].default_value = (.35, .34, .33, 1)
    cb.inputs["Roughness"].default_value = .6

    def shot(name, loc, at, lens, res=(1000, 700), mat=None):
        lamp.data.materials[0] = mat or real
        cam.location = loc
        cam.data.lens = lens
        look(cam, at)
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.filepath = os.path.join(outdir, f"lamp_{name}.png")
        bpy.ops.render.render(write_still=True)

    views = {
        "34": ((.46, -.58, .30), (.025, 0, .008), 58),
        "side": ((.02, -.98, .08), (.028, 0, .018), 72),
        "spout": ((tip.x + .14, -.20, tip.z + .11), (tip.x - .035, 0, tip.z - .02), 75),
        "belt": ((.10, -.34, .07), (0, -.05, -.005), 90),
        "back": ((-.50, .47, .31), (.005, 0, .005), 60),
        "pov": ((-.06, -.56, .22), (0, 0, 0), 55),
    }
    only = arg("--views")
    for k, (loc, at, lens) in views.items():
        if only is None or k in only.split(","):
            shot(k, loc, at, lens)
    for k in ("34", "side", "back"):
        if only is None or "clay" in only:
            loc, at, lens = views[k]
            shot("clay_" + k, loc, at, lens, mat=clay)


os.makedirs(WORK, exist_ok=True)
if "--no-build" not in argv:
    build()
if arg("--render"):
    preview(arg("--render"))
