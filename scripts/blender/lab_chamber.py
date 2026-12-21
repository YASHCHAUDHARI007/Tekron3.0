"""Lab hangar bay. Run: Blender -b --python lab_chamber.py -- [--render DIR] [--out FILE]
glTF space: floor y=0, +Z toward the camera, back wall at z=-32, ship pad at the origin."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import hardsurface as hs
from hardsurface import Acc, T, R, polar, make_material
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
OUT = opt("--out", os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "lab_chamber.glb"))
RENDER = opt("--render")

hs.reset()
M_WALL = make_material("lab_wall_anodized", (0.028, 0.030, 0.036), 0.85, 0.5)
M_RIB = make_material("lab_rib_steel", (0.09, 0.095, 0.11), 1.0, 0.38)
M_TRIM = make_material("lab_trim_silver", (0.6, 0.62, 0.66), 1.0, 0.22)
M_DECK = make_material("lab_deck_plate", (0.016, 0.017, 0.02), 0.8, 0.55)
M_PAD = make_material("lab_pad_gunmetal", (0.055, 0.06, 0.07), 1.0, 0.4)
M_LIGHT = make_material("lab_light_white", (1, 1, 1), 0.0, 0.5, emit=5.0)

A = {n: Acc(n, m) for n, m in [
    ("wall_panels", M_WALL), ("wall_back", M_WALL), ("wall_conduits", M_WALL),
    ("rib_frames", M_RIB), ("rib_gantry", M_RIB),
    ("trim_bolts", M_TRIM), ("trim_edges", M_TRIM),
    ("deck_floor", M_DECK), ("deck_collar", M_DECK),
    ("pad_base", M_PAD), ("pad_top", M_PAD), ("pad_grate", M_PAD), ("pad_pylons", M_PAD),
    ("light_pad", M_LIGHT), ("light_runway_L", M_LIGHT), ("light_runway_R", M_LIGHT),
    ("light_ceiling", M_LIGHT), ("light_wall_L", M_LIGHT), ("light_wall_R", M_LIGHT)]}
AX = R('X', math.pi / 2)
D = math.radians

HX, CEIL, ZF, ZB = 14.0, 14.0, 18.0, -32.0
P = [(-12.5, 0), (12.5, 0), (14, 1.5), (14, 8), (9, 14), (-9, 14), (-14, 8), (-14, 1.5)]
# 7 shell edges (floor excluded): ccw, inward normal = left of travel
EDGES = []
for i in range(1, 8):
    a, b = Vector(P[i]), Vector(P[(i + 1) % 8])
    t = (b - a).normalized()
    EDGES.append((a, b, t, Vector((-t.y, t.x)), (b - a).length))
RIBS = [17, 11, 5, -1, -7, -13, -19, -25, -31]
RW = 0.8  # rib width along z


def em(e, s, o, z):
    a, b, t, n, L = e
    p = a + t * s + n * o
    return T(p.x, p.y, z) @ R('Z', math.atan2(t.y, t.x))


BX = R('X', -math.pi / 2)  # cylinder axis (local Z) -> local normal (Y)


def bolt(e, s, o, z, r=0.045):
    A["trim_bolts"].add(hs.cyl(r, 0.05, 6), em(e, s, o, z) @ BX)


# bay intervals between rib faces
bounds = [ZF] + [v for rz in RIBS for v in (rz + RW / 2, rz - RW / 2)] + [ZB]
bays = [(bounds[i], bounds[i + 1]) for i in range(0, len(bounds) - 1, 2)]

# ---------------------------------------------------------------- shell panels
for za, zb in bays:
    zl, zc = za - zb, (za + zb) / 2
    for ei, e in enumerate(EDGES):
        L = e[4]
        A["wall_panels"].add(hs.box(L + 0.2, 0.3, zl, bevel=0.03, seg=1), em(e, L / 2, 0.15, zc))
        n = max(1, round((L - 0.4) / 3.2))
        gap = 0.08
        pl = (L - 0.5 - (n - 1) * gap) / n
        pz = zl - 0.7
        for k in range(n):
            s = 0.25 + pl / 2 + k * (pl + gap)
            A["wall_panels"].add(hs.box(pl, 0.12, pz, bevel=0.025, seg=2), em(e, s, 0.36, zc))
            if pl > 0.9:
                for sx in (-1, 1):
                    for sz in (-1, 1):
                        bolt(e, s + sx * (pl / 2 - 0.15), 0.42, zc + sz * (pz / 2 - 0.15))

# ---------------------------------------------------------------- light troughs
def trough(acc, e, s, z0, z1, o=0.42):
    zl, zc = z0 - z1, (z0 + z1) / 2
    for dx in (-0.1, 0.1):
        A["trim_edges"].add(hs.box(0.03, 0.03, zl + 0.1, bevel=0.008, seg=1), em(e, s + dx, o + 0.015, zc))
    acc.add(hs.box(0.14, 0.03, zl, bevel=0.006, seg=1), em(e, s, o + 0.008, zc))


for za, zb in bays:
    z0, z1 = za - 0.6, zb + 0.6
    for s in (4.0, 9.0, 14.0):
        trough(A["light_ceiling"], EDGES[3], s, z0, z1)
    for ei in (2, 4):
        trough(A["light_ceiling"], EDGES[ei], EDGES[ei][4] / 2, z0, z1)
    trough(A["light_wall_R"], EDGES[1], 1.2, z0, z1)
    trough(A["light_wall_L"], EDGES[5], 1.2, z0, z1)

# ---------------------------------------------------------------- ribs, gussets, corner trims
prof = [(0, -0.4), (0, 0.4), (0.09, 0.4), (0.09, 0.06), (0.61, 0.06), (0.61, 0.4), (0.7, 0.4),
        (0.7, -0.4), (0.61, -0.4), (0.61, -0.06), (0.09, -0.06), (0.09, -0.4)]
for rz in RIBS:
    for ei, e in enumerate(EDGES):
        L = e[4]
        beam = hs.poly_prism(prof, L + 0.3, bevel=0.015, seg=1)
        # poly x -> local normal Y, poly y -> hall Z, extrusion -> edge X
        A["rib_frames"].add(beam, em(e, L / 2, 0, rz) @ hs.Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    # gussets at the 6 interior corners
    for i in range(6):
        e0, e1 = EDGES[i], EDGES[i + 1]
        v = e0[1]
        bis = (e0[3] + e1[3]).normalized()
        A["rib_frames"].add(hs.box(0.8, 0.8, 0.84, bevel=0.05, seg=2),
                            T(v.x + bis.x * 0.32, v.y + bis.y * 0.32, rz) @ R('Z', math.atan2(bis.y, bis.x) + math.pi / 4))
        A["trim_bolts"].add(hs.cyl(0.07, 0.06, 6), T(v.x + bis.x * 0.62, v.y + bis.y * 0.62, rz + 0.43) @ T())
    # floor-end foot plates
    for e, s in ((EDGES[0], 0.0), (EDGES[6], EDGES[6][4])):
        A["rib_frames"].add(hs.box(1.1, 0.14, 1.0, bevel=0.03, seg=2), em(e, s, 0.07, rz))
# continuous corner trims along z (diamond bars hiding bay seams)
for i in range(6):
    e0, e1 = EDGES[i], EDGES[i + 1]
    v = e0[1]
    bis = (e0[3] + e1[3]).normalized()
    A["trim_edges"].add(hs.box(0.28, 0.28, ZF - ZB - 0.2, bevel=0.035, seg=2),
                        T(v.x + bis.x * 0.4, v.y + bis.y * 0.4, (ZF + ZB) / 2) @ R('Z', math.atan2(bis.y, bis.x) + math.pi / 4))

# ---------------------------------------------------------------- gantry trusses and rails
Y0, Y1 = 12.0, 13.2
for zt in (8, -4, -16, -28):
    A["rib_gantry"].add(hs.box(20.8, 0.24, 0.34, bevel=0.03, seg=2), T(0, Y0, zt))
    A["rib_gantry"].add(hs.box(20.8, 0.24, 0.34, bevel=0.03, seg=2), T(0, Y1, zt))
    xs = [-10 + 20 * k / 12 for k in range(13)]
    for x in xs:
        A["rib_gantry"].add(hs.box(0.16, Y1 - Y0 - 0.2, 0.2, bevel=0.02, seg=1), T(x, (Y0 + Y1) / 2, zt))
    for k in range(12):
        xa, xb = xs[k], xs[k + 1]
        sgn = 1 if k % 2 == 0 else -1
        ln = math.hypot(xb - xa, Y1 - Y0 - 0.2)
        ang = math.atan2((Y1 - Y0 - 0.2) * sgn, xb - xa)
        A["rib_gantry"].add(hs.box(ln, 0.09, 0.14, bevel=0.015, seg=1), T((xa + xb) / 2, (Y0 + Y1) / 2, zt) @ R('Z', ang))
    for x in (-10.2, 10.2):
        A["rib_gantry"].add(hs.box(0.5, 1.5, 0.5, bevel=0.04, seg=2), T(x, (Y0 + Y1) / 2, zt))
        A["trim_bolts"].add(hs.cyl(0.08, 0.06, 6), T(x, (Y0 + Y1) / 2 + 0.3, zt + 0.28))
for x in (-6.5, 6.5):
    A["rib_gantry"].add(hs.box(0.3, 0.22, ZF - ZB - 1, bevel=0.03, seg=2), T(x, Y0 - 0.2, (ZF + ZB) / 2))
    for zt in (8, -4, -16, -28):
        A["trim_edges"].add(hs.box(0.42, 0.06, 0.42, bevel=0.012, seg=1), T(x, Y0 - 0.33, zt))

# ---------------------------------------------------------------- conduits
for ei, ss in ((1, (3.7, 4.0, 4.3)), (5, (3.7, 4.0, 4.3))):
    e = EDGES[ei]
    for s in ss:
        A["wall_conduits"].add(hs.cyl(0.07, ZF - ZB - 1, 10), em(e, s, 0.82, (ZF + ZB) / 2) @ T())
    for rz in RIBS:
        A["trim_edges"].add(hs.box(0.1, 0.16, 0.22, bevel=0.012, seg=1), em(e, ss[1], 0.78, rz) @ R('Z', 0))
        A["trim_edges"].add(hs.box(0.8, 0.07, 0.24, bevel=0.012, seg=1), em(e, ss[1], 0.9, rz))
        A["trim_bolts"].add(hs.cyl(0.045, 0.05, 6), em(e, ss[1], 0.95, rz) @ BX)

# ---------------------------------------------------------------- back wall
CY = 6.0
Q = [(-14, -1.5), (14, -1.5), (14, 8), (9, 14), (-9, 14), (-14, 8)]


def edge_dist(th):
    d = Vector((math.cos(th), math.sin(th)))
    o = Vector((0, CY))
    best = 1e9
    for i in range(len(Q)):
        a, b = Vector(Q[i]), Vector(Q[(i + 1) % len(Q)])
        e = b - a
        den = d.x * e.y - d.y * e.x
        if abs(den) < 1e-9:
            continue
        w = a - o
        t = (w.x * e.y - w.y * e.x) / den
        u = (w.x * d.y - w.y * d.x) / den
        if t > 0 and -1e-9 <= u <= 1 + 1e-9:
            best = min(best, t)
    return best


angs = {i * math.tau / 96 for i in range(96)}
for q in Q:
    angs.add(math.atan2(q[1] - CY, q[0]) % math.tau)
angs = sorted(angs) + [math.tau]
secs = []
for a0, a1 in zip(angs[:-1], angs[1:]):
    if a1 - a0 < 1e-6:
        continue
    pt = lambda th: (math.cos(th) * edge_dist(th % math.tau), CY + math.sin(th) * edge_dist(th % math.tau))
    secs.append(([pt(a0), pt(a1)], [(7.0 * math.cos(a0), CY + 7.0 * math.sin(a0)), (7.0 * math.cos(a1), CY + 7.0 * math.sin(a1))]))
A["wall_back"].add(hs.annular(secs, -33.2, -32.0, bevel=0.04, seg=1))
BW = T(0, CY, -32.0)
for r1, r2, h in ((7.1, 7.9, 0.3), (8.15, 8.3, 0.14), (9.6, 9.75, 0.1), (11.2, 11.35, 0.1)):
    A["wall_back"].add(hs.lathe([(r1, 0), (r2, 0), (r2, h * 0.4), (r2 - 0.1 * (h > 0.2), h), (r1 + 0.1 * (h > 0.2), h), (r1, h * 0.6)],
                                steps=96, bevel=0.015), BW @ AX)
A["trim_edges"].add(hs.lathe([(7.95, 0), (8.05, 0), (8.05, 0.2), (7.95, 0.2)], steps=96, bevel=0.012), BW @ AX)
for k in range(48):
    a = (k + 0.5) * math.tau / 48
    A["trim_bolts"].add(hs.cyl(0.07, 0.06, 6), BW @ T(*polar(7.6, a), 0.32))
for k in range(16):
    th = (k + 0.5) * math.tau / 16
    if math.sin(th) < -0.5:
        continue
    r0, r1 = 8.5, edge_dist(th) - 0.3
    if r1 - r0 < 0.5:
        continue
    A["wall_back"].add(hs.box(r1 - r0, 0.24, 0.16, bevel=0.025, seg=1), BW @ R('Z', th) @ T((r0 + r1) / 2, 0, 0.08))
    A["trim_edges"].add(hs.box(r1 - r0 - 0.4, 0.05, 0.03, bevel=0.008, seg=1), BW @ R('Z', th) @ T((r0 + r1) / 2, 0, 0.17))

# ---------------------------------------------------------------- deck floor
PW, PL = 3.5, 5.0
for i in range(8):
    for j in range(10):
        x = -HX + PW * (i + 0.5)
        z = ZF - PL * (j + 0.5)
        A["deck_floor"].add(hs.box(PW - 0.05, 0.5, PL - 0.05, bevel=0.025, seg=1), T(x, -0.25, z))
for i in range(9):
    for j in range(11):
        x, z = -HX + PW * i, ZF - PL * j
        if abs(x) < 6.2 and abs(z) < 6.2 and math.hypot(x, z) < 6.9:
            continue
        A["trim_bolts"].add(hs.cyl(0.06, 0.03, 6), T(x, 0.0, z) @ AX)
A["deck_collar"].add(hs.lathe([(6.05, 0), (6.75, 0), (6.75, 0.04), (6.6, 0.08), (6.2, 0.08), (6.05, 0.04)], steps=96, bevel=0.012))
# runway guide lights and rails
for sx, key in ((-1, "light_runway_L"), (1, "light_runway_R")):
    x = sx * 2.5
    for k in range(13):
        z0 = -5 - 2.0 * k
        A[key].add(hs.box(0.1, 0.03, 1.85, bevel=0.008, seg=1), T(x, 0.015, z0 - 1.0))
    for dx in (-0.1, 0.1):
        A["trim_edges"].add(hs.box(0.045, 0.05, 26.0, bevel=0.01, seg=1), T(x + dx, 0.025, -18.0))

# ---------------------------------------------------------------- launch pad
A["pad_base"].add(hs.lathe([(4.6, 0), (5.3, 0), (5.3, 0.1), (5.25, 0.14), (5.1, 0.14), (5.1, 0.105),
                            (5.06, 0.105), (5.06, 0.14), (4.6, 0.14)], steps=96, bevel=0.012))
A["pad_base"].add(hs.lathe([(4.2, 0.14), (4.9, 0.14), (4.9, 0.24), (4.84, 0.26), (4.7, 0.26), (4.7, 0.225),
                            (4.66, 0.225), (4.66, 0.26), (4.2, 0.26)], steps=96, bevel=0.012))


def groove(r, w, d, top=0.35):
    return [(r - w / 2, top), (r - w / 2, top - d), (r + w / 2, top - d), (r + w / 2, top)]


top = [(0.0, 0.35)]
for r, w, d in ((0.5, 0.03, 0.03), (1.2, 0.03, 0.03)):
    top += groove(r, w, d)
top += [(2.4, 0.35), (2.4, 0.285), (3.3, 0.285), (3.3, 0.35)]
for r, w, d in ((3.6, 0.03, 0.03), (3.8, 0.03, 0.03)):
    top += groove(r, w, d)
top += groove(4.0, 0.12, 0.06)
top += groove(4.25, 0.03, 0.03)
top += [(4.44, 0.35), (4.5, 0.31), (4.5, 0.26), (0.0, 0.26)]
A["pad_top"].add(hs.lathe(top, steps=96, bevel=0.01))
A["light_pad"].add(hs.lathe([(3.97, 0.29), (4.03, 0.29), (4.03, 0.315), (3.97, 0.315)], steps=128))
# grate bars (slotted vent ring) and rails
for k in range(96):
    a = k * math.tau / 96
    A["pad_grate"].add(hs.box(0.84, 0.05, 0.05, bevel=0.01, seg=1), R('Y', -a) @ T(2.85, 0.31, 0))
for r in (2.43, 3.27):
    A["trim_edges"].add(hs.lathe([(r - 0.04, 0.3), (r + 0.04, 0.3), (r + 0.04, 0.355), (r - 0.04, 0.355)], steps=96, bevel=0.01))
# raised radial seams on the deck
for k in range(24):
    a = k * math.tau / 24
    for r0, r1 in ((0.6, 2.35), (3.35, 3.55), (4.3, 4.4)):
        A["pad_top"].add(hs.box(r1 - r0, 0.015, 0.02, bevel=0.004, seg=1), R('Y', -a) @ T((r0 + r1) / 2, 0.352, 0))
# anchor pylons
for k in range(8):
    a = (k + 0.5) * math.tau / 8
    m = R('Y', -a) @ T(5.7, 0, 0)
    A["pad_pylons"].add(hs.box(0.8, 0.14, 0.8, bevel=0.03, seg=2), m @ T(0, 0.07, 0))
    A["pad_pylons"].add(hs.box(0.5, 0.6, 0.5, bevel=0.06, seg=2), m @ T(0, 0.44, 0))
    A["pad_pylons"].add(hs.box(0.64, 0.08, 0.64, bevel=0.025, seg=2), m @ T(0, 0.78, 0))
    A["trim_edges"].add(hs.cyl(0.34, 0.05, 16, bevel=0.01), m @ T(0, 0.46, 0) @ AX)
    for sx in (-1, 1):
        for sz in (-1, 1):
            A["trim_bolts"].add(hs.cyl(0.05, 0.04, 6), m @ T(sx * 0.3, 0.15, sz * 0.3) @ AX)

# ---------------------------------------------------------------- build / export / render
objs = hs.finish(list(A.values()))
hs.export(OUT)
total = 0
for a in A.values():
    print("TRIS", a.name, a.tris())
    total += a.tris()
print("TRIS TOTAL", total, "MESHES", len(objs))

if RENDER:
    os.makedirs(RENDER, exist_ok=True)
    hs.render(RENDER, "lab",
              [("front", (0, 2.4, 17.5), (0, 5.5, -30), 22), ("34", (11.5, 5, 17.5), (-2, 3.5, -14), 24),
               ("pad", (7, 2.2, 9), (0, 0.2, 0), 35)],
              [((0, 12, 6), 5000, 14, (0, 0, -10)), ((0, 6, -20), 3000, 10, (0, 0, 8))], samples=32)
