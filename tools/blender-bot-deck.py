#!/usr/bin/env python3
"""Build what stands on the bots' decks (models/bot-deck.glb) in Blender from code. Original work for Scrapline (Longlight Interactive).

  python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install bpy           # Blender as a Python module (bpy 5.x, Python 3.13)
  /tmp/bvenv/bin/python tools/blender-bot-deck.py /tmp/dk/dk.gltf        # writes a .gltf + .bin
  python3 tools/pack-model.py /tmp/dk/dk.gltf models/bot-deck.glb        # quantize and pack, as for every model

On Full and Ultra, vis/bot-deck.js puts these on every bot with room for them (Lite, and Full until the file lands, uses the
coded blocks in the same places). Unlike the other kits these are not unit boxes: they are in millimetres at beetle scale,
as three.js axes (y up, the bot's front at -z, x out to the right), standing on y 0 with a skirt a few mm below it so they
sit down into a curved top. The game scales them by the bot's length alone, so round things stay round.
Each fitting is up to three objects, one per material, named <fitting>_<f|m|c>:
  f  dark frame metal    m  bare aluminium    c  the team's colour
 Fittings (footprint x by z, height), the sizes DECK_FIT in vis/bot-deck.js repeats:
  dk_can      a finned brushed motor lying across the bot in a cradle (34 x 30, 9)
  dk_outrun   a brushless outrunner from above: a slotted bell with a coloured cap (34 x 36, 9)
  dk_gear     a ribbed gear housing with its motor behind it (34 x 56, 9.5)
  dk_hatch    the battery hatch: a coloured lid with two ribs in a dark surround, two latches and a hinge (34 x 50, 5)
  dk_pack     no top plate: the battery itself, strapped down, with its leads (34 x 54, 10)
  dk_vent     a louvred vent (34 x 40, 4.5)
  dk_fan      a cooling fan in a round guard (34 x 34, 5)
  dk_handle   a lifting handle, lying along x (48 x 9, 11)
Nothing random.
"""
import math, sys
import bpy, bmesh
from mathutils import Matrix

OUT = sys.argv[-1] if sys.argv[-1].endswith(".gltf") else "/tmp/bot-deck.gltf"
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
SK = -2.5                                                        # how far a skirt reaches below the deck


def mat(name, c, metal, rough):
    m = bpy.data.materials.new(name)
    if hasattr(m, "use_nodes") and not m.node_tree:
        m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (c, c, c, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    return m


MAT = {"f": mat("dk-frame", 0.05, 1, 0.5), "m": mat("dk-alu", 0.6, 1, 0.45), "c": mat("dk-colour", 0.4, 0, 0.6)}


def solid(verts, faces, deg=30):
    """an object from three.js-space vertices (y up), smooth but for edges sharper than deg"""
    me = bpy.data.meshes.new("p")
    me.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(deg)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("p", me)
    SC.collection.objects.link(o)
    return o


def place(o, x, y, z):
    """move an object (three.js mm)"""
    o.location = (x, -z, y)
    return o


def block(w, l, y0, y1, c, x=0, z=0, corner=0):
    """a plate w x l from y0 to y1 with a chamfer c round its top (corner: its corners cut off); no underside"""
    def loop(i, y):
        a, b, k = w / 2 - i, l / 2 - i, corner
        if k:
            p = [(-a + k, -b), (a - k, -b), (a, -b + k), (a, b - k), (a - k, b), (-a + k, b), (-a, b - k), (-a, -b + k)]
        else:
            p = [(-a, -b), (a, -b), (a, b), (-a, b)]
        return [(x + q[0], y, z + q[1]) for q in p]
    L = [loop(0, y0), loop(0, y1 - c), loop(c, y1)]
    n = len(L[0])
    f = [[r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i] for r in range(2) for i in range(n)]
    return solid(sum(L, []), f + [list(range(2 * n, 3 * n))])


def frame(w, l, rim, y0, y1, c, corner=2.5):
    """a flat surround: a plate w x l with an opening, rim wide, open below"""
    def loop(a, b, k, y):
        return [(p, y, q) for p, q in [(-a + k, -b), (a - k, -b), (a, -b + k), (a, b - k), (a - k, b), (-a + k, b), (-a, b - k), (-a, -b + k)]]
    a, b = w / 2, l / 2
    L = [loop(a, b, corner, y0), loop(a, b, corner, y1 - c), loop(a - c, b - c, corner, y1),
         loop(a - rim, b - rim, 1, y1), loop(a - rim, b - rim, 1, y0)]
    f = [[r * 8 + i, r * 8 + (i + 1) % 8, (r + 1) * 8 + (i + 1) % 8, (r + 1) * 8 + i] for r in range(4) for i in range(8)]
    return solid(sum(L, []), f)


def lathe(prof, n):
    """a profile [(r, y), ...] turned round y; an end on the axis closes it"""
    v, f, rings = [], [], []
    for r, y in prof:
        k = 1 if r < 1e-9 else n
        rings.append(list(range(len(v), len(v) + k)))
        v += [(math.cos(2 * math.pi * i / n) * r, y, math.sin(2 * math.pi * i / n) * r) for i in range(k)]
    for p, q in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            f.append([p[0], q[j], q[i]] if len(p) == 1 else [p[i], p[j], q[0]] if len(q) == 1 else [p[i], p[j], q[j], q[i]])
    return solid(v, f, 35)


def log(prof, cy, n=8):
    """a cylinder lying along x with its middle cy below or above the deck, only the part that stands clear of y -1:
    prof [(r, x), ...] from one end to the other, both ends closed"""
    v, f = [], []
    for r, x in prof:
        a = math.acos(max(-1, min(1, (-1 - cy) / r)))
        v += [(x, cy + math.cos(-a + 2 * a * i / n) * r, math.sin(-a + 2 * a * i / n) * r) for i in range(n + 1)]
    m = n + 1
    for k in range(len(prof) - 1):
        f += [[k * m + i, k * m + i + 1, (k + 1) * m + i + 1, (k + 1) * m + i] for i in range(n)]
    f += [list(range(m)), list(range((len(prof) - 1) * m, len(prof) * m))]
    return solid(v, f)


def tube(pts, r, n=8):
    """a round bar through points in the x-y plane"""
    v, f = [], []
    for i, (x, y) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        nx, ny = -(b[1] - a[1]) / d, (b[0] - a[0]) / d
        v += [(x + nx * math.cos(2 * math.pi * k / n) * r, y + ny * math.cos(2 * math.pi * k / n) * r, math.sin(2 * math.pi * k / n) * r) for k in range(n)]
    for i in range(len(pts) - 1):
        f += [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for k in range(n)]
    return solid(v, f, 50)


def screw(x, z, y, r=1.7):
    return place(lathe([(r, y - 0.2), (r * 0.8, y + 1), (0, y + 1)], 6), x, 0, z)


def fins(x0, x1, n, hi, lo, share=0.55):
    """a finned barrel's profile: n fins of radius hi between grooves of radius lo"""
    p, d = [], (x1 - x0) / n
    for i in range(n):
        a = x0 + d * i
        p += [(hi, a), (hi, a + d * share)] + ([(lo, a + d * (share + 0.1)), (lo, a + d * 0.9)] if i < n - 1 else [])
    return p


def done(name, parts):
    """join the pieces of one fitting and material"""
    k = name[-1]
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
        p.data.materials.clear()
        p.data.materials.append(MAT[k])
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = name


# ---- the brushed motor: a base plate, the finned can across it, an end bell and a strap ----
CORN = [(sx, sz) for sx in (-1, 1) for sz in (-1, 1)]
done("dk_can_f", [block(34, 30, SK, 1.6, 0.5, corner=3),
                  log([(10.2, 8.5), (10.2, 12.2), (8.6, 13.8), (5, 13.8)], -2.6),
                  log([(12.4, -13.4), (12.4, -10.8)], -3.4)])
done("dk_can_m", [log(fins(-10.6, 8.4, 4, 12.2, 10.4), -3.2)] + [screw(sx * 14.2, sz * 12.4, 1.6) for sx, sz in CORN])

# ---- the brushless outrunner: a round mount, a bell open in six slots, a coloured cap ----
N = 24
bell = []
for k in range(6):                                               # six spokes with the dark stator showing between them
    t = math.pi * 2 * k / 6
    c, s = math.cos(t), math.sin(t)
    q = [(5, -2.6), (12, -2.0), (12, 2.0), (5, 2.6)]
    v = [(u * c - w * s, y, u * s + w * c) for y in (6.2, 8.4) for u, w in q]
    bell.append(solid(v, [[4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]))
bell.append(lathe([(14.6, 1.8), (14.6, 7.6), (13.8, 8.6), (11.4, 8.6), (11.4, 4)], N))
done("dk_outrun_m", bell + [screw(sx * 14, sz * 14.8, 1.6) for sx, sz in CORN])
done("dk_outrun_f", [block(34, 36, SK, 1.6, 0.5, corner=4), lathe([(11.6, 1.6), (11.6, 5.2), (0, 5.2)], 18)])
done("dk_outrun_c", [lathe([(5.8, 5.2), (5.8, 8.6), (4.6, 9.4), (0, 9.4)], 14)])

# ---- the gearbox: a ribbed housing in front, its motor lying behind it along the bot ----
rib = [block(27, 3.2, 7, 9.4, 0.7, z=-22 + 6.4 * i) for i in range(4)]
can = log(fins(3, 24, 4, 11.6, 9.9), -3)
can.data.transform(Matrix.Rotation(math.radians(-90), 4, "Z"))   # from along x to along z
done("dk_gear_f", [block(34, 56, SK, 1.6, 0.5, corner=3), block(29, 25, 1, 7.6, 1.6, z=-12.5, corner=2)] + rib)
done("dk_gear_m", [can] + [screw(sx * 14.4, z, 1.6) for sx in (-1, 1) for z in (-25.4, 2.4, 25.4)])

# ---- the battery hatch ----
done("dk_hatch_f", [frame(34, 50, 3, SK, 2.6, 0.7)] + [block(2.6, 9, 1, 4.4, 0.8, x=-14.6, z=z) for z in (-13, 13)])
done("dk_hatch_c", [block(27.4, 43.4, 0, 3.6, 1.0, corner=2)] + [block(5, 33, 3, 5, 1.2, x=x) for x in (-6.5, 6.5)])
done("dk_hatch_m", [block(6.5, 6, 2, 5.2, 0.9, x=13, z=z) for z in (-13, 13)] + [screw(sx * 15.2, sz * 23, 2.4, 1.3) for sx, sz in CORN])

# ---- the bare battery pack: a wrapped brick, two straps, its leads out of one end ----
done("dk_pack_c", [block(27, 46, SK, 9, 2.2, z=2, corner=1.5)])
done("dk_pack_f", [block(30, 5, SK, 9.8, 1.6, z=z) for z in (-10, 14)] + [block(3.4, 9, SK, 4.4, 1.2, x=x, z=-23.5) for x in (-5, 5)])
done("dk_pack_m", [block(7, 3, 9, 11, 0.7, z=z) for z in (-10, 14)])

# ---- the louvred vent: slats that lean back over a dark opening ----
sl = []
for i in range(5):
    z = -13.2 + 6.6 * i
    sl.append(solid([(x, y, zz) for x in (-13.6, 13.6) for y, zz in ((0.4, z - 3), (4.6, z + 2.2), (3.7, z + 3.2), (0.2, z + 3.2))],
                    [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [0, 3, 2, 1], [4, 5, 6, 7]]))
done("dk_vent_f", [frame(34, 40, 3, SK, 3, 0.8), block(29, 35, SK, 0.3, 0.1)] + sl)
done("dk_vent_m", [screw(sx * 15.2, sz * 18, 2.8, 1.3) for sx, sz in CORN])

# ---- the fan ----
bl = []
for k in range(7):
    t, w = 2 * math.pi * k / 7, 0.34
    q = [(4, t - w, 2.6), (12.4, t - w * 0.7, 3.4), (12.4, t + w * 0.8, 1.2), (4, t + w, 1.2)]
    v = [(math.cos(a) * r, y, math.sin(a) * r) for r, a, y in q]
    bl.append(solid(v + [(a, y - 0.8, b) for a, y, b in v], [[0, 1, 2, 3], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5]]))
done("dk_fan_f", [lathe([(17, SK), (17, 3.6), (16, 4.6), (13.4, 4.6), (13.4, 0.3), (0, 0.3)], N)])
done("dk_fan_m", bl)
done("dk_fan_c", [lathe([(4.6, 0.3), (4.6, 3.8), (3.8, 4.6), (0, 4.6)], 12)])

# ---- the lifting handle ----
arc = [(-20, 1), (-20, 5.5), (-19, 8), (-16.5, 9.2), (16.5, 9.2), (19, 8), (20, 5.5), (20, 1)]
done("dk_handle_f", [tube(arc, 1.9)] + [block(8, 9, SK, 1.8, 0.6, x=x, corner=1.5) for x in (-20, 20)])

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLTF_SEPARATE", export_apply=True, export_yup=True,
                          export_normals=True, export_materials="EXPORT", use_selection=False)
print("wrote", OUT)
for o in SC.objects:
    me = o.data
    me.calc_loop_triangles()
    print(" ", o.name, len(me.loop_triangles), "tris", [round(d, 1) for d in o.dimensions])
