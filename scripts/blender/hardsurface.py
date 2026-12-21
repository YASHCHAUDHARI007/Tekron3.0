"""Shared hard-surface helpers for the Tekron lab asset generators.

All geometry is authored in glTF space (Y up, +Z toward the viewer) and rotated
to Blender's Z-up at the very end, so the exporter's default Y-up conversion
gives back the authored coordinates.
"""
import math
import bpy
import bmesh
from mathutils import Matrix, Vector

UV_METERS = 2.0  # 1 UV unit = 2 m


def T(x=0, y=0, z=0):
    return Matrix.Translation((x, y, z))


def R(axis, a):
    return Matrix.Rotation(a, 4, axis)


# ---------------------------------------------------------------- bmesh parts
def bevel_sharp(bm, w, seg=2, ang=math.radians(30)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > ang]
    if edges and w > 0:
        bmesh.ops.bevel(bm, geom=edges, offset=w, offset_type='OFFSET', segments=seg,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    return bm


def box(sx, sy, sz, bevel=None, seg=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    w = min(sx, sy, sz) * 0.2 if bevel is None else bevel
    return bevel_sharp(bm, min(w, 0.05, min(sx, sy, sz) * 0.4), seg)


def cyl(r, h, sides=12, r2=None, bevel=0.0, seg=1):
    """Cylinder/cone along local Z."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r,
                          radius2=r if r2 is None else r2, depth=h)
    return bevel_sharp(bm, bevel, seg, math.radians(40)) if bevel else bm


def poly_prism(pts, depth, bevel=0.0, seg=1):
    """Polygon in XY extruded +-depth/2 along Z."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, -depth / 2)) for x, y in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    verts = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts, vec=(0, 0, depth))
    return bevel_sharp(bm, bevel, seg)


def lathe(profile, steps=64, bevel=0.0, seg=1):
    """Closed (r, h) profile revolved around local Y."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, h, 0)) for r, h in profile]
    es = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0),
                   angle=math.tau, steps=steps, use_merge=True, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    return bevel_sharp(bm, bevel, seg, math.radians(35)) if bevel else bm


def annular(sectors, z0, z1, bevel=0.0, seg=1):
    """Annular solid. sectors = [(outer_pts, inner_pts)] ccw in XY; consecutive
    sectors share boundary points. Extruded between z0 and z1 (z1 > z0)."""
    bm = bmesh.new()
    V = {}

    def vert(p, z):
        k = (round(p[0], 5), round(p[1], 5), z)
        if k not in V:
            V[k] = bm.verts.new((p[0], p[1], z))
        return V[k]

    for outer, inner in sectors:
        poly = list(outer) + list(reversed(inner))
        bm.faces.new([vert(p, z1) for p in poly])
        bm.faces.new([vert(p, z0) for p in reversed(poly)])
        for pts, flip in ((outer, False), (inner, True)):
            for a, b in zip(pts[:-1], pts[1:]):
                q = [vert(a, z0), vert(b, z0), vert(b, z1), vert(a, z1)]
                bm.faces.new(q if not flip else q[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bevel_sharp(bm, bevel, seg) if bevel else bm


def polar(r, a):
    return (r * math.cos(a), r * math.sin(a))


# ---------------------------------------------------------------- accumulators
class Acc:
    """Collects bmesh parts for one output mesh object."""

    def __init__(self, name, mat):
        self.name, self.mat = name, mat
        self.verts, self.faces = [], []

    def add(self, bm, m=None):
        m = m or Matrix.Identity(4)
        base = len(self.verts)
        idx = {}
        for i, v in enumerate(bm.verts):
            idx[v.index] = base + i
            self.verts.append(tuple(m @ v.co))
        bm.verts.index_update()
        for f in bm.faces:
            self.faces.append([base + v.index for v in f.verts])
        bm.free()

    def tris(self):
        return sum(len(f) - 2 for f in self.faces)


def make_material(name, color, metallic, rough, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m


def box_uvs(mesh, meters=UV_METERS):
    """Cube projection in object space (== authored glTF space), 1 UV = `meters`."""
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            p = mesh.vertices[mesh.loops[li].vertex_index].co
            if ax == 0:
                u, v = p.z, p.y
            elif ax == 1:
                u, v = p.x, p.z
            else:
                u, v = p.x, p.y
            uv.data[li].uv = (u / meters, v / meters)


def finish(accs, uv=True):
    """Build objects from accumulators (authored Y-up), rotate to Z-up, smooth."""
    objs = []
    for a in accs:
        if not a.faces:
            continue
        me = bpy.data.meshes.new(a.name)
        me.from_pydata(a.verts, [], a.faces)
        me.update()
        me.materials.append(a.mat)
        if uv:
            box_uvs(me)
        o = bpy.data.objects.new(a.name, me)
        bpy.context.scene.collection.objects.link(o)
        objs.append(o)
    for o in objs:
        o.rotation_euler = (math.pi / 2, 0, 0)  # Y-up authored -> Blender Z-up
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return objs


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_apply=True,
                              export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_cameras=False,
                              export_lights=False)


def render(outdir, tag, views, center_lights, res=(1280, 720), samples=24):
    """views = [(name, cam_loc, look_at, lens)] in authored Y-up coords."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.004, 0.006, 1)
    sc.world = w
    conv = lambda p: (p[0], -p[2], p[1])
    for loc, energy, size, tgt in center_lights:
        ld = bpy.data.lights.new("L", 'AREA')
        ld.energy, ld.size = energy, size
        lo = bpy.data.objects.new("L", ld)
        sc.collection.objects.link(lo)
        lo.location = conv(loc)
        d = Vector(conv(tgt)) - lo.location
        lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    for name, loc, look, lens in views:
        cd = bpy.data.cameras.new("c")
        cd.lens = lens
        co = bpy.data.objects.new("c", cd)
        sc.collection.objects.link(co)
        co.location = conv(loc)
        d = Vector(conv(look)) - co.location
        co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.camera = co
        sc.render.filepath = f"{outdir}/{tag}_{name}.png"
        bpy.ops.render.render(write_still=True)
