"""
Spike Beach - Blender asset builder.

Builds every 3D asset for the game procedurally and exports each one as GLB.
Run headless:
    blender -b --factory-startup --python tools/blender/build_assets.py -- <out_dir> [preview.png] [scene.blend]

Conventions (Blender, Z up, models face -Y so they face +Z in three.js after the glTF Y-up conversion):
  * The athlete is a hierarchy of joint empties (Hips, Spine, Head, ShoulderL/R, ElbowL/R, HipL/R, KneeL/R)
    with identity rest rotation, so the game animates it procedurally by rotating those nodes.
  * Materials named Shirt / Shorts / Skin / Hair / Accent are recoloured per player at runtime.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else "public/models")
PREVIEW = argv[1] if len(argv) > 1 else None
BLEND = argv[2] if len(argv) > 2 else None
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene


# ---------------------------------------------------------------- helpers
def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, hexcol, rough=0.65, metal=0.0, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    try:
        if m.node_tree is None: m.use_nodes = True
    except Exception:
        pass
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*srgb(hexcol), 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    m.diffuse_color = (*srgb(hexcol), 1.0)
    m.use_backface_culling = False
    return m


class Asset:
    """A collection holding one exported asset."""

    def __init__(self, name):
        self.name = name
        self.coll = bpy.data.collections.new(name)
        SCENE.collection.children.link(self.coll)
        self.world = {}  # name -> world position of joint empties

    def link(self, ob):
        self.coll.objects.link(ob)
        return ob

    def empty(self, name, loc, parent=None):
        e = bpy.data.objects.new(name, None)
        e.empty_display_size = 0.06
        e.empty_display_type = "SPHERE"
        self.link(e)
        loc = Vector(loc)
        self.world[name] = loc
        if parent is not None:
            e.parent = parent
            e.location = loc - self.world[parent.name]
        else:
            e.location = loc
        return e

    def mesh(self, name, bm, material, parent=None, smooth=True, mats=None):
        if smooth:
            for f in bm.faces:
                f.smooth = True
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        for m in (mats or [material]):
            me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        self.link(ob)
        if parent is not None:
            ob.parent = parent
            ob.location = -self.world.get(parent.name, parent.location)
        return ob


def bm_ellipsoid(center, radii, segs=18, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector(radii), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return bm


def bm_rbox(center, size, bevel=0.35, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    off = min(size) * bevel
    bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=off, segments=segs, profile=0.5,
                    affect="EDGES", clamp_overlap=True)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return bm


def bm_cyl(p0, p1, r0, r1, segs=14, caps=True):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=d.length)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bmesh.ops.rotate(bm, verts=bm.verts, cent=Vector(), matrix=q.to_matrix())
    bmesh.ops.translate(bm, vec=(p0 + p1) / 2, verts=bm.verts)
    return bm


def bm_tilt(bm, center, deg):
    """rotate a bmesh about the Y axis (in the face plane) around a point - for angled brows/eyes."""
    from mathutils import Matrix
    bmesh.ops.rotate(bm, verts=bm.verts, cent=center, matrix=Matrix.Rotation(math.radians(deg), 3, "Y"))
    return bm


def bm_merge(*bms):
    out = bmesh.new()
    me = bpy.data.meshes.new("_tmp")
    for b in bms:
        b.to_mesh(me)
        out.from_mesh(me)
        b.free()
    bpy.data.meshes.remove(me)
    return out


def export(asset, filename):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in asset.coll.all_objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, filename), export_format="GLB",
                              use_selection=True, export_apply=True, export_yup=True)
    print("exported", filename, len(asset.coll.all_objects), "objects")


# ---------------------------------------------------------------- materials
M = {
    "Skin": mat("Skin", "#e0a878", 0.55),
    "Shirt": mat("Shirt", "#e8463c", 0.6),
    "Shorts": mat("Shorts", "#1d2b4f", 0.7),
    "Hair": mat("Hair", "#3a2414", 0.8),
    "Accent": mat("Accent", "#ffffff", 0.5),
    "Eye": mat("Eye", "#15121a", 0.2),
    "EyeWhite": mat("EyeWhite", "#ffffff", 0.3),
    "Mouth": mat("Mouth", "#d2384f", 0.5),
    "Teeth": mat("Teeth", "#fffdf2", 0.3),
    "Shades": mat("Shades", "#15131f", 0.15),
    "Iris": mat("Iris", "#3a7bd5", 0.3),
    "Blush": mat("Blush", "#ff8fa3", 0.6),
    "Shoe": mat("Shoe", "#f4f1ea", 0.6),
    "Sole": mat("Sole", "#3b3b44", 0.8),
    "Pad": mat("Pad", "#2b2b33", 0.7),
    "Sock": mat("Sock", "#ffffff", 0.7),
    "Sweat": mat("Sweat", "#9fe0ff", 0.2),
    "MouthDark": mat("MouthDark", "#5a1424", 0.6),
}


# ---------------------------------------------------------------- athlete
def build_athlete():
    """Anime-flavoured cartoon beach baller: big head with shiny eyes, swoopy spiky hair and an athletic
    long-legged body. A second, goofy face (googly eyes, buck teeth) can be switched on at runtime."""
    a = Asset("Athlete")
    root = a.empty("Athlete", (0, 0, 0))
    hips = a.empty("Hips", (0, 0, 0.9), root)
    a.mesh("Pelvis", bm_rbox((0, 0, 0.9), (0.36, 0.24, 0.22), 0.45), M["Shorts"], hips)

    spine = a.empty("Spine", (0, 0, 0.98), hips)
    # athletic torso: chest wider than the waist
    a.mesh("Torso", bm_merge(bm_rbox((0, 0, 1.22), (0.44, 0.25, 0.36), 0.5),
                             bm_rbox((0, 0, 1.04), (0.34, 0.21, 0.2), 0.5)), M["Shirt"], spine)
    a.mesh("TorsoStripe", bm_merge(bm_rbox((0.2, 0, 1.18), (0.03, 0.17, 0.34), 0.4),
                                   bm_rbox((-0.2, 0, 1.18), (0.03, 0.17, 0.34), 0.4)), M["Accent"], spine)
    a.mesh("Neck", bm_cyl((0, 0, 1.38), (0, 0, 1.52), 0.05, 0.048), M["Skin"], spine)
    # indoor jersey collar (toggled at runtime with the sleeves)
    a.mesh("JerseyCollar", bm_ellipsoid((0, -0.005, 1.385), (0.098, 0.078, 0.026), 20, 8), M["Accent"], spine)

    H0 = 1.5
    head = a.empty("Head", (0, 0, H0), spine)

    def h(x, y, dz):
        return (x, y, H0 + dz)

    a.mesh("HeadMesh", bm_merge(bm_ellipsoid(h(0, 0, 0.15), (0.15, 0.15, 0.175), 24, 16),
                                bm_ellipsoid(h(0, -0.035, 0.045), (0.105, 0.1, 0.085), 18, 12)), M["Skin"], head)

    # --- sports-anime face (default): sharp, determined eyes angled toward the nose
    def pair(fn, x, *args, tilt=0.0, **kw):
        L = fn(h(x, *args[0]), *args[1:], **kw)
        R = fn(h(-x, *args[0]), *args[1:], **kw)
        if tilt:
            bm_tilt(L, h(x, *args[0]), tilt)
            bm_tilt(R, h(-x, *args[0]), -tilt)
        return bm_merge(L, R)

    a.mesh("AnimeEyeWhites", pair(bm_ellipsoid, 0.057, (-0.127, 0.108), (0.047, 0.026, 0.037), 18, 12, tilt=-8),
           M["EyeWhite"], head)
    a.mesh("AnimeIris", pair(bm_ellipsoid, 0.053, (-0.142, 0.104), (0.03, 0.014, 0.033), 16, 10), M["Iris"], head)
    a.mesh("AnimePupil", pair(bm_ellipsoid, 0.053, (-0.153, 0.103), (0.014, 0.007, 0.019), 12, 8), M["Eye"], head)
    a.mesh("AnimeShine", pair(bm_ellipsoid, 0.044, (-0.157, 0.117), (0.009, 0.004, 0.01), 8, 6), M["EyeWhite"], head)
    a.mesh("AnimeLash", pair(bm_rbox, 0.058, (-0.143, 0.139), (0.104, 0.022, 0.017), 0.35, 2, tilt=-14), M["Eye"], head)
    a.mesh("AnimeBrows", pair(bm_rbox, 0.064, (-0.145, 0.172), (0.075, 0.02, 0.018), 0.35, 2, tilt=-18), M["Hair"], head)
    # alternative anime eye shapes (runtime picks one set): big round eager eyes / half-lidded calm eyes
    a.mesh("RoundEyeWhites", pair(bm_ellipsoid, 0.058, (-0.126, 0.11), (0.046, 0.027, 0.048), 18, 12), M["EyeWhite"], head)
    a.mesh("RoundIris", pair(bm_ellipsoid, 0.056, (-0.143, 0.104), (0.034, 0.014, 0.041), 16, 10), M["Iris"], head)
    a.mesh("RoundPupil", pair(bm_ellipsoid, 0.056, (-0.154, 0.1), (0.017, 0.007, 0.022), 12, 8), M["Eye"], head)
    a.mesh("RoundShine", bm_merge(pair(bm_ellipsoid, 0.045, (-0.159, 0.124), (0.012, 0.005, 0.013), 8, 6),
                                  pair(bm_ellipsoid, 0.068, (-0.157, 0.086), (0.006, 0.004, 0.006), 6, 4)), M["EyeWhite"], head)
    a.mesh("RoundLash", pair(bm_rbox, 0.058, (-0.142, 0.158), (0.1, 0.02, 0.014), 0.35, 2, tilt=6), M["Eye"], head)
    a.mesh("RoundBrows", pair(bm_rbox, 0.062, (-0.145, 0.197), (0.07, 0.018, 0.016), 0.35, 2, tilt=10), M["Hair"], head)
    a.mesh("SleepyEyeWhites", pair(bm_ellipsoid, 0.057, (-0.127, 0.102), (0.047, 0.026, 0.028), 18, 12, tilt=-4), M["EyeWhite"], head)
    a.mesh("SleepyIris", pair(bm_ellipsoid, 0.054, (-0.141, 0.096), (0.027, 0.013, 0.024), 14, 8), M["Iris"], head)
    a.mesh("SleepyPupil", pair(bm_ellipsoid, 0.054, (-0.151, 0.094), (0.012, 0.006, 0.013), 10, 6), M["Eye"], head)
    a.mesh("SleepyLid", pair(bm_ellipsoid, 0.057, (-0.139, 0.124), (0.051, 0.021, 0.013), 14, 8, tilt=-4), M["Skin"], head)
    a.mesh("SleepyLash", pair(bm_rbox, 0.057, (-0.151, 0.112), (0.106, 0.024, 0.016), 0.4, 2, tilt=-4), M["Eye"], head)
    a.mesh("SleepyBrows", pair(bm_rbox, 0.064, (-0.145, 0.166), (0.075, 0.018, 0.016), 0.35, 2, tilt=4), M["Hair"], head)
    a.mesh("AnimeNose", bm_merge(bm_ellipsoid(h(0, -0.142, 0.07), (0.012, 0.018, 0.022), 8, 6)), M["Skin"], head)
    a.mesh("AnimeMouth", bm_rbox(h(0, -0.125, 0.026), (0.04, 0.012, 0.008), 0.4, 1), M["Mouth"], head)
    # --- expression parts (runtime shows one mouth at a time; blush and sweat pop in for moods)
    def jaw_y(x, dz):  # front surface of the jaw, so mouth shapes sit just on the skin
        kx = max(0.0, 1 - (x / 0.105) ** 2 - ((dz - 0.045) / 0.085) ** 2)
        return -0.035 - 0.1 * math.sqrt(kx) - 0.004

    def arc(curve, r=0.0055, half=0.03):
        dots = []
        for i in range(9):
            t = -1 + i / 4
            x, dz = half * t, 0.026 + curve * t * t
            dots.append(bm_ellipsoid(h(x, jaw_y(x, dz) + 0.002, dz), (r, r * 0.5, r), 8, 6))
        return bm_merge(*dots)

    # small and flat on the skin - big protruding mouths read as a muzzle
    a.mesh("MouthSmile", arc(0.008), M["MouthDark"], head)
    a.mesh("MouthFrown", arc(-0.006, half=0.024), M["MouthDark"], head)
    a.mesh("MouthOpen", bm_ellipsoid(h(0, jaw_y(0, 0.024) + 0.003, 0.024), (0.014, 0.003, 0.017), 14, 8), M["MouthDark"], head)
    grin = bm_ellipsoid(h(0, jaw_y(0, 0.032) + 0.003, 0.032), (0.026, 0.003, 0.018), 16, 10)
    bmesh.ops.delete(grin, geom=[v for v in grin.verts if v.co.z > H0 + 0.033], context="VERTS")
    a.mesh("MouthGrin", grin, M["MouthDark"], head)
    a.mesh("MouthGrinTeeth", bm_rbox(h(0, jaw_y(0, 0.036) - 0.004, 0.036), (0.07, 0.01, 0.011), 0.4, 1), M["Teeth"], head)
    a.mesh("MouthGrit", bm_rbox(h(0, jaw_y(0, 0.026) - 0.002, 0.026), (0.058, 0.012, 0.022), 0.4, 2), M["Teeth"], head)
    a.mesh("AnimeBlush", pair(bm_ellipsoid, 0.088, (-0.122, 0.055), (0.03, 0.008, 0.014), 12, 6), M["Blush"], head)
    drop = bm_merge(bm_ellipsoid(h(0.15, -0.07, 0.2), (0.016, 0.012, 0.02), 10, 8),
                    bm_cyl(h(0.15, -0.07, 0.215), h(0.15, -0.07, 0.25), 0.014, 0.002, 8))
    a.mesh("AnimeSweat", drop, M["Sweat"], head)
    a.mesh("AnimeEars", bm_merge(bm_ellipsoid(h(0.148, 0.0, 0.1), (0.022, 0.028, 0.045)),
                                 bm_ellipsoid(h(-0.148, 0.0, 0.1), (0.022, 0.028, 0.045))), M["Skin"], head)

    # --- goofy face (option)
    a.mesh("GoofyEars", bm_merge(bm_ellipsoid(h(0.158, 0.0, 0.13), (0.035, 0.03, 0.06)),
                                 bm_ellipsoid(h(-0.158, 0.0, 0.13), (0.035, 0.03, 0.06))), M["Skin"], head)
    a.mesh("GoofyNose", bm_ellipsoid(h(0, -0.17, 0.08), (0.05, 0.046, 0.04), 14, 10), M["Skin"], head)
    a.mesh("GoofyEyeWhites", bm_merge(bm_ellipsoid(h(0.054, -0.126, 0.15), (0.052, 0.045, 0.062), 18, 12),
                                      bm_ellipsoid(h(-0.054, -0.126, 0.15), (0.052, 0.045, 0.062), 18, 12)),
           M["EyeWhite"], head)
    a.mesh("GoofyEyes", bm_merge(bm_ellipsoid(h(0.046, -0.169, 0.14), (0.021, 0.012, 0.025), 12, 8),
                                 bm_ellipsoid(h(-0.064, -0.168, 0.158), (0.021, 0.012, 0.025), 12, 8)), M["Eye"], head)
    a.mesh("GoofyBrows", bm_merge(bm_rbox(h(0.062, -0.152, 0.222), (0.068, 0.022, 0.024), 0.45, 2),
                                  bm_rbox(h(-0.062, -0.15, 0.234), (0.068, 0.022, 0.024), 0.45, 2)), M["Hair"], head)
    a.mesh("GoofyMouth", bm_ellipsoid(h(0, -0.122, 0.012), (0.075, 0.03, 0.022), 18, 10), M["Mouth"], head)
    a.mesh("GoofyTeeth", bm_merge(bm_rbox(h(0.012, -0.152, 0.026), (0.022, 0.012, 0.032), 0.4, 1),
                                  bm_rbox(h(-0.012, -0.152, 0.026), (0.022, 0.012, 0.032), 0.4, 1)), M["Teeth"], head)

    # sports-anime hair: big jagged bangs over the brows + spikes exploding off the crown (default style)
    base = bm_ellipsoid(h(0, 0.015, 0.165), (0.168, 0.17, 0.2), 24, 16)
    bmesh.ops.delete(base, geom=[v for v in base.verts if (v.co.z < H0 + 0.21 and v.co.y < -0.03) or v.co.z < H0 + 0.0],
                     context="VERTS")
    clumps = []
    for k in range(11):  # jagged bangs
        ang = math.radians(-80 + k * 160 / 10)
        bx, by = math.sin(ang) * 0.14, -math.cos(ang) * 0.14
        drop = 0.215 - abs(k - 5) * 0.009 - (k % 2) * 0.035
        tip = (bx * 1.22 + (0.03 if k % 3 == 0 else -0.015), by * 1.2, H0 + drop)
        clumps.append(bm_cyl(h(bx * 0.8, by * 0.8, 0.3), tip, 0.058, 0.003, 7))
    for k in range(12):  # crown spikes in two rings
        ring = k % 2
        ang = math.radians(60 + k * 240 / 11)
        r = 0.1 if ring else 0.13
        bx, by = math.sin(ang) * r, -math.cos(ang) * r
        up = 0.38 + ring * 0.08 + (k % 3) * 0.025
        clumps.append(bm_cyl(h(bx * 0.6, by * 0.6, 0.28), h(bx * 2.0, by * 2.0, up), 0.065, 0.003, 7))
    for k in range(5):  # side spikes over the ears
        sx = 1 if k % 2 else -1
        clumps.append(bm_cyl(h(sx * 0.12, 0.02 + k * 0.012, 0.2), h(sx * 0.215, 0.05 + k * 0.02, 0.09 + k * 0.02), 0.05, 0.003, 7))
    a.mesh("HairAnime", bm_merge(base, *clumps), M["Hair"], head)

    # hair variants (toggled at runtime)
    cap = bm_ellipsoid(h(0, 0.012, 0.15), (0.158, 0.158, 0.21), 24, 16)
    bmesh.ops.delete(cap, geom=[v for v in cap.verts if v.co.z < H0 + 0.25 and v.co.y < 0.03 or v.co.z < H0 + 0.07],
                     context="VERTS")
    a.mesh("HairShort", cap, M["Hair"], head)
    pony = bm_ellipsoid(h(0, 0.012, 0.15), (0.16, 0.16, 0.213), 24, 16)
    bmesh.ops.delete(pony, geom=[v for v in pony.verts if v.co.z < H0 + 0.26 and v.co.y < 0.02 or v.co.z < H0 + 0.04],
                     context="VERTS")
    a.mesh("HairPony", bm_merge(pony, bm_ellipsoid(h(0, 0.2, 0.06), (0.06, 0.07, 0.15)),
                                bm_ellipsoid(h(0, 0.17, 0.22), (0.05, 0.05, 0.05))), M["Hair"], head)
    spikes = []
    for i, (x, y) in enumerate([(-0.08, -0.06), (0, -0.08), (0.08, -0.06), (-0.06, 0.04), (0.06, 0.04), (0, 0.06)]):
        spikes.append(bm_cyl(h(x * 0.9, y * 0.9, 0.3), h(x * 1.6, y * 1.5, 0.44 - i % 2 * 0.04), 0.06, 0.005, 8))
    a.mesh("HairSpiky", bm_merge(bm_ellipsoid(h(0, 0.01, 0.22), (0.152, 0.155, 0.13), 20, 12), *spikes), M["Hair"], head)

    # --- more sports-anime hair styles
    def strand(p0, p1, r0=0.05, segs=7):
        return bm_cyl(p0, p1, r0, 0.003, segs)

    def shell(center, radii, cut):
        b = bm_ellipsoid(center, radii, 24, 16)
        bmesh.ops.delete(b, geom=[v for v in b.verts if cut(v.co)], context="VERTS")
        return b

    import random as _r
    rng = _r.Random(7)
    # Wild: a big messy mop of spikes bursting in every direction, short bangs
    parts = [shell(h(0, 0.02, 0.18), (0.164, 0.166, 0.18), lambda c: (c.z < H0 + 0.23 and c.y < -0.03) or c.z < H0 + 0.02)]
    C = Vector(h(0, 0.02, 0.17))
    n = 52
    for i in range(n):
        zc = 1 - (i + 0.5) / n * 1.4
        rxy = math.sqrt(max(0.0, 1 - zc * zc))
        phi = i * 2.39996
        d = Vector((math.cos(phi) * rxy, math.sin(phi) * rxy, zc))
        if d.y < -0.4 and d.z < 0.62:
            continue  # keep the face clear
        tipd = (d + Vector((0, 0.08, 0.3))).normalized()
        parts.append(strand(C + d * 0.1, C + tipd * rng.uniform(0.24, 0.31), rng.uniform(0.055, 0.07)))
    for k in range(9):
        ang = math.radians(-64 + k * 128 / 8)
        bx, by = math.sin(ang) * 0.14, -math.cos(ang) * 0.14
        parts.append(strand(h(bx * 0.8, by * 0.8, 0.3), h(bx * 1.25, by * 1.28, 0.215 + (k % 2) * 0.03), 0.05))
    a.mesh("HairWild", bm_merge(*parts), M["Hair"], head)

    # Fringe: neat rounded cut with straight bangs to the brows
    parts = [shell(h(0, 0.012, 0.16), (0.164, 0.166, 0.2), lambda c: (c.z < H0 + 0.24 and c.y < -0.02) or c.z < H0 + 0.05)]
    for k in range(13):
        ang = math.radians(-72 + k * 144 / 12)
        bx, by = math.sin(ang) * 0.15, -math.cos(ang) * 0.15
        parts.append(strand(h(bx * 0.85, by * 0.85, 0.33), h(bx * 1.1, by * 1.16, 0.2 + (k % 2) * 0.018 + abs(k - 6) * 0.005), 0.045, 6))
    a.mesh("HairFringe", bm_merge(*parts), M["Hair"], head)

    # Swept: forehead open, hair swept up and back, with one stray strand falling forward
    parts = [shell(h(0, 0.02, 0.17), (0.162, 0.166, 0.19), lambda c: (c.z < H0 + 0.27 and c.y < 0.0) or c.z < H0 + 0.05)]
    for row in range(3):
        cnt = 5 - row
        for k in range(cnt):
            x = -0.1 + k * 0.2 / (cnt - 1)
            parts.append(strand(h(x, -0.1 + row * 0.07, 0.27 + row * 0.03), h(x * 1.45, 0.13 + row * 0.06, 0.47 - row * 0.04), 0.06))
    for sx in (1, -1):
        for k in range(3):
            parts.append(strand(h(sx * 0.12, -0.05 + k * 0.05, 0.24), h(sx * 0.2, 0.2 + k * 0.03, 0.28 + k * 0.03), 0.05))
    parts.append(strand(h(0.03, -0.12, 0.31), h(0.06, -0.2, 0.19), 0.022, 6))
    a.mesh("HairSwept", bm_merge(*parts), M["Hair"], head)

    # Curtains: centre part, longer hair framing the face down to the jaw
    parts = [shell(h(0, 0.02, 0.16), (0.168, 0.17, 0.205), lambda c: (c.z < H0 + 0.25 and c.y < -0.04) or c.z < H0 - 0.03)]
    for sx in (1, -1):
        for k in range(4):
            mid = h(sx * (0.1 + k * 0.012), -0.165 + k * 0.012, 0.25 - k * 0.025)
            parts.append(bm_cyl(h(sx * 0.02, -0.12 + k * 0.012, 0.345 - k * 0.01), mid, 0.04, 0.032, 7))
            parts.append(strand(mid, h(sx * (0.155 + k * 0.01), -0.11 + k * 0.03, 0.01 - k * 0.02), 0.032))
        parts.append(bm_ellipsoid(h(sx * 0.15, 0.03, 0.07), (0.045, 0.12, 0.14), 14, 10))
    parts.append(bm_ellipsoid(h(0, 0.1, 0.06), (0.14, 0.075, 0.14), 14, 10))
    a.mesh("HairCurtain", bm_merge(*parts), M["Hair"], head)

    # Buzz: very short, a thin shell over the scalp
    a.mesh("HairBuzz", shell(h(0, 0.004, 0.152), (0.157, 0.159, 0.183),
                             lambda c: (c.z < H0 + 0.245 and c.y < -0.06) or c.z < H0 + 0.04), M["Hair"], head)

    # Shaggy: layered hair to the jaw all round, long bangs
    parts = [shell(h(0, 0.02, 0.15), (0.172, 0.175, 0.21), lambda c: (c.z < H0 + 0.2 and c.y < -0.04) or c.z < H0 - 0.04)]
    for k in range(15):
        ang = math.radians(68 + k * 224 / 14)
        bx, by = math.sin(ang) * 0.16, -math.cos(ang) * 0.16
        parts.append(strand(h(bx * 0.9, by * 0.9, 0.22), h(bx * 1.17, by * 1.17, -0.05 + (k % 2) * 0.045), 0.06))
    for k in range(9):
        ang = math.radians(-62 + k * 124 / 8)
        bx, by = math.sin(ang) * 0.14, -math.cos(ang) * 0.14
        parts.append(strand(h(bx * 0.8, by * 0.8, 0.32), h(bx * 1.22, by * 1.22, 0.16 + (k % 2) * 0.035), 0.055))
    a.mesh("HairShaggy", bm_merge(*parts), M["Hair"], head)

    # Short fringe: close crop with the ears showing, flat defined locks; bangs stop just above the eyes
    def lock(p0, p1, w, flat=0.45, segs=8):
        """a flattened tapering lock of hair from p0 to p1, thin in the direction away from the head."""
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0)
        L = d.length
        z = d.normalized()
        out = (p0 - Vector(h(0, 0, 0.15)))
        y = (out - z * out.dot(z)).normalized()
        x = y.cross(z)
        b = bmesh.new()
        bmesh.ops.create_cone(b, cap_ends=True, cap_tris=False, segments=segs, radius1=w, radius2=0.003, depth=L)
        for v in b.verts:
            lx, ly, lz = v.co.x, v.co.y * flat, v.co.z + L / 2
            v.co = p0 + x * lx + y * ly + z * lz
        return b

    parts = [shell(h(0, 0.01, 0.165), (0.161, 0.163, 0.19),
                   lambda c: (c.z < H0 + 0.24 and c.y < -0.02) or (abs(c.x) > 0.09 and c.z < H0 + 0.135 and c.y < 0.07)
                   or c.z < H0 + 0.035)]
    for k in range(9):  # fringe
        ang = math.radians(-62 + k * 124 / 8)
        bx, by = math.sin(ang) * 0.15, -math.cos(ang) * 0.15
        tip = 0.205 + (k % 2) * 0.02 + abs(k - 4) * 0.006
        parts.append(lock(h(bx * 0.72, by * 0.72 + 0.02, 0.35), h(bx * 1.08, by * 1.13, tip), 0.05))
    for k in range(5):  # crown locks sweeping forward, for strand definition
        x = -0.08 + k * 0.04
        parts.append(lock(h(x * 0.6, 0.09, 0.355), h(x * 1.3, -0.1, 0.33), 0.045, 0.4))
    for sx in (1, -1):  # short sideburns in front of the ears
        parts.append(lock(h(sx * 0.138, -0.05, 0.24), h(sx * 0.148, -0.085, 0.14), 0.035))
    for k in range(5):  # tapered nape
        ang = math.radians(146 + k * 17)
        bx, by = math.sin(ang) * 0.155, -math.cos(ang) * 0.155
        parts.append(lock(h(bx * 0.95, by * 0.95, 0.17), h(bx * 1.02, by * 1.05, 0.04 + (k % 2) * 0.02), 0.045))
    a.mesh("HairSleek", bm_merge(*parts), M["Hair"], head)

    # cowlick: a single curved strand springing up from the crown (works with any style)
    a.mesh("Ahoge", bm_merge(bm_cyl(h(0.0, 0.02, 0.36), h(0.02, -0.03, 0.47), 0.022, 0.016, 7),
                             bm_cyl(h(0.02, -0.03, 0.47), h(0.06, -0.1, 0.49), 0.016, 0.003, 7)), M["Hair"], head)

    # headwear variants
    a.mesh("Headband", bm_cyl(h(0, 0, 0.24), h(0, 0, 0.275), 0.134, 0.112, 24, caps=False), M["Accent"], head)
    visor = bm_ellipsoid(h(0, -0.13, 0.25), (0.13, 0.11, 0.012), 20, 6)
    bmesh.ops.delete(visor, geom=[v for v in visor.verts if v.co.y > -0.1], context="VERTS")
    a.mesh("Visor", bm_merge(visor, bm_cyl(h(0, 0, 0.235), h(0, 0, 0.27), 0.136, 0.115, 24, caps=False)),
           M["Accent"], head)

    # extra hair styles
    afro = bm_ellipsoid(h(0, 0.02, 0.24), (0.235, 0.225, 0.2), 24, 16)
    bmesh.ops.delete(afro, geom=[v for v in afro.verts if v.co.z < H0 + 0.18 and v.co.y < -0.02], context="VERTS")
    a.mesh("HairAfro", afro, M["Hair"], head)
    fins = [bm_rbox(h(0, -0.12 + k * 0.06, 0.315 - abs(k - 2) * 0.012), (0.045, 0.07, 0.11 - abs(k - 2) * 0.012), 0.4, 2)
            for k in range(5)]
    a.mesh("HairMohawk", bm_merge(*fins), M["Hair"], head)
    a.mesh("HairBuns", bm_merge(bm_ellipsoid(h(0.13, 0.03, 0.27), (0.065, 0.065, 0.065)),
                                bm_ellipsoid(h(-0.13, 0.03, 0.27), (0.065, 0.065, 0.065)),
                                bm_ellipsoid(h(0, 0.015, 0.17), (0.155, 0.157, 0.155), 24, 16)), M["Hair"], head)
    # extra headwear
    cap = bm_ellipsoid(h(0, 0.01, 0.2), (0.158, 0.16, 0.13), 24, 12)
    bmesh.ops.delete(cap, geom=[v for v in cap.verts if v.co.z < H0 + 0.2], context="VERTS")
    brim = bm_ellipsoid(h(0, -0.15, 0.215), (0.12, 0.11, 0.012), 20, 6)
    bmesh.ops.delete(brim, geom=[v for v in brim.verts if v.co.y > -0.08], context="VERTS")
    a.mesh("Cap", bm_merge(cap, brim, bm_ellipsoid(h(0, 0.0, 0.335), (0.018, 0.018, 0.012))), M["Accent"], head)
    a.mesh("BucketHat", bm_merge(bm_cyl(h(0, 0, 0.2), h(0, 0, 0.33), 0.165, 0.13, 24),
                                 bm_cyl(h(0, 0, 0.19), h(0, 0, 0.215), 0.24, 0.17, 24)), M["Accent"], head)
    # silly face extras
    a.mesh("Sunglasses", bm_merge(bm_rbox(h(0.055, -0.168, 0.15), (0.095, 0.02, 0.07), 0.45, 2),
                                  bm_rbox(h(-0.055, -0.168, 0.15), (0.095, 0.02, 0.07), 0.45, 2),
                                  bm_rbox(h(0, -0.17, 0.165), (0.04, 0.015, 0.012), 0.3, 1)), M["Shades"], head)
    a.mesh("Mustache", bm_merge(bm_ellipsoid(h(0.045, -0.172, 0.05), (0.055, 0.022, 0.02), 14, 8),
                                bm_ellipsoid(h(-0.045, -0.172, 0.05), (0.055, 0.022, 0.02), 14, 8),
                                bm_ellipsoid(h(0.095, -0.16, 0.04), (0.02, 0.018, 0.02)),
                                bm_ellipsoid(h(-0.095, -0.16, 0.04), (0.02, 0.018, 0.02))), M["Hair"], head)

    # cartoon proportions: blow everything on the head up about the neck joint
    HEAD_SCALE = 1.22
    for ob in list(a.coll.objects):
        if ob.parent == head and ob.type == "MESH":
            ob.scale = (HEAD_SCALE,) * 3
            ob.location = ob.location * HEAD_SCALE

    for side, sx in (("L", 1), ("R", -1)):
        sh = a.empty("Shoulder" + side, (0.25 * sx, 0, 1.36), spine)
        a.mesh("Sleeve" + side, bm_ellipsoid((0.255 * sx, 0, 1.33), (0.075, 0.075, 0.085)), M["Shirt"], sh)
        a.mesh("JerseySleeve" + side, bm_cyl((0.252 * sx, 0, 1.41), (0.262 * sx, 0, 1.17), 0.082, 0.064, 16), M["Shirt"], sh)
        a.mesh("JerseyCuff" + side, bm_cyl((0.262 * sx, 0, 1.19), (0.262 * sx, 0, 1.155), 0.067, 0.066, 16), M["Accent"], sh)
        a.mesh("UpperArm" + side, bm_ellipsoid((0.26 * sx, 0, 1.2), (0.045, 0.045, 0.15)), M["Skin"], sh)
        el = a.empty("Elbow" + side, (0.26 * sx, 0, 1.08), sh)
        a.mesh("Forearm" + side, bm_ellipsoid((0.26 * sx, 0, 0.95), (0.04, 0.04, 0.14)), M["Skin"], el)
        a.mesh("Wristband" + side, bm_cyl((0.26 * sx, 0, 0.83), (0.26 * sx, 0, 0.87), 0.044, 0.047, 14), M["Accent"], el)
        a.mesh("Hand" + side, bm_merge(bm_rbox((0.26 * sx, -0.01, 0.77), (0.085, 0.1, 0.12), 0.5),
                                       bm_ellipsoid((0.26 * sx - 0.045 * sx, -0.035, 0.79), (0.022, 0.022, 0.035))),
               M["Skin"], el)

        hp = a.empty("Hip" + side, (0.11 * sx, 0, 0.86), hips)
        a.mesh("ShortsLeg" + side, bm_ellipsoid((0.115 * sx, 0, 0.78), (0.095, 0.105, 0.14)), M["Shorts"], hp)
        a.mesh("Thigh" + side, bm_ellipsoid((0.11 * sx, 0, 0.68), (0.065, 0.068, 0.19)), M["Skin"], hp)
        kn = a.empty("Knee" + side, (0.11 * sx, 0, 0.49), hp)
        a.mesh("Shin" + side, bm_ellipsoid((0.11 * sx, 0.005, 0.29), (0.052, 0.056, 0.21)), M["Skin"], kn)
        a.mesh("KneePad" + side, bm_ellipsoid((0.11 * sx, -0.03, 0.47), (0.069, 0.052, 0.078), 16, 10), M["Pad"], kn)
        a.mesh("Sock" + side, bm_cyl((0.11 * sx, 0.01, 0.08), (0.11 * sx, 0.01, 0.16), 0.05, 0.053, 14), M["Sock"], kn)
        # longer socks: a slightly fattened copy of the shin, cut off at the sock top (runtime picks the length)
        for nm, top in (("SockCrew", 0.3), ("SockHigh", 0.45)):
            sk = bm_ellipsoid((0.11 * sx, 0.005, 0.29), (0.057, 0.061, 0.215), 16, 14)
            bmesh.ops.delete(sk, geom=[v for v in sk.verts if v.co.z > top], context="VERTS")
            a.mesh(nm + side, sk, M["Sock"], kn)
        a.mesh("SockStripeCrew" + side, bm_cyl((0.11 * sx, 0.005, 0.258), (0.11 * sx, 0.005, 0.282), 0.064, 0.064, 16), M["Accent"], kn)
        a.mesh("SockStripeHigh" + side, bm_merge(bm_cyl((0.11 * sx, 0.005, 0.352), (0.11 * sx, 0.005, 0.372), 0.061, 0.06, 16),
                                                 bm_cyl((0.11 * sx, 0.005, 0.392), (0.11 * sx, 0.005, 0.412), 0.057, 0.056, 16)),
               M["Accent"], kn)
        a.mesh("Shoe" + side, bm_rbox((0.115 * sx, -0.05, 0.07), (0.14, 0.3, 0.13), 0.5), M["Shoe"], kn)
        a.mesh("Sole" + side, bm_rbox((0.115 * sx, -0.05, 0.02), (0.145, 0.31, 0.04), 0.4, 2), M["Sole"], kn)
        a.mesh("ShoeStripe" + side, bm_rbox((0.115 * sx + 0.068 * sx, -0.05, 0.075), (0.012, 0.16, 0.045), 0.4, 1),
               M["Accent"], kn)
    return a


# ---------------------------------------------------------------- volleyball
def build_ball():
    a = Asset("Ball")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=11, use_grid_fill=True)
    for v in bm.verts:
        v.co = v.co.normalized()
    cols = [mat("BallWhite", "#f7f5ee", 0.45), mat("BallYellow", "#ffcf2e", 0.45), mat("BallBlue", "#1f56c8", 0.45),
            mat("BallSeam", "#2b2b33", 0.6)]
    # classic 18-panel layout: 3 strips per cube face, strip direction alternating by axis
    strip_axis = {0: 1, 1: 2, 2: 0}
    palette = {0: (0, 2, 0), 1: (1, 0, 1), 2: (2, 1, 2)}
    for f in bm.faces:
        c = f.calc_center_median()
        ax = max(range(3), key=lambda i: abs(c[i]))
        s = c[strip_axis[ax]] / max(abs(c[ax]), 1e-6)  # -1..1 on the cube face
        band = 0 if s < -1 / 3 else (1 if s < 1 / 3 else 2)
        edge = min(abs(s + 1 / 3), abs(s - 1 / 3))
        f.material_index = 3 if edge < 0.035 else palette[ax][band]
    ob = a.mesh("Volleyball", bm, None, mats=cols)
    return a


# ---------------------------------------------------------------- palm tree
def build_palm():
    a = Asset("Palm")
    trunk_m = mat("PalmTrunk", "#8a6440", 0.9)
    ring_m = mat("PalmRing", "#6b4b2e", 0.9)
    leaf_m = mat("PalmLeaf", "#3f9b3a", 0.7)
    leaf2_m = mat("PalmLeafDark", "#2c7a32", 0.75)
    nut_m = mat("Coconut", "#5a3a1e", 0.6)
    pts = []
    n = 14
    for i in range(n + 1):
        t = i / n
        pts.append(Vector((math.sin(t * 1.3) * 1.1, 0.25 * t * t, t * 6.4)))
    parts, rings = [], []
    for i in range(n):
        r0 = 0.24 - 0.1 * (i / n)
        r1 = 0.2 - 0.1 * ((i + 1) / n)
        parts.append(bm_cyl(pts[i], pts[i + 1], r0, r1, 12))
        rings.append(bm_cyl(pts[i], pts[i] + (pts[i + 1] - pts[i]) * 0.18, r0 * 1.12, r0 * 1.02, 12))
    a.mesh("Trunk", bm_merge(*parts), trunk_m)
    a.mesh("TrunkRings", bm_merge(*rings), ring_m)
    top = pts[-1]
    nuts = [bm_ellipsoid(top + Vector((math.cos(k * 2.1) * 0.17, math.sin(k * 2.1) * 0.17, -0.18)), (0.12, 0.12, 0.13), 12, 8)
            for k in range(4)]
    a.mesh("Coconuts", bm_merge(*nuts), nut_m)

    def frond(phi, length, rise, droop):
        bm = bmesh.new()
        segs = 16
        d = Vector((math.cos(phi), math.sin(phi), 0))
        side = Vector((-d.y, d.x, 0))
        prev = None
        for i in range(segs + 1):
            t = i / segs
            spine = top + d * (length * t) + Vector((0, 0, rise * length * t - droop * length * t * t))
            w = 0.62 * math.sin(math.pi * min(1, t * 1.15)) ** 0.7 * (0.55 if i % 2 else 1.0)
            l = spine + side * w + Vector((0, 0, -w * 0.45))
            r = spine - side * w + Vector((0, 0, -w * 0.45))
            vs = (bm.verts.new(l), bm.verts.new(spine), bm.verts.new(r))
            if prev:
                bm.faces.new((prev[0], prev[1], vs[1], vs[0]))
                bm.faces.new((prev[1], prev[2], vs[2], vs[1]))
            prev = vs
        return bm

    fronds = []
    for k in range(9):
        phi = k * (2 * math.pi / 9) + 0.2
        fronds.append(frond(phi, 3.0 + (k % 3) * 0.35, 0.55, 1.05 + (k % 2) * 0.25))
    a.mesh("Fronds", bm_merge(*fronds[0::2]), leaf_m, smooth=False)
    a.mesh("Fronds2", bm_merge(*fronds[1::2]), leaf2_m, smooth=False)
    return a


# ---------------------------------------------------------------- umbrella
def build_umbrella():
    a = Asset("Umbrella")
    pole_m = mat("UmbPole", "#e9e4d8", 0.4, 0.3)
    c1 = mat("UmbStripeA", "#ff6b4a", 0.6)
    c2 = mat("UmbStripeB", "#fff3d6", 0.6)
    a.mesh("Pole", bm_cyl((0, 0, -0.3), (0, 0, 2.55), 0.03, 0.03, 10), pole_m)
    bm = bmesh.new()
    segs, R, H = 12, 1.45, 0.55
    tip = bm.verts.new((0, 0, 2.5 + H))
    rim = [bm.verts.new((math.cos(i / segs * math.tau) * R, math.sin(i / segs * math.tau) * R, 2.45)) for i in range(segs)]
    mids = [bm.verts.new((math.cos((i + 0.5) / segs * math.tau) * R * 0.98, math.sin((i + 0.5) / segs * math.tau) * R * 0.98, 2.36))
            for i in range(segs)]
    for i in range(segs):
        f = bm.faces.new((tip, rim[i], mids[i]))
        f.material_index = i % 2
        f = bm.faces.new((tip, mids[i], rim[(i + 1) % segs]))
        f.material_index = i % 2
    a.mesh("Canopy", bm, None, smooth=False, mats=[c1, c2])
    a.mesh("Finial", bm_ellipsoid((0, 0, 2.5 + H + 0.03), (0.05, 0.05, 0.05), 10, 6), pole_m)
    return a


# ---------------------------------------------------------------- referee stand
def build_ref_stand():
    a = Asset("RefStand")
    frame = mat("RefFrame", "#f2f2f2", 0.4, 0.4)
    pad = mat("RefPad", "#1f6fd1", 0.6)
    legs = []
    for x in (-0.35, 0.35):
        for y in (-0.35, 0.35):
            legs.append(bm_cyl((x, y, 0), (x * 0.7, y * 0.7, 2.0), 0.035, 0.035, 8))
    steps = [bm_cyl((-0.35 + 0.05 * k / 7, -0.38, 0.25 * k + 0.2), (0.35 - 0.05 * k / 7, -0.38, 0.25 * k + 0.2), 0.025, 0.025, 6)
             for k in range(7)]
    a.mesh("Frame", bm_merge(*legs, *steps), frame)
    a.mesh("Platform", bm_rbox((0, 0, 2.02), (0.62, 0.62, 0.06), 0.3, 2), pad)
    a.mesh("Rail", bm_merge(bm_cyl((-0.3, 0.3, 2.05), (-0.3, 0.3, 2.85), 0.025, 0.025, 6),
                           bm_cyl((0.3, 0.3, 2.05), (0.3, 0.3, 2.85), 0.025, 0.025, 6),
                           bm_cyl((-0.3, 0.3, 2.85), (0.3, 0.3, 2.85), 0.025, 0.025, 6)), frame)
    a.mesh("Seat", bm_rbox((0, 0.12, 2.15), (0.42, 0.36, 0.12), 0.3, 2), pad)
    return a


# ---------------------------------------------------------------- net post
def build_post():
    a = Asset("NetPost")
    metal = mat("PostMetal", "#d9dde3", 0.3, 0.7)
    pad = mat("PostPad", "#1f6fd1", 0.6)
    a.mesh("Post", bm_cyl((0, 0, -0.4), (0, 0, 2.6), 0.055, 0.05, 14), metal)
    a.mesh("Pad", bm_rbox((0, 0, 0.9), (0.2, 0.2, 1.8), 0.45), pad)
    a.mesh("PadTrim", bm_cyl((0, 0, 1.79), (0, 0, 1.84), 0.112, 0.112, 16), mat("PostTrim", "#ffffff", 0.5))
    a.mesh("Crank", bm_merge(bm_cyl((0, -0.06, 2.0), (0, -0.16, 2.0), 0.02, 0.02, 8),
                             bm_cyl((0, -0.16, 2.0), (0.08, -0.16, 2.0), 0.015, 0.015, 8)), metal)
    return a


# ---------------------------------------------------------------- surfboard + cooler
def build_surfboard():
    a = Asset("Surfboard")
    bm = bm_ellipsoid((0, 0, 1.0), (0.28, 0.05, 1.0), 24, 18)
    for v in bm.verts:  # pointy nose, rounder tail
        t = (v.co.z - 1.0)
        if t > 0:
            v.co.x *= 1 - 0.45 * t
    a.mesh("Board", bm, mat("BoardBase", "#36c2d6", 0.35))
    a.mesh("BoardStripe", bm_ellipsoid((0, 0, 1.0), (0.06, 0.052, 0.95), 12, 18), mat("BoardStripe", "#ffffff", 0.35))
    return a


def build_cooler():
    a = Asset("Cooler")
    a.mesh("Body", bm_rbox((0, 0, 0.2), (0.6, 0.38, 0.38), 0.18), mat("CoolerBody", "#2aa3d8", 0.5))
    a.mesh("Lid", bm_rbox((0, 0, 0.42), (0.62, 0.4, 0.07), 0.3), mat("CoolerLid", "#ffffff", 0.5))
    a.mesh("Handle", bm_cyl((-0.2, 0, 0.48), (0.2, 0, 0.48), 0.02, 0.02, 8), mat("CoolerLid", "#ffffff", 0.5))
    return a


assets = [
    (build_athlete(), "athlete.glb"),
    (build_ball(), "ball.glb"),
    (build_palm(), "palm.glb"),
    (build_umbrella(), "umbrella.glb"),
    (build_ref_stand(), "refstand.glb"),
    (build_post(), "netpost.glb"),
    (build_surfboard(), "surfboard.glb"),
    (build_cooler(), "cooler.glb"),
]
for asset, fn in assets:
    export(asset, fn)

# ---------------------------------------------------------------- preview render (lineup)
if PREVIEW:
    offsets = {"Athlete": (0, 0, 0), "Ball": (0.9, -0.3, 0.25), "Palm": (-4.5, 3, 0), "Umbrella": (3.5, 2, 0),
               "RefStand": (6.4, 1.5, 0), "NetPost": (-1.6, 0.5, 0), "Surfboard": (1.8, 1.0, 0), "Cooler": (2.2, -0.6, 0)}
    for asset, _ in assets:
        off = Vector(offsets[asset.name])
        for ob in asset.coll.objects:
            if ob.parent is None:
                ob.location += off
                if asset.name == "Ball":
                    ob.scale = (0.2, 0.2, 0.2)
    # a second athlete with another kit
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.data.materials.append(mat("Sand", "#e9d3a1", 0.95))
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    SCENE.collection.objects.link(cam)
    cam.location = (2.0, -11.5, 3.6)
    cam.rotation_euler = (math.radians(80), 0, math.radians(4))
    cam_data.lens = 32
    SCENE.camera = cam
    sun_d = bpy.data.lights.new("Sun", "SUN")
    sun_d.energy = 4.0
    sun = bpy.data.objects.new("Sun", sun_d)
    sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    SCENE.collection.objects.link(sun)
    world = bpy.data.worlds.new("World")
    SCENE.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (*srgb("#8fd3ff"), 1)
    bg.inputs["Strength"].default_value = 1.0
    for ob in bpy.data.collections["Athlete"].objects:
        optional = (ob.name.startswith(("Hair", "Goofy", "Round", "Sleepy", "Jersey", "KneePad", "SockCrew", "SockHigh", "SockStripe")) and ob.name != "HairAnime") \
            or ob.name in ("Headband", "Visor", "Cap", "BucketHat", "Sunglasses", "Mustache", "Ahoge")             or ob.name.startswith("Mouth") or ob.name in ("AnimeBlush", "AnimeSweat")
        if optional:
            ob.hide_render = True
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        try:
            SCENE.render.engine = eng
            break
        except TypeError:
            continue
    SCENE.render.resolution_x, SCENE.render.resolution_y = 1280, 720
    SCENE.render.filepath = os.path.abspath(PREVIEW)
    bpy.ops.render.render(write_still=True)
    print("preview", SCENE.render.engine, PREVIEW)

if BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(BLEND))
    print("saved", BLEND)
