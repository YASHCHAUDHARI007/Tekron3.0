"""The three 0850 palaces of the Arabian Nights era.

Blender -b --python palaces.py -- [mirage] [sandsteel] [astrolabe] [--out DIR]
    [--render DIR] [--views hero,q,gate,detail,clay] [--no-export]

Each palace faces +Z (glTF), origin on the ground at the plan centre.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
from kit import Builder, Frame, V, TAU, arch, around, shift  # noqa: E402

MODELS = os.path.join(kit.ROOT, "public/models/arabian")


# ------------------------------------------------------------------ shared parts
def win(u, y, w=2.0, spring=2.2, **k):
    return dict(u=u, y=y, w=w, spring=spring, fill="window", depth=0.7, **k)


def niche(u, y, w=3.0, spring=3.4, fill="blind", **k):
    return dict(u=u, y=y, w=w, spring=spring, fill=fill, depth=0.6, **k)


def poly_tower(B, x, z, r, h, sides=8, mat="sandstone_blocks", windows=3, taper=0.9, bands=True):
    """Battered polygonal tower with lit slits, string courses and a corbelled head."""
    ph = math.pi / sides
    B.lathe(mat, x, z, [(r * 1.08, -6), (r * 1.08, 0.2), (r, 1.4), (r * taper, h - 1.8)], sides, phase=ph)
    B.lathe("sandstone_plain", x, z, [(r * 1.2, -0.3), (r * 1.2, 0.8), (r * 1.08, 1.2), (r * 1.05, 1.6)], sides,
            phase=ph)
    if bands:
        for f in (0.36, 0.66):
            k = r * (1 - (1 - taper) * f)
            B.lathe("sandstone_plain", x, z, [(k * 0.98, h * f - 0.35), (k * 1.07, h * f - 0.15),
                                              (k * 1.07, h * f + 0.2), (k * 0.98, h * f + 0.3)], sides, phase=ph)
    B.muqarnas(x, z, h - 1.8, r * taper * 0.97, r * 1.16, 1.8, int(sides * 1.5) if r > 3 else sides, 2)
    B.lathe("sandstone_plain", x, z, [(r * 1.16, h), (r * 1.22, h + 0.15), (r * 1.22, h + 0.55), (r * 1.1, h + 0.65),
                                      (0, h + 0.7)], sides, phase=ph)
    face = math.cos(ph)
    for level in range(windows):
        f = 0.14 + 0.7 * level / max(1, windows)
        k = r * (1 - (1 - taper) * (f + 0.05)) * face
        for i in range(0, sides, 4 if sides > 12 else 2 if sides > 6 else 1):
            fr = around(x, z, TAU * (i + level % 2) / sides, k + 0.02, h * f + 0.6)
            ww = min(1.3, r * 0.3)
            c = arch(ww, ww * 1.5, None, "horse", 3)
            B.wall("glow_warm", Frame(fr.p(0, 0, 0.06), fr.n), c[::-1], step=3)
            B.archivolt(fr, c, ww * 0.3, "sandstone_plain", 0.26)
            B.bar("lattice", fr, -0.05, 0, 0.05, ww * 2, 0.05, 0.14, 0.02)
            B.bar("lattice", fr, -ww / 2, ww, ww / 2, ww + 0.09, 0.05, 0.16, 0.02)
            B.bar("sandstone_plain", fr, -ww * 0.85, -0.3, ww * 0.85, 0.0, -0.1, 0.42, 0.08)


def ring_merlons(B, x, z, r, y, sides=8, mat="sandstone_plain", h=1.4):
    ph = math.pi / sides
    half = r * math.sin(ph)
    for i in range(sides):
        fr = around(x, z, TAU * i / sides, r * math.cos(ph), y)
        B.merlons(mat, fr, -half, half, 0, w=min(1.1, half * 0.8), h=h, gap=0.35, depth=0.55)


def domed_tower(B, x, z, r, h, dome_r, mat="glaze_turquoise", windows=3):
    poly_tower(B, x, z, r, h, windows=windows)
    ring_merlons(B, x, z, r * 1.2, h + 0.6, h=1.2)
    B.drum(x, z, h + 0.65, dome_r * 0.88, dome_r * 0.75, 8)
    B.bulb(x, z, h + 0.65 + dome_r * 0.77, dome_r, dome_r * 1.7, mat, 16)


def gold_fillet(B, fr, u0, y0, u1, y1, d=0.16):
    B.bar("gold_leaf", fr, u0, y0, u1, y1, -0.05, d, 0.05)


def pishtaq_frame(B, fr, hw, top, apex, band="glaze_turquoise"):
    """Rectangular glazed surround with gilt fillets and spandrel medallions."""
    for s in (-1, 1):
        a, b = sorted((s * (hw - 1.3), s * hw))
        B.bar(band, fr, a, 1.7, b, top, -0.05, 0.12, 0.05)
        for u in (a, b):
            gold_fillet(B, fr, u - 0.11, 1.7, u + 0.11, top + 0.1)
        B.bar("sandstone_plain", fr, a - 0.2, 0.0, b + 0.2, 1.7, -0.05, 0.4, 0.12)
    B.bar(band, fr, -hw + 1.42, top - 1.3, hw - 1.42, top, -0.05, 0.12, 0.05)
    for y in (top - 1.3, top):
        gold_fillet(B, fr, -hw + 1.42, y - 0.11, hw - 1.42, y + 0.11)
    for s in (-1, 1):
        u, y = s * (hw - 3.2), apex - 0.6
        for r, d, m in ((1.25, 0.08, "sandstone_plain"), (0.95, 0.18, band), (0.42, 0.32, "gold_leaf")):
            B.prism(m, fr, [(u + r * math.cos(TAU * i / 16), y + r * (1 if i % 2 == 0 else 0.86)
                             * math.sin(TAU * i / 16)) for i in range(16)], -0.05, d, 0.06)
    n = int((2 * hw - 3) / 1.5)
    for i in range(n):  # rosettes along the frieze
        B.boss("gold_leaf", fr, -hw + 1.9 + i * (2 * hw - 3.8) / max(1, n - 1), top - 0.65, 0.11, 0.34)


def muqarnas_vault(B, fr, w, spring, rise, depth, tiers=4, mats=("sandstone_plain", "ivory_stone")):
    """Tiers of hanging cells stepping forward from the back of an iwan up to its mouth."""
    step = (depth - 0.5) / tiers
    for t in range(tiers):
        c = shift(arch(w - 1.25 * t, spring - 0.15 * t, rise - 0.95 * t, "point", 20), 0, 0.03)[1:-1]
        d1 = -0.45 - step * t
        ln = [0.0]
        for p0, p1 in zip(c[:-1], c[1:]):
            ln.append(ln[-1] + math.dist(p0, p1))
        n = max(6, int(ln[-1] / 1.15))
        cw, ch = ln[-1] / n, 1.25
        for i in range(n):
            x = cw * (i + 0.5 * (t % 2) + 0.25)
            if x > ln[-1] - cw * 0.2:
                continue
            k = max(0, next((j for j in range(1, len(ln)) if ln[j] >= x), len(ln) - 1) - 1)
            f = (x - ln[k]) / ((ln[k + 1] - ln[k]) or 1)
            px, py = c[k][0] + (c[k + 1][0] - c[k][0]) * f, c[k][1] + (c[k + 1][1] - c[k][1]) * f
            if py < spring - 0.4:
                continue
            tx, ty = c[k + 1][0] - c[k][0], c[k + 1][1] - c[k][1]
            tl = math.hypot(tx, ty) or 1
            tx, ty = tx / tl, ty / tl
            ix, iy = ty, -tx  # into the opening
            pl = [(-0.5, -0.1), (0.5, -0.1), (0.5, 0.45), (0.3, 0.74), (0, 1.0), (-0.3, 0.74), (-0.5, 0.45)]
            poly = [(px + tx * s_ * cw + ix * h * ch, py + ty * s_ * cw + iy * h * ch) for s_, h in pl]
            if kit._area(poly) < 0:
                poly.reverse()
            B.prism(mats[(i + t) % 2], fr, poly, d1 - step - 0.05, d1, 0.09)
            inner = [(px + tx * s_ * cw * 0.55 + ix * (0.12 + h * 0.5) * ch,
                      py + ty * s_ * cw * 0.55 + iy * (0.12 + h * 0.5) * ch) for s_, h in pl[2:]]
            if kit._area(inner) < 0:
                inner.reverse()
            B.prism("glaze_turquoise" if t % 2 == 0 else "gold_leaf", fr, inner, d1 - 0.1, d1 + 0.05, 0)


def ashlar(B, fr, u0, u1, y0, y1, course=1.05, mat="sandstone_plain", d=0.22):
    """Large dressed blocks with open joints."""
    y, row = y0, 0
    while y < y1 - 0.2:
        h = min(course, y1 - y)
        cuts = [u0, u0 + (u1 - u0) * (0.62 if row % 2 else 0.38), u1] if u1 - u0 > 1.8 else [u0, u1]
        for a, b in zip(cuts[:-1], cuts[1:]):
            B.bar(mat, fr, a + 0.025, y + 0.025, b - 0.025, y + h - 0.025, -0.05, d, 0.09)
        y += h
        row += 1


def great_gate(B, cz, w, d, h, iwan_w, iwan_spring, iwan_rise, depth, gate_w, gate_spring, mat="sandstone_blocks",
               tmat="sandstone_plain", leaf="wood_door", batter=0.012, upper=3, back_mat="ivory_stone",
               vmats=("sandstone_plain", "glaze_turquoise"), vault=4, grille="lattice"):
    """Gatehouse with a deep vaulted iwan: tall studded doors, a lit tympanum and windows above."""
    zf = cz + d / 2
    B.block(0, cz, w, d, 0, h, batter, mat, sides="blr", walls="blr", plinth=False, column=0.7, merlon=False,
            cornice=1.4, open_={"l": [niche(2, 3, 3, 5), win(2, 16, 2.2, 3)], "r": [niche(-2, 3, 3, 5), win(-2, 16, 2.2, 3)]})
    fr = Frame(V(0, 0, zf), (0, 0, 1), batter, w / 2)
    holes = []
    curve = B.opening(fr, dict(u=0, y=0.03, w=iwan_w, spring=iwan_spring, rise=iwan_rise, depth=depth, fill="none",
                               trim=1.1, tmat=tmat, rmat=back_mat, n=14), holes)
    B.voussoirs(fr, curve, 1.1, 2.1, 0.16, 25, vmats)
    B.arch_sweep("gold_leaf", fr, curve, [(2.1, -0.05), (2.1, 0.3), (2.24, 0.4), (2.38, 0.3), (2.38, -0.05)])
    B.wall(mat, fr, [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], holes)
    B.arch_sweep("gold_leaf", fr, curve, [(-0.02, -0.35), (-0.22, -0.2), (-0.22, 0.06), (-0.02, 0.14)])
    for s in (-1, 1):
        B.colonnette(s * (iwan_w / 2 - 0.45), zf - 0.45, 0, iwan_spring, 0.45, 0, -batter, "ivory_stone")
    back = Frame(fr.p(0, 0, -depth), fr.n, batter, w / 2)
    if vault:
        muqarnas_vault(B, fr, iwan_w, iwan_spring, iwan_rise, depth, vault)

    # the gate itself: its own arch, studded leaves below, a lit pierced tympanum above
    bholes = []
    gate_rise = gate_w * 0.62
    g = shift(arch(gate_w, gate_spring, gate_rise, "point", 12), 0, 0.03)
    bholes.append(g[::-1])
    B.reveal("sandstone_plain", back, g, 0.0, -1.3)
    B.archivolt(back, g, 0.75, "sandstone_plain", 0.42)
    B.voussoirs(back, g, 0.75, 1.45, 0.16, 17, vmats)
    a = gate_w / 2
    leaves = [(-a, 0.03), (-a, gate_spring), (a, gate_spring), (a, 0.03)]
    B.door(back, leaves, 0, 0.03, gate_w, -1.2, leaf)
    tymp = [p for p in g if p[1] >= gate_spring - 0.01]
    B.panel("glow_warm", back, tymp, -1.25)
    B.star_lattice(grille, back, tymp, -0.75, 0.95, 0.09, 0.16)
    B.arch_sweep("bronze_dark", back, tymp, [(-0.3, -0.9), (-0.3, -0.6), (0.02, -0.55)])
    for y, hh, m, dd in ((gate_spring - 0.1, 0.55, "bronze_dark", -0.55), (gate_spring + 0.12, 0.12, "gold_leaf", -0.45)):
        B.bar(m, back, -a - 0.02, y, a + 0.02, y + hh, -1.3, dd, 0.08)
    for i in range(int(gate_w / 0.62)):
        B.boss("gold_leaf", back, -a + 0.45 + i * (gate_w - 0.9) / (int(gate_w / 0.62) - 1), gate_spring + 0.17, -0.55, 0.16)
    B.bar("sandstone_plain", back, -a - 1.6, 0, a + 1.6, 0.28, -1.3, 0.9, 0.08)

    gate_top = gate_spring + gate_rise
    # alfiz: gilt-edged glazed frame squaring off the gate arch
    for s in (-1, 1):
        lo, hi = sorted((s * (a + 1.65), s * (a + 2.25)))
        B.bar("glaze_turquoise", back, lo, 1.5, hi, gate_top + 1.9, -0.05, 0.12, 0.05)
        for u in (lo, hi):
            gold_fillet(B, back, u - 0.08, 1.5, u + 0.08, gate_top + 1.9)
        ashlar(B, back, *sorted((s * (a + 1.6), s * (iwan_w / 2 - 0.95))), 0, 1.5, 0.75)
        for r_, d_, m in ((0.85, 0.1, "sandstone_plain"), (0.6, 0.2, "glaze_turquoise"), (0.26, 0.34, "gold_leaf")):
            u, y = s * (a - 0.1), gate_top + 0.35
            B.prism(m, back, [(u + r_ * math.cos(TAU * i / 12), y + r_ * math.sin(TAU * i / 12)) for i in range(12)],
                    -0.05, d_, 0.05)
    B.bar("glaze_turquoise", back, -a - 1.65, gate_top + 1.3, a + 1.65, gate_top + 1.9, -0.05, 0.12, 0.05)
    for y in (gate_top + 1.3, gate_top + 1.9):
        gold_fillet(B, back, -a - 1.65, y - 0.08, a + 1.65, y + 0.08)

    uy = gate_top + 3.1
    ww = (iwan_w - 5.6) / (upper + 0.3)
    for i in range(upper):
        u = (i - (upper - 1) / 2) * (ww + 0.85)
        mid = i == upper // 2
        B.opening(back, win(u, uy, ww * 0.8, max(1.0, iwan_spring + iwan_rise * 0.34 - uy) * (1.3 if mid else 0.8),
                            trim=0.32), bholes)
    B.wall(back_mat, back, curve[::-1], bholes)
    y = uy - 0.75
    z = zf - depth - batter * y
    B.sweep("sandstone_plain", [(-iwan_w / 2 + 0.2, y, z), (iwan_w / 2 - 0.2, y, z)],
            [(-0.1, -0.5), (0.3, -0.35), (0.65, 0.0), (0.65, 0.25), (-0.1, 0.35)], closed=False)
    B.dentils(Frame(V(0, 0, z), (0, 0, 1)), -a - 1.5, a + 1.5, y - 0.3, 0.8)

    for s in (-1, 1):  # jamb ashlar and hanging lamps
        ashlar(B, fr, *sorted((s * (iwan_w / 2 + 0.15), s * (w / 2 - 1.45))), 0, 7.4, 1.05)
        x = s * (a + 0.75)
        top, y0 = gate_top + 1.0, gate_spring - 0.4
        B.tube("bronze_dark", [back.p(x, top, 1.5), back.p(x, y0 + 0.9, 1.5)], 0.045, 5)
        B.tube("bronze_dark", [back.p(x, top, -0.1), back.p(x, top + 0.25, 0.8), back.p(x, top, 1.5)], 0.08, 6)
        p = back.p(x, y0, 1.5)
        B.lathe("bronze_dark", p.x, p.z, [(0.05, p.y - 0.65), (0.36, p.y - 0.32), (0.3, p.y - 0.2)], 8)
        B.lathe("glow_warm", p.x, p.z, [(0.3, p.y - 0.22), (0.42, p.y + 0.34), (0.26, p.y + 0.48)], 8)
        B.lathe("gold_leaf", p.x, p.z, [(0.5, p.y + 0.46), (0.12, p.y + 0.85), (0.04, p.y + 1.1)], 8)
    B.empties += [("gate_anchor", (0, 0, zf)), ("light_gate", (0, gate_spring + 1.0, zf - depth * 0.6))]
    return fr, zf


# ------------------------------------------------------------------ palaces
def mirage():
    """Royal citadel: turquoise domes, twin minarets, double-tiered gateway."""
    B = Builder()
    B.foundation(-42, 42, -36, 28)
    B.stairs(0, 28.6, 17, 29)

    fr, zf = great_gate(B, 19, 25, 14, 31, 15, 15.5, 10, 5.5, 7.2, 7.2)
    pishtaq_frame(B, fr, 11.6, 29.6, 25.5)
    for x in (-10, 10):
        B.kiosk(x, zf - 3.2, 31.2, 2.0, 4.6, 8, ribs=16)
    B.merlons("sandstone_plain", Frame(V(0, 0, zf - 0.1), (0, 0, 1)), -7.4, 7.4, 31.35, 1.1, 1.7)
    for nrm, x, z in (((1, 0, 0), 12.6, 19), ((-1, 0, 0), -12.6, 19)):
        B.merlons("sandstone_plain", Frame(V(x, 0, z), nrm), -4, 3, 31.3)

    for s in (-1, 1):
        B.minaret(s * 16.4, 23.5, 0, 53, 2.15)

        # inner wing, two storeys
        B.block(s * 19.5, 9, 15, 22, 0, 17, 0.022, open_={
            "f": [niche(-s * 0.6, 2.0, 3.6, 3.8), niche(s * 4.6, 2.0, 3.0, 3.6),
                  win(-s * 0.6, 10.4, 3.0, 2.6), win(s * 4.6, 10.4, 2.0, 2.4)],
            "r" if s > 0 else "l": [niche(u, 2.0, 3.0, 3.6) for u in (-7, -1.5)] + [win(u, 10.4) for u in (-7, -1.5)],
        }, bands=(8.8,))
        B.kiosk(s * 23.8, 16.8, 17.2, 2.4, 4.6, 8)

        # outer wing with a roof loggia
        B.block(s * 31.5, 5, 11, 20, 0, 12, 0.025, open_={
            "f": [niche(-3, 2.0, 2.5, 3.4, "window"), niche(0, 2.0, 2.5, 4.4, "blind"), niche(3, 2.0, 2.5, 3.4, "window")],
            "r" if s > 0 else "l": [niche(u, 2.0, 3.0, 3.8) for u in (-6.5, -2.2, 2.1, 6.4)],
        }, cornice=0.85)
        B.arcade(Frame(V(s * 31.5, 0, 10.5), (0, 0, 1)), -4, 4, 12.25, 4.6, 3, 0.7)
        B.arcade(Frame(V(s * 33.8, 0, 3), (s, 0, 0)), -6, 6, 12.25, 4.6, 4, 0.7)
        B.slab("sandstone_plain", [(s * 31.5 - 4.6, 10.6), (s * 31.5 + 4.6, 10.6), (s * 31.5 + 4.6, -3.4),
                                   (s * 31.5 - 4.6, -3.4)], 17.0, 17.45, 0.12)
        B.bulb(s * 31.5, 3.5, 18.4, 3.3, 5.6, ribs=16)
        B.drum(s * 31.5, 3.5, 17.4, 2.9, 1.1, 8)

        # corner towers
        domed_tower(B, s * 38.2, 15.5, 3.7, 17, 3.5, windows=3)
        domed_tower(B, s * 38.0, -31, 4.4, 24, 4.2, windows=3)

        # curtain wall between them
        B.block(s * 38, -11, 3.2, 34, 0, 10, 0.02, column=0, cornice=0.7,
                open_={"r" if s > 0 else "l": [niche(u, 1.8, 3.6, 3.6) for u in (-12, -6, 0, 6, 12)]})

        # side domed halls
        B.block(s * 22.5, -17, 12.5, 14, 0, 23, 0.018, open_={
            "f": [niche(0, 2.5, 5, 6), win(-2.6, 15.5, 1.8, 2.4), win(2.6, 15.5, 1.8, 2.4)],
            "r" if s > 0 else "l": [niche(0, 2.5, 4.4, 6), win(-3.5, 15.5), win(3.5, 15.5)]})
        B.drum(s * 22.5, -17, 23.2, 5.0, 5.0, 10)
        B.bulb(s * 22.5, -17, 28.2, 5.7, 10.0, ribs=20)

        B.banner(s * 13.2, 5, 17.3, 11, 2.6, 6.5)
        B.brazier(s * 10.6, 0, 30.0, 1.35)
        B.brazier(s * 30, 0, 22.5, 1.25)
        B.brazier(s * 36.0, 12.2, 13.6, 1.1)

    # great hall and dome behind the gate
    B.block(0, -13, 32, 28, 0, 24, 0.014, open_={
        "f": [win(u, 17, 2.4, 2.8) for u in (-12.5, 12.5)],
        "b": [niche(u, 2.5, 5, 8) for u in (-10, 0, 10)] + [win(u, 16, 2.6, 3) for u in (-10, -4, 4, 10)]})
    B.block(0, -14, 24, 22, 24, 30, 0.02, plinth=False, column=0.5, cornice=0.9, mat="sandstone_plain",
            open_={k: [win(u, 1.0, 1.6, 1.8) for u in (-7.5, -4.5, -1.5, 1.5, 4.5, 7.5)] for k in "fblr"})
    B.drum(0, -14, 30.2, 10.0, 7.8, 20)
    B.bulb(0, -14, 38.0, 11.2, 18.0, ribs=32)
    for x in (-10.6, 10.6):
        for z in (-23.6, -4.4):
            B.kiosk(x, z, 30.2, 1.6, 3.8, 8, ribs=8)

    # rear wall with postern
    B.block(0, -34, 70, 3, 0, 9.5, 0.02, column=0, cornice=0.7, sides="b",
            open_={"b": [niche(u, 1.6, 4, 3.4) for u in range(-30, 31, 10)]})
    B.brazier(-6, 31.25, 22.8, 1.0)
    B.brazier(6, 31.25, 22.8, 1.0)
    return B, []


def buttress(B, x, z, nx, nz, h, w=2.2, out=2.6, mat="sandstone_blocks"):
    """Raking pier against a wall face whose outward normal is (nx, nz)."""
    n = V(nx, 0, nz)
    fr = Frame(V(x, 0, z), n.cross(V(0, 1, 0)))
    pl = [(-0.6, 0), (out, 0), (out * 0.86, h * 0.5), (out * 0.62, h * 0.54), (out * 0.42, h * 0.9), (-0.6, h)]
    B.prism(mat, fr, pl, -w / 2, w / 2, 0.14, back=True)
    B.prism("sandstone_plain", fr, [(-0.6, h), (out * 0.42, h * 0.9), (out * 0.5, h * 0.93), (-0.6, h + 0.45)],
            -w / 2 - 0.12, w / 2 + 0.12, 0.08, back=True)


def round_tower(B, x, z, r, h, cap=True, windows=3):
    """Drum watchtower: machicolated head, merlons, a set-back turret under a ribbed dome."""
    poly_tower(B, x, z, r, h, sides=16, windows=windows, taper=0.88)
    ring_merlons(B, x, z, r * 1.2, h + 0.65, sides=12, h=1.7)
    if cap:
        B.drum(x, z, h + 0.65, r * 0.56, r * 0.75, 8)
        B.bulb(x, z, h + 0.65 + r * 0.77, r * 0.64, r * 0.95, ribs=16)


def sandsteel():
    """Fortress of ochre stone and dark bronze: round towers, curtain walls, a stepped keep."""
    B = Builder({"glaze_turquoise": "bronze_dark"})
    B.foundation(-42, 42, -36, 28)
    B.stairs(0, 28.6, 18, 30)
    fr, zf = great_gate(B, 18, 23, 15, 31, 15.5, 14.5, 9.5, 5.5, 9.0, 8.0, leaf="bronze_dark", back_mat="sandstone_plain",
                        upper=3, vault=2, grille="bronze_dark")
    for s in (-1, 1):  # bronze-bound surround and machicolations over the gate
        for u in (8.9, 10.6):
            lo, hi = sorted((s * u, s * (u + 0.35)))
            B.bar("bronze_dark", fr, lo, 7.6, hi, 28.6, -0.05, 0.2, 0.07)
        for y in (10, 14, 18, 22, 26):
            B.boss("gold_leaf", fr, s * 9.9, y, -0.02, 0.45)
    for i in range(12):
        u = -10 + i * 20 / 11
        B.prism("sandstone_plain", fr, [(u - 0.35, 28.2), (u + 0.35, 28.2), (u + 0.35, 29.8), (u - 0.35, 29.8)], -0.05,
                1.0, 0.1)
        B.prism("sandstone_plain", fr, [(u - 0.35, 27.0), (u + 0.35, 27.0), (u + 0.35, 28.2), (u - 0.35, 28.2)], -0.05,
                0.5, 0.1)
    B.bar("sandstone_blocks", fr, -11.2, 29.8, 11.2, 31.6, -0.3, 1.2, 0.15, True)
    B.merlons("sandstone_plain", Frame(V(0, 0, zf + 1.2), (0, 0, 1)), -11.2, 11.2, 31.6, 1.6, 2.0, 0.8, 0.7)

    for s in (-1, 1):
        round_tower(B, s * 16.5, 22.5, 5.6, 35)
        round_tower(B, s * 37, 17, 4.8, 21, windows=2)
        round_tower(B, s * 36, -30, 6.8, 37)
        side = "r" if s > 0 else "l"
        # front curtain
        B.block(s * 27, 15, 14, 4, 0, 15, 0.035, column=0, open_={
            "f": [niche(u, 2.4, 2.6, 4.2, "dark") for u in (-3.6, 3.6)] + [win(u, 10.2, 1.3, 1.6) for u in (-3.6, 0, 3.6)]})
        buttress(B, s * 27, 17, 0, 1, 11)
        # flank curtain
        B.block(s * 37, -7, 4.2, 44, 0, 14, 0.035, column=0, open_={
            side: [niche(u, 2.0, 3.4, 4.0) for u in (-15, -5, 5, 15)] + [win(u, 9.4, 1.2, 1.5) for u in (-10, 0, 10)]})
        for z in (4, -6, -16):
            buttress(B, s * 39, z, s, 0, 11.5)
        B.banner(s * 16.5, 22.5, 35.6 + 5.6 * 1.7, 9, 3.4, 8, 0.0)
        B.banner(s * 36, -30, 37.6 + 6.8 * 1.7, 8, 3.2, 7.5)
        B.banner(s * 27, 15, 15.3, 13, 3.0, 7)
        B.brazier(s * 10.8, 0, 29.6, 1.45)
        B.brazier(s * 28, 0, 23, 1.3)
        B.brazier(s * 37.0, 14.3, -18, 1.3)
        B.brazier(s * 8.0, 31.6, 24.4, 1.1)

    B.block(0, -36 + 2, 62, 3.4, 0, 13, 0.035, column=0, sides="b",
            open_={"b": [niche(u, 2.0, 3.6, 4.0) for u in range(-24, 25, 8)]})

    # stepped keep
    B.block(0, -11, 42, 30, 0, 24, 0.03, column=0.9, bands=(13,), open_={
        "f": [win(u, 16, 2.0, 2.6) for u in (-16, -12.5, 12.5, 16)],
        "l": [win(u, 16, 2.0, 2.6) for u in (-9, -3, 3, 9)] + [niche(u, 3, 3.6, 5) for u in (-9, 3)],
        "r": [win(u, 16, 2.0, 2.6) for u in (-9, -3, 3, 9)] + [niche(u, 3, 3.6, 5) for u in (-3, 9)],
        "b": [win(u, 16, 2.0, 2.6) for u in (-14, -7, 0, 7, 14)]})
    B.block(0, -13, 29, 22, 24, 36, 0.035, plinth=False, column=0.7, cornice=1.1, open_={
        k: [niche(u, 1.6, 3.4, 4.4, "window") for u in (-7.5, 0, 7.5)] for k in "fblr"})
    B.block(0, -14, 18, 15, 36, 45, 0.04, plinth=False, column=0.55, cornice=1.0, open_={
        k: [win(u, 2.0, 1.6, 2.6) for u in (-4, 0, 4)] for k in "fblr"})
    B.drum(0, -14, 45.2, 5.8, 4.2, 12)
    B.bulb(0, -14, 49.4, 6.4, 9.6, ribs=24)
    for x in (-19, 19):
        for z in (2, -24):
            round_tower(B, x, z, 2.6, 29, windows=0)
    for x in (-12.5, 12.5):
        for z in (-22.5, -3.5):
            B.kiosk(x, z, 36.2, 1.7, 3.8, 8, ribs=8)
    return B, []


# ---- observatory
RING_C = (0.0, 44.0, -9.0)


def ring(rad, width, thick, tilt, spin, mat="gold_leaf"):
    """One graduated armillary ring about the sphere centre, point symmetric."""
    R_ = Builder()
    rot = Matrix.Rotation(spin, 3, 'Y') @ Matrix.Rotation(tilt, 3, 'X')
    c = V(*RING_C)
    seg = 96
    w, t = width / 2, thick / 2
    # (radial offset, axial offset): a moulded band with engraved grooves
    sec = [(-t, -w + 0.06), (-t + 0.06, -w), (t - 0.06, -w), (t, -w + 0.06), (t, -w * 0.55), (t - 0.08, -w * 0.45),
           (t, -w * 0.35), (t, w * 0.35), (t - 0.08, w * 0.45), (t, w * 0.55), (t, w - 0.06), (t - 0.06, w),
           (-t + 0.06, w), (-t, w - 0.06)]

    def pt(a, dr, ax):
        return c + rot @ V((rad + dr) * math.cos(a), ax, (rad + dr) * math.sin(a))

    rows = [[pt(TAU * i / seg, dr, ax) for i in range(seg)] for dr, ax in sec]
    rows.append(rows[0])
    R_.loft(mat, rows, flip=True)
    for i in range(72):  # degree marks on both flat faces
        a = TAU * i / 72
        long = i % 6 == 0
        da, d0 = (0.008 if long else 0.004), (t * 0.9 if long else t * 0.4)
        for s in (-1, 1):
            y0, y1 = s * w, s * (w + 0.09)
            q = [pt(a - da, -d0, y1), pt(a + da, -d0, y1), pt(a + da, d0, y1), pt(a - da, d0, y1)]
            b = [pt(a - da, -d0, y0), pt(a + da, -d0, y0), pt(a + da, d0, y0), pt(a - da, d0, y0)]
            if s < 0:
                q, b = q[::-1], b[::-1]
            R_.face(mat, q[::-1])
            for k in range(4):
                R_.face(mat, [b[k], q[k], q[(k + 1) % 4], b[(k + 1) % 4]])
    for k in range(4):  # pivot bosses
        a = TAU * k / 4
        R_.tube(mat, [pt(a, t * 0.5, 0), pt(a, t + 0.25, 0), pt(a, t + 0.45, 0)], [w * 0.7, w * 0.55, 0.05], 10)
    return R_


def circle(c, rad, axis_a, axis_b, a0=0.0, a1=TAU, n=72):
    return [c + axis_a * (rad * math.cos(a)) + axis_b * (rad * math.sin(a))
            for a in [a0 + (a1 - a0) * i / n for i in range(n + (0 if a1 - a0 >= TAU - 1e-6 else 1))]]


def armillary(B):
    """Fixed cradle, meridian and horizon circles, axis, pointer and globe."""
    c = V(*RING_C)
    X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
    B.tube("gold_leaf", circle(c, 13.3, X, Y, n=96), 0.3, 8, True)
    B.tube("bronze_dark", circle(c, 13.3, X, Z, n=96), 0.34, 8, True)
    for i in range(36):
        a = TAU * i / 36
        B.tube("gold_leaf", [c + V(math.sin(a) * 13.3, -0.5, math.cos(a) * 13.3),
                             c + V(math.sin(a) * 13.3, 0.55 + 0.4 * (i % 3 == 0), math.cos(a) * 13.3)], 0.12, 5)
    for i in range(4):  # cradle ribs rising from the dais
        a = TAU * (i + 0.5) / 4
        side = V(math.sin(a), 0, math.cos(a))
        arc = circle(c, 13.6, side, Y, math.radians(-78), 0.0, 20)
        B.tube("bronze_dark", arc, [0.85 - 0.5 * k / 20 for k in range(21)], 8)
        for k in (5, 10, 15):
            B.tube("gold_leaf", [arc[k] - (arc[k + 1] - arc[k]) * 0.3, arc[k] + (arc[k + 1] - arc[k]) * 0.3],
                   0.95 - 0.5 * k / 20, 8)
        top = arc[-1]
        B.lathe("gold_leaf", top.x, top.z, [(0.5, top.y - 0.2), (0.8, top.y + 0.3), (0.45, top.y + 0.9),
                                            (0.2, top.y + 1.6), (0.0, top.y + 2.3)], 10)
    axis = V(math.sin(math.radians(32)), math.cos(math.radians(32)), 0)
    B.tube("bronze_dark", [c - axis * 13.3, c + axis * 13.3], 0.18, 8)
    B.tube("gold_leaf", [c + axis * 13.3, c + axis * 14.6, c + axis * 15.8], [0.25, 0.65, 0.02], 10)
    B.tube("gold_leaf", [c - axis * 13.3, c - axis * 14.4], [0.55, 0.1], 10)
    R = 3.2
    B.lathe("ivory_stone", c.x, c.z, [(max(0.02, R * math.sin(a)), c.y - R * math.cos(a))
                                      for a in [math.pi * i / 16 for i in range(17)]], 32)
    u = axis.cross(Z).normalized()
    for n_, off in ((axis, 0.0), (axis, 1.5), (axis, -1.5), (Z, 0.0), (u, 0.0)):
        a1 = n_.orthogonal().normalized()
        B.tube("gold_leaf", circle(c + n_ * off, math.sqrt(R * R - off * off) + 0.03, a1, n_.cross(a1), n=40),
               0.09, 5, True)


def astrolabe():
    """Ivory and gilt observatory carrying a great armillary sphere."""
    B = Builder({"sandstone_plain": "ivory_stone", "glaze_turquoise": "gold_leaf"})
    B.foundation(-42, 42, -36, 28)
    B.stairs(0, 28.6, 16, 28)
    fr, zf = great_gate(B, 20, 22, 13, 24, 13.5, 11.0, 8.2, 5.0, 6.8, 6.2, mat="ivory_stone", back_mat="sandstone_plain",
                        upper=3, vault=3)
    pishtaq_frame(B, fr, 10.2, 23.0, 20.4, "bronze_dark")
    B.merlons("sandstone_plain", Frame(V(0, 0, zf - 0.1), (0, 0, 1)), -9.5, 9.5, 24.35, 1.2, 1.5)
    for s in (-1, 1):
        B.kiosk(s * 8.4, 22.5, 24.3, 2.0, 4.8, 8, ribs=16)
        B.minaret(s * 14.2, 24.5, 0, 36, 1.55)
        # colonnaded galleries before a set-back range
        B.block(s * 25.5, 10.5, 22, 9, 0, 11.5, 0.012, mat="ivory_stone", column=0, plinth=False, open_={
            "f": [niche(u, 0.6, 2.8, 4.6, "dark" if i % 2 else "window") for i, u in enumerate((-7.2, -2.4, 2.4, 7.2))]})
        B.arcade(Frame(V(s * 25.5, 0, 20), (0, 0, 1)), -9, 9, 0, 9.2, 5, 0.9)
        B.slab("sandstone_plain", [(s * 25.5 - 9.6, 20.2), (s * 25.5 + 9.6, 20.2), (s * 25.5 + 9.6, 14.6),
                                   (s * 25.5 - 9.6, 14.6)], 9.4, 9.9, 0.1)
        # slim sighting towers and corner pavilions
        B.minaret(s * 37.5, 16, 0, 41, 1.75)
        for z, r, h in ((-30, 5.2, 17), (-2, 3.8, 13)):
            poly_tower(B, s * 36.5, z, r, h, mat="ivory_stone", windows=2)
            ring_merlons(B, s * 36.5, z, r * 1.2, h + 0.6, h=1.1)
            B.drum(s * 36.5, z, h + 0.65, r * 0.82, r * 0.8, 10)
            B.bulb(s * 36.5, z, h + 0.65 + r * 0.82, r * 0.94, r * 1.35, ribs=20, rib="bronze_dark")
        B.block(s * 36.5, -16, 3.6, 24, 0, 9, 0.02, mat="ivory_stone", column=0, cornice=0.7,
                open_={"r" if s > 0 else "l": [niche(u, 1.6, 3.2, 3.6) for u in (-8, -2.7, 2.7, 8)]})
        B.banner(s * 11.6, 17, 24.3, 9, 2.4, 6)
        B.brazier(s * 10.0, 0, 29.6, 1.3)
        B.brazier(s * 25.5, 0, 24.5, 1.2)
        B.brazier(s * 19, 11.5, 2.5, 1.2)
    B.block(0, -34, 66, 3, 0, 8, 0.02, mat="ivory_stone", column=0, cornice=0.7, sides="b",
            open_={"b": [niche(u, 1.4, 3.6, 3.2) for u in range(-28, 29, 8)]})

    # terrace, drum and crowning colonnade
    cz = RING_C[2]
    B.block(0, cz, 48, 36, 0, 11.5, 0.02, mat="ivory_stone", column=0.8, merlon=False, open_={
        "f": [win(u, 3.5, 2.6, 3.6) for u in (-18, -13.5, 13.5, 18)],
        "l": [niche(u, 2, 3.8, 5, "blind") for u in (-12, -4, 4, 12)],
        "r": [niche(u, 2, 3.8, 5, "blind") for u in (-12, -4, 4, 12)],
        "b": [niche(u, 2, 3.8, 5, "window") for u in (-18, -9, 0, 9, 18)]})
    for x in (-21, 21):
        for z in (cz - 15, cz + 15):
            B.kiosk(x, z, 11.6, 2.2, 4.8, 8, ribs=16)
    B.lathe("sandstone_plain", 0, cz, [(17.6, 11.4), (17.6, 12.2), (16.6, 12.8)], 16, phase=TAU / 32)
    B.lathe("ivory_stone", 0, cz, [(16.4, 12.6), (15.9, 20.2)], 16, phase=TAU / 32)
    for i in range(16):
        f = around(0, cz, TAU * i / 16, 16.2 * math.cos(math.pi / 16), 13.0)
        c_ = arch(3.0, 3.6, None, "horse", 5)
        B.wall("glow_warm" if i % 2 == 0 else "lattice", Frame(f.p(0, 0, 0.07), f.n), c_[::-1], step=4)
        B.archivolt(f, c_, 0.55, "sandstone_plain", 0.34)
        if i % 2 == 0:
            B.star_lattice("lattice", f, c_, 0.18, 1.1, 0.08, 0.1)
        p = around(0, cz, TAU * (i + 0.5) / 16, 16.2).o
        B.colonnette(p.x, p.z, 12.8, 20.0, 0.42)
    B.muqarnas(0, cz, 20.0, 15.9, 17.4, 1.8, 32, 2)
    B.lathe("sandstone_plain", 0, cz, [(17.4, 21.8), (17.8, 22.0), (17.8, 22.5), (0, 22.6)], 48)
    n = 16
    for i in range(n):  # the crowning colonnade
        a, b = TAU * i / n, TAU * (i + 1) / n
        pa, pb = around(0, cz, a, 15.2).o, around(0, cz, b, 15.2).o
        mid = (pa + pb) / 2
        nrm = V(mid.x, 0, mid.z - cz).normalized()
        half = (pb - pa).length / 2
        f = Frame(V(mid.x, 22.5, mid.z), nrm)
        B.arcade(f, -half + 0.4, half - 0.4, 0, 6.4, 1, 0.7, col_r=0.34)
    B.lathe("sandstone_plain", 0, cz, [(14.4, 28.7), (15.9, 29.0), (16.0, 29.5), (15.2, 29.7), (0, 29.8)], 48)
    for i in range(n):
        p = around(0, cz, TAU * i / n, 15.3).o
        B.lathe("gold_leaf", p.x, p.z, [(0.35, 29.6), (0.2, 30.1), (0.45, 30.5), (0.1, 31.0), (0.0, 31.6)], 8)
    B.lathe("ivory_stone", 0, cz, [(9.5, 22.5), (9.0, 29.6), (9.6, 29.9), (8.4, 30.6), (8.8, 31.4), (7.0, 31.7),
                                    (0, 32.0)], 32)
    for i in range(12):
        f = around(0, cz, TAU * i / 12, 9.2, 23.4)
        c_ = arch(1.8, 2.8, None, "horse", 4)
        B.wall("glow_warm", Frame(f.p(0, 0, 0.1), f.n), c_[::-1], step=4)
        B.archivolt(f, c_, 0.3, "gold_leaf", 0.22)
    armillary(B)
    rings = [("ring_1", ring(12.0, 1.0, 0.45, math.radians(18), 0.0), RING_C),
             ("ring_2", ring(10.6, 0.9, 0.4, math.radians(90), math.radians(35)), RING_C),
             ("ring_3", ring(9.2, 0.8, 0.36, math.radians(56), math.radians(-50)), RING_C)]
    return B, rings


PALACES = {"mirage": ("palace_mirage", mirage), "sandsteel": ("citadel_sandsteel", sandsteel),
           "astrolabe": ("observatory_astrolabe", astrolabe)}
CLOTH = {"mirage": (0.006, 0.09, 0.09), "sandsteel": (0.22, 0.012, 0.014), "astrolabe": (0.015, 0.025, 0.16)}


def views_for(name, B):
    top = max(v[1] for d in B.data.values() for v in d[0])
    return {
        "hero": ((-40, 6, 228), (0, 25, 0), 70),
        "q": ((-72, 20, 92), (2, 21, -2), 40),
        "gate": ((-6, 4.2, 46), (0.3, 9.6, 20), 27),
        "iwan": ((2.5, 4, 40), (-0.3, 9, 20), 30),
        "detail": ((-46, 40, 46), (-9, 38, 2), 55),
        "back": ((70, 40, -85), (0, 18, -8), 40),
    }, top


def run():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    opt = lambda k, d=None: args[args.index(k) + 1] if k in args else d
    render = opt("--render")
    out = opt("--out", MODELS)
    wanted = [a for a in args if a in PALACES] or list(PALACES)
    views_sel = opt("--views", "hero,q,gate,iwan,detail,clay").split(",")
    for name in wanted:
        fname, fn = PALACES[name]
        bpy.ops.wm.read_factory_settings(use_empty=True)
        kit.MATS["cloth_banner"] = (CLOTH[name], 0.0, 0.9, 1.0)
        B, rings = fn()
        print(f"{fname}: {B.tris() + sum(r.tris() for _, r, _ in rings)} tris", flush=True)
        print({m: sum(len(f) - 2 for f in d[1]) for m, d in B.data.items()})
        kit.build(B, rings)
        print("empties", B.empties, "fires", [tuple(round(c, 2) for c in f) for f in B.fires])
        if "--no-export" not in args:
            os.makedirs(out, exist_ok=True)
            kit.export(f"{out}/{fname}.glb")
        if render:
            os.makedirs(render, exist_ok=True)
            views, top = views_for(name, B)
            print("top", round(top, 1))
            kit.stage_scene()
            kit.texture_materials()
            for v, (loc, look, lens) in views.items():
                if v in views_sel:
                    kit.shoot(f"{render}/{name}_{v}.png", loc, look, lens)
            if "clay" in views_sel:
                clay = kit.clay_material()
                for o in bpy.context.scene.objects:
                    if o.type == 'MESH' and o.name != "preview_ground":
                        o.data.materials[0] = clay
                kit.shoot(f"{render}/{name}_clay.png", *views["q"])


if __name__ == "__main__":
    run()
