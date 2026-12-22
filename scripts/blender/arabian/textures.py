"""Tileable PBR sets for the Arabian Nights palaces.

Blender -b --python textures.py -- [set ...]
Writes public/textures/arabian/<set>_{color,normal,orm}.webp (1024 px).
Normal maps are OpenGL (+Y up); ORM is R=AO, G=roughness, B=metallic.
Arrays are indexed [row, column] with row 0 at the bottom (v = 0), and every
field is periodic, so all sets tile in both directions.
"""
import os
import sys
import numpy as np
import bpy

N = 1024
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
OUT = os.path.join(ROOT, "public/textures/arabian")
yy, xx = np.mgrid[0:N, 0:N] / N  # 0..1


def noise(beta, seed, lo=1, hi=None, ax=1.0, ay=1.0):
    """Periodic 1/f^beta noise, zero mean, unit variance. ax/ay stretch features."""
    r = np.random.default_rng(seed)
    fx = np.fft.fftfreq(N) * N
    k = np.hypot(fx[None, :] * ax, fx[:, None] * ay)
    amp = np.where(k >= lo, np.maximum(k, 1e-6) ** -beta, 0.0)
    if hi:
        amp *= np.exp(-(k / hi) ** 2)
    f = np.fft.ifft2(amp * np.exp(2j * np.pi * r.random((N, N)))).real
    return f / f.std()


def blur(a, sigma):
    fx = np.fft.fftfreq(N)
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx[None, :] ** 2 + fx[:, None] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * g).real


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = t[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def voronoi(cells, seed, wx=0.0, wy=0.0, jitter=0.9):
    """Periodic Worley: (distance to nearest, gap to second, cell id random)."""
    r = np.random.default_rng(seed)
    pts = (r.random((cells, cells, 2)) - 0.5) * jitter + 0.5
    ids = r.random((cells, cells))
    px, py = (xx + wx) * cells, (yy + wy) * cells
    ix, iy = np.floor(px).astype(int), np.floor(py).astype(int)
    f1 = np.full((N, N), 9.0)
    f2 = f1.copy()
    cid = np.zeros((N, N))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = ix + dx, iy + dy
            p = pts[cy % cells, cx % cells]
            d = np.hypot(cx + p[..., 0] - px, cy + p[..., 1] - py)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            cid = np.where(closer, ids[cy % cells, cx % cells], cid)
            f1 = np.where(closer, d, f1)
    return f1, f2 - f1, cid


def save(name, arr, quality):
    img = bpy.data.images.new(name, N, N, alpha=False)
    img.colorspace_settings.name = 'Non-Color'  # store the bytes as given
    rgba = np.ones((N, N, 4), np.float32)
    rgba[..., :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = os.path.join(OUT, name + ".webp")
    img.file_format = 'WEBP'
    img.save(quality=quality)
    bpy.data.images.remove(img)


def emit(name, color, height_m, tile_m, rough, metal=0.0, ao_extra=1.0, ao_k=1.0):
    """height_m is a height field in metres; normals and AO come from it."""
    px = tile_m / N
    du = (np.roll(height_m, -1, 1) - np.roll(height_m, 1, 1)) / (2 * px)
    dv = (np.roll(height_m, -1, 0) - np.roll(height_m, 1, 0)) / (2 * px)
    n = np.dstack([-du, -dv, np.ones_like(du)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    cav = (np.maximum(blur(height_m, 4) - height_m, 0) / (4 * px)
           + np.maximum(blur(height_m, 16) - height_m, 0) / (16 * px))
    ao = np.clip(1 - 0.55 * ao_k * cav, 0.25, 1) * ao_extra
    orm = np.dstack([ao, np.broadcast_to(rough, (N, N)), np.broadcast_to(metal, (N, N))])
    save(name + "_color", color * (0.72 + 0.28 * ao[..., None]), 86)
    save(name + "_normal", n * 0.5 + 0.5, 90)
    save(name + "_orm", orm, 84)


# ------------------------------------------------------------------ sets
def sandstone_blocks():
    r = np.random.default_rng(7)
    wx = noise(1.8, 1, 3) * 0.0028 + noise(1.0, 2, 20) * 0.0012
    wy = noise(1.8, 3, 3) * 0.0028 + noise(1.0, 4, 20) * 0.0012
    u, v = (xx + wx) % 1, (yy + wy) % 1
    hs = np.array([.52, .44, .48, .40, .56, .42, .46, .38, .34])
    edges = np.concatenate([[0], np.cumsum(hs / hs.sum())])
    edge = np.zeros((N, N))       # distance to nearest joint, metres
    ident = np.zeros((N, N), int)
    lu = np.zeros((N, N))
    lv = np.zeros((N, N))
    nid = 0
    for c in range(len(hs)):
        band = (v >= edges[c]) & (v < edges[c + 1])
        lens = []
        while sum(lens) < 4.0:
            lens.append(r.uniform(0.55, 1.45))
        lens = np.array(lens) * 4.0 / sum(lens)
        cuts = np.concatenate([[0], np.cumsum(lens / 4.0)])
        su = (u - r.random()) % 1
        k = np.clip(np.searchsorted(cuts, su, 'right') - 1, 0, len(lens) - 1)
        du = np.minimum(su - cuts[k], cuts[k + 1] - su) * 4
        dv = np.minimum(v - edges[c], edges[c + 1] - v) * 4
        edge = np.where(band, np.minimum(du, dv), edge)
        ident = np.where(band, nid + k, ident)
        lu = np.where(band, (su - cuts[k]) / (cuts[k + 1] - cuts[k]) - 0.5, lu)
        lv = np.where(band, (v - edges[c]) / (edges[c + 1] - edges[c]) - 0.5, lv)
        nid += len(lens)
    tone = r.random(nid)[ident]
    hue = r.random(nid)[ident]
    tx, ty = r.uniform(-1, 1, nid)[ident], r.uniform(-1, 1, nid)[ident]
    proud = r.uniform(-1, 1, nid)[ident]

    chip = noise(1.4, 5, 8)
    e = edge + chip * 0.006
    face = smooth(0.008, 0.045, e)          # rounded, chipped arrises
    mortar = 1 - smooth(0.006, 0.014, e)
    grain = noise(0.6, 6, 40)
    rough_n = noise(1.7, 8, 6)
    pits = smooth(1.3, 2.4, noise(1.1, 9, 24)) * smooth(-0.2, 1.0, noise(2.0, 10, 2))
    strata = noise(1.6, 11, 2, ax=0.35, ay=2.4)
    h = (face * 0.022 + proud * 0.006 + (tx * lu + ty * lv) * 0.012 + rough_n * 0.0035
         + grain * 0.0009 + strata * 0.0018 - pits * 0.009 - smooth(1.4, 2.6, chip) * 0.008)
    h = np.where(mortar > 0.5, grain * 0.0012 - 0.002, h)

    col = mix(rgb("bd8a55"), rgb("dcb07a"), tone)
    col = mix(col, rgb("bd8552"), smooth(0.72, 0.95, hue) * 0.75)
    col = mix(col, rgb("d9bd92"), smooth(0.82, 1.0, 1 - hue) * 0.8)
    col *= (1 + strata * 0.035 + rough_n * 0.04 + grain * 0.03)[..., None]
    col = mix(col, rgb("8a5f3c"), smooth(0.6, 2.2, noise(2.0, 12, 1)) * 0.35)
    col = mix(col, col * 0.62, pits)
    col = mix(col, rgb("c7a883") * (1 + grain * 0.06)[..., None], mortar)
    emit("sandstone_blocks", col, h, 4.0, 0.86 + grain * 0.03 - face * 0.04)


def sandstone_plain():
    big, mid, grain = noise(2.0, 21, 1), noise(1.6, 22, 8), noise(0.6, 23, 40)
    pits = smooth(1.5, 2.6, noise(1.1, 24, 20))
    strata = noise(1.5, 25, 2, ax=0.3, ay=2.8)
    cr = noise(1.9, 26, 3)
    crack = (1 - smooth(0.0, 0.05, np.abs(cr))) * smooth(0.6, 1.6, noise(2.0, 27, 2))
    h = big * 0.003 + mid * 0.0022 + grain * 0.0006 + strata * 0.0012 - pits * 0.005 - crack * 0.006
    col = mix(rgb("cf9f6a"), rgb("e0bc8a"), smooth(-1.5, 1.5, big))
    col = mix(col, rgb("a8754a"), smooth(0.5, 2.0, noise(2.0, 28, 1)) * 0.5)
    col *= (1 + strata * 0.03 + mid * 0.025 + grain * 0.035)[..., None]
    col = mix(col, col * 0.6, np.clip(pits + crack, 0, 1))
    emit("sandstone_plain", col, h, 2.0, 0.8 + grain * 0.03)


def ivory_stone():
    big, mid, grain = noise(2.0, 31, 1), noise(1.6, 32, 6), noise(0.7, 33, 30)
    wx = noise(2.0, 34, 2) * 0.05
    vein = 1 - smooth(0.0, 0.16, np.abs(np.sin((xx + 2 * yy + wx + noise(1.8, 35, 3) * 0.02) * np.pi * 3)))
    # large dressed slabs, 1 m x 0.5 m, fine joints, staggered
    row = np.floor(yy * 4)
    du = np.abs(((xx * 2 + (row % 2) * 0.5) % 1) - 0.5)
    dv = np.abs(((yy * 4) % 1) - 0.5)
    e = np.minimum((0.5 - du) * 1.0, (0.5 - dv) * 0.5) + noise(1.3, 36, 10) * 0.0015
    joint = 1 - smooth(0.002, 0.008, e)
    pits = smooth(1.9, 2.9, noise(1.0, 37, 30))
    h = smooth(0.002, 0.02, e) * 0.006 + mid * 0.0008 + grain * 0.0002 - pits * 0.0025
    col = mix(rgb("e6d5b4"), rgb("f3e8cf"), smooth(-1.5, 1.5, big))
    col = mix(col, rgb("c9ae84"), vein * smooth(-0.3, 1.5, mid) * 0.55)
    col = mix(col, rgb("b8976a"), smooth(0.7, 2.2, noise(2.0, 38, 1)) * 0.4)
    col *= (1 + grain * 0.018)[..., None]
    col = mix(col, rgb("9c825f"), np.clip(joint * 0.75 + pits * 0.5, 0, 1))
    emit("ivory_stone", col, h, 2.0, 0.55 + grain * 0.03 + joint * 0.3)


def glaze_turquoise():
    T = 16  # 12.5 cm tiles
    r = np.random.default_rng(41)
    wx, wy = noise(1.4, 42, 10) * 0.0007, noise(1.4, 43, 10) * 0.0007
    py = (yy + wy) * T
    row = np.floor(py).astype(int) % T
    px = (xx + wx) * T + (row % 2) * 0.5
    colx = np.floor(px).astype(int) % T
    fu, fv = px % 1 - 0.5, py % 1 - 0.5
    e = 0.5 - np.maximum(np.abs(fu), np.abs(fv))  # in tile units
    tone, pick = r.random((T, T))[row, colx], r.random((T, T))[row, colx]
    tx, ty = r.uniform(-1, 1, (T, T))[row, colx], r.uniform(-1, 1, (T, T))[row, colx]
    grout = 1 - smooth(0.02, 0.05, e)
    face = smooth(0.02, 0.14, e)
    _, gap, _ = voronoi(46, 44, noise(1.6, 45, 6) * 0.004, noise(1.6, 46, 6) * 0.004)
    craze = 1 - smooth(0.0, 0.07, gap)
    wear = noise(1.5, 47, 4) + noise(1.0, 48, 20) * 0.45
    clay = np.maximum(smooth(1.75, 2.0, wear), (pick > 0.98) * smooth(-0.6, -0.2, wear))
    clay = np.maximum(clay, smooth(1.2, 1.9, wear) * (1 - smooth(0.04, 0.16, e)))
    h = face * 0.004 + (tx * fu + ty * fv) * 0.0016 + noise(2.0, 49, 8) * 0.0005
    h = h - craze * 0.0002 - clay * 0.0022 + clay * noise(0.8, 50, 30) * 0.0005
    col = mix(rgb("127a7c"), rgb("2fb0a8"), tone)
    col = mix(col, rgb("14557c"), (pick < 0.12).astype(float))
    col = mix(col, rgb("6fc6b4"), ((pick > 0.12) & (pick < 0.2)).astype(float))
    col *= (1 + noise(1.7, 51, 3) * 0.09)[..., None]
    col = mix(col, col * 0.55, craze * 0.6)
    col = mix(col, rgb("b0774c") * (1 + noise(0.8, 52, 20) * 0.1)[..., None], clay)
    col = mix(col, rgb("a89272"), grout)
    rough = np.clip(0.16 + noise(1.8, 53, 3) * 0.04 + craze * 0.15 + clay * 0.65 + grout * 0.7, 0.08, 0.95)
    emit("glaze_turquoise", col, h, 2.0, rough, 0.05 * (1 - clay))


def gold_leaf():
    f1, gap, cid = voronoi(34, 61, noise(1.6, 62, 4) * 0.006, noise(1.6, 63, 4) * 0.006)
    dimple = np.clip(f1, 0, 0.8) ** 2
    seamx = np.minimum((xx * 8 + noise(1.6, 64, 8) * 0.012) % 1, (yy * 8 + noise(1.6, 65, 8) * 0.012) % 1)
    seam = 1 - smooth(0.0, 0.025, seamx)    # overlapping leaf squares
    fine = noise(1.2, 66, 16)
    h = dimple * 0.0045 + fine * 0.00012 + seam * 0.0004
    pat = smooth(0.9, 2.6, noise(1.6, 67, 3) + noise(1.0, 68, 24) * 0.35) * (1 - smooth(0.0, 0.5, dimple * 3) * 0.6)
    col = mix(rgb("e3ac49"), rgb("f9d27c"), smooth(-1.5, 1.5, noise(1.8, 69, 2) + (cid - 0.5)))
    col = mix(col, rgb("8a6a2e"), pat * 0.55)
    col *= (1 + fine * 0.03 - seam * 0.08)[..., None]
    emit("gold_leaf", col, h, 2.0, np.clip(0.27 + pat * 0.3 + fine * 0.03, 0.15, 0.8), 1.0 - pat * 0.2, ao_k=0.3)


def bronze_dark():
    f1, _, cid = voronoi(22, 71, noise(1.6, 72, 4) * 0.01, noise(1.6, 73, 4) * 0.01)
    brush = noise(0.9, 74, 8, ax=0.12, ay=1.6)
    pit = smooth(1.6, 2.8, noise(1.1, 75, 20))
    h = np.clip(f1, 0, 0.8) ** 2 * 0.003 + brush * 0.00008 - pit * 0.0015
    worn = smooth(-0.2, 1.8, noise(1.7, 76, 2))
    verd = smooth(1.0, 2.1, noise(1.5, 77, 4) + noise(0.9, 78, 30) * 0.4)
    col = mix(rgb("3b2a1b"), rgb("7d5a34"), worn * 0.8 + (cid - 0.5) * 0.25 + 0.1)
    col *= (1 + brush * 0.05)[..., None]
    col = mix(col, rgb("4f7a66"), verd * 0.75)
    col = mix(col, col * 0.6, pit)
    emit("bronze_dark", col, h, 2.0, np.clip(0.45 - worn * 0.14 + verd * 0.35 + brush * 0.02, 0.2, 0.9),
         0.9 - verd * 0.6, ao_k=0.4)


def wood_door():
    P = 8  # 25 cm planks
    r = np.random.default_rng(81)
    u = (xx + noise(1.8, 82, 3, ax=2, ay=0.4) * 0.0015) * P
    k = np.floor(u).astype(int) % P
    fu = u % 1
    e = np.minimum(fu, 1 - fu) / P * 2
    off = r.random(P)[k]
    warp = noise(2.2, 83, 2, ax=1.6, ay=0.5) * 0.02
    g = noise(1.0, 84, 6, ax=0.6, ay=12)          # long vertical fibres
    ring = np.sin((xx + warp * 0.6 + off) * 2 * np.pi * 34 + noise(1.8, 85, 3, ay=6) * 1.6)
    gap = 1 - smooth(0.002, 0.008, e)
    h = smooth(0.002, 0.018, e) * 0.012 + g * 0.0008 + ring * 0.00035
    col = mix(rgb("4a2a16"), rgb("7a4a27"), r.random(P)[k] * 0.7 + smooth(-1, 1, ring) * 0.3)
    col *= (1 + g * 0.13)[..., None]
    col = mix(col, rgb("9a7a58"), smooth(0.9, 2.3, noise(1.6, 86, 3)) * 0.35)
    col = mix(col, rgb("140b06"), gap)
    emit("wood_door", col, h, 2.0, np.clip(0.6 + g * 0.05 - smooth(0, 2, noise(2, 87, 2)) * 0.12, 0.35, 0.9))


def lattice():
    """Carved interlaced eight-point star and cross, two cells per metre."""
    C = 2
    u = (xx * C) % 1 - 0.5
    v = (yy * C) % 1 - 0.5

    def star(u, v, s):
        sq = np.maximum(np.abs(u), np.abs(v)) - s
        di = (np.abs(u) + np.abs(v)) / np.sqrt(2) - s
        return np.minimum(sq, di)

    d0 = star(u, v, 0.31)
    cu, cv = (u % 1) - 0.5, (v % 1) - 0.5        # corner stars
    d1 = star(cu, cv, 0.2)
    straps = np.minimum(np.abs(d0), np.abs(d1))
    # straps joining centre and corner stars along the diagonals and axes
    diag = np.abs(np.abs(u) - np.abs(v)) / np.sqrt(2)
    axis = np.minimum(np.abs(u), np.abs(v))
    outside = (d0 > 0) & (d1 > 0)
    straps = np.where(outside, np.minimum(straps, np.minimum(diag, axis)), straps)
    band = 1 - smooth(0.030, 0.042, straps)
    groove = 1 - smooth(0.004, 0.012, straps)
    rad, ang = np.hypot(u, v), np.arctan2(v, u)
    petal = 0.075 + 0.075 * np.abs(np.cos(ang * 4))
    ros = smooth(-0.015, 0.02, petal - rad)
    boss = smooth(0.0, 0.03, 0.04 - rad)
    cros = smooth(-0.01, 0.02, 0.07 + 0.035 * np.cos(np.arctan2(cv, cu) * 4) - np.hypot(cu, cv))
    mid, grain = noise(1.7, 92, 6), noise(0.7, 93, 40)
    h = (band * 0.024 - groove * 0.006 + (ros * 0.011 + boss * 0.008 + cros * 0.01) * (1 - band)
         + mid * 0.0008 + grain * 0.00025)
    field = np.clip(1 - band - ros - cros, 0, 1)
    col = mix(rgb("d5a873"), rgb("e6c391"), smooth(-1.5, 1.5, noise(2.0, 94, 1)))
    col = mix(col, rgb("6e452a"), field * 0.62)   # deep ground of the carving
    col = mix(col, rgb("2f8f8c"), (boss + cros * 0.0) * (1 - band) * 0.9)
    col = mix(col, rgb("b98a58"), cros * (1 - band) * 0.5)
    col *= (1 + mid * 0.035 + grain * 0.03)[..., None]
    col = mix(col, col * 0.7, groove)
    emit("lattice", col, h, 1.0, 0.78 + grain * 0.03)


SETS = (sandstone_blocks, sandstone_plain, ivory_stone, glaze_turquoise, gold_leaf, bronze_dark, wood_door, lattice)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for fn in SETS:
        if not want or fn.__name__ in want:
            fn()
            print("texture", fn.__name__, flush=True)
