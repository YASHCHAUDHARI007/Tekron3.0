"""Woven Persian flying carpet -> public/models/arabian/flying_carpet.glb

    Blender -b --python scripts/blender/arabian/carpet.py -- [--out FILE] [--work DIR] [--render DIR] [--no-build]

The design is drawn as vector shapes on one quadrant at 2x, downsampled and
mirrored (strict 4-way symmetry), then woven: knot relief, abrash, raised gold.
Flat in XY here (glTF XZ), flight direction +Y here (glTF -Z). No baked waves:
the runtime ripples the dense grid in a vertex shader.
"""
import math
import os
import subprocess
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default


OUT = arg("--out", os.path.join(ROOT, "public/models/arabian/flying_carpet.glb"))
WORK = arg("--work", tempfile.mkdtemp(prefix="carpet_"))
W, L, HT = 2.2, 3.4, .006
TW, TH = 1344, 2048
TAU = math.tau

CRIMSON, DEEPRED = (.445, .035, .062), (.270, .018, .045)
INDIGO, NIGHT = (.050, .068, .200), (.028, .035, .105)
IVORY, TEAL, DTEAL = (.855, .780, .600), (.150, .420, .405), (.065, .235, .250)
GOLD, INK, ROSE = (.860, .640, .255), (.085, .022, .030), (.720, .300, .240)


# ------------------------------------------------------------------ vector canvas
class Canvas:
    """One quadrant: u = |x| 0..W/2, v = |y| 0..L/2, drawn at 2x of the final texture."""

    def __init__(self):
        self.w, self.h = TW, TH
        self.ppm = self.h / (L / 2)
        self.ppx = self.w / (W / 2)
        self.rgb = np.zeros((self.h, self.w, 3), np.float32)
        self.gold = np.zeros((self.h, self.w), bool)
        self.used = np.zeros((self.h, self.w), bool)  # motif occupancy, for gap filling

    def _box(self, lo, hi):
        x0, y0 = max(0, int(lo[0] * self.ppx) - 1), max(0, int(lo[1] * self.ppm) - 1)
        x1, y1 = min(self.w, int(hi[0] * self.ppx) + 2), min(self.h, int(hi[1] * self.ppm) + 2)
        if x0 >= x1 or y0 >= y1:
            return None
        U = (np.arange(x0, x1) + .5) / self.ppx
        V = (np.arange(y0, y1) + .5) / self.ppm
        return (slice(y0, y1), slice(x0, x1)), U, V

    def _paint(self, sl, mask, color, mark=True):
        self.rgb[sl][mask] = color
        self.gold[sl][mask] = color == GOLD
        if mark:
            self.used[sl] |= mask

    def rect(self, lo, hi, color):
        b = self._box(lo, hi)
        if b:
            sl, U, V = b
            m = (U[None, :] >= lo[0]) & (U[None, :] <= hi[0]) & (V[:, None] >= lo[1]) & (V[:, None] <= hi[1])
            self._paint(sl, m, color, False)

    def poly(self, pts, color, mark=True):
        p = np.asarray(pts, float)
        b = self._box(p.min(0), p.max(0))
        if not b:
            return
        sl, U, V = b
        inside = np.zeros((len(V), len(U)), bool)
        for a, c in zip(p, np.roll(p, -1, 0)):
            if a[1] == c[1]:
                continue
            rows = np.nonzero((V >= min(a[1], c[1])) & (V < max(a[1], c[1])))[0]
            if len(rows):
                xi = a[0] + (V[rows] - a[1]) * (c[0] - a[0]) / (c[1] - a[1])
                inside[rows] ^= U[None, :] < xi[:, None]
        self._paint(sl, inside, color, mark)

    def stroke(self, pts, width, color, closed=False, mark=True):
        p = np.asarray(pts, float)
        if closed:
            p = np.vstack([p, p[:1]])
        wd = np.broadcast_to(np.asarray(width, float), (len(p),)) / 2
        for i in range(len(p) - 1):
            a, c = p[i], p[i + 1]
            r = max(wd[i], wd[i + 1])
            b = self._box(np.minimum(a, c) - r, np.maximum(a, c) + r)
            if not b:
                continue
            sl, U, V = b
            d = c - a
            du, dv = U[None, :] - a[0], V[:, None] - a[1]
            h = np.clip((du * d[0] + dv * d[1]) / (d @ d + 1e-18), 0, 1)
            m = np.hypot(du - h * d[0], dv - h * d[1]) <= wd[i] + (wd[i + 1] - wd[i]) * h
            self._paint(sl, m, color, mark)

    def shape(self, pts, fill, line=GOLD, lw=.0045):
        self.poly(pts, fill)
        if line:
            self.stroke(pts, lw, line, closed=True)

    def dot(self, c, r, color, line=None, lw=.003):
        self.shape(circle(c, r, 24), color, line, lw)


def circle(c, r, n=48):
    a = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)


def lobed(c, rx, ry, lobes, depth, rot=0.0, n=360, point=1.0):
    """Scalloped outline; `point` < 1 makes the tips sharper."""
    a = np.linspace(0, TAU, n, endpoint=False)
    s = np.abs(np.sin((a - rot) * lobes / 2)) ** point
    k = 1 - depth + depth * s
    return np.stack([c[0] + rx * k * np.cos(a), c[1] + ry * k * np.sin(a)], 1)


def local(c, ang, pts):
    ca, sa = math.cos(ang), math.sin(ang)
    return np.asarray(pts) @ np.array([[ca, sa], [-sa, ca]]) + c


def vesica(c, ang, length, width, bend=0.0, n=20):
    """Pointed leaf from c toward ang."""
    t = np.linspace(0, 1, n)
    mid = bend * length * t * t
    half = width / 2 * np.sin(math.pi * t ** .8) ** .9
    a = np.stack([t * length, mid + half], 1)
    b = np.stack([t * length, mid - half], 1)[::-1]
    return local(c, ang, np.vstack([a, b[1:-1]]))


def spline(pts, n=16):
    p = [np.array(q, float) for q in pts]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                             + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-2])
    return np.array(out)


# ------------------------------------------------------------------ motifs
def rosette(cv, c, r, n=8, a=CRIMSON, b=IVORY, core=TEAL, rot=0.0):
    cv.shape(lobed(c, r, r, n, .24, rot, point=.55), a)
    cv.shape(lobed(c, r * .70, r * .70, n, .34, rot + math.pi / n, point=.6), b, INK, .0028)
    for k in range(n):
        ang = rot + TAU * k / n
        cv.poly(vesica(c, ang, r * .58, r * .15), core)
    cv.dot(c, r * .24, GOLD, INK)
    cv.dot(c, r * .11, DEEPRED)


def palmette(cv, c, ang, s, main=IVORY, alt=CRIMSON):
    """Seven-petal fan on a curled calyx, `s` = petal length."""
    for k in (-3, 3, -2, 2, -1, 1, 0):
        a = ang + k * .40
        ln = s * (1 - .07 * abs(k))
        cv.shape(vesica(c, a, ln, ln * .34, bend=.05 * k), main if k % 2 == 0 else alt, GOLD, .0036)
        cv.poly(vesica(local(c, a, [(ln * .34, 0)])[0], a, ln * .46, ln * .11), INK)
    cv.shape(lobed(c, s * .36, s * .36, 6, .22, ang), TEAL)
    cv.dot(c, s * .17, GOLD, INK)
    for side in (-1, 1):
        t = np.linspace(0, 1, 20)
        a = math.pi + side * t * 4.2
        r = s * .24 * (1 - .65 * t)
        cv.stroke(local(c, ang, np.stack([-s * .10 + r * np.cos(a) * .9, side * s * .34 + r * np.sin(a)], 1)),
                  s * .065 * (1 - .6 * t), GOLD)


def boteh(cv, c, ang, s, hook=1, fill=IVORY, inner=CRIMSON):
    """Paisley: fat rounded base, tip curling over."""
    spine = spline([(0, 0), (s * .34, 0), (s * .66, hook * s * .07), (s * .88, hook * s * .24),
                    (s * .86, hook * s * .42)], 12)
    t = np.linspace(0, 1, len(spine))
    half = np.interp(t, [0, .08, .2, .38, .62, .82, 1], [.05, .23, .30, .25, .11, .045, .004]) * s
    tan = np.gradient(spine, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    nor = np.stack([-tan[:, 1], tan[:, 0]], 1)
    for k, col, line in ((1.0, fill, GOLD), (.68, inner, INK), (.36, TEAL, GOLD)):
        half_k = half * k
        out = np.vstack([spine + nor * half_k[:, None], (spine - nor * half_k[:, None])[::-1]])
        cv.shape(local(c, ang, out), col, line, .0036)
    rosette(cv, local(c, ang, [(s * .24, 0)])[0], s * .11, 6, IVORY, CRIMSON, INK)
    for i in range(7, len(spine) - 6, 4):
        for side in (-1, 1):
            cv.dot(local(c, ang, [spine[i] + side * nor[i] * half[i] * .84])[0], s * .018, INDIGO)


def vine(cv, pts, width=.009, color=GOLD, leaves=0.0, leaf_col=TEAL, flip=1):
    p = spline(pts, 18)
    cv.stroke(p, width + .006, INK)
    cv.stroke(p, width, color)
    if leaves:
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        side = flip
        for d in np.arange(leaves * .7, seg[-1] - leaves * .4, leaves):
            i = int(np.searchsorted(seg, d))
            t = p[min(i + 1, len(p) - 1)] - p[i - 1]
            ang = math.atan2(t[1], t[0]) + side * .95
            cv.shape(vesica(p[i], ang, leaves * .80, leaves * .34, bend=-.22 * side), leaf_col, IVORY, .0028)
            cv.stroke(local(p[i], ang, [(0, 0), (leaves * .45, -side * leaves * .03)]), .0022, INK)
            side = -side


def scroll(cv, c, r, a0, turns, sign, width=.009, color=GOLD, bud=True):
    t = np.linspace(0, 1, 60)
    a = a0 + sign * t * turns * TAU
    rr = r * (1 - .72 * t)
    p = np.stack([c[0] + rr * np.cos(a), c[1] + rr * np.sin(a)], 1)
    cv.stroke(p, (width + .006) * (1 - .45 * t), INK)
    cv.stroke(p, width * (1 - .45 * t), color)
    for k in (6, 17, 29):
        out = a[k] + sign * .7
        cv.shape(vesica(p[k], out, r * .55, r * .24, bend=.2 * sign), TEAL, IVORY, .0024)
    if bud:
        rosette(cv, p[-1], r * .26, 6, IVORY, CRIMSON, INK)


# ------------------------------------------------------------------ layout
HU, HV = W / 2, L / 2
BANDS = (.034, .044, .100, .112, .300, .312, .366, .378)  # distances in from the edge


def draw():
    cv = Canvas()
    cv.rect((0, 0), (HU, HV), NIGHT)

    def inset(d, color):
        cv.rect((0, 0), (HU - d, HV - d), color)

    for d, col in zip(BANDS, (GOLD, IVORY, GOLD, INDIGO, GOLD, DTEAL, GOLD, CRIMSON)):
        inset(d, col)
    for d in (.040, .106, .306, .372):  # a dark pinstripe inside every gold rule
        cv.stroke([(HU - d, 0), (HU - d, HV - d), (0, HV - d)], .0028, INK, mark=False)
    cv.used[:] = False
    field(cv)
    borders(cv)
    # selvage stitching
    for t in np.arange(.012, HV, .022):
        cv.stroke([(HU - .024, t), (HU - .012, t + .008)], .005, GOLD)
    for t in np.arange(.012, HU, .022):
        cv.stroke([(t, HV - .024), (t + .008, HV - .012)], .005, GOLD)
    return cv


def borders(cv):
    """Runs are laid along the right side (vertical) and the top end (horizontal)."""
    def run(d0, d1, count_side, count_end, unit):
        c = (d0 + d1) / 2
        for count, length, place in ((count_side, HV - c, lambda s, o: (HU - c - o, s)),
                                     (count_end, HU - c, lambda s, o: (s, HV - c - o))):
            P = length / count
            for k in range(count):
                unit(place, k * P, P, k)

    def outer_guard(place, s0, P, k):
        t = np.linspace(0, 1, 24)
        for sg, col in ((1, CRIMSON), (-1, DTEAL)):
            cv.stroke([place(s0 + P * x, sg * .013 * math.sin(math.pi * x) * (1 if k % 2 == 0 else -1)) for x in t],
                      .0052, col)
        rosette(cv, place(s0, 0), .021, 6, CRIMSON, IVORY, INDIGO)
        cv.dot(place(s0 + P / 2, 0), .0085, INDIGO, GOLD)

    def inner_guard(place, s0, P, k):
        t = np.linspace(0, 1, 24)
        cv.stroke([place(s0 + P * x, .013 * math.sin(TAU * x)) for x in t], .007, IVORY)
        for x, o in ((.25, -.010), (.75, .010)):
            cv.shape(lobed(place(s0 + P * x, o), .013, .013, 5, .3), CRIMSON, GOLD, .0028)
        for x, o in ((0, .016), (.5, -.016)):
            cv.dot(place(s0 + P * x, o), .006, GOLD)

    def main(place, s0, P, k):
        # major rosette at each node, cartouche between, vine weaving through
        t = np.linspace(0, 1, 40)
        for sg in (1, -1):
            cv.stroke([place(s0 + P * x, sg * .066 * math.sin(math.pi * x) ** .8) for x in t], .012, INK)
            cv.stroke([place(s0 + P * x, sg * .066 * math.sin(math.pi * x) ** .8) for x in t], .0065, GOLD)
        mid = np.array(place(s0 + P / 2, 0))
        along = np.array(place(s0 + P, 0)) - np.array(place(s0, 0))
        ang = math.atan2(along[1], along[0])
        a = np.linspace(0, TAU, 160, endpoint=False)
        rad = 1 - .13 * np.abs(np.sin(4 * a)) ** .6 * (1 - np.abs(np.cos(a)) ** 8)
        cart = np.stack([np.cos(a) * rad * P * .235, np.sin(a) * rad * .044], 1)
        cv.shape(local(mid, ang, cart), CRIMSON, IVORY, .006)
        cv.stroke(local(mid, ang, cart * .80), .0034, GOLD, closed=True)
        rosette(cv, mid, .029, 8, IVORY, TEAL, CRIMSON)
        for sx in (-1, 1):
            cv.shape(vesica(local(mid, ang, [(sx * .030, 0)])[0], ang + (0 if sx > 0 else math.pi), .030, .019),
                     TEAL, GOLD, .0028)
        for x in (.27, .73):
            for sg in (-1, 1):
                q = place(s0 + P * x, sg * .072)
                cv.dot(q, .012, IVORY, GOLD)
                cv.dot(q, .005, CRIMSON)
                base = np.array(place(s0 + P * x, sg * .060))
                for side in (-1, 1):
                    cv.shape(vesica(base, ang + (0 if side > 0 else math.pi) - sg * side * .2, .040, .017,
                                    bend=sg * side * .25), TEAL, IVORY, .0022)
        node = np.array(place(s0, 0))
        for j in range(4):
            cv.shape(vesica(node, math.pi / 4 + j * math.pi / 2, .096, .034), TEAL, GOLD, .0034)
        rosette(cv, node, .064, 10, IVORY, CRIMSON, INDIGO)

    run(BANDS[1], BANDS[2], 20, 12, outer_guard)
    run(BANDS[5], BANDS[6], 18, 10, inner_guard)
    run(BANDS[3], BANDS[4], 5, 3, main)
    # corner blocks, one rosette per band corner
    for d0, d1, r in ((BANDS[1], BANDS[2], .024), (BANDS[3], BANDS[4], .080), (BANDS[5], BANDS[6], .023)):
        c = (d0 + d1) / 2
        rosette(cv, (HU - c, HV - c), r, 8, IVORY, CRIMSON, INDIGO, math.pi / 8)


def field(cv):
    fu, fv = HU - BANDS[-1], HV - BANDS[-1]  # .722 x 1.322

    # corner spandrels: a quarter of a second medallion, clipped to the field
    corner = (fu, fv)

    def quarter(rx, ry, lobes, depth):
        p = lobed(corner, rx, ry, lobes, depth, 0, 480, .5)
        return np.minimum(p, (fu, fv))

    cv.shape(quarter(.40, .50, 20, .13), INDIGO, IVORY, .016)
    cv.stroke(quarter(.428, .535, 20, .13), .007, GOLD, closed=True)
    cv.stroke(quarter(.355, .445, 20, .13), .006, GOLD, closed=True)
    vine(cv, [(fu - .30, fv - .02), (fu - .27, fv - .17), (fu - .17, fv - .25), (fu - .09, fv - .34),
              (fu - .02, fv - .37)], .008, leaves=.052)
    scroll(cv, (fu - .23, fv - .09), .072, -.3, 1.3, -1)
    scroll(cv, (fu - .075, fv - .235), .070, 1.9, 1.3, 1)
    palmette(cv, (fu - .085, fv - .105), math.pi * 1.27, .135)
    cv.rect((fu, 0), (HU - BANDS[-1] + .0001, fv), CRIMSON)

    # pendants along the long axis
    cv.stroke([(0, .50), (0, .88)], .012, GOLD)
    cv.shape(lobed((0, .665), .115, .095, 12, .18, 0, point=.5), INDIGO, IVORY, .010)
    rosette(cv, (0, .665), .060, 10, CRIMSON, IVORY, TEAL)
    tip = spline([(0, .745), (.052, .775), (.070, .815), (.040, .865), (.012, .915), (0, .965)], 10)
    cv.shape(np.vstack([tip, (tip * (-1, 1))[::-1]]), DTEAL, GOLD, .008)
    palmette(cv, (0, .795), math.pi / 2, .100)
    palmette(cv, (0, 1.165), -math.pi / 2, .150, IVORY, TEAL)

    # central medallion
    def med(rx, ry, lobes, depth, fill, line, lw):
        cv.shape(lobed((0, 0), rx, ry, lobes, depth, math.pi / 2 - math.pi / lobes * 0, 720, .5), fill, line, lw)

    med(.432, .560, 16, .150, DEEPRED, GOLD, .007)
    med(.405, .528, 16, .150, INDIGO, IVORY, .017)
    med(.368, .482, 16, .150, INDIGO, GOLD, .007)
    for k in range(16):
        a = TAU * k / 16
        c = (.262 * math.cos(a), .345 * math.sin(a))
        ang = math.atan2(math.sin(a) * .345, math.cos(a) * .262)
        if k % 2 == 0:
            palmette(cv, c, ang, .085, IVORY, CRIMSON)
        else:
            rosette(cv, c, .034, 8, CRIMSON, IVORY, TEAL, ang)
        b = a + TAU / 32
        for side in (-1, 1):
            scroll(cv, (.305 * math.cos(b) + side * .016 * -math.sin(b), .400 * math.sin(b) + side * .016 * math.cos(b)),
                   .024, b + side * 2.2, 1.0, side, .005, GOLD, False)
    med(.232, .300, 16, .100, IVORY, GOLD, .008)
    for k in range(16):
        a = TAU * (k + .5) / 16
        c = (.180 * math.cos(a), .235 * math.sin(a))
        boteh(cv, c, math.atan2(math.sin(a) * .235, math.cos(a) * .180) + math.pi, .050, 1 if k % 2 else -1,
              CRIMSON, IVORY)
    med(.140, .186, 12, .170, CRIMSON, GOLD, .009)
    med(.112, .152, 12, .220, DTEAL, IVORY, .006)
    for k in range(8):
        a = TAU * k / 8
        cv.shape(vesica((0, 0), a, .100 + .028 * abs(math.sin(a)), .044), IVORY, GOLD, .005)
        cv.poly(vesica((0, 0), a, .075 + .02 * abs(math.sin(a)), .018), CRIMSON)
    rosette(cv, (0, 0), .058, 12, INDIGO, GOLD, CRIMSON)

    # scrolling vines of the field, symmetric by construction of the mirror
    vine(cv, [(.0, 1.02), (.14, 1.05), (.27, 1.16), (.42, 1.25), (.56, 1.20), (.63, 1.07), (.58, .93),
              (.45, .88)], .010, leaves=.068)
    vine(cv, [(.42, 1.25), (.34, 1.02), (.21, .93), (.19, .80), (.25, .70), (.38, .66), (.52, .70),
              (.64, .62), (.66, .46), (.58, .36)], .010, leaves=.070, flip=-1)
    vine(cv, [(.64, .62), (.55, .55), (.45, .52), (.40, .44)], .007, leaves=.050)
    vine(cv, [(.66, .46), (.68, .30), (.62, .17), (.50, .14), (.47, .0)], .010, leaves=.064)
    scroll(cv, (.20, 1.19), .085, -1.2, 1.35, -1)
    scroll(cv, (.60, 1.245), .058, 3.4, 1.3, 1)
    scroll(cv, (.36, .775), .078, -1.9, 1.3, 1)
    scroll(cv, (.105, .905), .060, .4, 1.3, -1)
    scroll(cv, (.625, .80), .066, 1.6, 1.3, 1)
    scroll(cv, (.545, .255), .070, .6, 1.35, 1)
    scroll(cv, (.645, .055), .056, 2.4, 1.25, -1)
    palmette(cv, (.505, 1.075), math.pi * .30, .125, IVORY, TEAL)
    palmette(cv, (.515, .50), math.pi * .12, .130)
    palmette(cv, (.205, .715), math.pi * 1.05, .090, IVORY, TEAL)
    boteh(cv, (.245, 1.035), 1.15, .150, -1)
    boteh(cv, (.555, .665), 2.30, .145, 1, IVORY, INDIGO)
    boteh(cv, (.495, .045), 1.25, .130, 1)
    for c, r, a, b in (((.42, 1.25), .056, IVORY, CRIMSON), ((.64, .62), .050, IVORY, INDIGO),
                       ((.66, .455), .040, TEAL, IVORY), ((.45, .885), .052, INDIGO, IVORY),
                       ((.0, 1.03), .050, IVORY, CRIMSON), ((.47, .0), .062, IVORY, INDIGO),
                       ((.40, .44), .042, INDIGO, IVORY), ((.63, 1.07), .030, IVORY, TEAL)):
        rosette(cv, c, r, 8, a, b, TEAL)

    # fill what is left with florets and sprigs, never touching a motif
    rng = np.random.default_rng(9)
    ppx, ppm = cv.ppx, cv.ppm

    def free(c, r):
        x, y = int(c[0] * ppx), int(c[1] * ppm)
        rx, ry = int(r * ppx), int(r * ppm)
        if c[0] > fu - r * .8 or c[1] > fv - r * .8:
            return False
        yy, xx = np.ogrid[-ry:ry + 1, -rx:rx + 1]
        y0, x0 = y - ry, x - rx
        mask = (xx / max(rx, 1)) ** 2 + (yy / max(ry, 1)) ** 2 <= 1
        cy0, cx0 = max(0, -y0), max(0, -x0)
        sub = cv.used[y0 + cy0:y0 + mask.shape[0], x0 + cx0:x0 + mask.shape[1]]
        return not (sub & mask[cy0:cy0 + sub.shape[0], cx0:cx0 + sub.shape[1]]).any()

    for radius, tries in ((.040, 2500), (.028, 4000), (.018, 7000), (.010, 9000)):
        for _ in range(tries):
            c = np.array((rng.uniform(0, fu), rng.uniform(0, fv)))
            if not free(c, radius * 1.12):
                continue
            a = rng.uniform(0, TAU)
            if radius > .03:
                rosette(cv, c, radius * .92, 8, IVORY, CRIMSON, INDIGO, a)
            elif radius > .02:
                for k in range(3):
                    cv.shape(vesica(c, a + TAU * k / 3, radius, radius * .48, bend=.25), TEAL, IVORY, .0024)
                cv.dot(c, radius * .28, GOLD, INK, .002)
            elif radius > .015:
                cv.shape(lobed(c, radius * .9, radius * .9, 5, .35, a), ROSE if rng.random() < .5 else IVORY,
                         INK, .0024)
                cv.dot(c, radius * .28, GOLD)
            else:
                cv.shape(vesica(c - radius * .8 * np.array((math.cos(a), math.sin(a))), a, radius * 1.7,
                                radius * .8), DTEAL if rng.random() < .5 else GOLD, None)


# ------------------------------------------------------------------ weave
def vnoise(h, w, cy, cx, seed):
    rng = np.random.default_rng(seed)
    g = rng.random((int(h / cy) + 3, int(w / cx) + 3)).astype(np.float32)
    y, x = np.arange(h) / cy, np.arange(w) / cx
    iy, ix = y.astype(int), x.astype(int)
    fy = (y - iy)[:, None].astype(np.float32)
    fx = (x - ix)[None, :].astype(np.float32)
    a = g[iy][:, ix] * (1 - fx) + g[iy][:, ix + 1] * fx
    b = g[iy + 1][:, ix] * (1 - fx) + g[iy + 1][:, ix + 1] * fx
    return a * (1 - fy) + b * fy


def down(a):
    return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


def mirror(q):
    """Quadrant (v up from centre, u out from centre) -> whole carpet."""
    half = np.concatenate([q[:, ::-1], q], 1)
    return np.concatenate([half[::-1], half], 0)


def box_blur(a, r):
    for ax in (0, 1):
        a = sum(np.roll(a, k, ax) for k in range(-r, r + 1)) / (2 * r + 1)
    return a


def weave(cv):
    rgb = mirror(down(cv.rgb))
    gold = mirror(down(cv.gold.astype(np.float32)))
    h, w = gold.shape
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    # knot rows: 4.5 px pitch (~7.5 mm), alternate rows offset by half a knot
    P = 4.5
    row = np.floor(Y / P)
    kx = (X + (row % 2) * P / 2) / P
    fx, fy = kx % 1 - .5, (Y / P) % 1 - .5
    knot = np.clip(1 - (fx * 1.75) ** 2 - (fy * 1.65) ** 2, 0, 1) ** .6
    tint = np.random.default_rng(4).random((int(h / P) + 3, int(w / P) + 3)).astype(np.float32)
    tint = tint[row.astype(int), np.floor(kx).astype(int)]
    abrash = (vnoise(h, w, 46, 900, 1) - .5) * .20 + (vnoise(h, w, 9, 340, 2) - .5) * .10
    wear = vnoise(h, w, 170, 170, 3) - .5

    wool = 1 - gold
    shade = (.86 + .18 * knot + (tint - .5) * .14 * wool)
    col = rgb * shade[..., None]
    col *= (1 + (abrash + wear * .10) * wool)[..., None]
    fibre = vnoise(h, w, 2, 1, 7) - .5
    col += (fibre * .035)[..., None]
    # metal thread: twisted diagonal glints
    twist = np.sin((X + Y) * TAU / 5.0 + tint * 2)
    col *= (1 + gold * (.08 * twist + (tint - .5) * .09))[..., None]

    raised = box_blur(gold, 2)
    edge = box_blur(gold, 5) * (1 - gold)
    col *= (1 - .30 * np.clip(edge * 2, 0, 1))[..., None]  # gold throws a soft contact shade

    height = knot * (.95 + .5 * (tint - .5)) + raised * (1.8 + .32 * twist) + fibre * .25
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .55
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .55  # rows run +v
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=2)[..., None]

    ao = np.clip(.62 + .38 * knot - .25 * np.clip(edge * 2, 0, 1) + gold * .2, 0, 1)
    rough = .92 + (tint - .5) * .08
    rough = rough * (1 - gold) + (.34 + .12 * (tint - .5) + .05 * twist) * gold
    orm = np.stack([ao, rough, (gold > .5).astype(np.float32) * gold], -1)
    return col, n * .5 + .5, orm


def save_image(name, rgb, srgb):
    h, w = rgb.shape[:2]
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = np.clip(rgb, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=False)
    if not srgb:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(a.ravel())
    img.filepath_raw = os.path.join(WORK, name + ".png")
    img.file_format = "PNG"
    img.save()
    return img


def thread_textures():
    """256x256 atlas. Left half: twisted thread (u round, v along). Right half: turned metal."""
    h, w = 256, 256
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    twist = np.sin(TAU * (X / 42.667 + Y / 16))
    grain = vnoise(h, w, 6, 2, 12) - .5
    col = np.array(GOLD, np.float32) * (.90 + .16 * twist + .18 * grain)[..., None]
    rough = .42 - .08 * twist + .12 * grain
    metal = np.full((h, w), .82, np.float32)
    cap = X >= 128
    tarn = vnoise(h, w, 20, 14, 13)
    col[cap] = (np.array((.90, .69, .31), np.float32) * (.72 + .5 * tarn)[..., None])[cap]
    rough[cap] = (.24 + .28 * (1 - tarn) + grain * .10)[cap]
    metal[cap] = 1
    ao = np.ones((h, w), np.float32)
    return save_image("gold_thread_base", col, True), save_image("gold_thread_orm", np.stack([ao, rough, metal], -1), False)


def material(name, base, orm, normal=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]

    def tex(img):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = img
        return t

    nt.links.new(tex(base).outputs[0], b.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex(orm).outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs["Roughness"])
    nt.links.new(sep.outputs[2], b.inputs["Metallic"])
    if normal:
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tex(normal).outputs[0], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], b.inputs["Normal"])
        g = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        g.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        gn = nt.nodes.new("ShaderNodeGroup")
        gn.node_tree = g
        nt.links.new(sep.outputs[0], gn.inputs[0])
    return mat


# ------------------------------------------------------------------ geometry
class Mesh:
    def __init__(self):
        self.v, self.f, self.uv = [], [], []

    def grid(self, pts, uvs, wrap=False, flip=False):
        """pts[i][j] rows of equal length; uvs likewise (with one extra column if wrap)."""
        ni, nj = len(pts), len(pts[0])
        base = len(self.v)
        for row in pts:
            self.v += [tuple(p) for p in row]
        for i in range(ni - 1):
            for j in range(nj if wrap else nj - 1):
                k = (j + 1) % nj
                face = [base + i * nj + j, base + i * nj + k, base + (i + 1) * nj + k, base + (i + 1) * nj + j]
                uv = [uvs[i][j], uvs[i][j + 1], uvs[i + 1][j + 1], uvs[i + 1][j]]
                if flip:
                    face, uv = face[::-1], uv[::-1]
                self.f.append(face)
                self.uv.append(uv)

    def tube(self, path, radii, sides, u0=0.0, u1=.5, vscale=25.0):
        p = np.asarray(path, float)
        radii = np.broadcast_to(np.asarray(radii, float), (len(p),))
        tan = np.gradient(p, axis=0)
        tan /= np.linalg.norm(tan, axis=1)[:, None]
        ref = np.array((1.0, 0, 0)) if abs(tan[0][0]) < .9 else np.array((0, 1.0, 0))
        rows, uvs, dist = [], [], 0.0
        for i in range(len(p)):
            a = np.cross(tan[i], ref)
            a /= np.linalg.norm(a)
            b = np.cross(tan[i], a)
            dist += np.linalg.norm(p[i] - p[i - 1]) if i else 0
            rows.append([p[i] + radii[i] * (a * math.cos(TAU * s / sides) + b * math.sin(TAU * s / sides))
                         for s in range(sides)])
            uvs.append([(u0 + (u1 - u0) * s / sides, dist * vscale) for s in range(sides + 1)])
        self.grid(rows, uvs, wrap=True)

    def obj(self, name, mat, loc=(0, 0, 0)):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        layer = me.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", np.array([c for f in self.uv for c in f], np.float32).ravel())
        me.materials.append(mat)
        for poly in me.polygons:
            poly.use_smooth = True
        o = bpy.data.objects.new(name, me)
        o.location = loc
        bpy.context.scene.collection.objects.link(o)
        return o


def carpet_uv(x, y):
    return (x / W + .5, y / L + .5)


def make_carpet(mat):
    m = Mesh()
    R = .0072  # bound edge
    hx, hy = W / 2 - R, L / 2 - R

    def sheet(nx, ny, z, flip):
        xs, ys = np.linspace(-hx, hx, nx + 1), np.linspace(-hy, hy, ny + 1)
        m.grid([[(x, y, z) for x in xs] for y in ys], [[carpet_uv(x, y) for x in xs] for y in ys], flip=flip)
        return xs, ys

    xs, ys = sheet(104, 164, HT, False)
    sheet(32, 48, -HT, True)
    # rolled binding: a cord section swept round the perimeter of the top grid
    loop = [(x, ys[0], 0, -1) for x in xs[:-1]] + [(xs[-1], y, 1, 0) for y in ys[:-1]] \
        + [(x, ys[-1], 0, 1) for x in xs[::-1][:-1]] + [(xs[0], y, -1, 0) for y in ys[::-1][:-1]]
    corners = {(xs[0], ys[0]): (-1, -1), (xs[-1], ys[0]): (1, -1), (xs[-1], ys[-1]): (1, 1), (xs[0], ys[-1]): (-1, 1)}
    angs = (0, 45, 90, 135, 180)  # from top to underside
    rows, uvs = [], []
    for i, a in enumerate(angs):
        t = math.radians(a)
        out = R * math.sin(t) * 1.0
        z = HT * math.cos(t)
        row, uv = [], []
        for k, (x, y, nx_, ny_) in enumerate(loop):
            nx_, ny_ = corners.get((x, y), (nx_, ny_))
            row.append((x + nx_ * out, y + ny_ * out, z))
            inward = .004 + .026 * i / 4
            uv.append(carpet_uv(x + nx_ * (R - inward), y + ny_ * (R - inward)))
        uv.append(uv[0])
        rows.append(row)
        uvs.append(uv)
    m.grid(rows, uvs, wrap=True, flip=True)
    o = m.obj("carpet", mat)
    return o


def make_fringe(mat):
    m = Mesh()
    rng = np.random.default_rng(5)
    for end in (-1, 1):
        y0 = end * (L / 2 - .004)
        groups = 40
        for g in range(groups):
            gx = -W / 2 + .03 + (W - .06) * g / (groups - 1)
            knot = np.array((gx, y0 + end * .022, -.001))
            for s in range(3):  # three warp threads tied into one knot
                sx = gx + (s - 1) * .0135
                m.tube([(sx, y0 - end * .004, 0), knot + ((s - 1) * .003, 0, 0)], .0024, 3)
            # knot bead
            m.tube([knot + (0, -end * .006, 0), knot, knot + (0, end * .007, 0)], [.0030, .0066, .0034], 5)
            for s in range(4):
                spread = (s - 1.5) * .0085 + rng.normal(0, .003)
                ln = rng.uniform(.078, .112)
                curl = rng.normal(0, .007)
                z = rng.normal(0, .0016)
                p = [knot + (0, end * .004, 0),
                     knot + (spread * .65, end * ln * .42, -.002 + z),
                     knot + (spread + curl, end * ln, -.009 + z)]
                m.tube(p, [.0025, .0021, .0010], 3)
    return m.obj("fringe", mat)


def lathe_into(m, profile, sides=16):
    rows, uvs = [], []
    for i, (r, z) in enumerate(profile):
        rows.append([(r * math.cos(TAU * s / sides), r * math.sin(TAU * s / sides), z) for s in range(sides)])
        uvs.append([(.52 + .46 * s / sides, i / (len(profile) - 1)) for s in range(sides + 1)])
    m.grid(rows, uvs, wrap=True, flip=profile[-1][1] < profile[0][1])


def make_tassel(name, mat, corner, seed):
    m = Mesh()
    rng = np.random.default_rng(seed)
    # hanging loop and three-ply twisted cord
    m.tube([(.009 * math.sin(a), 0, -.008 + .010 * math.cos(a)) for a in np.linspace(0, TAU, 13)], .0032, 5)
    for k in range(3):
        t = np.linspace(0, 1, 22)
        a = TAU * (k / 3 + 2.4 * t)
        m.tube(np.stack([.0042 * np.cos(a), .0042 * np.sin(a), -.014 - .074 * t], 1), .0042, 5, vscale=30)
    # turned cap: bead, neck, bell with mouldings, lip
    lathe_into(m, [(.0001, -.080), (.0085, -.083), (.0125, -.089), (.0085, -.095), (.0068, -.098), (.0105, -.101),
                   (.0100, -.104), (.0165, -.108), (.0240, -.115), (.0272, -.124), (.0262, -.131), (.0305, -.134),
                   (.0312, -.138), (.0280, -.141), (.0200, -.139), (.0001, -.138)], 18)
    # skirt: two rings of individual threads under the lip
    for count, r0, r1, rad in ((46, .0265, .0400, .0021), (26, .0150, .0230, .0026)):
        for i in range(count):
            a = TAU * (i + rng.uniform(-.25, .25)) / count
            d = np.array((math.cos(a), math.sin(a), 0))
            side = np.array((-d[1], d[0], 0))
            end = -.320 + rng.uniform(-.008, .010)
            wob = rng.normal(0, .004)
            path = [d * r0 * .82 + (0, 0, -.135), d * (r0 * 1.06) + side * wob * .4 + (0, 0, -.178),
                    d * (r1 * .84) + side * wob + (0, 0, -.248),
                    d * (r1 + rng.normal(0, .0025)) + side * wob * .6 + (0, 0, end)]
            m.tube(path, [rad, rad, rad * .92, rad * .55], 3)
    return m.obj(name, mat, corner)


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


# ------------------------------------------------------------------ build
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col, normal, orm = weave(draw())
    print("texture", col.shape)
    weave_mat = material("carpet_weave", save_image("carpet_base", col, True), save_image("carpet_orm", orm, False),
                         save_image("carpet_normal", normal, False))
    tb, to = thread_textures()
    fringe_mat = material("fringe_gold", tb, to)
    tassel_mat = material("tassel_gold", tb, to)
    # cream-gold fringe: same thread layout, paler albedo
    bsdf = fringe_mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].links[0].from_node.image = save_image("fringe_cream_base", cream_pixels(tb), True)

    objs = [make_carpet(weave_mat), make_fringe(fringe_mat)]
    for i, (n, sx, sy) in enumerate((("tassel_fl", -1, 1), ("tassel_fr", 1, 1), ("tassel_bl", -1, -1),
                                     ("tassel_br", 1, -1))):
        # an empty holds the pivot: position quantisation moves a mesh node's own origin
        pivot = bpy.data.objects.new(n, None)
        pivot.location = (sx * (W / 2 - .004), sy * (L / 2 - .004), 0)
        bpy.context.scene.collection.objects.link(pivot)
        mesh = make_tassel(n + "_mesh", tassel_mat, (0, 0, 0), 20 + i)
        mesh.parent = pivot
        objs.append(mesh)
    for o in objs:
        print(o.name, "tris", tris(o))
    print("total tris", sum(map(tris, objs)))

    raw = os.path.join(WORK, "flying_carpet_raw.glb")
    bpy.ops.export_scene.gltf(filepath=raw, export_format="GLB", export_yup=True, export_tangents=False,
                              export_materials="EXPORT", export_cameras=False, export_lights=False)
    a_ = os.path.join(WORK, "a.glb")
    gt = ["npx", "--yes", "@gltf-transform/cli"]
    o_ = os.path.join(WORK, "o.glb")
    for step in (["resize", raw, o_, "--pattern", "carpet_orm", "--width", "672", "--height", "1024"],
                 ["webp", o_, a_, "--quality", "76"],
                 ["meshopt", a_, OUT, "--level", "high", "--quantize-normal", "10"]):
        subprocess.run(gt + step, check=True, cwd=ROOT)
    print("glb bytes", os.path.getsize(OUT))


def cream_pixels(img):
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    lum = a.reshape(h, w, 4)[..., :3] @ np.array((.35, .55, .10), np.float32)
    return np.array((1.0, .90, .66), np.float32) * (lum * 1.28)[..., None]


# ------------------------------------------------------------------ previews
def preview(outdir):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(WORK, "flying_carpet_raw.glb"))
    sc = bpy.context.scene
    meshes = [o for o in sc.objects if o.type == "MESH"]
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 32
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
    stops = ((0, (.12, .06, .03)), (.45, (.35, .17, .07)), (.50, (1.3, .68, .28)), (.60, (.55, .42, .42)),
             (1, (.16, .24, .48)))
    while len(cr.elements) < len(stops):
        cr.elements.new(.5)
    for el, (at, c) in zip(cr.elements, stops):
        el.position, el.color = at, (*c, 1)
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], mr.inputs[0])
    nt.links.new(mr.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], nt.nodes["Background"].inputs[0])
    sc.world = w
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sc.collection.objects.link(sun)
    sun.data.energy, sun.data.color, sun.data.angle = 3.2, (1, .72, .45), .03
    sun.rotation_euler = Vector((-.7, -.35, -.55)).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start = .02
    reals = {o: o.data.materials[0] for o in meshes}
    clay = bpy.data.materials.new("clay")
    clay.use_nodes = True
    clay.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.35, .34, .33, 1)
    only = arg("--views")

    def shot(name, loc, at, lens=None, res=(1000, 700), vfov=None, mats=True, ortho=None):
        if only and name not in only.split(","):
            return
        for o in meshes:
            o.data.materials[0] = reals[o] if mats else clay
        cam.location = loc
        cam.rotation_euler = (Vector(at) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.type = "ORTHO" if ortho else "PERSP"
        if ortho:
            cam.data.ortho_scale = ortho
        if vfov:
            cam.data.sensor_fit = "VERTICAL"
            cam.data.angle = math.radians(vfov)
        else:
            cam.data.sensor_fit = "AUTO"
            cam.data.lens = lens or 50
        sc.render.resolution_x, sc.render.resolution_y = res
        sc.render.filepath = os.path.join(outdir, f"carpet_{name}.png")
        bpy.ops.render.render(write_still=True)

    d = math.radians(25)
    shot("top", (0, 0, 6), (0, 0, 0), res=(760, 1100), ortho=3.75)
    eye = Vector((0, -1.15, 1.35))
    shot("pov", eye, eye + Vector((0, math.cos(d), -math.sin(d))), vfov=70)
    shot("tassel", (-1.80, 2.22, .10), (-1.09, 1.70, -.165), 58)
    shot("corner", (-1.55, -2.25, .55), (-.75, -1.45, 0), 50)
    shot("detail", (.25, -.75, .55), (0, -.15, 0), 45)
    shot("clay", (-2.9, -3.0, 1.7), (0, 0, -.1), 50, mats=False)


os.makedirs(WORK, exist_ok=True)
if "--no-build" not in argv:
    build()
if arg("--render"):
    preview(arg("--render"))
