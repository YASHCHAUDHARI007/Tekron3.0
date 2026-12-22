"""Architectural kit for the Arabian Nights palaces.

Everything is authored in glTF space (metres, Y up, the gate faces +Z) and
converted to Blender's Z-up only when the objects are built. UVs are authored in
metres with v pointing up, then divided by the material's tile size.
"""
import math
import os
import subprocess
import tempfile

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
TEX = os.path.join(ROOT, "public/textures/arabian")
TAU = math.tau

# name: (base colour (linear), metallic, roughness, tile size in metres)
MATS = {
    "sandstone_blocks": ((0.50, 0.30, 0.15), 0.0, 0.86, 4.0),
    "sandstone_plain": ((0.55, 0.36, 0.19), 0.0, 0.8, 2.0),
    "ivory_stone": ((0.78, 0.67, 0.48), 0.0, 0.55, 2.0),
    "glaze_turquoise": ((0.015, 0.24, 0.24), 0.05, 0.2, 2.0),
    "gold_leaf": ((0.76, 0.47, 0.11), 1.0, 0.3, 2.0),
    "bronze_dark": ((0.10, 0.06, 0.03), 0.85, 0.45, 2.0),
    "wood_door": ((0.11, 0.045, 0.018), 0.0, 0.6, 2.0),
    "lattice": ((0.44, 0.27, 0.13), 0.0, 0.78, 1.0),
    "glow_warm": ((0.9, 0.42, 0.11), 0.0, 1.0, 1.0),
    "cloth_banner": ((0.22, 0.012, 0.014), 0.0, 0.9, 1.0),
}


def V(x, y, z):
    return Vector((x, y, z))


UP = V(0, 1, 0)


class Frame:
    """A local wall plane: u along `r`, y along `up`, d out along `n`.

    `batter` leans the face back per metre of height; with `half` set, u is
    scaled by the same amount so four such walls still meet at their corners.
    """

    def __init__(self, o, n, batter=0.0, half=0.0, up=UP):
        self.o, self.n, self.up = Vector(o), Vector(n).normalized(), Vector(up)
        self.r = self.up.cross(self.n).normalized()
        self.batter, self.half = batter, half

    def p(self, u, y, d=0.0):
        if self.batter:
            if self.half:
                u = u * (1 - self.batter * y / self.half)
            d = d - self.batter * y
        return self.o + self.r * u + self.up * y + self.n * d


def around(cx, cz, ang, radius, y=0.0):
    """Frame tangent to a circle, facing outward; ang 0 looks to +Z."""
    n = V(math.sin(ang), 0, math.cos(ang))
    return Frame(V(cx, y, cz) + n * radius, n)


# ------------------------------------------------------------------ 2D shapes
def arch(w, spring, rise=None, kind="point", n=10):
    """Opening outline from the left foot, over the apex, to the right foot.

    w is the widest span, spring the height of the springline, rise the arch
    height above it. 'horse' returns below the springline, 'ogee' flicks the
    apex up in a reverse curve.
    """
    a = w / 2
    rise = max(a * 1.02, a * 1.15 if rise is None else rise)
    c = (rise * rise - a * a) / (2 * a)
    rad = a + c
    t0 = math.pi + (0.32 if kind == "horse" else 0.0)
    t1 = math.atan2(rise, -c)
    left = []
    for i in range(n + 1):
        t = t0 + (t1 - t0) * i / n
        x, y = c + rad * math.cos(t), spring + rad * math.sin(t)
        if kind == "ogee":
            y += 0.24 * a * max(0.0, 1 - abs(x) / (0.55 * a)) ** 2
        left.append((min(x, 0.0), y))
    left[-1] = (0.0, left[-1][1])
    foot = [(left[0][0], 0.0)]
    pts = foot + left
    return pts + [(-x, y) for x, y in reversed(pts[:-1])]


def shift(pts, du, dy):
    return [(u + du, y + dy) for u, y in pts]


def inset(poly, b):
    """Shrink a CCW polygon by b."""
    out = []
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i - 1]
        x, y = poly[i]
        cx, cy = poly[(i + 1) % n]
        l1, l2 = math.hypot(x - ax, y - ay) or 1, math.hypot(cx - x, cy - y) or 1
        n1 = (-(y - ay) / l1, (x - ax) / l1)
        n2 = (-(cy - y) / l2, (cx - x) / l2)
        mx, my = n1[0] + n2[0], n1[1] + n2[1]
        dot = max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1])
        out.append((x + mx / dot * b, y + my / dot * b))
    return out


def inside(pt, poly):
    x, y = pt
    hit = False
    for i in range(len(poly)):
        x1, y1 = poly[i - 1]
        x2, y2 = poly[i]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def densify(loop, step, closed=True):
    out = []
    n = len(loop)
    for i in range(n if closed else n - 1):
        a, b = loop[i], loop[(i + 1) % n]
        k = max(1, math.ceil(math.dist(a, b) / step))
        out += [(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) for j in range(k)]
    if not closed:
        out.append(loop[-1])
    return out


# ------------------------------------------------------------------ builder
class Builder:
    def __init__(self, remap=None):
        self.remap = remap or {}  # per palace material substitutions
        self.data = {}
        self.fires = []
        self.empties = []

    def _d(self, mat):
        mat = self.remap.get(mat, mat)
        return self.data.setdefault(mat, ([], [], []))

    def mesh(self, mat, pts, faces, uvs):
        verts, fs, uv = self._d(mat)
        base = len(verts)
        verts.extend(tuple(p) for p in pts)
        for f, t in zip(faces, uvs):
            fs.append([base + i for i in f])
            uv.extend(t)

    def loft(self, mat, rows, closed=True, uv=None, flip=False):
        """rows[i][j]: j runs along the section, i across. Normal = dj x di."""
        ni, nj = len(rows), len(rows[0])
        m = nj if closed else nj - 1
        if uv is None:
            mid = rows[ni // 2]
            us = [0.0]
            for j in range(m):
                us.append(us[-1] + (mid[(j + 1) % nj] - mid[j]).length)
            vs = [0.0]
            for i in range(1, ni):
                vs.append(vs[-1] + max((rows[i][j] - rows[i - 1][j]).length for j in range(0, nj, max(1, nj // 6))))
            uv = (us, vs)
        us, vs = uv
        faces, uvs = [], []
        for i in range(ni - 1):
            for j in range(m):
                k = (j + 1) % nj
                f = [i * nj + j, i * nj + k, (i + 1) * nj + k, (i + 1) * nj + j]
                t = [(us[j], vs[i]), (us[j + 1], vs[i]), (us[j + 1], vs[i + 1]), (us[j], vs[i + 1])]
                if flip:
                    f, t = f[::-1], t[::-1]
                faces.append(f)
                uvs.append(t)
        self.mesh(mat, [p for r in rows for p in r], faces, uvs)

    def face(self, mat, pts, uvs=None):
        if uvs is None:
            a = pts[1] - pts[0]
            a.normalize()
            nrm = a.cross(pts[-1] - pts[0]).normalized()
            b = nrm.cross(a)
            uvs = [((p - pts[0]).dot(a), (p - pts[0]).dot(b)) for p in pts]
        self.mesh(mat, pts, [list(range(len(pts)))], [uvs])

    # ---- prisms
    def prism(self, mat, fr, poly, d0, d1, b=0.05, back=False):
        """Extrude a CCW (u, y) polygon from d0 to d1 with chamfered arrises."""
        b = min(b, (d1 - d0) * 0.4)
        inn = inset(poly, b) if b else poly
        stack = [(inn, d0), (poly, d0 + b)] if back and b else [(poly, d0)]
        stack += [(poly, d1 - b), (inn, d1)] if b else [(poly, d1)]
        rows = [[fr.p(u, y, d) for u, y in pl] for pl, d in stack]
        per = [0.0]
        for i in range(len(poly)):
            per.append(per[-1] + math.dist(poly[i], poly[(i + 1) % len(poly)]))
        self.loft(mat, rows, uv=(per, [d for _, d in stack]))
        self.face(mat, rows[-1], [(u, y) for u, y in inn])
        if back:
            self.face(mat, rows[0][::-1], [(-u, y) for u, y in inn][::-1])

    def bar(self, mat, fr, u0, y0, u1, y1, d0, d1, b=0.04, back=False):
        self.prism(mat, fr, [(u0, y0), (u1, y0), (u1, y1), (u0, y1)], d0, d1, b, back)

    def slab(self, mat, plan, y0, y1, b=0.08):
        """Plan polygon [(x, z)] counter-clockwise seen from above."""
        fr = Frame((0, 0, 0), (0, 1, 0), up=(0, 0, -1))
        self.prism(mat, fr, [(x, -z) for x, z in plan], y0, y1, b)

    # ---- surfaces of revolution
    def lathe(self, mat, cx, cz, profile, segs=24, rfun=None, phase=0.0, arc=(0.0, TAU)):
        """profile [(r, y)] bottom to top; rfun(theta, y) scales the radius."""
        full = abs(arc[1] - arc[0] - TAU) < 1e-6
        nj = segs if full else segs + 1
        ts = [arc[0] + (arc[1] - arc[0]) * j / segs + phase for j in range(segs + 1)]
        rows = []
        for r, y in profile:
            rows.append([V(cx + r * (rfun(t, y) if rfun else 1) * math.sin(t), y,
                           cz + r * (rfun(t, y) if rfun else 1) * math.cos(t)) for t in ts[:nj]])
        tile = MATS[mat][3]
        rmax = max(r for r, _ in profile)
        circ = max(1, round((arc[1] - arc[0]) * rmax / tile)) * tile
        us = [circ * j / segs for j in range(segs + 1)]
        vs = [profile[0][1]]
        for (r0, y0), (r1, y1) in zip(profile[:-1], profile[1:]):
            vs.append(vs[-1] + math.hypot(r1 - r0, y1 - y0))
        self.loft(mat, rows, closed=full, uv=(us, vs))

    # ---- swept profiles
    def sweep(self, mat, path, profile, closed=True):
        """Moulding along a level path [(x, y, z)] wound so outward = travel x up.

        profile [(out, rise)] runs bottom to top."""
        pts = [Vector(p) for p in path]
        n = len(pts)
        offs = []
        for i in range(n):
            ds = []
            if closed or i > 0:
                ds.append((pts[i] - pts[i - 1]).normalized().cross(UP))
            if closed or i < n - 1:
                ds.append((pts[(i + 1) % n] - pts[i]).normalized().cross(UP))
            if len(ds) == 2:
                offs.append((ds[0] + ds[1]) / max(0.3, 1 + ds[0].dot(ds[1])))
            else:
                offs.append(ds[0])
        rows = [[p + o * out + UP * rise for p, o in zip(pts, offs)] for out, rise in profile]
        us = [0.0]
        for i in range(n if closed else n - 1):
            us.append(us[-1] + (pts[(i + 1) % n] - pts[i]).length)
        vs = [0.0]
        for a, b in zip(profile[:-1], profile[1:]):
            vs.append(vs[-1] + math.dist(a, b))
        self.loft(mat, rows, closed=closed, uv=(us, vs))

    def arch_sweep(self, mat, fr, curve, profile):
        """Moulding following an opening outline. profile [(s, d)]: s outward
        from the opening, d forward, running from the inner edge to the outer."""
        n = len(curve)
        nrm = []
        for i in range(n):
            ds = []
            for a, b in ((i - 1, i), (i, i + 1)):
                if 0 <= a and b < n:
                    tx, ty = curve[b][0] - curve[a][0], curve[b][1] - curve[a][1]
                    ln = math.hypot(tx, ty)
                    if ln > 1e-6:
                        ds.append((-ty / ln, tx / ln))
            if len(ds) == 2:
                k = max(0.45, 1 + ds[0][0] * ds[1][0] + ds[0][1] * ds[1][1])
                nrm.append(((ds[0][0] + ds[1][0]) / k, (ds[0][1] + ds[1][1]) / k))
            else:
                nrm.append(ds[0] if ds else (0, 1))
        rows = [[fr.p(u + nx * s, y + ny * s, d) for (u, y), (nx, ny) in zip(curve, nrm)] for s, d in profile]
        us = [0.0]
        for a, b in zip(curve[:-1], curve[1:]):
            us.append(us[-1] + math.dist(a, b))
        vs = [0.0]
        for a, b in zip(profile[:-1], profile[1:]):
            vs.append(vs[-1] + math.dist(a, b))
        self.loft(mat, rows, closed=False, uv=(us, vs))

    def tube(self, mat, path, radius, sides=8, closed=False, ref=None):
        """Round bar along 3D points; radius may be a list."""
        pts = [Vector(p) for p in path]
        n = len(pts)
        rows = []
        prev = None
        for i in range(n):
            t = (pts[(i + 1) % n if closed else min(i + 1, n - 1)] - pts[i - 1 if closed or i else 0]).normalized()
            if prev is None:
                guess = Vector(ref) if ref else (V(1, 0, 0) if abs(t.x) < 0.9 else V(0, 0, 1))
                a = (guess - t * guess.dot(t)).normalized()
            else:
                a = (prev - t * prev.dot(t)).normalized()
            prev = a
            b = t.cross(a)
            r = radius[i] if isinstance(radius, (list, tuple)) else radius
            rows.append([pts[i] + (a * math.cos(TAU * k / sides) + b * math.sin(TAU * k / sides)) * r
                         for k in range(sides)])
        if closed:
            rows.append(rows[0])
        self.loft(mat, rows)

    # ---- walls and openings
    def wall(self, mat, fr, outer, holes=(), step=2.4):
        """Flat face with cut-outs; `outer` and holes are (u, y) loops."""
        loops = [densify(outer, step)] + [densify(h, step) for h in holes]
        pts, edges = [], []
        for lp in loops:
            s = len(pts)
            pts += lp
            edges += [(s + i, s + (i + 1) % len(lp)) for i in range(len(lp))]
        xs, ys = [p[0] for p in outer], [p[1] for p in outer]
        border = [p for lp in loops for p in lp]
        bx = np.array([p[0] for p in border])
        by = np.array([p[1] for p in border])
        y = min(ys) + step * 0.6
        row = 0
        while y < max(ys) - step * 0.3:
            x = min(xs) + step * (0.6 + 0.5 * (row % 2))
            while x < max(xs) - step * 0.3:
                if (np.min((bx - x) ** 2 + (by - y) ** 2) > (step * 0.35) ** 2 and inside((x, y), outer)
                        and not any(inside((x, y), h) for h in holes)):
                    pts.append((x, y))
                x += step
            y += step * 0.9
            row += 1
        vs, _, fs, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-5)
        used, faces, uvs = {}, [], []
        off = fr.o.dot(fr.r)
        for f in fs:
            c = (sum(vs[i].x for i in f) / len(f), sum(vs[i].y for i in f) / len(f))
            if not inside(c, outer) or any(inside(c, h) for h in holes):
                continue
            faces.append([used.setdefault(i, len(used)) for i in f])
            uvs.append([(vs[i].x + off, vs[i].y + fr.o.y) for i in f])
        self.mesh(mat, [fr.p(vs[i].x, vs[i].y) for i in used], faces, uvs)

    def reveal(self, mat, fr, loop, d0, d1):
        """Inner sides of an opening; loop is the opening outline (left foot
        over the apex to the right foot), closed across the sill."""
        ccw = densify(loop[::-1], 2.4)
        rows = [[fr.p(u, y, d0) for u, y in ccw], [fr.p(u, y, d1) for u, y in ccw]]
        per = [0.0]
        for i in range(len(ccw)):
            per.append(per[-1] + math.dist(ccw[i], ccw[(i + 1) % len(ccw)]))
        self.loft(mat, rows, uv=(per, [d0, d1]))

    def soffit(self, mat, fr, outline, d0, d1):
        """Edge faces joining the two sides of a free standing wall (CCW outline)."""
        rows = [[fr.p(u, y, d1) for u, y in outline], [fr.p(u, y, d0) for u, y in outline]]
        per = [0.0]
        for i in range(len(outline)):
            per.append(per[-1] + math.dist(outline[i], outline[(i + 1) % len(outline)]))
        self.loft(mat, rows, uv=(per, [d1, d0]))

    def panel(self, mat, fr, loop, d):
        self.wall(mat, Frame(fr.p(0, 0, d), fr.n, fr.batter, fr.half), loop[::-1], step=1.8)

    def star_lattice(self, mat, fr, outline, d, cell=0.62, t=0.055, depth=0.1, back=False):
        """Real pierced eight-point star screen clipped to the opening."""
        poly = outline[::-1]
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        cx0, y0 = (min(xs) + max(xs)) / 2, min(ys)
        s = cell * 0.34
        k = s * (math.sqrt(2) - 1)
        star = [(s * math.sqrt(2), 0), (s, k), (s, s), (k, s), (0, s * math.sqrt(2))]
        star += [(-x, y) for x, y in star[-2::-1]]
        star += [(x, -y) for x, y in star[-2:0:-1]]
        h = cell / 2
        segs = [(star[i], star[(i + 1) % len(star)]) for i in range(len(star))]
        tip = s * math.sqrt(2)
        segs += [((tip, 0), (h, 0)), ((0, tip), (0, h)), ((s, s), (h, h)), ((-s, s), (-h, h))]
        segs += [((-h, 0), (-tip, 0)), ((0, -h), (0, -tip)), ((-h, -h), (-s, -s)), ((h, -h), (s, -s))]
        nx = int((max(xs) - min(xs)) / cell / 2) + 1
        ny = int((max(ys) - y0) / cell) + 1
        for i in range(-nx, nx + 1):
            for j in range(ny):
                ou, oy = cx0 + i * cell, y0 + (j + 0.5) * cell
                for a, b in segs:
                    p0, p1 = (ou + a[0], oy + a[1]), (ou + b[0], oy + b[1])
                    i0, i1 = inside(p0, poly), inside(p1, poly)
                    if not i0 and not i1:
                        continue
                    if not (i0 and i1):
                        lo, hi = (p0, p1) if i0 else (p1, p0)
                        for _ in range(7):
                            m = ((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2)
                            lo, hi = (m, hi) if inside(m, poly) else (lo, m)
                        p0, p1 = (p0 if i0 else lo), (p1 if i1 else lo)
                    ln = math.dist(p0, p1)
                    if ln < 0.02:
                        continue
                    ex, ey = (p1[0] - p0[0]) / ln * t * 0.4, (p1[1] - p0[1]) / ln * t * 0.4
                    px, py = -ey * 1.25, ex * 1.25
                    q = [(p0[0] - ex - px, p0[1] - ey - py), (p1[0] + ex - px, p1[1] + ey - py),
                         (p1[0] + ex + px, p1[1] + ey + py), (p0[0] - ex + px, p0[1] - ey + py)]
                    f = [fr.p(u, y, d + depth / 2) for u, y in q]
                    g = [fr.p(u, y, d - depth / 2) for u, y in q]
                    self.face(mat, f, list(q))
                    if back:
                        self.face(mat, g[::-1], list(q)[::-1])
                    for a_, b_ in ((0, 1),):  # the lower flank is the one seen from the ground
                        self.face(mat, [g[a_], g[b_], f[b_], f[a_]], [(0, 0), (ln, 0), (ln, depth), (0, depth)])

    def archivolt(self, fr, curve, width, mat="sandstone_plain", proud=0.2):
        w, p = width, proud
        if w < 0.36:
            prof = [(0, -0.1), (0, p), (w, p * 1.2), (w, -0.05)]
        elif w < 0.6:
            prof = [(0, -0.1), (0, p), (w * 0.55, p * 0.55), (w, p * 1.2), (w, -0.05)]
        else:
            prof = [(0, -0.1), (0, p * 0.7), (w * 0.12, p), (w * 0.34, p), (w * 0.45, p * 0.45), (w * 0.62, p * 0.45),
                    (w * 0.7, p * 1.25), (w * 0.9, p * 1.25), (w, p * 0.8), (w, -0.05)]
        self.arch_sweep(mat, fr, curve, prof)

    def voussoirs(self, fr, curve, s0, s1, d, count, mats=("sandstone_plain", "glaze_turquoise")):
        """Radiating wedge stones on the arched part of an outline."""
        pts = curve[1:-1]
        ln = [0.0]
        for a, b in zip(pts[:-1], pts[1:]):
            ln.append(ln[-1] + math.dist(a, b))

        def at(x):
            i = max(0, min(len(pts) - 2, next((k for k in range(1, len(ln)) if ln[k] >= x), len(ln) - 1) - 1))
            seg = (ln[i + 1] - ln[i]) or 1
            f = (x - ln[i]) / seg
            tx, ty = (pts[i + 1][0] - pts[i][0]) / seg, (pts[i + 1][1] - pts[i][1]) / seg
            return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f), (-ty, tx)

        for k in range(count):
            a, na = at(ln[-1] * k / count + 0.02)
            b, nb = at(ln[-1] * (k + 1) / count - 0.02)
            poly = [(a[0] + na[0] * s0, a[1] + na[1] * s0), (a[0] + na[0] * s1, a[1] + na[1] * s1),
                    (b[0] + nb[0] * s1, b[1] + nb[1] * s1), (b[0] + nb[0] * s0, b[1] + nb[1] * s0)]
            poly.reverse()  # CCW
            if _area(poly) < 0:
                poly.reverse()
            odd = k % 2
            self.prism(mats[odd], fr, poly, -0.05, d + (0.05 if odd == 0 else 0), 0.035)

    def opening(self, fr, o, hole_list):
        """Arched recess. o: u, y, w, spring, rise, kind, depth, fill, trim."""
        kind = o.get("kind", "point")
        w, spring = o["w"], o["spring"]
        curve = shift(arch(w, spring, o.get("rise"), kind, o.get("n", 7 if w > 3 else 4)), o["u"], o["y"])
        hole_list.append(curve[::-1])
        depth = o.get("depth", 0.6)
        fill = o.get("fill", "window")
        self.reveal(o.get("rmat", "sandstone_plain"), fr, curve, 0.0, -depth)
        trim = o.get("trim", min(0.5, w * 0.16))
        if trim:
            self.archivolt(fr, curve, trim, o.get("tmat", "sandstone_plain"), min(0.3, trim * 0.45))
        if o.get("sill", fill in ("window", "lattice")):
            u, y = o["u"], o["y"]
            self.bar("sandstone_plain", fr, u - w / 2 - trim, y - 0.28, u + w / 2 + trim, y, -0.1, 0.34, 0.07)
        if fill == "window":
            self.panel("glow_warm", fr, curve, -depth)
            self.star_lattice("lattice" if o.get("smat") is None else o["smat"], fr, curve, -depth * 0.55,
                              o.get("cell", max(1.2, w / 1.75)))
        elif fill == "blind":
            self.panel("lattice", fr, curve, -depth)
        elif fill == "plain":
            self.panel(o.get("pmat", "sandstone_blocks"), fr, curve, -depth)
        elif fill == "dark":
            self.panel("wood_door", fr, curve, -depth)
        elif fill == "door":
            self.door(fr, curve, o["u"], o["y"], w, -depth, o.get("leaf", "wood_door"))
        return curve

    def door(self, fr, curve, uc, y0, w, d, leaf="wood_door"):
        """Double leaf arched gate with battens, studs, straps and ring pulls."""
        poly = curve[::-1]
        top = max(p[1] for p in poly)

        def width_at(y):
            xs = []
            for i in range(len(poly)):
                (x1, y1), (x2, y2) = poly[i - 1], poly[i]
                if (y1 > y) != (y2 > y):
                    xs.append(x1 + (x2 - x1) * (y - y1) / (y2 - y1))
            return (max(xs) - min(xs)) / 2 if xs else 0

        for side in (-1, 1):
            half = [(p[0], p[1]) for p in curve if (p[0] - uc) * side >= -1e-6]
            foot, head = (uc + side * 0.03, y0), (uc + side * 0.03, top - 0.02)
            half = half + [head, foot] if side < 0 else [foot, head] + half
            clean = []
            for q in half:
                q = (uc + side * max(0.03, (q[0] - uc) * side), q[1])
                if not clean or math.dist(q, clean[-1]) > 0.03:
                    clean.append(q)
            if _area(clean) < 0:
                clean.reverse()
            self.wall(leaf, Frame(fr.p(0, 0, d + 0.12), fr.n, fr.batter, fr.half), clean, step=1.8)
            self.reveal(leaf, fr, clean if _area(clean) < 0 else clean[::-1], d + 0.12, d - 0.05)
        hero = w > 4
        s = w / 8 if hero else w / 4
        rows = max(5, int((top - y0 - 1.0) / 1.05))
        for i in range(rows):
            y = y0 + 0.7 + i * (top - y0 - 1.4) / rows
            half = width_at(y + 0.1) - 0.15
            if half < 0.5:
                continue
            for side in (-1, 1):
                a, b = uc + side * 0.09, uc + side * half
                if i % 3 == 0:
                    tip = (b - side * 0.0, y + 0.02)
                    pl = [(a, y - 0.17), (b - side * 0.55, y - 0.17), (b - side * 0.35, y - 0.28), tip,
                          (b - side * 0.35, y + 0.3), (b - side * 0.55, y + 0.19), (a, y + 0.19)]
                    if side < 0:
                        pl.reverse()
                    self.prism("bronze_dark", fr, pl, d + 0.1, d + 0.24, 0.035)
                n = max(2, int((half - 0.4) / (0.55 * max(0.7, s))))
                for j in range(n):
                    u = uc + side * (0.4 + j * (half - 0.65) / max(1, n - 1))
                    self.boss("gold_leaf", fr, u, y, d + (0.24 if i % 3 == 0 else 0.13), 0.14 * max(0.8, s))
        for side in (-1, 1):  # meeting stile and ring pulls
            self.bar("bronze_dark", fr, uc + side * 0.04 - 0.09 * (side < 0), y0 + 0.05,
                     uc + side * 0.04 + 0.09 * (side > 0), top - 0.25, d + 0.1, d + 0.26, 0.04)
            u, y = uc + side * min(0.75, w * 0.16), y0 + min(2.2, (top - y0) * 0.4)
            self.boss("bronze_dark", fr, u, y, d + 0.11, 0.3 * min(1.2, s + 0.4), 12)
            rr = 0.32 * min(1.3, s + 0.4)
            self.tube("gold_leaf", [fr.p(u + rr * math.cos(t), y - rr * 0.9 + rr * math.sin(t), d + 0.34)
                                    for t in np.linspace(0, TAU, 17)[:-1]], 0.055 * min(1.3, s + 0.5), 6, True)

    def boss(self, mat, fr, u, y, d, r, segs=8):
        rows = []
        for rr, dd in ((r, 0.0), (r * 0.82, r * 0.42), (r * 0.42, r * 0.7), (r * 0.02, r * 0.8)):
            rows.append([fr.p(u + rr * math.cos(TAU * k / segs), y + rr * math.sin(TAU * k / segs), d + dd)
                         for k in range(segs)])
        self.loft(mat, rows)

    # ------------------------------------------------------------ elements
    def merlons(self, mat, fr, u0, u1, y, w=1.7, h=1.8, gap=1.15, depth=0.7, d=0.0):
        """Stepped merlons standing along a wall head."""
        n = max(1, int((u1 - u0 + gap) / (w + gap)))
        pitch = (u1 - u0) / n
        a = w / 2
        for i in range(n):
            c = u0 + pitch * (i + 0.5)
            pl = [(-a, 0), (a, 0), (a, h * 0.45), (a * 0.55, h * 0.45), (a * 0.55, h * 0.72), (0, h),
                  (-a * 0.55, h * 0.72), (-a * 0.55, h * 0.45), (-a, h * 0.45)]
            self.prism(mat, fr, shift(pl, c, y), d - depth, d, 0.09)
            self.face(mat, [fr.p(u, v, d - depth) for u, v in shift(pl, c, y)][::-1])

    def cornice(self, x0, x1, z0, z1, y, s=1.0, mat="sandstone_plain"):
        path = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]
        self.sweep(mat, path, [(0, -1.0 * s), (0.18 * s, -0.95 * s), (0.2 * s, -0.66 * s), (0.34 * s, -0.56 * s),
                               (0.4 * s, -0.3 * s), (0.66 * s, -0.16 * s), (0.66 * s, 0.14 * s),
                               (0.52 * s, 0.24 * s), (0, 0.26 * s), (-0.2, -0.03)])

    def dentils(self, fr, u0, u1, y, pitch=1.9, mat="sandstone_plain"):
        n = max(1, int((u1 - u0) / pitch))
        for i in range(n):
            c = u0 + (u1 - u0) * (i + 0.5) / n
            self.prism(mat, fr, [(c - 0.22, y - 0.42), (c, y - 0.62), (c + 0.22, y - 0.42), (c + 0.22, y),
                                 (c - 0.22, y)], -0.05, 0.3, 0)

    def block(self, cx, cz, w, d, y0, y1, batter=0.02, mat="sandstone_blocks", open_=None, cornice=1.0,
              merlon=True, column=0.45, plinth=True, bands=(), sides="fblr", mmat="sandstone_plain",
              cmat="sandstone_plain", walls="fblr"):
        """A battered wing: four walls (with openings), roof, mouldings, parapet.

        open_ maps 'f','b','l','r' to lists of opening dicts (u from the face
        centre, y from y0)."""
        open_ = open_ or {}
        h = y1 - y0
        spec = {"f": (V(cx, y0, cz + d / 2), (0, 0, 1), w, d), "b": (V(cx, y0, cz - d / 2), (0, 0, -1), w, d),
                "r": (V(cx + w / 2, y0, cz), (1, 0, 0), d, w), "l": (V(cx - w / 2, y0, cz), (-1, 0, 0), d, w)}
        for key, (o, nrm, width, _) in spec.items():
            fr = Frame(o, nrm, batter, width / 2)
            holes = []
            if key in sides:
                for op in open_.get(key, []):
                    self.opening(fr, op, holes)
            a = width / 2
            if key in walls:
                self.wall(mat, fr, [(-a, 0), (a, 0), (a, h), (-a, h)], holes)
        tw, td = w / 2 - batter * h, d / 2 - batter * h
        x0, x1, z0, z1 = cx - tw, cx + tw, cz - td, cz + td
        self.slab("sandstone_plain", [(x0, z1), (x1, z1), (x1, z0), (x0, z0)], y1 - 0.5, y1, 0.05)
        if plinth:
            bw, bd = w / 2, d / 2
            self.sweep("sandstone_plain", [(cx - bw, y0, cz + bd), (cx + bw, y0, cz + bd), (cx + bw, y0, cz - bd),
                                           (cx - bw, y0, cz - bd)],
                       [(0.55, -0.2), (0.55, 0.7), (0.4, 0.85), (0.22, 1.15), (0.18, 1.5), (-0.1, 1.62)])
        for by in bands:
            bw, bd = w / 2 - batter * (by - y0), d / 2 - batter * (by - y0)
            self.sweep("sandstone_plain", [(cx - bw, by, cz + bd), (cx + bw, by, cz + bd), (cx + bw, by, cz - bd),
                                           (cx - bw, by, cz - bd)],
                       [(-0.05, -0.3), (0.16, -0.22), (0.3, -0.04), (0.3, 0.16), (0.1, 0.24), (-0.05, 0.3)])
        if cornice:
            self.cornice(x0, x1, z0, z1, y1, cornice, cmat)
            for key, nrm, c, half in (("f", (0, 0, 1), V(cx, 0, z1), tw), ("r", (1, 0, 0), V(x1, 0, cz), td),
                                      ("l", (-1, 0, 0), V(x0, 0, cz), td)):
                self.dentils(Frame(c, nrm), -half + 0.4, half - 0.4, y1 - 1.0 * cornice)
        if merlon:
            e = 0.45 * cornice
            for nrm, c, half in (((0, 0, 1), V(cx, 0, z1 + e), tw), ((0, 0, -1), V(cx, 0, z0 - e), tw),
                                 ((1, 0, 0), V(x1 + e, 0, cz), td), ((-1, 0, 0), V(x0 - e, 0, cz), td)):
                self.merlons(mmat, Frame(c, nrm), -half - e, half + e, y1 + 0.2 * cornice)
        if column:
            for sx in (-1, 1):
                for sz in (-1, 1):
                    self.colonnette(cx + sx * w / 2, cz + sz * d / 2, y0, y1 - cornice * 0.9, column,
                                    -sx * batter, -sz * batter)

    def colonnette(self, x, z, y0, y1, r, lx=0.0, lz=0.0, mat="sandstone_plain", segs=6):
        """Engaged corner shaft with moulded base and capital, leaning with the wall."""
        h = y1 - y0
        prof = [(1.5, 0), (1.5, 0.6), (1.0, 1.1), (1.0, h - 1.4), (1.3, h - 1.2), (1.05, h - 1.0), (1.55, h - 0.35), (1.55, h)]
        rows = [[V(x + lx * y + r * k * math.sin(TAU * j / segs), y0 + y, z + lz * y + r * k * math.cos(TAU * j / segs))
                 for j in range(segs)] for k, y in prof]
        self.loft(mat, rows)

    def column(self, x, z, y0, h, r, mat="sandstone_plain", segs=6):
        """Free standing column: square-ish base, tapered shaft, muqarnas capital."""
        self.lathe(mat, x, z, [(r * 1.7, y0), (r * 1.7, y0 + r * 0.7), (r * 1.25, y0 + r * 1.2),
                               (r, y0 + r * 1.9), (r * 0.84, y0 + h - r * 3.0), (r * 1.1, y0 + h - r * 2.7),
                               (r * 0.95, y0 + h - r * 2.2), (r * 1.7, y0 + h - r * 0.7), (r * 1.7, y0 + h)], segs)

    def arcade(self, fr, u0, u1, y0, h, bays, thick=0.9, mat="sandstone_plain", col_r=0.36, kind="horse"):
        """Colonnade with pointed arches and a spandrel wall above, seen from both sides."""
        bw = (u1 - u0) / bays
        aw = bw - col_r * 2.4
        rise = aw * 0.58
        spring = h - rise - 1.1
        for i in range(bays + 1):
            p = fr.p(u0 + i * bw, y0, -thick / 2)
            self.column(p.x, p.z, p.y, spring, col_r)
        holes_curve = []
        outline = [(u0 - col_r, y0 + spring)]
        for i in range(bays):
            c = shift(arch(aw, 0, rise, kind, 5), u0 + (i + 0.5) * bw, y0 + spring)[1:-1]
            c = [(u, max(y, y0 + spring)) for u, y in c]
            holes_curve.append(c)
            outline += c
        outline += [(u1 + col_r, y0 + spring), (u1 + col_r, y0 + h), (u0 - col_r, y0 + h)]
        for d, f in ((0.0, fr), (-thick, fr)):
            frame = Frame(f.p(0, 0, d), f.n)
            if d == 0.0:
                self.wall(mat, frame, outline)
            else:
                back = Frame(f.p(0, 0, d), -f.n)
                self.wall(mat, back, [(-u, y) for u, y in outline][::-1])
        self.soffit(mat, fr, outline, 0.0, -thick)
        for c in holes_curve:
            self.archivolt(fr, c, 0.3, mat, 0.12)
        self.bar(mat, fr, u0 - col_r - 0.2, y0 + h - 0.1, u1 + col_r + 0.2, y0 + h + 0.35, -thick - 0.25, 0.3, 0.09, True)

    # ---- roofs
    def finial(self, cx, cz, y, s):
        """Stacked gilt orbs and a crescent."""
        prof = [(0.34, 0), (0.2, 0.25), (0.13, 0.5), (0.42, 0.78), (0.52, 1.02), (0.42, 1.28), (0.1, 1.5), (0.09, 1.8),
                (0.3, 1.96), (0.34, 2.12), (0.28, 2.28), (0.08, 2.42), (0.07, 2.65), (0.2, 2.76), (0.2, 2.9),
                (0.05, 3.05), (0.045, 3.5)]
        self.lathe("gold_leaf", cx, cz, [(r * s, y + h * s) for r, h in prof], 6 if s < 0.8 else 8)
        c, rr = y + 4.05 * s, 0.62 * s
        ts = np.linspace(math.radians(128), math.radians(412), 15)
        self.tube("gold_leaf", [(cx + rr * math.cos(t), c + rr * math.sin(t), cz) for t in ts],
                  [s * (0.015 + 0.15 * math.sin(math.pi * i / 14)) for i in range(15)], 4, ref=(0, 0, 1))

    def bulb(self, cx, cz, y, R, H, mat="glaze_turquoise", ribs=24, rib="gold_leaf", swell=1.0, fin=True, segs=None):
        """Onion dome: lathed double curve with scalloped gores and gilt ribs."""
        ctrl = [(0.86, 0.0), (0.97, 0.07), (1.04 * swell, 0.19), (1.03 * swell, 0.31), (0.93, 0.45), (0.74, 0.58),
                (0.5, 0.69), (0.29, 0.77), (0.16, 0.85), (0.08, 0.93), (0.035, 1.0)]
        prof = _catmull(ctrl, 2 if R > 8 else 1)
        prof = [(r * R, y + h * H) for r, h in prof]
        segs = segs or ribs * (4 if R > 4.5 else 2)

        def scallop(t, _):
            return 1 + (0.05 * (abs(math.sin(ribs * t / 2)) ** 0.55 - 0.7) if ribs else 0)

        self.lathe(mat, cx, cz, prof, segs, scallop)
        if ribs and rib and R > 2.1:
            thick = max(0.05, R * 0.016)
            for i in range(ribs):
                t = TAU * i / ribs
                k = scallop(t, 0)
                pts = [(cx + (r * k + thick * 0.3) * math.sin(t), yy, cz + (r * k + thick * 0.3) * math.cos(t))
                       for r, yy in prof]
                self.tube(rib, pts, [thick * (0.45 + 0.55 * r / R) for r, _ in prof], 4 if R > 8 else 3)
        base = 0.86 * R
        self.lathe("gold_leaf", cx, cz, [(base * 0.98, y - R * 0.05), (base * 1.09, y - R * 0.02),
                                          (base * 1.1, y + R * 0.035), (base * 1.0, y + R * 0.07)], min(48, segs))
        top = y + H
        if fin:
            self.lathe("gold_leaf", cx, cz, [(R * 0.1, top - H * 0.07), (R * 0.12, top - H * 0.02),
                                              (R * 0.04, top + 0.05)], 12)
            self.finial(cx, cz, top, max(0.45, R * 0.19))

    def drum(self, cx, cz, y, r, h, windows=12, mat="sandstone_plain"):
        """Ringed drum carrying a dome, with lit arched windows in proud frames."""
        self.lathe(mat, cx, cz, [(r * 1.13, y), (r * 1.13, y + h * 0.07), (r * 1.04, y + h * 0.1),
                                 (r, y + h * 0.16), (r * 0.97, y + h * 0.78), (r * 1.02, y + h * 0.8),
                                 (r * 1.02, y + h * 0.84), (r * 1.12, y + h * 0.9), (r * 1.12, y + h * 0.96),
                                 (r * 0.96, y + h), (r * 0.8, y + h + 0.05)], max(24, windows * 2),
                   phase=TAU / windows / 2)
        ww = min(TAU * r / windows * 0.5, h * 0.36)
        for i in range(windows):
            a = TAU * i / windows
            fr = around(cx, cz, a, r * 0.995, y + h * 0.2)
            c = arch(ww, h * 0.34, None, "horse", 4)
            self.wall("glow_warm", Frame(fr.p(0, 0, 0.04), fr.n), c[::-1], step=3)
            self.archivolt(fr, c, ww * 0.24, "sandstone_plain", 0.24)
            for u in (-ww / 6, ww / 6):
                self.bar("lattice", fr, u - 0.04, 0, u + 0.04, h * 0.34 + ww * 0.4, 0.02, 0.12, 0.02)
            self.bar("lattice", fr, -ww / 2, h * 0.22, ww / 2, h * 0.22 + 0.08, 0.02, 0.14, 0.02)
            pil = around(cx, cz, a + TAU / windows / 2, r * 0.97, y)
            self.colonnette(pil.o.x, pil.o.z, y + h * 0.12, y + h * 0.8, max(0.12, r * 0.04), segs=8)

    def muqarnas(self, cx, cz, y, r0, r1, height, n, tiers=3, mat="sandstone_plain"):
        """Corbelled stalactite cells flaring from r0 up to r1."""
        th = height / tiers
        for t in range(tiers):
            ra = r0 + (r1 - r0) * t / tiers
            rb = r0 + (r1 - r0) * (t + 1) / tiers
            yy = y + t * th
            self.lathe(mat, cx, cz, [(ra * 0.97, yy), (ra, yy + th * 0.5), (ra * 0.99, yy + th * 0.86),
                                     (rb, yy + th * 0.88), (rb, yy + th)], max(16, n * 2))
            w = TAU * ra / n * 0.8
            for i in range(n):
                fr = around(cx, cz, TAU * (i + 0.5 * (t % 2)) / n, ra * 0.96, yy)
                pl = [(0, th * 0.05), (w * 0.5, th * 0.55), (w * 0.5, th * 0.92), (-w * 0.5, th * 0.92),
                      (-w * 0.5, th * 0.55)]
                self.prism(mat, fr, pl, -0.05, rb - ra * 0.96, 0)

    def balcony(self, cx, cz, y, r, posts=12, mat="sandstone_plain"):
        self.lathe(mat, cx, cz, [(r * 0.7, y - 0.05), (r * 1.04, y), (r * 1.08, y + 0.2), (r * 1.0, y + 0.3),
                                 (0, y + 0.32)], 24)
        for i in range(posts):
            a = TAU * i / posts
            p = around(cx, cz, a, r * 0.95).o
            self.lathe(mat, p.x, p.z, [(0.13, y + 0.25), (0.11, y + 1.3), (0.17, y + 1.45), (0.0, y + 1.8)], 6)
            fr = around(cx, cz, a + TAU / posts / 2, r * 0.95 * math.cos(math.pi / posts), y)
            hw = r * 0.95 * math.sin(math.pi / posts) - 0.1
            self.star_lattice("lattice", fr, shift([(-hw, 0), (-hw, 0.8), (hw, 0.8), (hw, 0)], 0, 0.4), 0.0,
                              1.2, 0.09, back=True)
            self.bar(mat, fr, -hw - 0.05, 1.18, hw + 0.05, 1.34, -0.1, 0.1, 0.03, True)
            self.bar(mat, fr, -hw - 0.05, 0.28, hw + 0.05, 0.44, -0.1, 0.1, 0.03, True)

    def kiosk(self, cx, cz, y, r, h, n=8, dome="glaze_turquoise", mat="sandstone_plain", ribs=16):
        """Open domed pavilion (chhatri)."""
        self.lathe(mat, cx, cz, [(r * 1.18, y), (r * 1.18, y + 0.3), (r * 1.05, y + 0.5), (0, y + 0.55)], n * 2,
                   phase=math.pi / n)
        cr = max(0.14, r * 0.09)
        side = 2 * r * math.sin(math.pi / n)
        aw = side - cr * 2
        for i in range(n):
            a = TAU * (i + 0.5) / n
            self.column(cx + r * math.sin(a), cz + r * math.cos(a), y + 0.5, h * 0.66, cr, mat, 8)
            fr = around(cx, cz, TAU * i / n, r * math.cos(math.pi / n), y + 0.5 + h * 0.66)
            c = arch(aw, 0, aw * 0.62, "horse", 4)
            top = h * 0.34
            hs = side / 2
            outline = [(-hs, 0)] + [(u, max(0, v)) for u, v in c[1:-1]] + [(hs, 0), (hs, max(top, aw * 0.8)),
                                                                          (-hs, max(top, aw * 0.8))]
            fo = Frame(fr.p(0, 0, cr * 0.7), fr.n)
            self.wall(mat, fo, outline)
            self.archivolt(fo, c[1:-1], 0.16, mat, 0.08)
            self.soffit(mat, fo, outline, 0.0, -cr * 1.4)
            self.wall(mat, Frame(fr.p(0, 0, -cr * 0.7), -fr.n), [(-u, v) for u, v in outline][::-1])
        ty = y + 0.5 + h * 0.66 + max(h * 0.34, aw * 0.8)
        ri = r + cr
        self.lathe(mat, cx, cz, [(ri, ty - 0.3), (ri * 1.3, ty - 0.05), (ri * 1.32, ty + 0.14), (ri * 1.0, ty + 0.3),
                                 (ri * 0.88, ty + 0.75), (ri * 0.8, ty + 0.8)], n * 2, phase=math.pi / n)
        self.bulb(cx, cz, ty + 0.75, r * 1.0, r * 1.75, dome, ribs)
        return ty

    def minaret(self, cx, cz, y0, h, r, dome="glaze_turquoise"):
        """Slender tower: octagonal foot, fluted shaft, two muqarnas balconies, lantern."""
        foot = h * 0.16
        self.lathe("sandstone_blocks", cx, cz, [(r * 1.7, y0 - 0.3), (r * 1.55, y0 + foot)], 8, phase=math.pi / 8)
        self.lathe("sandstone_plain", cx, cz, [(r * 1.86, y0 - 0.2), (r * 1.86, y0 + 0.8), (r * 1.7, y0 + 1.2)], 8,
                   phase=math.pi / 8)
        self.lathe("sandstone_plain", cx, cz, [(r * 1.55, y0 + foot - 0.2), (r * 1.75, y0 + foot + 0.2),
                                                (r * 1.75, y0 + foot + 0.6), (r * 1.2, y0 + foot + 1.3),
                                                (r * 1.12, y0 + foot + 1.6)], 32)
        for i in range(8):
            fr = around(cx, cz, TAU * i / 8, r * 1.63 * math.cos(math.pi / 8), y0 + foot * 0.3)
            c = arch(r * 0.62, foot * 0.34, None, "point", 4)
            self.wall("lattice", Frame(fr.p(0, 0, 0.05), fr.n), c[::-1], step=3)
            self.archivolt(fr, c, r * 0.16, "sandstone_plain", 0.16)

        def flute(t, _):
            return 1 + 0.06 * (abs(math.sin(8 * t)) ** 0.5 - 0.65)

        y1, y2 = y0 + h * 0.56, y0 + h * 0.76
        self.lathe("sandstone_blocks", cx, cz, [(r * 1.1, y0 + foot + 1.5), (r * 0.9, y1 - 2.6)], 64, flute)
        for frac in (0.3, 0.42):
            yy = y0 + h * frac
            k = r * (1.1 - 0.2 * (yy - y0 - foot) / (y1 - y0 - foot))
            self.lathe("glaze_turquoise", cx, cz, [(k * 1.04, yy - 0.5), (k * 1.08, yy), (k * 1.04, yy + 0.5)], 48)
            for s in (-0.62, 0.62):
                self.lathe("gold_leaf", cx, cz, [(k * 1.03, yy + s - 0.16), (k * 1.13, yy + s),
                                                 (k * 1.03, yy + s + 0.16)], 32)
        self.muqarnas(cx, cz, y1 - 2.7, r * 0.92, r * 1.55, 2.7, 12)
        self.balcony(cx, cz, y1, r * 1.65)
        self.lathe("sandstone_plain", cx, cz, [(r * 0.8, y1 + 0.3), (r * 0.72, y2 - 2.0)], 16)
        for i in range(8):
            fr = around(cx, cz, TAU * i / 8, r * 0.77, y1 + 1.9)
            c = arch(r * 0.4, (y2 - y1) * 0.32, None, "horse", 3)
            self.wall("glow_warm", Frame(fr.p(0, 0, 0.02), fr.n), c[::-1], step=3)
            self.bar("lattice", fr, -0.035, 0, 0.035, (y2 - y1) * 0.32 + r * 0.22, 0.02, 0.09, 0)
            for f in (0.35, 0.75):
                v = (y2 - y1) * 0.32 * f
                self.bar("lattice", fr, -r * 0.2, v, r * 0.2, v + 0.06, 0.02, 0.1, 0)
            self.archivolt(fr, c, r * 0.13, "sandstone_plain", 0.14)
        self.muqarnas(cx, cz, y2 - 2.0, r * 0.73, r * 1.2, 2.0, 12)
        self.balcony(cx, cz, y2, r * 1.28, 12)
        ty = self.kiosk(cx, cz, y2 + 0.3, r * 0.78, h * 0.13, 8, dome, ribs=16)
        return ty

    def brazier(self, x, y, z, s=1.0):
        """Carved stone pedestal with a bronze fire bowl; registers the flame."""
        self.lathe("sandstone_plain", x, z, [(0.85 * s, y), (0.85 * s, y + 0.25 * s), (0.62 * s, y + 0.42 * s),
                                             (0.7 * s, y + 0.58 * s), (0.42 * s, y + 0.8 * s),
                                             (0.3 * s, y + 1.55 * s), (0.5 * s, y + 1.72 * s),
                                             (0.5 * s, y + 1.85 * s), (0.32 * s, y + 1.95 * s)], 12)

        def lobes(t, _):
            return 1 + 0.07 * (abs(math.sin(6 * t)) - 0.6)

        self.lathe("bronze_dark", x, z, [(0.25 * s, y + 1.9 * s), (0.6 * s, y + 2.1 * s), (0.94 * s, y + 2.45 * s),
                                         (1.02 * s, y + 2.78 * s)], 24, lobes)
        self.lathe("gold_leaf", x, z, [(1.0 * s, y + 2.74 * s), (1.12 * s, y + 2.82 * s), (1.08 * s, y + 2.94 * s),
                                       (0.9 * s, y + 2.9 * s), (0.86 * s, y + 2.68 * s)], 24)
        self.lathe("glow_warm", x, z, [(0.88 * s, y + 2.66 * s), (0.45 * s, y + 2.78 * s), (0.0, y + 2.84 * s)], 16)
        self.fires.append((x, y + 2.85 * s, z))

    def banner(self, x, z, y0, pole, width=2.6, drop=6.5, yaw=0.0):
        """Pole, crossbar and a hanging swallow-tailed cloth (v runs from the bar)."""
        self.lathe("bronze_dark", x, z, [(0.28, y0), (0.3, y0 + 0.3), (0.14, y0 + 0.7), (0.09, y0 + pole)], 8)
        self.lathe("gold_leaf", x, z, [(0.09, y0 + pole - 0.1), (0.24, y0 + pole + 0.15), (0.1, y0 + pole + 0.4),
                                       (0.06, y0 + pole + 0.7), (0.0, y0 + pole + 1.1)], 8)
        fr = around(x, z, yaw, 0.14, y0 + pole - 0.35)
        self.tube("gold_leaf", [fr.p(-width / 2 - 0.25, 0), fr.p(width / 2 + 0.25, 0)], 0.08, 6)
        nx, ny = 8, 16
        rows, us, vs = [], [], []
        for i in range(ny, -1, -1):
            v = i / ny
            row = []
            for j in range(nx + 1):
                u = j / nx - 0.5
                length = drop * (1 - 0.2 * max(0, 1 - abs(u) * 2) ** 1.2)
                fold = 0.16 * math.sin(u * 13 + v * 2) * (0.25 + v) + 0.1 * v * v
                row.append(fr.p(u * width * (1 - 0.04 * math.sin(v * 3)), -v * length - 0.06, fold))
            rows.append(row)
        uv = ([j / nx for j in range(nx + 1)], [1 - i / ny for i in range(ny, -1, -1)])
        self.loft("cloth_banner", rows, closed=False, uv=uv)

    def stairs(self, cx, z0, w0, w1, rise=0.25, tread=0.55, steps=16, land=1.5):
        """Flared entrance flight falling from y=0 at z0; solid down to y=-6."""
        for i in range(steps):
            top = -rise * i
            a = w0 / 2 + (w1 - w0) / 2 * (i / max(1, steps - 1)) ** 1.8
            zf = z0 + land + tread * i
            back = z0 - 2.5
            front = [(cx + a * t, zf + 1.1 * (1 - t * t) * (0.4 + i / steps)) for t in np.linspace(-1, 1, 9)]
            plan = [(cx - a, back)] + [(cx - a, zf - 0.3)] + front[1:-1] + [(cx + a, zf - 0.3), (cx + a, back)]
            self.slab("sandstone_plain", plan, max(-7.8, top - 1.2), top, 0.07)
        for side in (-1, 1):  # stepped cheek walls with lamp posts
            for k in range(3):
                za = z0 + land + tread * steps * k / 3
                zb = z0 + land + tread * steps * (k + 1) / 3 + 0.6
                xa = cx + side * (w0 / 2 + (w1 - w0) / 2 * ((k + 0.5) / 3) ** 1.8 + 0.9)
                top = 1.5 - rise * steps * k / 3
                self.slab("sandstone_blocks", [(xa - 0.8, zb), (xa + 0.8, zb), (xa + 0.8, za - 0.5),
                                               (xa - 0.8, za - 0.5)], -7.8, top, 0.1)
                self.slab("sandstone_plain", [(xa - 1.0, zb + 0.2), (xa + 1.0, zb + 0.2), (xa + 1.0, za - 0.6),
                                              (xa - 1.0, za - 0.6)], top, top + 0.35, 0.1)
                if k == 2:
                    self.lathe("sandstone_plain", xa, zb - 0.5, [(0.5, top + 0.3), (0.3, top + 0.7), (0.45, top + 1.1),
                                                             (0.5, top + 1.4), (0.2, top + 1.7), (0.0, top + 2.0)], 10)

    def foundation(self, x0, x1, z0, z1):
        """Battered platform from y=-6 up to the floor."""
        for y0, y1, g in ((-7.8, -3.6, 2.6), (-3.6, 0.0, 1.0)):
            plan = [(x0 - g, z1 + g * 0.5), (x1 + g, z1 + g * 0.5), (x1 + g, z0 - g), (x0 - g, z0 - g)]
            self.slab("sandstone_blocks", plan, y0, y1 - 0.02, 0.2)
            self.sweep("sandstone_plain", [(x, y1, z) for x, z in plan],
                       [(0, -0.6), (0.22, -0.5), (0.34, -0.2), (0.34, 0.02), (0, 0.04), (-0.35, -0.04)])

    # ------------------------------------------------------------ output
    def tris(self):
        return sum(sum(len(f) - 2 for f in d[1]) for d in self.data.values())


def _area(p):
    return sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2


def _catmull(pts, sub):
    out = []
    for i in range(len(pts) - 1):
        p0, p1 = pts[max(0, i - 1)], pts[i]
        p2, p3 = pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for s in range(sub):
            t = s / sub
            out.append(tuple(0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                                    + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3) for k in (0, 1)))
    out.append(pts[-1])
    return out


# ------------------------------------------------------------------ Blender side
def bl(p):
    return (p[0], -p[2], p[1])


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    color, metal, rough, _ = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if name == "glow_warm":
        b.inputs["Base Color"].default_value = (0.05, 0.02, 0.005, 1)
        b.inputs["Emission Color"].default_value = (1.0, 0.46, 0.13, 1)
        b.inputs["Emission Strength"].default_value = 1.3
    m.use_backface_culling = name != "cloth_banner"
    return m


def make_object(mat, data, name, origin=(0, 0, 0)):
    verts, faces, uvs = data
    me = bpy.data.meshes.new(name)
    o = Vector(origin)
    me.from_pydata([bl(Vector(v) - o) for v in verts], [], faces)
    uv = me.uv_layers.new(name="UVMap")
    tile = MATS[mat][3]
    flat = np.round(np.array(uvs, np.float32).ravel() / tile * 256) / 256  # coarse steps compress far better
    uv.data.foreach_set("uv", flat)
    me.materials.append(material(mat))
    me.validate(clean_customdata=False)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(38))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bake_ao(objs, ground=-1.0, rays=20, reach=7.0):
    """Ray-cast ambient occlusion into a corner colour attribute (grey, 1 = open)."""
    verts, polys = [], []
    for o in objs:
        base = len(verts)
        mw = o.matrix_world
        verts += [mw @ v.co for v in o.data.vertices]
        if o.data.materials[0].name != "cloth_banner":
            polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    base = len(verts)
    verts += [Vector((-300, -300, ground)), Vector((300, -300, ground)), Vector((300, 300, ground)),
              Vector((-300, 300, ground))]
    polys.append([base, base + 1, base + 2, base + 3])
    tree = BVHTree.FromPolygons(verts, polys)
    ga = math.pi * (3 - math.sqrt(5))
    dirs = []
    for i in range(rays):  # cosine weighted hemisphere
        r = math.sqrt((i + 0.5) / rays)
        dirs.append((r * math.cos(i * ga), r * math.sin(i * ga), math.sqrt(1 - r * r)))
    for o in objs:
        me = o.data
        mw = o.matrix_world
        cache = {}
        cols = np.ones((len(me.loops), 4), np.float32)
        normals = [Vector(n.vector) for n in me.corner_normals]
        for p in me.polygons:
            centre = mw @ p.center
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                n = normals[li]
                key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                val = cache.get(key)
                if val is None:
                    co = mw @ me.vertices[vi].co
                    pull = centre - co
                    start = co + pull.normalized() * min(0.12, pull.length * 0.3) + n * 0.04
                    t = n.orthogonal().normalized()
                    b = n.cross(t)
                    occ = 0.0
                    for dx, dy, dz in dirs:
                        hit = tree.ray_cast(start, t * dx + b * dy + n * dz, reach)
                        if hit[0] is not None:
                            occ += 1 - 0.6 * hit[3] / reach
                    val = cache[key] = round(max(0.14, 1 - 0.95 * occ / rays) * 32) / 32
                cols[li, :3] = val
        attr = me.color_attributes.new("ao", 'FLOAT_COLOR', 'CORNER')
        attr.data.foreach_set("color", cols.ravel())
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = 0


def empty(name, pos, parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = bl(pos)
    e.empty_display_size = 0.5
    e.parent = parent
    return e


LIFT = 1.8  # floor height above the dune line; foundations still reach y = -6


def build(builder, rings=()):
    """Turn a Builder (plus rotating rings) into scene objects with AO."""
    for d in builder.data.values():
        d[0][:] = [(x, y + LIFT, z) for x, y, z in d[0]]
    builder.fires[:] = [(x, y + LIFT, z) for x, y, z in builder.fires]
    builder.empties[:] = [(n, p if n == "gate_anchor" else (p[0], p[1] + LIFT, p[2])) for n, p in builder.empties]
    rings = [(n, rb, (c[0], c[1] + LIFT, c[2])) for n, rb, c in rings]
    for _, rb, _c in rings:
        for d in rb.data.values():
            d[0][:] = [(x, y + LIFT, z) for x, y, z in d[0]]
    objs = [make_object(m, d, m) for m, d in builder.data.items()]
    ring_objs = []
    for name, rb, centre in rings:
        root = empty(name, centre)
        for mat, d in rb.data.items():
            ob = make_object(mat, d, f"{name}_{mat}", centre)
            ob.parent = root
            ring_objs.append(ob)
    bpy.context.view_layer.update()
    for o in objs + ring_objs:
        mod = o.modifiers.new("wn", 'WEIGHTED_NORMAL')
        mod.keep_sharp = True
    bake_ao(objs)
    if ring_objs:
        bake_ao(ring_objs, ground=-50, rays=12, reach=3.0)
    for i, p in enumerate(builder.fires):
        empty(f"fire_{i + 1}", p)
    for name, p in builder.empties:
        empty(name, p)
    return objs + ring_objs


def export(path):
    """Write the GLB, then weld and meshopt it (names and empties survive)."""
    with tempfile.TemporaryDirectory() as tmp:
        raw, welded = f"{tmp}/raw.glb", f"{tmp}/welded.glb"
        _export_raw(raw)
        for cmd, a, b in (("weld", raw, welded), ("meshopt", welded, path)):
            subprocess.run(["npx", "--yes", "@gltf-transform/cli", cmd, a, b], check=True)
    print(os.path.basename(path), os.path.getsize(path), "bytes", flush=True)


def _export_raw(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
                              export_normals=True, export_texcoords=True, export_materials='EXPORT',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_active_vertex_color_when_no_material=True, export_cameras=False,
                              export_lights=False)


# ------------------------------------------------------------------ previews
def texture_materials():
    """Attach the tileable maps (after export, so the GLB carries none)."""
    for m in bpy.data.materials:
        if m.name not in MATS or m.name in ("glow_warm", "cloth_banner"):
            continue
        nt = m.node_tree
        b = nt.nodes["Principled BSDF"]

        def img(suffix, data):
            t = nt.nodes.new("ShaderNodeTexImage")
            t.image = bpy.data.images.load(f"{TEX}/{m.name}_{suffix}.webp", check_existing=True)
            if data:
                t.image.colorspace_settings.name = 'Non-Color'
            return t

        nt.links.new(img("color", False).outputs["Color"], b.inputs["Base Color"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(img("normal", True).outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(img("orm", True).outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], b.inputs["Metallic"])


def clay_material():
    """Matte grey lit by vertex AO; back faces show magenta."""
    m = bpy.data.materials.new("clay")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.85
    att = nt.nodes.new("ShaderNodeVertexColor")
    att.layer_name = "ao"
    mul = nt.nodes.new("ShaderNodeVectorMath")
    mul.operation = 'SCALE'
    nt.links.new(att.outputs["Color"], mul.inputs[0])
    mul.inputs["Scale"].default_value = 0.55
    nt.links.new(mul.outputs[0], b.inputs["Base Color"])
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (1, 0, 1, 1)
    em.inputs["Color"].default_value = (0, 1, 0, 1)
    mix = nt.nodes.new("ShaderNodeMixShader")
    ray = nt.nodes.new("ShaderNodeLightPath")  # flag only directly seen back faces, no green bounce
    both = nt.nodes.new("ShaderNodeMath")
    both.operation = 'MULTIPLY'
    nt.links.new(geo.outputs["Backfacing"], both.inputs[0])
    nt.links.new(ray.outputs["Is Camera Ray"], both.inputs[1])
    nt.links.new(both.outputs[0], mix.inputs[0])
    nt.links.new(b.outputs[0], mix.inputs[1])
    nt.links.new(em.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m


def stage_scene():
    """Dusk sky, low warm sun from the left, sand ground."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:  # CPU is fine, only slower
        print("gpu unavailable", e)
    sc.render.resolution_x, sc.render.resolution_y = 1000, 700
    w = bpy.data.worlds.new("dusk")
    w.use_nodes = True
    nt = w.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.0, (0.85, 0.36, 0.17, 1)
    els[1].position, els[1].color = 0.12, (0.62, 0.28, 0.24, 1)
    for pos, col in ((0.3, (0.18, 0.15, 0.28, 1)), (0.75, (0.03, 0.05, 0.15, 1))):
        els.new(pos).color = col
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], nt.nodes["Background"].inputs["Color"])
    nt.nodes["Background"].inputs["Strength"].default_value = 0.95
    sc.world = w
    sun = bpy.data.lights.new("sun", 'SUN')
    sun.energy, sun.color, sun.angle = 4.6, (1.0, 0.63, 0.32), math.radians(1.2)
    so = bpy.data.objects.new("sun", sun)
    sc.collection.objects.link(so)
    direction = Vector(bl((-0.72, 0.3, 0.6))).normalized()
    so.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=3000, location=(0, 0, -0.05))
    g = bpy.context.object
    g.name = "preview_ground"
    gm = bpy.data.materials.new("preview_sand")
    gm.use_nodes = True
    gb = gm.node_tree.nodes["Principled BSDF"]
    gb.inputs["Base Color"].default_value = (0.42, 0.22, 0.09, 1)
    gb.inputs["Roughness"].default_value = 0.95
    g.data.materials.append(gm)


def shoot(path, loc, look, lens):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("c")
    cd.lens = lens
    cd.clip_end = 5000
    co = bpy.data.objects.new("c", cd)
    sc.collection.objects.link(co)
    co.location = bl(loc)
    co.rotation_euler = (Vector(bl(look)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
