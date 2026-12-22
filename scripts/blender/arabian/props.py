"""Instanced desert prop kit: rocks, palms, lantern, brazier, dry plants.

Blender -b --python scripts/blender/arabian/props.py -- [--out FILE] [--tex DIR] [--only a,b] [--no-tex]

Writes the unoptimised GLB (run gltf-transform optimize afterwards) and the tileable maps the
runtime applies by material name. Maps use the glTF UV origin: load them with flipY = false.
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
ap = argparse.ArgumentParser()
ap.add_argument("--out", default=os.path.join(ROOT, "public/models/arabian/desert_props.glb"))
ap.add_argument("--tex", default=os.path.join(ROOT, "public/textures/arabian"))
ap.add_argument("--only", default="")
ap.add_argument("--no-tex", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])

TAU = math.tau


# ---------------------------------------------------------------- noise
def _hash(ix, iy, iz, seed):
    h = (ix * np.uint32(73856093)) ^ (iy * np.uint32(19349663)) ^ (iz * np.uint32(83492791)) ^ np.uint32(seed * 2654435761 % 2**32)
    h = (h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    return (h ^ (h >> np.uint32(16))).astype(np.float32) * np.float32(1 / 2**32)


def vnoise(x, y, z, seed=0):
    """Value noise in -1..1."""
    x, y, z = np.broadcast_arrays(np.float32(x), np.float32(y), np.float32(z))
    fx, fy, fz = np.floor(x), np.floor(y), np.floor(z)
    ix, iy, iz = (a.astype(np.int32).astype(np.uint32) for a in (fx, fy, fz))
    tx, ty, tz = (a * a * (3 - 2 * a) for a in (x - fx, y - fy, z - fz))
    one = np.uint32(1)

    def lerp(a, b, t):
        return a + (b - a) * t

    def plane(k):
        return lerp(lerp(_hash(ix, iy, k, seed), _hash(ix + one, iy, k, seed), tx),
                    lerp(_hash(ix, iy + one, k, seed), _hash(ix + one, iy + one, k, seed), tx), ty)

    return lerp(plane(iz), plane(iz + one), tz) * 2 - 1


def fbm(x, y, z, freq, octaves, seed=0):
    total, amp, norm = 0, 1.0, 0
    for o in range(octaves):
        f = freq * 2.03**o
        total = total + amp * vnoise(x * f, y * f, z * f, seed + o * 17)
        norm += amp
        amp *= 0.52
    return total / norm


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


# ---------------------------------------------------------------- surface nets
def surface_nets(sdf, lo, hi, step):
    axes = [np.arange(lo[i], hi[i] + step, step, dtype=np.float32) for i in range(3)]
    nx, ny, nz = (len(a) for a in axes)
    vol = np.empty((nx, ny, nz), np.float32)
    X, Y = np.meshgrid(axes[0], axes[1], indexing="ij")
    for s in range(0, nz, 12):  # slabs keep memory flat
        z = axes[2][s:s + 12]
        vol[:, :, s:s + 12] = sdf(X[:, :, None], Y[:, :, None], z[None, None, :])
    inside = vol < 0
    cells = (nx - 1, ny - 1, nz - 1)
    acc = np.zeros((np.prod(cells), 3), np.float64)
    cnt = np.zeros(np.prod(cells), np.int32)
    quads = []
    for axis in range(3):
        a = [slice(None)] * 3
        b = [slice(None)] * 3
        a[axis], b[axis] = slice(0, -1), slice(1, None)
        idx = np.argwhere(inside[tuple(a)] != inside[tuple(b)])
        nxt = idx.copy()
        nxt[:, axis] += 1
        va, vb = vol[tuple(idx.T)], vol[tuple(nxt.T)]
        p = np.stack([axes[i][idx[:, i]] for i in range(3)], 1).astype(np.float64)
        p[:, axis] += step * (va / (va - vb))
        u, v = (axis + 1) % 3, (axis + 2) % 3
        keep = (idx[:, u] > 0) & (idx[:, v] > 0) & (idx[:, u] < cells[u]) & (idx[:, v] < cells[v])
        idx, p, va = idx[keep], p[keep], va[keep]
        ring = []
        for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)):
            c = idx.copy()
            c[:, u] -= du
            c[:, v] -= dv
            flat = np.ravel_multi_index(c.T, cells)
            np.add.at(acc, flat, p)
            np.add.at(cnt, flat, 1)
            ring.append(flat)
        q = np.stack(ring, 1)
        q[va >= 0] = q[va >= 0][:, ::-1]
        quads.append(q)
    used = np.flatnonzero(cnt)
    remap = np.full(len(cnt), -1)
    remap[used] = np.arange(len(used))
    return acc[used] / cnt[used, None], remap[np.concatenate(quads)]


# ---------------------------------------------------------------- blender helpers
def material(name, color, rough=0.9, metal=0.0, emit=None, strength=1.0, double=False):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = not double
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m


MATS = {
    "rock": lambda: material("rock", (0.42, 0.22, 0.10)),
    "palm_trunk": lambda: material("palm_trunk", (0.17, 0.10, 0.055)),
    "palm_leaf": lambda: material("palm_leaf", (0.09, 0.14, 0.035), 0.7, double=True),
    "prop_brass": lambda: material("prop_brass", (0.72, 0.46, 0.17), 0.36, 1.0),
    "prop_glass": lambda: material("prop_glass", (0.55, 0.20, 0.04), 0.18, 0.0, (1.0, 0.34, 0.04), 1.8, True),
    "prop_stone": lambda: material("prop_stone", (0.48, 0.32, 0.18), 0.82),
    "prop_iron": lambda: material("prop_iron", (0.045, 0.035, 0.03), 0.55, 0.9),
    "prop_coal": lambda: material("prop_coal", (0.02, 0.012, 0.01), 0.95, 0.0, (1.0, 0.11, 0.006), 1.8),
    "prop_char": lambda: material("prop_char", (0.025, 0.018, 0.015), 0.92),
    "prop_dry": lambda: material("prop_dry", (0.48, 0.33, 0.14), 0.95, double=True),
}


class Mesh:
    """Accumulates parts of one prop: a single object, one primitive per material."""

    def __init__(self):
        self.v, self.f, self.uv, self.m, self.col, self.nrm, self.mats = [], [], [], [], [], [], []

    def add(self, verts, faces, mat, uvs=None, col=None, nrm=None):
        base = len(self.v)
        if mat not in self.mats:
            self.mats.append(mat)
        self.v.extend(tuple(map(float, p)) for p in verts)
        self.col.extend(col if col is not None else [(1, 1, 1)] * len(verts))
        self.nrm.extend(nrm if nrm is not None else [None] * len(verts))
        for i, face in enumerate(faces):
            self.f.append([base + int(k) for k in face])
            self.uv.append(uvs[i] if uvs is not None else [(0, 0)] * len(face))
            self.m.append(self.mats.index(mat))

    def build(self, name, sharp=38):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for n in self.mats:
            me.materials.append(MATS[n]())
        me.polygons.foreach_set("material_index", self.m)
        me.polygons.foreach_set("use_smooth", [True] * len(self.f))
        layer = me.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", np.array([c for face in self.uv for uv in face for c in uv], np.float32))
        attr = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        attr.data.foreach_set("color", np.array([(*c, 1) for c in self.col], np.float32).ravel())
        me.color_attributes.render_color_index = 0
        me.color_attributes.active_color_index = 0
        me.set_sharp_from_angle(angle=math.radians(sharp))
        if any(n is not None for n in self.nrm):
            me.update()
            auto = [v.normal.copy() for v in me.vertices]
            me.normals_split_custom_set_from_vertices(
                [Vector(n).normalized() if n is not None else auto[i] for i, n in enumerate(self.nrm)])
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        return ob


def catmull(pts, sub):
    """Smooth a polyline; a repeated point keeps a hard corner."""
    pts = [np.array(p, float) for p in pts]
    out = []
    for i in range(len(pts) - 1):
        p1, p2 = pts[i], pts[i + 1]
        if np.allclose(p1, p2):
            continue
        p0 = pts[i - 1] if i else p1
        p3 = pts[i + 2] if i + 2 < len(pts) else p2
        for k in range(sub):
            t = k / sub
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    out.append(pts[-1])
    return out


def lathe(mesh, profile, seg, mat, mod=None, phase=0.0, uv_scale=1.0):
    """profile: [(r, z)] bottom to top. mod(theta, r, z) -> radius."""
    rows = len(profile)
    verts, faces, uvs = [], [], []
    dist = [0.0]
    for i in range(1, rows):
        dist.append(dist[-1] + math.dist(profile[i], profile[i - 1]))
    rmax = max(p[0] for p in profile)
    for r, z in profile:
        for s in range(seg):
            th = TAU * s / seg + phase
            rr = mod(th, r, z) if mod else r
            verts.append((rr * math.cos(th), rr * math.sin(th), z))
    for i in range(rows - 1):
        for s in range(seg):
            a, b = i * seg + s, i * seg + (s + 1) % seg
            faces.append((a, b, b + seg, a + seg))
            u0, u1 = (TAU * rmax * k / seg / uv_scale for k in (s, s + 1))
            v0, v1 = dist[i] / uv_scale, dist[i + 1] / uv_scale
            uvs.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    for row, order in ((0, -1), (rows - 1, 1)):
        if profile[row][0] > 1e-4:
            ring = list(range(row * seg, (row + 1) * seg))[::order]
            faces.append(ring)
            uvs.append([(verts[k][0] / uv_scale, verts[k][1] / uv_scale) for k in ring])
    mesh.add(verts, faces, mat, uvs)


def tube(mesh, path, radii, sides, mat, closed=False, col=None, uv=None, cap=True):
    """Sweep a ring along a path with parallel-transport frames. col/uv: fn(i) per ring."""
    path = [Vector(p) for p in path]
    n = len(path)
    radii = [radii] * n if np.isscalar(radii) else radii
    tans = [(path[(i + 1) % n if closed else min(i + 1, n - 1)] - path[(i - 1) % n if closed else max(i - 1, 0)]).normalized()
            for i in range(n)]
    ref = tans[0].orthogonal().normalized()
    verts, cols, faces = [], [], []
    for i in range(n):
        ref = (ref - tans[i] * ref.dot(tans[i])).normalized()
        side = tans[i].cross(ref)
        for s in range(sides):
            th = TAU * s / sides
            verts.append(path[i] + (ref * math.cos(th) + side * math.sin(th)) * radii[i])
            cols.append(col(i) if col else (1, 1, 1))
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            c, d = j * sides + (s + 1) % sides, j * sides + s
            faces.append((a, b, c, d))
    if not closed and cap:
        faces.append(tuple(range(sides))[::-1])
        faces.append(tuple(range((n - 1) * sides, n * sides)))
    uvs = [[uv(f[0] // sides)] * len(f) for f in faces] if uv else None
    mesh.add(verts, faces, mat, uvs, cols)


def bake_ao(ob, distance, floor=0.25):
    """Cycles AO into the vertex colour, lifted so it never crushes to black."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    if not scene.world:
        scene.world = bpy.data.worlds.new("w")
    scene.world.light_settings.distance = distance
    for o in scene.objects:
        o.hide_render = o is not ob
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    data = ob.data.color_attributes["Col"].data
    buf = np.empty(len(data) * 4, np.float32)
    data.foreach_get("color", buf)
    buf = buf.reshape(-1, 4)
    buf[:, :3] = floor + (1 - floor) * np.clip(buf[:, :3], 0, 1)
    data.foreach_set("color", buf.ravel())
    for o in scene.objects:
        o.hide_render = False


def empty(name, parent, loc):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.parent, e.location = parent, loc
    return e


# ---------------------------------------------------------------- rocks
def strata(seed, top, amp):
    """Radius offset by height: hard beds jut, soft beds are undercut."""
    rng = np.random.default_rng(seed)
    zs, vals, z, hard = [], [], -3.5, False
    while z < top + 4:
        thick = rng.uniform(1.0, 2.6) if hard else rng.uniform(0.45, 1.5)
        v = rng.uniform(0.45, 1.0) if hard else -rng.uniform(0.45, 1.0)
        edge = min(0.16, thick * 0.3)
        zs += [z + edge, z + thick - edge]
        vals += [v * amp, v * amp * (0.55 if hard else 1.1)]
        z += thick
        hard = not hard
    return lambda h: np.interp(h, zs, vals).astype(np.float32)


def rock_sdf(seed, columns, scree, height, amp, scale=1.0, hole=None, slabs=(), girth=1.0):
    """columns: (x, y, top, [(z_frac, rx, ry)...], lean_x, lean_y)."""
    beds = strata(seed, height, amp)
    fine = strata(seed + 5, height, amp * 0.18)

    def f(x, y, z):
        x, y, z = np.broadcast_arrays(x, y, z)
        wx = x + 1.7 * scale * fbm(x, y, z, 0.16 / scale, 3, seed + 1)
        wy = y + 1.7 * scale * fbm(x, y, z, 0.16 / scale, 3, seed + 2)
        wz = z + 0.35 * scale * fbm(x, y, z, 0.12 / scale, 2, seed + 3) + 0.035 * x
        d = np.full(x.shape, 1e3, np.float32)
        for cx, cy, top, prof, lx, ly in columns:
            h = [p[0] * top for p in prof]
            rx = np.interp(z, h, [p[1] * girth for p in prof]).astype(np.float32)
            ry = np.interp(z, h, [p[2] * girth for p in prof]).astype(np.float32)
            px, py = wx - cx - lx * z, wy - cy - ly * z
            side = (np.sqrt((px / rx) ** 2 + (py / ry) ** 2) - 1) * np.minimum(rx, ry)
            cap = wz - top - 0.65 * scale * fbm(x, y, z * 0.3, 0.3 / scale, 3, seed + 4)
            d = smin(d, smax(side, cap, 1.3 * scale), 0.7 * scale)
        for cx, cy, cz, ax, ay, az, yaw, tilt in slabs:  # rounded blocks for outcrops
            c, s, ct, st = math.cos(yaw), math.sin(yaw), math.cos(tilt), math.sin(tilt)
            px, py, pz = wx - cx, wy - cy, z - cz
            px, py = c * px + s * py, -s * px + c * py
            px, pz = ct * px + st * pz, -st * px + ct * pz
            k = ((np.abs(px / ax)) ** 3.2 + np.abs(py / ay) ** 3.2 + np.abs(pz / az) ** 3.2) ** (1 / 3.2)
            d = smin(d, (k - 1) * min(ax, ay, az), 0.18 * scale)
        if hole:
            d = smax(d, -hole(wx, wy, wz), 1.1)
        # bedding: offsets fade near the ground so the scree stays smooth
        ledge = np.clip(0.75 + 1.5 * fbm(x, y, z * 0.5, 0.2 / scale, 2, seed + 9), 0.1, 1.4)  # ledges break around the face
        d = d - beds(wz) * ledge - fine(wz * 2.3 + 1.3) * (1.6 - ledge)
        d = d + 1.25 * scale * fbm(wx, wy, z * 0.1, 0.2 / scale, 2, seed + 13)  # buttresses and gullies
        # vertical joints: narrow grooves where a stretched noise field crosses zero
        for freq, width, depth, sd in ((0.2, 0.11, 1.25, 11), (0.55, 0.11, 0.4, 23)):
            n = fbm(wx, wy, z * 0.12, freq / scale, 2, seed + sd)
            d = d + depth * scale * (1 - smooth(0.0, width, np.abs(n)))
        # wind-scoured pockets and grain
        d = d + scale * (0.75 * fbm(x, y, z * 1.6, 0.42 / scale, 3, seed + 31) + 0.08 * fbm(x, y, z * 2, 1.4 / scale, 2, seed + 37))
        # scree apron
        sx, sy, rad, high = scree
        rho = np.sqrt((wx - sx) ** 2 + (wy - sy) ** 2) * (1 + 0.28 * fbm(x, y, 0, 0.12 / scale, 2, seed + 41))
        q = 1 - rho / rad
        hs = np.where(q > 0, high * np.abs(q) ** 1.5, q * 14)  # plunges to -3 past the apron
        rubble = np.maximum(fbm(x, y, z, 0.7 / scale, 2, seed + 43), 0) * 0.8 * scale * smooth(rad * 1.05, rad * 0.75, rho)
        ground = (z - hs - rubble * (rho < rad)) * 0.8
        d = smin(d, ground, 1.3 * scale)
        return np.maximum(d, -3.0 - z)

    return f


def make_rock(name, sdf, lo, hi, step, tris, ao_dist):
    v, q = surface_nets(sdf, lo, hi, step)
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], q.tolist())
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)

    def decimate(count):
        mod = ob.modifiers.new("d", "DECIMATE")
        mod.ratio = min(1.0, count / (2 * len(ob.data.polygons) if len(ob.data.polygons[0].vertices) == 4 else len(ob.data.polygons)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    relax = ob.modifiers.new("s", "SMOOTH")  # melts voxel slivers so decimation leaves no flakes
    relax.factor, relax.iterations = 0.6, 9
    bpy.ops.object.modifier_apply(modifier=relax.name)
    decimate(tris)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, islands = set(), []
    for start in bm.verts:
        if start in seen:
            continue
        stack, island = [start], []
        seen.add(start)
        while stack:
            a = stack.pop()
            island.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        islands.append(island)
    islands.sort(key=len)
    bmesh.ops.delete(bm, geom=[a for i in islands[:-1] for a in i], context="VERTS")
    # the flat underside is never seen
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -2.85 and f.normal.z < -0.7], context="FACES")
    bm.to_mesh(ob.data)
    bm.free()

    me = ob.data
    me.materials.append(MATS["rock"]())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(48))
    uv = me.uv_layers.new(name="UVMap").data  # box projection, 1 tile = 6 m, V follows height
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a, b = ((co.y, co.z), (co.x, co.z), (co.x, co.y))[ax]
            uv[li].uv = (a / 6, b / 6)
    me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    me.color_attributes.render_color_index = 0
    me.color_attributes.active_color_index = 0
    bake_ao(ob, ao_dist)
    mod = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    ob.select_set(False)
    return ob


def spire(name, seed, columns, scree, height, lo, hi, step):
    return make_rock(name, rock_sdf(seed, columns, scree, height, 0.5, girth=1.22), lo, hi, step, 13800, 5.0)


def rock_spire_a():  # tall single needle with a shoulder
    cols = [(0, 0, 29, [(-0.2, 7, 6), (0.12, 5.6, 4.8), (0.45, 3.6, 3.3), (0.62, 4.0, 3.4), (0.8, 2.3, 2.1), (0.9, 3.0, 2.5), (1.05, 1.9, 1.7)], 0.03, 0),
            (-4.8, 1.0, 14, [(-0.3, 4.5, 4), (0.5, 2.8, 2.8), (0.85, 2.3, 2.1), (1.1, 1.6, 1.6)], -0.02, 0)]
    return spire("rock_spire_a", 101, cols, (-1, 0, 11.5, 6.0), 30, (-16, -16, -3.4), (16, 16, 32), 0.17)


def rock_spire_b():  # broad flat-topped butte
    cols = [(1.0, 0, 20, [(-0.2, 10, 7.5), (0.2, 8.0, 5.8), (0.55, 7.0, 5.0), (0.75, 7.6, 5.6), (1.0, 6.6, 4.8)], 0, 0.01),
            (-7.0, -1, 16.5, [(-0.3, 5, 4.5), (0.4, 3.2, 3.2), (0.8, 3.0, 2.8), (1.1, 2.4, 2.4)], -0.03, 0),
            (7.5, 1.5, 9, [(-0.3, 4.5, 4), (0.5, 3.0, 2.8), (1.1, 2.0, 2.0)], 0.04, 0)]
    return spire("rock_spire_b", 207, cols, (0, 0, 14.5, 6.0), 21, (-21, -19, -3.4), (21, 19, 24), 0.19)


def rock_spire_c():  # leaning twin fingers
    cols = [(-2.6, 0, 23, [(-0.2, 5.5, 5), (0.2, 3.8, 3.6), (0.55, 2.4, 2.4), (0.76, 1.7, 1.8), (0.88, 2.8, 2.5), (1.05, 1.9, 1.8)], -0.07, 0),
            (3.4, 0.8, 17, [(-0.3, 5, 4.6), (0.25, 3.5, 3.3), (0.62, 2.2, 2.2), (0.85, 2.5, 2.3), (1.05, 1.7, 1.6)], 0.06, 0.02)]
    return spire("rock_spire_c", 319, cols, (0, 0, 12, 6.5), 24, (-15, -15, -3.4), (15, 15, 26), 0.16)


def rock_arch():
    prof = [(-0.3, 1.25, 1.2), (0.3, 1.0, 1.0), (1.15, 0.9, 0.9)]

    def col(x, y, top, rx, ry):
        return (x, y, top, [(z, rx * a, ry * b) for z, a, b in prof], 0, 0)

    cols = [col(-10.0, 0, 13.5, 3.9, 3.8), col(9.8, 0.4, 11.5, 3.6, 3.5), col(-12.5, 1, 7, 3.0, 3.4), col(12.4, -0.5, 6, 2.8, 3.0)]
    # bridge: rounded blocks spanning the legs, higher to one side so it is not a symmetric ring
    spans = [(-5.5, 0, 14.0, 6.0, 3.0, 3.6, 0.0, -0.2), (1.0, 0.1, 15.0, 7.0, 2.7, 2.9, 0.0, 0.05), (6.8, 0.3, 12.6, 5.4, 2.8, 3.0, 0.0, 0.42),
             (-8.6, 0, 15.6, 3.0, 2.4, 2.2, 0.0, 0.0)]

    def hole(x, y, z):
        zz = z - 2.0
        ang = np.arctan2(zz, x + 0.8)
        wob = 1 + 0.1 * np.sin(ang * 3 + 1.3) + 0.14 * fbm(x, y, z, 0.3, 3, 71)
        k = np.sqrt(((x + 0.8) / 7.6) ** 2 + (zz / np.where(zz > 0, 10.0, 16.0)) ** 2)
        return (k - wob) * 7.0

    sdf = rock_sdf(433, cols, (0, 0, 1.0, 0.1), 18, 0.36, hole=hole, slabs=spans)

    def with_talus(x, y, z):
        d = sdf(x, y, z)
        x, y, z = np.broadcast_arrays(x, y, z)
        for cx in (-10.8, 10.4):
            rho = np.sqrt((x - cx) ** 2 + (y * 0.9) ** 2) * (1 + 0.3 * fbm(x, y, 0, 0.2, 2, 77))
            hs = 3.6 * (1 - rho / 7.0) + np.maximum(fbm(x, y, z, 0.9, 2, 78), 0) * 1.4 * (rho < 6.5)
            d = smin(d, (z - hs) * 0.8, 0.5)
        return np.maximum(d, -3.0 - z)

    return make_rock("rock_arch", with_talus, (-19, -9, -3.4), (19, 9, 21), 0.17, 13800, 5.0)


def outcrop(name, seed, blocks, lo, hi):
    return make_rock(name, rock_sdf(seed, [], (0, 0, 3.6, 0.55), 5, 0.17, 0.36, slabs=blocks), lo, hi, 0.055, 7000, 1.2)


def rock_low_a():
    blocks = [(-0.6, 0, 0.7, 2.4, 1.7, 1.6, 0.3, 0.28), (1.5, 0.5, 0.4, 1.7, 1.3, 1.5, -0.5, -0.38), (0.2, -0.9, 0.2, 1.3, 1.0, 1.0, 0.9, 0.1),
              (-0.9, 0.3, 1.45, 1.4, 1.1, 0.65, 0.1, 0.3)]
    return outcrop("rock_low_a", 541, blocks, (-5, -5, -3.2), (5, 5, 4.2))


def rock_low_b():
    blocks = [(0, 0, 0.3, 2.9, 1.8, 1.1, -0.2, 0.12), (-0.7, 0.2, 1.4, 1.9, 1.3, 0.7, -0.1, 0.2), (1.9, -0.6, 0.5, 1.1, 1.2, 1.9, 0.6, -0.3),
              (-2.3, -0.5, 0.1, 1.0, 0.9, 1.2, 1.1, 0.4)]
    return outcrop("rock_low_b", 653, blocks, (-5, -5, -3.2), (5, 5, 4.2))


# ---------------------------------------------------------------- palms
ROWS, AROUND, TILE = 4, 6, 1.44  # leaf-base lattice shared by trunk relief and bark maps


def leaf_base(u, v):
    """0 in the groove, 1 at the proud lip of each old leaf base."""
    a = np.mod(u * AROUND + v * ROWS, 1)
    b = np.mod(u * AROUND - v * ROWS, 1)
    edge = np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b))
    rise = (a + 1 - b) / 2  # ramps upward inside the diamond, then drops
    return smooth(0, 0.22, edge) * (0.3 + 0.7 * rise)


def rect(u0, v0, u1, v1):
    return lambda s, t: (u0 + (u1 - u0) * s, v0 + (v1 - v0) * t)


GREEN, DRY = rect(0, 0.56, 1, 1), rect(0, 0.12, 1, 0.56)
STEM_UV, DATE_UV = (0.25, 0.06), (0.75, 0.06)


def frond(mesh, rng, origin, az, elev, length, droop, width, uvmap, centre, sway0, segs=12, ao=1.0):
    pts, dirs = [Vector(origin)], []
    e = elev
    for i in range(segs):
        t = i / segs
        e = elev - droop * t**1.6
        d = Vector((math.cos(az) * math.cos(e), math.sin(az) * math.cos(e), math.sin(e)))
        dirs.append(d)
        pts.append(pts[-1] + d * (length / segs))
    dirs.append(dirs[-1])
    side = Vector((-math.sin(az), math.cos(az), 0))
    twist = rng.uniform(-0.35, 0.35)
    fold = rng.uniform(0.3, 0.6)
    verts, cols, nrm = [], [], []
    for i, p in enumerate(pts):
        t = i / segs
        d = dirs[i]
        sd = side.copy()
        up = d.cross(sd).normalized()
        if up.z < 0 and elev < 1.4:
            up = -up
        sd = (sd * math.cos(twist * t) + up * math.sin(twist * t)).normalized()
        w = width * (0.45 + 0.55 * math.sin(math.pi * min(1, t * 0.85 + 0.12)))
        for k, across in enumerate((-1, 0, 1)):
            q = p + sd * (across * w * math.cos(fold)) + up * (abs(across) * w * math.sin(fold))
            verts.append(q)
            cols.append((ao * (0.45 + 0.55 * min(1, t * 1.8)) * (0.85 if k == 1 else 1), sway0 + (1 - sway0) * t**1.3, 0))
            outward = (q - centre).normalized()
            nrm.append((outward * 0.75 + up * 0.45 + Vector((0, 0, 0.2))).normalized())
    faces, uvs = [], []
    for i in range(segs):
        for k in range(2):
            a = i * 3 + k
            faces.append((a, a + 3, a + 4, a + 1))
            uvs.append([uvmap(i / segs, k / 2), uvmap((i + 1) / segs, k / 2),
                        uvmap((i + 1) / segs, (k + 1) / 2), uvmap(i / segs, (k + 1) / 2)])
    mesh.add(verts, faces, "palm_leaf", uvs, cols, nrm)
    stem = pts[: segs - 2]
    tube(mesh, stem, [0.045 * (1 - i / segs) + 0.006 for i in range(len(stem))], 3, "palm_leaf",
         col=lambda i: (ao * 0.8, sway0 + (1 - sway0) * (i / segs) ** 1.3, 0), uv=lambda i: STEM_UV, cap=False)


def trunk(mesh, height, lean, base_r, top_r, bend_az):
    rings = max(2, round(height / (TILE / ROWS / 3)))
    seg = AROUND * 4

    def centre(z):
        t = z / height
        off = lean * t**1.7
        return Vector((off * math.cos(bend_az), off * math.sin(bend_az), z))

    verts, cols, faces, uvs = [], [], [], []
    for i in range(rings + 1):
        z = -0.25 + (height + 0.25) * i / rings
        t = max(z / height, 0)
        r = top_r + (base_r - top_r) * (1 - t) ** 3 + 0.03 * math.sin(t * 23) * t
        r *= 1 + 0.25 * float(smooth(0.93, 1.0, t))  # swollen crown shaft
        c = centre(max(z, 0))
        for s in range(seg):
            h = float(leaf_base(np.float32(s / seg), np.float32(z / TILE)))
            rr = r * (0.88 + 0.27 * h)
            th = TAU * s / seg
            verts.append((c.x + rr * math.cos(th), c.y + rr * math.sin(th), z))
            cols.append(((0.55 + 0.45 * h) * (0.6 + 0.4 * min(1, z * 1.5 + 0.3)), 0.3 * t**2, 0))
    for i in range(rings):
        v0, v1 = ((-0.25 + (height + 0.25) * k / rings) / TILE for k in (i, i + 1))
        for s in range(seg):
            a, b = i * seg + s, i * seg + (s + 1) % seg
            faces.append((a, b, b + seg, a + seg))
            uvs.append([(s / seg, v0), ((s + 1) / seg, v0), ((s + 1) / seg, v1), (s / seg, v1)])
    faces.append(tuple(range(rings * seg, (rings + 1) * seg)))
    uvs.append([(0, 0)] * seg)
    mesh.add(verts, faces, "palm_trunk", uvs, cols)
    return centre(height)


def octa(mesh, c, r, long, uv, col):
    v = [c + Vector(p) for p in ((r, 0, 0), (0, r, 0), (-r, 0, 0), (0, -r, 0), (0, 0, long), (0, 0, -long))]
    f = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    mesh.add(v, f, "palm_leaf", [[uv] * 3] * 8, [col] * 6)


def palm(name, seed, height, lean, bend_az, crown, flen):
    rng = np.random.default_rng(seed)
    m = Mesh()
    top = trunk(m, height, lean, 0.34, 0.2, bend_az)
    centre = top + Vector((0, 0, 0.1))
    for i in range(crown):
        t = (i + 0.5) / crown  # 0 = young upright, 1 = old drooping
        elev = math.radians(82 - 100 * t + rng.uniform(-7, 7))
        droop = math.radians(35 + 75 * t + rng.uniform(-10, 12))
        length = flen * (0.72 + 0.28 * math.sin(math.pi * min(t + 0.15, 1))) * rng.uniform(0.9, 1.1)
        az = i * 2.39996 + rng.uniform(-0.15, 0.15)
        origin = centre + Vector((math.cos(az) * 0.14, math.sin(az) * 0.14, 0.25 * (1 - t)))
        frond(m, rng, origin, az, elev, length, droop, 0.76, GREEN, centre + Vector((0, 0, 0.5)), 0.32, ao=1 - 0.25 * t)
    for i in range(13):  # dry skirt hanging against the trunk
        az = i * TAU / 13 + rng.uniform(-0.2, 0.2)
        origin = centre + Vector((math.cos(az) * 0.2, math.sin(az) * 0.2, -rng.uniform(0.05, 0.45)))
        frond(m, rng, origin, az, math.radians(rng.uniform(-45, -20)), rng.uniform(1.5, 2.5),
              math.radians(rng.uniform(40, 60)), 0.3, DRY, centre - Vector((0, 0, 1.0)), 0.3, segs=8, ao=0.7)
    for i in range(5):  # date clusters on arching stalks
        az = i * TAU / 5 + rng.uniform(-0.4, 0.4)
        out = Vector((math.cos(az), math.sin(az), 0))
        path = [top + out * 0.15, top + out * 0.7 + Vector((0, 0, 0.05)), top + out * 1.05 + Vector((0, 0, -0.35)),
                top + out * 1.12 + Vector((0, 0, -0.8))]
        tube(m, path, 0.022, 3, "palm_leaf", col=lambda i: (0.7, 0.32, 0), uv=lambda i: STEM_UV, cap=False)
        hang = path[-1]
        for _ in range(30):
            d = rng.uniform(0, 1)
            spread = 0.17 * math.sin(math.pi * (0.15 + 0.8 * d))
            c = hang + Vector((rng.normal(0, spread * 0.6), rng.normal(0, spread * 0.6), 0.25 - 0.6 * d))
            octa(m, c, 0.04, 0.062, DATE_UV, (0.55 + 0.45 * d, 0.34, 0))
    return m.build(name, sharp=60)


def palm_a():
    return palm("palm_a", 7, 7.6, 1.1, 0.5, 32, 4.1)


def palm_b():
    return palm("palm_b", 19, 6.2, 1.6, 3.6, 28, 3.7)


def palm_young():
    rng = np.random.default_rng(29)
    m = Mesh()
    top = trunk(m, 0.55, 0.05, 0.36, 0.24, 0)
    for i in range(34):
        t = (i + 0.5) / 34
        az = i * 2.39996 + rng.uniform(-0.2, 0.2)
        frond(m, rng, top + Vector((math.cos(az) * 0.13, math.sin(az) * 0.13, 0)), az,
              math.radians(84 - 62 * t + rng.uniform(-6, 6)), rng.uniform(2.0, 2.7), math.radians(25 + 75 * t), 0.45,
              GREEN, top, 0.05, ao=1 - 0.2 * t)
    return m.build("palm_young", sharp=60)


# ---------------------------------------------------------------- lantern
def ring_path(r, z, n, phase=0.0, mod=None):
    return [((mod(a) if mod else r) * math.cos(a), (mod(a) if mod else r) * math.sin(a), z)
            for a in (TAU * i / n + phase for i in range(n))]


def clip(p, q, x0, x1, y0, y1):
    t0, t1 = 0.0, 1.0
    d = (q[0] - p[0], q[1] - p[1])
    for k, lo, hi in ((0, x0, x1), (1, y0, y1)):
        if abs(d[k]) < 1e-9:
            if not lo <= p[k] <= hi:
                return None
            continue
        a, b = sorted(((lo - p[k]) / d[k], (hi - p[k]) / d[k]))
        t0, t1 = max(t0, a), min(t1, b)
    if t1 - t0 < 1e-3:
        return None
    return [(p[0] + d[0] * t, p[1] + d[1] * t) for t in (t0, t1)]


def star_lattice(x0, x1, y0, y1, cell):
    """Eight-point star strapwork: stars on a square grid joined at their tips."""
    segs = []
    nx, ny = math.ceil((x1 - x0) / cell), math.ceil((y1 - y0) / cell)
    cx0, cy0 = (x0 + x1) / 2 - nx * cell / 2, (y0 + y1) / 2 - ny * cell / 2
    R = cell / 2
    for i in range(nx):
        for j in range(ny):
            cx, cy = cx0 + (i + 0.5) * cell, cy0 + (j + 0.5) * cell
            pts = [(cx + (R if k % 2 == 0 else R * 0.54) * math.cos(k * TAU / 16),
                    cy + (R if k % 2 == 0 else R * 0.54) * math.sin(k * TAU / 16)) for k in range(16)]
            for k in range(16):
                c = clip(pts[k], pts[(k + 1) % 16], x0, x1, y0, y1)
                if c:
                    segs.append(c)
    return segs


def lantern():
    m = Mesh()
    B = "prop_brass"
    # three cast scroll legs
    for i in range(3):
        a = TAU * i / 3 + math.pi / 2
        leg = [(0.05, 0.36), (0.085, 0.30), (0.10, 0.22), (0.14, 0.13), (0.23, 0.075), (0.30, 0.045), (0.335, 0.062),
               (0.325, 0.098), (0.295, 0.10), (0.283, 0.08)]
        pts = catmull(leg, 3)
        radii = list(np.interp(np.linspace(0, 1, len(pts)), [0, 0.35, 0.7, 1], [0.028, 0.035, 0.024, 0.009]))
        tube(m, [(r * math.cos(a), r * math.sin(a), z) for r, z in pts], radii, 8, B)
        lathe_at = (0.287 * math.cos(a), 0.287 * math.sin(a))
        foot = Mesh()
        lathe(foot, [(0.028, 0.0), (0.044, 0.008), (0.04, 0.02), (0.018, 0.035)], 10, B)
        m.add([(x + lathe_at[0], y + lathe_at[1], z) for x, y, z in foot.v], foot.f, B)
        # inner curl bracing the leg to the stem
        brace = catmull([(0.04, 0.20), (0.075, 0.155), (0.125, 0.14), (0.15, 0.165), (0.132, 0.19), (0.112, 0.176)], 3)
        tube(m, [(r * math.cos(a), r * math.sin(a), z) for r, z in brace], 0.009, 5, B)
    # turned column with knops
    column = [(0.02, 0.17), (0.045, 0.19), (0.028, 0.23), (0.06, 0.29), (0.082, 0.33), (0.082, 0.33), (0.072, 0.345), (0.04, 0.37),
              (0.03, 0.45), (0.033, 0.50), (0.055, 0.525), (0.055, 0.525), (0.04, 0.545), (0.027, 0.60), (0.022, 0.74), (0.03, 0.79),
              (0.064, 0.825), (0.07, 0.85), (0.045, 0.885), (0.024, 0.92), (0.02, 1.04), (0.035, 1.07), (0.03, 1.09),
              (0.06, 1.12), (0.14, 1.15), (0.178, 1.163), (0.178, 1.163), (0.182, 1.188), (0.16, 1.195), (0.16, 1.195)]
    lathe(m, [tuple(p) for p in catmull(column, 2)], 18, B)
    # hexagonal body: mouldings, glass, arched frames, star lattice
    R, z0, z1 = 0.165, 1.195, 1.595
    hexv = [(R * math.cos(TAU * k / 6), R * math.sin(TAU * k / 6)) for k in range(6)]
    lathe(m, [(0.155, 1.19), (0.182, 1.195), (0.184, 1.215), (0.162, 1.23)], 6, B)
    lathe(m, [(0.162, 1.575), (0.186, 1.595), (0.2, 1.62), (0.2, 1.62), (0.196, 1.632), (0.15, 1.642)], 6, B)
    for k in range(6):
        x, y = hexv[k]
        post = [(0.011, z0), (0.018, z0 + 0.035), (0.011, z0 + 0.055), (0.0105, z1 - 0.08), (0.017, z1 - 0.06), (0.011, z1 - 0.04), (0.012, z1)]
        p = Mesh()
        lathe(p, post, 8, B)
        m.add([(a + x, b + y, c) for a, b, c in p.v], p.f, B)
        a, b = Vector((*hexv[k], 0)), Vector((*hexv[(k + 1) % 6], 0))
        mid, along = (a + b) / 2, (b - a).normalized()
        normal = Vector((mid.x, mid.y, 0)).normalized()
        half = (b - a).length / 2 - 0.012

        def at(u, z, depth=0.0, mid=mid, along=along, normal=normal):
            return mid + along * u + normal * depth + Vector((0, 0, z))

        g = [at(-half, z0 + 0.03, -0.018), at(half, z0 + 0.03, -0.018), at(half, z1 - 0.025, -0.018), at(-half, z1 - 0.025, -0.018)]
        m.add(g, [(0, 1, 2, 3)], "prop_glass")
        # ogee arch: rises from the springing line to a pointed apex
        spring, apex = z1 - 0.13, z1 - 0.028
        arch = catmull([(-half, spring), (-half * 0.86, spring + 0.052), (-half * 0.45, spring + 0.072), (-half * 0.14, apex - 0.018), (0, apex)], 4)
        arch = arch + [np.array((-u, z)) for u, z in arch[-2::-1]]
        tube(m, [at(u, z, 0.002) for u, z in arch], 0.0075, 5, B)
        tube(m, [at(-half, z0 + 0.034), at(half, z0 + 0.034)], 0.007, 5, B)
        for p0, p1 in star_lattice(-half, half, z0 + 0.04, spring + 0.008, half):
            tube(m, [at(*p0, -0.004), at(*p1, -0.004)], 0.0033, 3, B, cap=False)
        tube(m, [at(-half, spring + 0.008), at(half, spring + 0.008)], 0.0055, 4, B)
        for p0, p1 in (((-half, spring + 0.01), (0, apex - 0.03)), ((half, spring + 0.01), (0, apex - 0.03)), ((0, spring), (0, apex))):
            tube(m, [at(*p0, -0.006), at(*p1, -0.006)], 0.0035, 3, B, cap=False)
    # scalloped crown, ribbed onion cap, finial and ring
    for k in range(6):
        a = TAU * k / 6
        leaf = catmull([(0.188, 1.63), (0.205, 1.67), (0.2, 1.70), (0.213, 1.722)], 4)
        tube(m, [(r * math.cos(a), r * math.sin(a), z) for r, z in leaf], list(np.linspace(0.011, 0.003, len(leaf))), 5, B)
    onion = [(0.14, 1.64), (0.135, 1.665), (0.152, 1.695), (0.158, 1.725), (0.135, 1.762), (0.085, 1.792), (0.042, 1.815), (0.02, 1.84), (0.014, 1.86)]
    lathe(m, [tuple(p) for p in catmull(onion, 3)], 36, B,
          mod=lambda th, r, z: r * (1 - 0.07 * (1 - abs(math.cos(th * 6))) * float(smooth(1.65, 1.70, z))))
    fin = [(0.014, 1.855), (0.028, 1.868), (0.012, 1.882), (0.02, 1.895), (0.008, 1.91), (0.004, 1.925)]
    lathe(m, [tuple(p) for p in catmull(fin, 2)], 12, B)
    tube(m, [(0.026 * math.cos(a), 0, 1.945 + 0.026 * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]], 0.0055, 6, B, closed=True)
    ob = m.build("lantern", sharp=40)
    bake_ao(ob, 0.12, 0.3)
    empty("lantern_light", ob, (0, 0, 1.38))
    return ob


# ---------------------------------------------------------------- brazier
def brazier():
    m = Mesh()
    S = "prop_stone"

    def moulded(pts, seg, mod=None, phase=0.0, sub=3):
        lathe(m, [tuple(p) for p in catmull(pts, sub)], seg, S, mod, phase)

    # octagonal plinth, two stepped mouldings
    moulded([(0.56, -0.05), (0.56, 0.09), (0.56, 0.09), (0.535, 0.115), (0.47, 0.12), (0.47, 0.12), (0.475, 0.155),
             (0.445, 0.19), (0.38, 0.21), (0.38, 0.21), (0.37, 0.24), (0.3, 0.25)], 8, phase=TAU / 16, sub=1)
    moulded([(0.3, 0.24), (0.33, 0.275), (0.31, 0.31), (0.24, 0.33), (0.24, 0.33), (0.23, 0.355)], 32, sub=1)
    # fluted shaft
    moulded([(0.225, 0.35), (0.19, 0.45), (0.165, 0.60), (0.16, 0.75), (0.178, 0.87), (0.2, 0.92)], 64,
            mod=lambda th, r, z: r * (1 - 0.14 * abs(math.sin(th * 8)) ** 0.6 * float(smooth(0.39, 0.45, z) * smooth(0.89, 0.83, z))), sub=2)
    moulded([(0.2, 0.915), (0.245, 0.94), (0.255, 0.965), (0.225, 0.99), (0.19, 1.0), (0.19, 1.0), (0.2, 1.03), (0.25, 1.05)], 32, sub=1)

    # gadrooned underside of the bowl
    moulded([(0.23, 1.04), (0.34, 1.08), (0.45, 1.16), (0.515, 1.26), (0.53, 1.31)], 70,
            mod=lambda th, r, z: r + 0.028 * (abs(math.sin(th * 14)) ** 0.5 - 0.6) * float(smooth(1.05, 1.1, z) * smooth(1.31, 1.25, z)), sub=2)

    moulded([(0.53, 1.305), (0.56, 1.325), (0.54, 1.34), (0.54, 1.34)], 40, sub=1)
    # carved band: two interlaced swept straps with a rosette in each eye
    def bowl_r(z):
        return 0.538 + 0.012 * math.sin(math.pi * (z - 1.34) / 0.16)

    lathe(m, [(bowl_r(z) - 0.006, z) for z in np.linspace(1.338, 1.502, 5)], 48, S)
    for sign in (1, -1):
        pts = []
        for th in np.linspace(0, TAU, 73)[:-1]:
            z = 1.42 + sign * 0.056 * math.sin(th * 9)
            rr = bowl_r(z) + 0.004 + 0.007 * sign * math.cos(th * 9)  # over, then under
            pts.append((rr * math.cos(th), rr * math.sin(th), z))
        tube(m, pts, 0.0135, 5, S, closed=True)
    for k in range(18):
        th = (k + 0.5) * TAU / 18
        out = Vector((math.cos(th), math.sin(th), 0))
        side = Vector((-out.y, out.x, 0))
        boss = Mesh()
        lathe(boss, [(0.031, 0), (0.027, 0.013), (0.015, 0.013), (0.004, 0.029)], 6, S)
        base = out * (bowl_r(1.42) - 0.006) + Vector((0, 0, 1.42))
        m.add([base + side * x + Vector((0, 0, y)) + out * z for x, y, z in boss.v], boss.f, S)
    # rolled lip, then down the inside of the bowl
    moulded([(0.538, 1.5), (0.575, 1.515), (0.605, 1.545), (0.6, 1.58), (0.57, 1.6), (0.53, 1.595), (0.505, 1.57),
             (0.49, 1.52), (0.43, 1.43), (0.3, 1.36), (0.02, 1.34)], 32, sub=2)
    # iron grate: curved bars across the bowl and two hoops with spear points
    I = "prop_iron"
    for k in range(-3, 4):
        x = k * 0.13
        half = math.sqrt(0.49**2 - x * x)
        for swap in (False, True):
            pts = [(x, y, 1.455 + 0.09 * (y / half) ** 2 * (half / 0.49)) for y in np.linspace(-half, half, 7)]
            tube(m, [(p[1], p[0], p[2] + 0.012) if swap else p for p in pts], 0.011, 4, I, cap=False)
    tube(m, ring_path(0.5, 1.56, 32), 0.014, 4, I, closed=True)
    for k in range(14):
        a = TAU * k / 14
        stem = [(r * math.cos(a), r * math.sin(a), z) for r, z in ((0.5, 1.55), (0.505, 1.62), (0.525, 1.66), (0.545, 1.70))]
        tube(m, stem, [0.012, 0.01, 0.022, 0.002], 5, I)
    # coals: a heap of fractured lumps
    rng = np.random.default_rng(5)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
    ico_v = [v.co.copy() for v in bm.verts]
    ico_f = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    for i in range(52):
        rad = 0.43 * math.sqrt((i + 0.5) / 52)
        a = i * 2.39996
        c = Vector((rad * math.cos(a), rad * math.sin(a), 1.475 + 0.13 * (1 - (rad / 0.43) ** 2) + rng.uniform(-0.015, 0.02)))
        s = rng.uniform(0.056, 0.088)
        verts = [c + Vector((p.x, p.y, p.z * 0.7)) * (s * rng.uniform(0.6, 1.3)) for p in ico_v]
        m.add(verts, ico_f, "prop_coal" if i % 5 in (1, 3) else "prop_char")
    ob = m.build("brazier", sharp=34)
    bake_ao(ob, 0.22, 0.25)
    empty("brazier_fire", ob, (0, 0, 1.60))
    return ob


# ---------------------------------------------------------------- dry plants
def shrub():
    rng = np.random.default_rng(11)
    m = Mesh()
    D = "prop_dry"

    def branch(p, d, length, radius, depth):
        pts = [p]
        for i in range(3):
            d = (d + Vector(rng.normal(0, 0.28, 3)) + Vector((0, 0, 0.1))).normalized()
            pts.append(pts[-1] + d * (length / 3))
        h = lambda i: (0.35 + 0.65 * min(1, pts[i].z / 0.6),) * 3
        tube(m, pts, [radius, radius * 0.8, radius * 0.65, radius * 0.45], 3, D, col=h, cap=False)
        if depth:
            for i in (1, 2, 3):
                nd = (d * 0.6 + Vector(rng.normal(0, 0.75, 3))).normalized()
                nd.z = abs(nd.z) * 0.7 + 0.1
                branch(pts[i], nd.normalized(), length * rng.uniform(0.45, 0.7), radius * 0.5, depth - 1)

    for i in range(11):
        a = i * 2.39996
        tilt = rng.uniform(0.25, 1.2)
        branch(Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, -0.03)),
               Vector((math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), math.cos(tilt))),
               rng.uniform(0.32, 0.5), 0.014, 2 if i < 9 else 1)
    return m.build("shrub", sharp=80)


def grass_tuft():
    rng = np.random.default_rng(13)
    m = Mesh()
    for i in range(86):
        a = i * 2.39996 + rng.uniform(-0.3, 0.3)
        r = 0.16 * math.sqrt(rng.uniform())
        base = Vector((r * math.cos(a), r * math.sin(a), -0.02))
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-out.y, out.x, 0)) * rng.uniform(0.004, 0.007)
        length, lean = rng.uniform(0.28, 0.62), rng.uniform(0.15, 0.55)
        verts, cols = [], []
        p = base
        for k in range(5):
            t = k / 4
            w = side * (1 - t**1.5 * 0.92)
            verts += [p - w, p + w]
            cols += [(0.35 + 0.65 * t,) * 3] * 2
            ang = lean + t * t * 1.1
            p = p + (out * math.sin(ang) + Vector((0, 0, math.cos(ang)))) * (length / 4)
        up = [(out * 0.3 + Vector((0, 0, 1))).normalized()] * len(verts)
        m.add(verts, [(k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2) for k in range(4)], "prop_dry", col=cols, nrm=up)
    return m.build("grass_tuft", sharp=80)


# ---------------------------------------------------------------- textures
def save(name, rgb, alpha=None, quality=86):
    """rgb: H x W x 3 in 0..1, row 0 = v 0 in Blender (bottom)."""
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    img.alpha_mode = "STRAIGHT"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    if alpha is not None:
        px[..., 3] = alpha
    img.pixels.foreach_set(px.ravel())
    img.file_format = "WEBP"
    img.filepath_raw = os.path.join(args.tex, name + ".webp")
    img.save(quality=quality)


def tnoise(n, beta, seed, sx=1.0, sy=1.0, lo=1.0, m=None):
    """Tileable spectral noise, unit variance. sx/sy > 1 stretch features along that axis."""
    m = m or n
    white = np.random.default_rng(seed).standard_normal((m, n))
    fy = np.fft.fftfreq(m)[:, None] * m * sy
    fx = np.fft.rfftfreq(n)[None, :] * n * sx
    f = np.sqrt(fx * fx + fy * fy)
    amp = np.where(f >= lo, 1 / np.maximum(f, 1e-6) ** beta, 0)
    out = np.fft.irfft2(np.fft.rfft2(white) * amp, s=(m, n))
    return ((out - out.mean()) / (out.std() + 1e-9)).astype(np.float32)


def normal_from(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-dx, -dy, np.ones_like(height)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def ramp(x, stops):
    xs = [s[0] for s in stops]
    return np.dstack([np.interp(x, xs, [s[1][c] / 255 for s in stops]) for c in range(3)]).astype(np.float32)


def bedded_maps(prefix, seed, beds, contrast, palette, relief=1.1):
    """Weathered sandstone, 1024 px = 6 m; beds repeat exactly in V."""
    n = 1024
    v = (np.arange(n) / n)[:, None] * np.ones((1, n))
    warp = 0.012 * tnoise(n, 2.2, seed, sx=1.5) + 0.0035 * tnoise(n, 1.4, seed + 1)
    rng = np.random.default_rng(seed + 2)
    cuts = np.sort(rng.uniform(0, 1, beds))
    cuts = np.concatenate([[0], cuts, [1]])
    tone = rng.uniform(0, 1, len(cuts) - 1)
    jut = rng.uniform(0, 1, len(cuts) - 1)
    tone[-1], jut[-1] = tone[0], jut[0]
    w = np.mod(v + warp, 1)
    i = np.clip(np.searchsorted(cuts, w, side="right") - 1, 0, len(tone) - 1)
    edge = np.minimum(w - cuts[i], cuts[i + 1] - w)
    edge = np.where((i == 0) & (w - cuts[i] < cuts[i + 1] - w), 1, edge)
    edge = np.where((i == len(tone) - 1) & (cuts[i + 1] - w < w - cuts[i]), 1, edge)
    lam = tnoise(n, 1.0, seed + 3, sx=9, lo=4)
    grain = tnoise(n, 0.35, seed + 4, lo=40)
    mott = tnoise(n, 1.9, seed + 5, lo=2)
    pits = smooth(1.3, 2.5, tnoise(n, 1.1, seed + 6, sx=1.6, lo=12))
    crack = (1 - smooth(0.0, 0.11, np.abs(tnoise(n, 2.0, seed + 7, sy=0.35, lo=3)))) * smooth(0.0, 1.0, tnoise(n, 1.8, seed + 8, lo=3))
    bed_line = 1 - smooth(0.0, 0.006, edge)
    height = (jut[i] * 2.2 * contrast * smooth(0, 0.012, edge) + 0.35 * lam + 0.12 * grain + 0.9 * tnoise(n, 1.7, seed + 9, lo=3)
              - 1.6 * pits - 2.0 * crack - 0.8 * bed_line).astype(np.float32)
    t = np.clip(0.5 + (tone[i] - 0.5) * contrast + 0.14 * mott + 0.05 * lam, 0, 1)
    col = ramp(t, list(zip((0, 0.3, 0.55, 0.8, 1), palette)))
    shade = 1 + 0.07 * grain + 0.04 * lam - 0.22 * pits - 0.3 * crack - 0.16 * bed_line
    save(prefix + "_color", col * shade[..., None])
    save(prefix + "_normal", normal_from(height, relief), quality=90)
    ao = np.clip(1 - 0.35 * pits - 0.5 * crack - 0.3 * bed_line, 0, 1)
    rough = np.clip(0.86 + 0.06 * grain - 0.08 * (tone[i] - 0.5), 0, 1)
    save(prefix + "_orm", np.dstack([ao, rough, np.zeros_like(ao)]))


def bark_maps():
    w, h = 512, 512
    u = (np.arange(w) / w)[None, :] * np.ones((h, 1))
    v = (np.arange(h) / h)[:, None] * np.ones((1, w))
    wu = u + 0.006 * tnoise(w, 1.6, 31)
    wv = v + 0.008 * tnoise(w, 1.6, 32)
    scale = leaf_base(wu, wv)
    fibre = tnoise(w, 0.8, 33, sy=7, lo=6)
    grain = tnoise(w, 0.4, 34, lo=20)
    mott = tnoise(w, 1.8, 35, lo=2)
    height = 5.0 * scale + 0.5 * fibre + 0.25 * grain
    t = np.clip(0.12 + 0.75 * scale + 0.1 * mott + 0.07 * fibre, 0, 1)
    col = ramp(t, [(0, (48, 31, 20)), (0.35, (92, 62, 40)), (0.7, (137, 100, 65)), (1, (176, 140, 96))])
    save("palm_trunk_color", col * (1 + 0.08 * grain)[..., None])
    save("palm_trunk_normal", normal_from(height.astype(np.float32), 1.0), quality=90)
    save("palm_trunk_orm", np.dstack([np.clip(0.45 + 0.6 * scale, 0, 1), np.full_like(scale, 0.9), np.zeros_like(scale)]))


def leaf_maps():
    """Atlas: green pinnate frond (top 44%), dry frond (middle), stem and date swatches (bottom 12%)."""
    W, H = 1024, 1024
    col = np.zeros((H, W, 3), np.float32)
    alpha = np.zeros((H, W), np.float32)
    height = np.zeros((H, W), np.float32)
    rng = np.random.default_rng(41)

    def blade(y0, y1, p0, p1, bend, width, c, lift):
        pad = width + abs(bend) + 2
        xa, xb = int(max(0, min(p0[0], p1[0]) - pad)), int(min(W, max(p0[0], p1[0]) + pad))
        ya, yb = int(max(y0, min(p0[1], p1[1]) - pad)), int(min(y1, max(p0[1], p1[1]) + pad))
        if xa >= xb or ya >= yb:
            return
        X, Y = np.meshgrid(np.arange(xa, xb, dtype=np.float32), np.arange(ya, yb, dtype=np.float32))
        d = np.array(p1, float) - np.array(p0, float)
        L = math.hypot(*d)
        d /= L
        s = ((X - p0[0]) * d[0] + (Y - p0[1]) * d[1]) / L
        q = -(X - p0[0]) * d[1] + (Y - p0[1]) * d[0] - bend * 4 * s * (1 - s)
        sc = np.clip(s, 0, 1)
        half = width * np.minimum(1, sc * 5 + 0.35) * (1 - sc**2.2)
        cover = np.clip(half - np.abs(q) + 0.8, 0, 1) * ((s >= 0) & (s <= 1))
        k = q / np.maximum(half, 0.6)
        shade = (0.82 + 0.3 * sc) * (1 - 0.18 * (k > 0)) * (1 + 0.22 * (np.abs(k) < 0.16))
        m = cover > alpha[ya:yb, xa:xb] * 0 + 0.02
        rgb = (np.array(c, np.float32) / 255) * shade[..., None]
        a = cover[..., None]
        col[ya:yb, xa:xb] = np.where(m[..., None], rgb * a + col[ya:yb, xa:xb] * (1 - a), col[ya:yb, xa:xb])
        alpha[ya:yb, xa:xb] = np.maximum(alpha[ya:yb, xa:xb], cover)
        height[ya:yb, xa:xb] = np.where(m, lift + (1 - np.abs(np.clip(k, -1, 1))) * 3, height[ya:yb, xa:xb])

    def frond_tex(y0, y1, colours, count, width, gap):
        mid = (y0 + y1) / 2
        half = (y1 - y0) / 2 - 4
        for i in range(count):
            for side in (-1, 1):
                if rng.uniform() < gap:
                    continue
                t = (i + rng.uniform(0, 0.8)) / count
                x = 8 + t * (W - 90)
                reach = half * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 0.8 + 0.18))) * rng.uniform(0.88, 1.08)
                forward = reach * (0.45 + 1.0 * t**2) * rng.uniform(0.85, 1.15)
                end = (min(W - 3, x + forward), mid + side * min(half, reach))
                c = colours[rng.integers(len(colours))]
                blade(y0, y1, (x, mid), end, side * rng.uniform(4, 16), width * rng.uniform(0.8, 1.15), c, rng.uniform(0, 2))
        for side in (-1, 0, 1):  # terminal leaflets
            blade(y0, y1, (W - 130, mid), (W - 4, mid + side * 34), side * 5, width, colours[0], 2)
        blade(y0, y1, (-60, mid), (W - 20, mid), 0, 9, (176, 156, 86) if colours[0][1] > colours[0][0] else (150, 112, 70), 4)

    frond_tex(574, 1024, [(104, 136, 52), (122, 152, 60), (88, 120, 50), (142, 160, 64), (164, 168, 72)], 62, 10.5, 0.02)
    frond_tex(124, 572, [(160, 122, 72), (132, 96, 58), (184, 148, 92), (108, 80, 50)], 50, 8.0, 0.12)
    # solid swatches for stems and dates
    g = tnoise(W, 1.2, 43, lo=8, m=100)
    col[0:100, :512] = np.array((150, 122, 66), np.float32) / 255 * (1 + 0.12 * g[:, :512, None])
    col[0:100, 512:] = np.array((168, 82, 26), np.float32) / 255 * (1 + 0.18 * g[:, 512:, None])
    alpha[0:100] = 1
    # bleed leaf colour into transparent texels so mips do not darken at the edges
    filled = alpha > 0.5
    out = col.copy()
    for _ in range(24):
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            grow = ~filled & np.roll(filled, step, axis)
            out[grow] = np.roll(out, step, axis)[grow]
            filled |= grow
    out[~filled] = out[filled].mean(0)
    save("palm_leaf_color", out, alpha, quality=92)
    save("palm_leaf_normal", normal_from(height, 0.22), quality=88)


# ---------------------------------------------------------------- main
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    os.makedirs(args.tex, exist_ok=True)
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    if not args.no_tex:
        bedded_maps("rock", 61, 17, 0.62, [(134, 80, 50), (166, 101, 60), (187, 125, 75), (200, 148, 94), (216, 175, 122)])
        bedded_maps("prop_stone", 83, 5, 0.2, [(150, 114, 78), (172, 136, 96), (190, 154, 112), (202, 170, 128), (214, 186, 146)], relief=0.5)
        bark_maps()
        leaf_maps()
    builders = [rock_spire_a, rock_spire_b, rock_spire_c, rock_arch, rock_low_a, rock_low_b, palm_a, palm_b, palm_young,
                lantern, brazier, shrub, grass_tuft]
    only = args.only.split(",") if args.only else None
    for fn in builders:
        if only and fn.__name__ not in only:
            continue
        ob = fn()
        deps = bpy.context.evaluated_depsgraph_get()
        me = ob.evaluated_get(deps).to_mesh()
        me.calc_loop_triangles()
        zs = [v.co.z for v in me.vertices]
        print(f"PROP {ob.name}: {len(me.loop_triangles)} tris, z {min(zs):.2f}..{max(zs):.2f}, "
              f"size {ob.dimensions.x:.1f}x{ob.dimensions.y:.1f}", flush=True)
        assert len(me.loop_triangles) > 100, ob.name
    bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB", export_apply=True, export_yup=True,
                              export_vertex_color="ACTIVE", export_normals=True, export_texcoords=True,
                              export_cameras=False, export_lights=False, export_image_format="NONE")
    print("WROTE", args.out, os.path.getsize(args.out))


main()
