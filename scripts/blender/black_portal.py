"""Black chrono-portal. Run: Blender -b --python black_portal.py -- [--render DIR] [--out FILE]
Ring plane is XY, faces +Z, centred on the origin (glTF Y-up)."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import hardsurface as hs
from hardsurface import Acc, T, R, polar, make_material

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = lambda k, d=None: argv[argv.index(k) + 1] if k in argv else d
OUT = opt("--out", os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "black_portal.glb"))
RENDER = opt("--render")

hs.reset()
M_HOUSING = make_material("portal_housing_mat", (0.022, 0.024, 0.029), 1.0, 0.38)
M_RING = make_material("portal_ring_mat", (0.20, 0.21, 0.235), 1.0, 0.28)
M_BLADE = make_material("portal_blade_mat", (0.05, 0.055, 0.065), 1.0, 0.33)
M_SILVER = make_material("portal_silver_mat", (0.62, 0.64, 0.68), 1.0, 0.22)
M_GLOW = make_material("portal_glow_mat", (1, 1, 1), 0.0, 0.5, emit=5.0)

housing = Acc("portal_outer_housing", M_HOUSING)
ring_o = Acc("portal_ring_outer", M_RING)
ring_m = Acc("portal_ring_mid", M_RING)
ring_i = Acc("portal_ring_inner", M_RING)
glow = Acc("portal_edge_glow", M_GLOW)
blades = Acc("portal_aperture_blades", M_BLADE)
bolts = Acc("portal_trim_bolts", M_SILVER)

AX = R('X', math.pi / 2)  # lathe axis Y -> Z
D = math.radians

# ---------------------------------------------------------------- housing
housing.add(hs.lathe([(6.0, -0.8), (7.2, -0.8), (7.4, -0.6), (7.4, 0.6), (7.2, 0.8), (7.1, 0.8),
                      (7.1, 0.62), (6.8, 0.62), (6.8, 0.8), (6.5, 0.8), (6.5, 0.5), (6.0, 0.5)],
                     steps=96, bevel=0.03), AX)
# recessed conduit tube in the front groove
tube = [(6.95 + 0.06 * math.cos(a), 0.7 + 0.06 * math.sin(a)) for a in [i * math.tau / 8 for i in range(8)]]
housing.add(hs.lathe(tube, steps=96), AX)
# back-face stiffener ring
housing.add(hs.lathe([(6.2, -0.8), (6.2, -0.95), (7.0, -0.95), (7.0, -0.8)], steps=96, bevel=0.025), AX)
# buttress brackets and web ribs
for k in range(16):
    th = k * math.tau / 16
    m = R('Z', th) @ AX
    housing.add(hs.poly_prism([(7.3, -0.8), (8.7, -0.8), (8.7, -0.55), (7.95, -0.55), (7.5, 0.8), (7.3, 0.8)],
                              0.5, bevel=0.04, seg=2), m)
    bolts.add(hs.cyl(0.07, 0.08, 6), R('Z', th) @ T(8.2, 0, -0.84) @ T(0, 0, 0))
for k in range(48):
    th = (k + 0.5) * math.tau / 48
    housing.add(hs.box(0.5, 0.12, 0.5, bevel=0.025, seg=1), R('Z', th) @ T(7.2, 0, -0.7))
    bolts.add(hs.cyl(0.075, 0.07, 6), T(*polar(6.65, th), 0.82))
    if k % 2 == 0:
        glow.add(hs.box(0.3, 0.035, 0.012, bevel=0.004, seg=1), R('Z', th) @ T(6.25, 0, 0.51))
# outer silver lip
bolts.add(hs.lathe([(7.36, -0.55), (7.44, -0.55), (7.44, 0.55), (7.36, 0.55)], steps=96, bevel=0.012), AX)

# ---------------------------------------------------------------- dial rings
N = 60


def sectors(r_out_fn, r_in_fn):
    out = []
    for i in range(N):
        c = i * D(6)
        o = [polar(r, c + a) for r, a in r_out_fn(i)]
        n = [polar(r, c + a) for r, a in r_in_fn(i)]
        out.append((o, n))
    return out


def outer_ticks(R0):
    def f(i):
        d, hw = (0.19, D(0.8)) if i % 5 == 0 else (0.08, D(0.5))
        return [(R0, D(-3)), (R0, -hw - D(0.4)), (R0 - d, -hw), (R0 - d, hw), (R0, hw + D(0.4)), (R0, D(3))]
    return f


def inner_ticks(R0):
    def f(i):
        d, hw = (0.19, D(0.9)) if i % 5 == 0 else (0.08, D(0.5))
        return [(R0, D(-3)), (R0, -hw - D(0.4)), (R0 + d, -hw), (R0 + d, hw), (R0, hw + D(0.4)), (R0, D(3))]
    return f


def plain(R0):
    return lambda i: [(R0, D(-3)), (R0, D(-1)), (R0, D(1)), (R0, D(3))]


def teeth_in(R0):  # tooth points inward from the inner boundary
    def f(i):
        if i % 3:
            return plain(R0)(i)
        return [(R0, D(-3)), (R0, D(-2.2)), (R0 - 0.18, D(-1.5)), (R0 - 0.18, D(1.5)), (R0, D(2.2)), (R0, D(3))]
    return f


def sockets_out(R0):  # sockets cut inward from outer boundary
    def f(i):
        if i % 3:
            return plain(R0)(i)
        return [(R0, D(-3)), (R0, D(-2.7)), (R0 - 0.2, D(-2.1)), (R0 - 0.2, D(2.1)), (R0, D(2.7)), (R0, D(3))]
    return f


def lip(acc, r1, r2, z):
    acc.add(hs.lathe([(r1, 0), (r2, 0), (r2 - 0.03, 0.06), (r1 + 0.03, 0.06)], steps=96, bevel=0.01),
            T(0, 0, z) @ AX)


# (acc, r_in, r_out, z_centre, outer fn, inner fn)
rings = [
    (ring_o, 5.2, 5.9, 0.0, outer_ticks(5.9), plain(5.2), 0.5),
    (ring_m, 4.4, 5.1, 0.15, outer_ticks(5.1), teeth_in(4.4), 0.5),
    (ring_i, 3.6, 4.3, 0.30, sockets_out(4.3), inner_ticks(3.6), 0.5),
]
for acc, ri, ro, zc, ofn, ifn, th in rings:
    # outer ring boundary lists run ccw; inner lists too (annular reverses them for the polygon)
    acc.add(hs.annular(sectors(ofn, ifn), zc - th / 2, zc + th / 2, bevel=0.012, seg=1))
    front = zc + th / 2
    lip(acc, ri + 0.25, ri + 0.33, front)
    lip(acc, ro - 0.33, ro - 0.25, front)
    mid = (ri + ro) / 2
    # recessed-look emissive inlay ring on the face
    glow.add(hs.lathe([(mid - 0.025, 0), (mid + 0.025, 0), (mid + 0.025, 0.012), (mid - 0.025, 0.012)], steps=120),
             T(0, 0, front) @ AX)
    # radial slot cuts on the face (raised ridges between slots)
    for k in range(36):
        a = k * math.tau / 36
        acc.add(hs.box(0.14, 0.05, 0.04, bevel=0.008, seg=1), R('Z', a) @ T(mid - 0.2 if k % 2 else mid + 0.2, 0, front + 0.02))
# minute ticks glowing on the inner ring face
for k in range(12):
    a = k * math.tau / 12
    glow.add(hs.box(0.16, 0.03, 0.012, bevel=0.004, seg=1), R('Z', a) @ T(3.92, 0, 0.3 + 0.25 + 0.0))

# ---------------------------------------------------------------- aperture blades
for k in range(8):
    a0 = k * math.tau / 8
    pts = [polar(3.62, D(a)) for a in (0, 12, 24, 38)] + [polar(3.0, D(33)), polar(3.0, D(8))]
    z = -0.06 + 0.12 * (k % 2)
    blades.add(hs.poly_prism(pts, 0.1, bevel=0.012, seg=1), R('Z', a0) @ T(0, 0, z))
    bolts.add(hs.cyl(0.07, 0.16, 8), R('Z', a0) @ T(*polar(3.33, D(5)), z))
blades.add(hs.lathe([(3.6, -0.14), (3.72, -0.14), (3.72, 0.14), (3.6, 0.14)], steps=96, bevel=0.012), AX)

objs = hs.finish([housing, ring_o, ring_m, ring_i, glow, blades, bolts])
hs.export(OUT)
total = 0
for a in (housing, ring_o, ring_m, ring_i, glow, blades, bolts):
    print("TRIS", a.name, a.tris())
    total += a.tris()
print("TRIS TOTAL", total)

if RENDER:
    os.makedirs(RENDER, exist_ok=True)
    hs.render(RENDER, "portal",
              [("front", (0, 0, 30), (0, 0, 0), 50), ("34", (15, 8, 24), (0, 0, 0), 50)],
              [((6, 8, 14), 2500, 12, (0, 0, 0)), ((-9, -3, 12), 1500, 10, (0, 0, 0)),
               ((0, 0, 9), 800, 8, (0, 0, 0))])
