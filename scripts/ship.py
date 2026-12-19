"""Builds the Tekron spacecraft and exports public/models/ship.glb.

Run: /Applications/Blender.app/Contents/MacOS/Blender -b -P scripts/ship.py

Original design: lofted hull, swept wings, twin nacelles, canopy, landing legs
and a stern boarding ramp (node "Door", hinged at its bottom edge).
Palette: navy, brass, signal cyan. Nose points +Y in Blender (-Z in glTF).
"""
import math
import os

import bmesh
import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models", "ship.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = "NONE"


def mat(name, color, metal=0.0, rough=0.5, emit=None, emit_strength=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def hexc(h):
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (1, 3, 5))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b))


NAVY = mat("Navy", hexc("#1b2370"), 0.55, 0.38)
NAVY_DK = mat("NavyDark", hexc("#0b0e2e"), 0.4, 0.55)
BRASS = mat("Brass", hexc("#f2c14e"), 1.0, 0.28)
CYAN = mat("SignalCyan", hexc("#5ce1ff"), 0.0, 0.3, hexc("#5ce1ff"), 6.0)
GLASS = mat("Canopy", hexc("#0a2a3a"), 0.0, 0.05, hexc("#1c8fb0"), 0.6, alpha=0.72)
if hasattr(GLASS, "blend_method"):
    GLASS.blend_method = "BLEND"
MATS = [NAVY, BRASS, CYAN, NAVY_DK, GLASS]
NAVY_I, BRASS_I, CYAN_I, DK_I, GLASS_I = range(5)


def new_obj(name, bm_or_mesh, mats, loc=(0, 0, 0)):
    if isinstance(bm_or_mesh, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name)
        bm_or_mesh.to_mesh(me)
        bm_or_mesh.free()
    else:
        me = bm_or_mesh
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.location = loc
    bpy.context.collection.objects.link(o)
    return o


def smooth(o, angle=40):
    for p in o.data.polygons:
        p.use_smooth = True
    mod = o.modifiers.new("edge", "EDGE_SPLIT")
    mod.split_angle = math.radians(angle)


def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for mod in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)


def catmull(pts, t):
    n = len(pts) - 1
    i = min(int(t * n), n - 1)
    f = t * n - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n)]
    return [
        0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f ** 3)
        for a, b, c, d in zip(p0, p1, p2, p3)
    ]


# ---------- hull: lofted superellipse rings, nose +Y ----------
STATIONS = [  # y, half width, top z, bottom z
    (-6.0, 1.50, 1.05, -0.70),
    (-5.2, 1.72, 1.25, -0.84),
    (-3.0, 1.88, 1.45, -0.92),
    (-0.6, 1.62, 1.52, -0.86),
    (1.8, 1.22, 1.32, -0.72),
    (3.9, 0.72, 0.84, -0.52),
    (5.3, 0.30, 0.42, -0.30),
    (6.0, 0.05, 0.12, -0.08),
]
NS, NR, EXP = 80, 48, 2.7


def ring(t):
    y, w, top, bot = catmull(STATIONS, t)
    out = []
    for k in range(NR):
        a = 2 * math.pi * k / NR
        c, s = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(c) ** (2 / EXP), c)
        zz = math.copysign(abs(s) ** (2 / EXP), s)
        z = top * zz if zz > 0 else -bot * zz
        out.append((x, y, z))
    return out


bm = bmesh.new()
rings = []
for i in range(NS + 1):
    rings.append([bm.verts.new(v) for v in ring(i / NS)])
for i in range(NS):
    for k in range(NR):
        f = bm.faces.new((rings[i][k], rings[i][(k + 1) % NR], rings[i + 1][(k + 1) % NR], rings[i + 1][k]))
        cy = sum(v.co.y for v in f.verts) / 4
        cx = sum(v.co.x for v in f.verts) / 4
        cz = sum(v.co.z for v in f.verts) / 4
        f.material_index = NAVY_I
        if -4.35 < cy < -4.05 or cy > 5.55:
            f.material_index = BRASS_I
        elif -3.2 < cy < 2.4 and abs(abs(cx) - STATIONS[3][1] * 0.97) < 0.22 and abs(cz - 0.35) < 0.07:
            f.material_index = CYAN_I
        elif cz < -0.3 and abs(cx) < 0.9:
            f.material_index = DK_I
bm.faces.new(reversed(rings[0]))  # stern cap
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
hull = new_obj("Hull", bm, MATS)
smooth(hull, 35)

# ---------- extruded plan-view slabs (wings, fins) ----------
def slab(name, pts, thickness, z0, mat_index, bevel=0.05, plane="XY"):
    bm = bmesh.new()
    vs = [bm.verts.new((p[0], p[1], 0)) for p in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    verts = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, thickness), verts=verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for fc in bm.faces:
        fc.material_index = mat_index
    o = new_obj(name, bm, MATS, (0, 0, z0))
    if plane == "XZ":  # stand the plan shape upright: (x, y) -> (x, z), thickness along Y
        o.rotation_euler = (math.pi / 2, 0, 0)
    mod = o.modifiers.new("bevel", "BEVEL")
    mod.width = bevel
    mod.segments = 3
    mod.limit_method = "ANGLE"
    apply_mods(o)
    return o


wing_r = [(1.3, 1.6), (6.4, -3.1), (6.6, -4.5), (5.6, -4.7), (1.3, -5.3)]
parts = []
for sx in (1, -1):
    pts = [(sx * x, y) for x, y in wing_r]
    if sx < 0:
        pts.reverse()
    w = slab("Wing" + ("R" if sx > 0 else "L"), pts, 0.2, -0.12, NAVY_I, 0.06)
    parts.append(w)
    # brass leading-edge tip cap and cyan tip light
    tip = [(sx * 6.35, -3.0), (sx * 6.65, -4.55), (sx * 6.35, -4.7)]
    if sx < 0:
        tip.reverse()
    parts.append(slab("Tip" + ("R" if sx > 0 else "L"), tip, 0.26, -0.15, BRASS_I, 0.03))
    # winglet fin standing at the wing tip
    wp = [(sx * 0.0, 0.0), (sx * 0.05, 1.15), (sx * 0.0, 1.2), (sx * -0.0, 0.0)]
    wp = [(sx * 0.0, 0.0), (sx * 1.4, 0.2), (sx * 1.1, 1.1), (sx * 0.0, 1.1)]
    if sx < 0:
        wp.reverse()
    fin = slab("Winglet" + ("R" if sx > 0 else "L"), wp, 0.1, 0, NAVY_I, 0.025, "XZ")
    fin.location = (sx * 6.2, -4.3, -0.02)
    parts.append(fin)

# tail fins standing on the aft hull, swept back
for sx in (1, -1):
    fin_pts = [(0.0, 0.0), (-0.4, 1.9), (-1.7, 2.1), (-2.4, 0.0)]
    f = slab("Tail" + ("R" if sx > 0 else "L"), fin_pts, 0.12, 0, NAVY_I, 0.03, "XZ")
    f.rotation_euler = (math.pi / 2, 0, math.pi / 2)  # plan x -> world y, plan y -> world z
    f.location = (sx * 0.95, -3.4, 0.9)
    parts.append(f)

# ---------- nacelles ----------
NAC_X, NAC_Z, NAC_R = 3.0, 0.0, 0.58
for sx in (1, -1):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=NAC_R, depth=4.4, location=(sx * NAC_X, -4.5, NAC_Z), rotation=(math.pi / 2, 0, 0))
    cyl = bpy.context.object
    cyl.name = "Nacelle" + ("R" if sx > 0 else "L")
    cyl.data.materials.append(NAVY)
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=NAC_R, radius2=0.12, depth=1.8, location=(sx * NAC_X, -2.4 + 0.9 - 0.0, NAC_Z), rotation=(-math.pi / 2, 0, 0))
    cone = bpy.context.object
    cone.name = "NacelleNose" + ("R" if sx > 0 else "L")
    cone.data.materials.append(BRASS)
    bpy.ops.mesh.primitive_torus_add(major_radius=NAC_R + 0.02, minor_radius=0.09, major_segments=64, minor_segments=16, location=(sx * NAC_X, -6.7, NAC_Z), rotation=(math.pi / 2, 0, 0))
    ring_o = bpy.context.object
    ring_o.name = "NozzleRing" + ("R" if sx > 0 else "L")
    ring_o.data.materials.append(BRASS)
    bpy.ops.mesh.primitive_circle_add(vertices=64, radius=NAC_R - 0.05, fill_type="NGON", location=(sx * NAC_X, -6.66, NAC_Z), rotation=(math.pi / 2, 0, 0))
    glow = bpy.context.object
    glow.name = "EngineGlow" + ("R" if sx > 0 else "L")
    glow.data.materials.append(CYAN)
    # inner nacelle band
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=NAC_R + 0.03, depth=0.22, location=(sx * NAC_X, -3.6, NAC_Z), rotation=(math.pi / 2, 0, 0))
    band = bpy.context.object
    band.name = "NacelleBand" + ("R" if sx > 0 else "L")
    band.data.materials.append(CYAN)
    for o in (cyl, cone, ring_o, glow, band):
        parts.append(o)
        for p in o.data.polygons:
            p.use_smooth = True
    # pylon joining nacelle to wing
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = (v.co.x * 1.6, v.co.y * 2.6, v.co.z * 0.3)
    pyl = new_obj("Pylon" + ("R" if sx > 0 else "L"), bm, MATS, (sx * 2.2, -4.2, 0.0))
    for p in pyl.data.polygons:
        p.material_index = NAVY_I
    parts.append(pyl)
    empty = bpy.data.objects.new("Engine_" + ("R" if sx > 0 else "L"), None)
    empty.location = (sx * NAC_X, -6.8, NAC_Z)
    bpy.context.collection.objects.link(empty)

# ---------- canopy ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1, location=(0, 2.1, 1.1))
can = bpy.context.object
can.name = "Canopy"
can.scale = (0.78, 1.7, 0.62)
bpy.ops.object.transform_apply(scale=True)
can.data.materials.append(GLASS)
for p in can.data.polygons:
    p.use_smooth = True
# brass canopy frame
bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=0.045, major_segments=64, minor_segments=8, location=(0, 2.1, 1.1))
fr = bpy.context.object
fr.name = "CanopyFrame"
fr.scale = (0.8, 1.72, 1)
bpy.ops.object.transform_apply(scale=True)
fr.data.materials.append(BRASS)
for p in fr.data.polygons:
    p.use_smooth = True
parts += [can, fr]

# ---------- landing legs ----------
def leg(name, x, y):
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.1, depth=1.4, location=(x, y, -1.5))
    s = bpy.context.object
    s.name = name + "Strut"
    s.data.materials.append(NAVY_DK)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.5, depth=0.12, location=(x, y, -2.24))
    pad = bpy.context.object
    pad.name = name + "Pad"
    pad.data.materials.append(BRASS)
    for o in (s, pad):
        for p in o.data.polygons:
            p.use_smooth = True
        parts.append(o)


leg("LegFront", 0, 3.0)
leg("LegRearR", 2.2, -4.2)
leg("LegRearL", -2.2, -4.2)

# ---------- join body ----------
bpy.ops.object.select_all(action="DESELECT")
for o in [hull] + parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = hull
bpy.ops.object.join()
hull.name = "Body"
hull.data.name = "BodyMesh"
# one material slot per distinct material, deduplicated
bpy.ops.object.material_slot_remove_unused()

# ---------- boarding ramp, hinged at its bottom edge ----------
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
for v in bm.verts:
    v.co = (v.co.x * 2.2, v.co.y * 0.14, v.co.z * 1.9 + 0.95)  # hinge at local origin (bottom edge)
for f in bm.faces:
    f.material_index = NAVY_I
    if f.normal.y < -0.5:
        f.material_index = DK_I
door = new_obj("Door", bm, MATS, (0, -6.08, -0.62))
mod = door.modifiers.new("bevel", "BEVEL")
mod.width = 0.03
mod.segments = 2
apply_mods(door)
# brass stripes on the ramp's outer face
bm = bmesh.new()
for i in range(5):
    bmesh.ops.create_cube(bm, size=1)
    bm.verts.ensure_lookup_table()
for k, v in enumerate(bm.verts):
    i = k // 8
    v.co = (v.co.x * 1.8, -0.09 + v.co.y * 0.02, 0.25 + i * 0.36 + v.co.z * 0.08)
stripes = new_obj("DoorStripes", bm, MATS)
for p in stripes.data.polygons:
    p.material_index = BRASS_I
stripes.parent = door
bpy.ops.object.select_all(action="DESELECT")
door.select_set(True)
stripes.select_set(True)
bpy.context.view_layer.objects.active = door
bpy.ops.object.join()
door.name = "Door"
door.data.name = "DoorMesh"
# the joined door keeps its hinge origin
smooth(door, 30)
smooth(hull, 35)

# ---------- triangulate + export ----------
for o in (hull, door):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new("tri", "TRIANGULATE")
    apply_mods(o)

tris = sum(len(o.data.polygons) for o in (hull, door))
print("TRIANGLES", tris)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print("WROTE", os.path.getsize(OUT), "bytes")
