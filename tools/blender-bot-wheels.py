#!/usr/bin/env python3
"""Build the wheel layouts' parts (models/bot-wheels.glb) in Blender from code. Original work for Scrapline (Longlight Interactive).

  python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install bpy           # Blender as a Python module (bpy 5.x, Python 3.13)
  /tmp/bvenv/bin/python tools/blender-bot-wheels.py /tmp/whk/wh.gltf     # writes a .gltf + .bin
  python3 tools/pack-model.py /tmp/whk/wh.gltf models/bot-wheels.glb     # quantize and pack, as for every model

On Full and Ultra, vis/bot-wheels.js swaps these in for the coded wheel parts of the 0.1.31 wheel layouts (Lite keeps the code).
Each piece is one top-level object the game picks by name and stretches, so each is modelled in its own unit, given below
as three.js axes (y up, the bot's front at -z), with its origin on the wheel's axle. The game puts its own materials on
(rubber on rollers, aluminium on plates and forks, steel on fittings), so the colours here are only for Blender.
  wh_mec_rollers  a mecanum wheel's nine barrel rollers, each at 45 degrees to the axle: the axle along x, x -0.5..0.5 the
                  wheel's width (the game scales x by the tyre width, and mirrors it for the left side), y and z the radius
                  (scaled by the wheel radius)
  wh_mec_hub      its two lobed plates, one lobe to each roller's end, with the pins' heads and the core between them
  wh_mec_cap      the hub's cap and nut, on the outside face only (the team's colour)
  wh_swerve       a swerve pod's fork (legs outside x +-0.5, the tyre's width being 0.8 of a unit, so the game scales x by the
                  tyre width / 0.8 and y and z by the wheel radius) and the bridge over the tyre
  wh_swv_ring     the toothed steering ring on top of it, with its bolts;  wh_swv_cap  the turret cap (the team's colour)
  wh_leg_*        a shuffler leg on its own foot (y 0 the floor): x is scaled by the leg's width, y and z by its height.
                  thigh (the team's colour, over the cam), shin (two plates, their pins and the ankle), foot (rubber), and hip,
                  the gearbox behind it, which the game leaves on the hull while the rest walks
  wh_caster       a swivel caster, all three axes in caster-wheel radii: the fork's legs from the axle up to a crown that
                  trails the swivel by 0.35 (the swivel ahead of the axle, at z -0.35), the swivel bearing and a square
                  mount plate on top at y 1.6..1.68 with four bolt heads. The wheel itself stays coded (it turns)
Nothing random. Lite never loads the file; until it lands (or if it fails) the coded shapes stand in.
"""
import math, sys
import bpy, bmesh

OUT = sys.argv[-1] if sys.argv[-1].endswith(".gltf") else "/tmp/bot-wheels.gltf"

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene


def lin(h):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c((h >> 16) & 255), c((h >> 8) & 255), c(h & 255), 1.0)


def mat(name, hexc, metal=1.0, rough=0.4):
    m = bpy.data.materials.new(name)
    if hasattr(m, "use_nodes") and not m.node_tree:
        m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = lin(hexc)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    return m


RUB = mat("wh-rubber", 0x2a2a2c, 0.0, 0.85)
STEEL = mat("wh-steel", 0xb8bcc2, 1.0, 0.35)
ALU = mat("wh-alu", 0xc9ccd0, 1.0, 0.45)


def B(x, y, z):
    return (x, -z, y)


def mesh_obj(name, verts, faces, m):
    """an object from three.js-space vertices and faces"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([B(*v) for v in verts], [], faces)
    me.validate()
    me.update()
    o = bpy.data.objects.new(name, me)
    SC.collection.objects.link(o)
    o.data.materials.append(m)
    fix(o)
    return o


def fix(o):
    """outward normals, flat shading"""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = False


def smooth(o, deg=35):
    """smooth shading with hard edges past deg (the round faces read round, the chamfers stay crisp)"""
    for p in o.data.polygons:
        p.use_smooth = True
    sel(o)
    try:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))
    except Exception:
        o.data.use_auto_smooth = True
        o.data.auto_smooth_angle = math.radians(deg)
    return o


def sel(*objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def apply(o):
    sel(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def remove(o):
    bpy.data.objects.remove(o, do_unlink=True)


def join(name, parts, m):
    for p in parts:
        apply(p)
        p.data.materials.clear()
        p.data.materials.append(m)
    sel(*parts)
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    o.data.name = name
    return o


def prism(name, prof, a0, a1, m, axis):
    """a 2D profile extruded along an axis: axis "x" takes (z, y) points, "y" takes (x, z), "z" takes (x, y)"""
    n = len(prof)

    def P(p, a):
        if axis == "x":
            return (a, p[1], p[0])
        if axis == "y":
            return (p[0], a, p[1])
        return (p[0], p[1], a)
    v = [P(p, a0) for p in prof] + [P(p, a1) for p in prof]
    f = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        f.append([i, j, n + j, n + i])
    return mesh_obj(name, v, f, m)


def lathe(name, prof, n, m, axis="y"):
    """a profile [(r, a), ...] from the axis back to the axis, turned round axis y (or x): a closed solid of n sides"""
    v, f = [], []
    rings = []
    for r, a in prof:
        if r < 1e-9:
            rings.append([len(v)])
            v.append((0, a, 0) if axis == "y" else (a, 0, 0))
            continue
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / n
            c, s = math.cos(t) * r, math.sin(t) * r
            ring.append(len(v))
            v.append((c, a, s) if axis == "y" else (a, c, s))
        rings.append(ring)
    for ra, rb in zip(rings, rings[1:]):
        if len(ra) == 1 and len(rb) == 1:
            continue
        if len(ra) == 1:
            for k in range(n):
                f.append([ra[0], rb[(k + 1) % n], rb[k]])
        elif len(rb) == 1:
            for k in range(n):
                f.append([ra[k], ra[(k + 1) % n], rb[0]])
        else:
            for k in range(n):
                k1 = (k + 1) % n
                f.append([ra[k], ra[k1], rb[k1], rb[k]])
    return mesh_obj(name, v, f, m)


def cyl(r, depth, loc, axis="y", n=24, sx=1.0, sz=1.0):
    """a cylinder at loc (three.js), along axis; sx / sz squash it across (for pre-squashed round holes and bosses): along y
    they scale three x and z, along x three y and z"""
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=depth, location=B(*loc))
    o = bpy.context.object
    if axis == "y":                         # Blender z
        o.scale = (sx, sz, 1)
    elif axis == "x":
        o.rotation_euler = (0, math.pi / 2, 0)
        o.scale = (sx, sz, 1)                # after the turn local x lies along three y and local y along three z
    else:                                    # three z = Blender -y
        o.rotation_euler = (math.pi / 2, 0, 0)
        o.scale = (sx, sz, 1)
    apply(o)
    return o


def cut(o, cutters):
    """o minus each cutter (removed afterwards)"""
    for c in cutters:
        md = o.modifiers.new("cut", "BOOLEAN")
        md.operation, md.solver, md.object = "DIFFERENCE", "EXACT", c
        sel(o)
        bpy.ops.object.modifier_apply(modifier=md.name)
        remove(c)
    return o



def barrel(prof, n, frame, m, name):
    """a solid turned round its own axis: prof [(r, a), ...] closed at both ends, then placed by frame(u, p, q) -> three
    point, u along the axis and p, q across it"""
    v, f, rings = [], [], []
    for r, a in prof:
        if r < 1e-9:
            rings.append([len(v)])
            v.append(frame(a, 0.0, 0.0))
            continue
        ring = []
        for k in range(n):
            t = 2 * math.pi * k / n
            ring.append(len(v))
            v.append(frame(a, math.cos(t) * r, math.sin(t) * r))
        rings.append(ring)
    for ra, rb in zip(rings, rings[1:]):
        if len(ra) == 1:
            for k in range(n):
                f.append([ra[0], rb[(k + 1) % n], rb[k]])
        elif len(rb) == 1:
            for k in range(n):
                f.append([ra[k], ra[(k + 1) % n], rb[0]])
        else:
            for k in range(n):
                k1 = (k + 1) % n
                f.append([ra[k], ra[k1], rb[k1], rb[k]])
    return mesh_obj(name, v, f, m)


def box(x0, x1, y0, y1, z0, z1, m, name="b"):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    return mesh_obj(name, v, f, m)


def poly(pts, r):
    """[(angle, radius), ...] as (z, y) points round the axle, for a prism along x"""
    return [(math.sin(t) * q * r, math.cos(t) * q * r) for t, q in pts]


# ---- the mecanum wheel: rollers at 45 degrees held between two lobed plates ----
# worked out in real proportions (the tyre is 0.55 of its radius wide), then x stretched to the unit width
WW = 0.55
NR = 9
RC, HU = 0.80, 0.33                               # the rollers' centres (their bellies reach 1) and half their length
s2 = math.sqrt(0.5)
OFF = HU * s2 / RC                                # how far round the wheel a roller's end sits from its middle
rollers, hub = [], []
for i in range(NR):
    t = 2 * math.pi * i / NR
    rd, tg = (0.0, math.cos(t), math.sin(t)), (0.0, -math.sin(t), math.cos(t))      # out from the axle, round the wheel
    ax, bx = (s2, s2 * tg[1], s2 * tg[2]), (s2, -s2 * tg[1], -s2 * tg[2])            # the roller's own axis, and across it

    def frame(u, p, q, rd=rd, ax=ax, bx=bx):
        P = [RC * rd[k] + u * ax[k] + p * rd[k] + q * bx[k] for k in range(3)]
        return (P[0] / WW, P[1], P[2])
    belly = [(1 - math.sqrt(RC * RC + u * u / 2), u) for u in (-HU, -HU * 0.55, 0, HU * 0.55, HU)]   # so the wheel rolls round
    rollers.append(smooth(barrel([(0, -HU)] + [(max(0.05, r), u) for r, u in belly] + [(0, HU)], 10, frame, RUB, "r"), 50))
join("wh_mec_rollers", rollers, RUB)
for sx in (-1, 1):                                # a lobe out to each roller's end, a waist between them
    lobes = []
    for i in range(NR):
        t, h = 2 * math.pi * i / NR + sx * OFF, math.pi / NR
        lobes += [(t - h, 0.50), (t - 0.12, 0.62), (t - 0.075, 0.86), (t + 0.075, 0.86), (t + 0.12, 0.62)]
    hub.append(prism("plate", poly(lobes, 1.0), sx * 0.43, sx * 0.5, ALU, "x"))
for i in range(NR):                               # the pin through each roller shows as a bolt head on the outside
    t = 2 * math.pi * i / NR + OFF
    hub.append(cyl(0.045, 0.05, (0.515, math.cos(t) * 0.8, math.sin(t) * 0.8), "x", 6))
hub.append(lathe("core", [(0, 0.44), (0.5, 0.44), (0.5, -0.44), (0, -0.44)], 18, ALU, "x"))
join("wh_mec_hub", hub, ALU)
cap = [smooth(lathe("c", [(0, 0.60), (0.30, 0.60), (0.40, 0.54), (0.40, 0.48), (0, 0.48)], 20, ALU, "x"), 40),
       lathe("nut", [(0, 0.68), (0.1, 0.68), (0.13, 0.65), (0.13, 0.58), (0, 0.58)], 6, ALU, "x")]
join("wh_mec_cap", cap, ALU)

# ---- the swerve pod ----
RX = 0.8 / 0.55                                   # x per wheel radius, so what is round here is round in the game
fork = []
for sx in (-1, 1):
    fork.append(prism("leg", [(-0.17, -0.14), (0.17, -0.14), (0.24, 0.0), (0.42, 1.08), (0.36, 1.18), (-0.36, 1.18), (-0.42, 1.08), (-0.24, 0.0)],
                      sx * 0.5, sx * 0.59, ALU, "x"))
    fork.append(cyl(0.15, 0.07, (sx * 0.62, 0, 0), "x", 10))                 # the axle's bearing caps
fork.append(box(-0.59, 0.59, 1.08, 1.2, -0.36, 0.36, ALU))                   # the bridge over the tyre
join("wh_swerve", fork, ALU)
NT = 24                                                                      # the steering ring's gear teeth
gear = [(0.50 if k % 4 in (1, 2) else 0.44, 2 * math.pi * (k + 0.5) / (NT * 4)) for k in range(NT * 4)]
rg = [prism("ring", [(r * RX * math.cos(a), r * math.sin(a)) for r, a in gear], 1.2, 1.32, STEEL, "y")]
tc = lathe("cap", [(0, 1.54), (0.24, 1.54), (0.34, 1.48), (0.38, 1.36), (0.38, 1.32), (0, 1.32)], 24, ALU, "y")   # the painted turret cap
for vv in tc.data.vertices:
    vv.co.x *= RX
smooth(join("wh_swv_cap", [tc], ALU), 35)
rg.append(cyl(0.11, 0.08, (0, 1.58, 0), "y", 6, sx=RX))                       # its nut and bolts
for k in range(6):
    a = 2 * math.pi * (k + 0.5) / 6
    rg.append(cyl(0.035, 0.065, (math.cos(a) * 0.26 * RX, 1.5325, math.sin(a) * 0.26), "y", 5, sx=RX))
join("wh_swv_ring", rg, STEEL)

# ---- a shuffler leg: a painted thigh over the cam, two shin plates to an ankle, a treaded foot; the hip stays on the hull ----
HIP, KNEE, ANK = (0.0, 0.76), (-0.12, 0.44), (0.03, 0.17)                    # (z, y): the knee bends to the front


def limb(a, b, ra, rb, n=5):
    """the outline of a bar from a to b with round ends ra and rb"""
    d = math.atan2(b[1] - a[1], b[0] - a[0])
    out = [(a[0] + math.cos(d + math.pi / 2 + math.pi * k / n) * ra, a[1] + math.sin(d + math.pi / 2 + math.pi * k / n) * ra) for k in range(n + 1)]
    out += [(b[0] + math.cos(d - math.pi / 2 + math.pi * k / n) * rb, b[1] + math.sin(d - math.pi / 2 + math.pi * k / n) * rb) for k in range(n + 1)]
    return out


thigh = [prism("t", limb(HIP, KNEE, 0.17, 0.10, 7), -0.40, 0.40, ALU, "x"),
         prism("t", limb(HIP, KNEE, 0.13, 0.065, 7), 0.40, 0.50, ALU, "x")]
join("wh_leg_thigh", thigh, ALU)
shin = []
for sx in (-1, 1):
    shin.append(prism("p", limb(KNEE, ANK, 0.075, 0.06), sx * 0.42, sx * 0.60, ALU, "x"))
for (z, y), r in ((KNEE, 0.045), (ANK, 0.035)):
    shin.append(cyl(r, 1.32, (0, y, z), "x", 8))                             # the knee's and the ankle's pins
shin.append(cyl(0.085, 0.16, (0.55, HIP[1], HIP[0]), "x", 6))                # the cam's nut
shin.append(cyl(0.115, 0.04, (0.51, HIP[1], HIP[0]), "x", 16))
foot = [prism("plate", [(-0.46, 0.05), (-0.40, 0.035), (0.36, 0.035), (0.42, 0.05), (0.38, 0.09), (-0.36, 0.09)], -0.8, 0.8, RUB, "x")]
for k in range(5):                                                           # the sole's treads
    z = -0.35 + k * 0.165
    foot.append(prism("tr", [(z - 0.05, 0.04), (z - 0.035, 0.0), (z + 0.035, 0.0), (z + 0.05, 0.04)], -0.8, 0.8, RUB, "x"))
join("wh_leg_foot", foot, RUB)
shin.append(box(-0.62, 0.62, 0.088, 0.11, -0.24, 0.30, ALU))                       # the ankle, on the foot
for sx in (-1, 1):
    shin.append(prism("lug", [(-0.10, 0.11), (0.16, 0.11), (0.09, 0.22), (-0.03, 0.22)], sx * 0.24, sx * 0.40, ALU, "x"))
join("wh_leg_shin", shin, ALU)
hip = [lathe("h", [(0, -0.48), (0.17, -0.48), (0.21, -0.53), (0.21, -0.68), (0.29, -0.68), (0.29, -0.82), (0, -0.82)], 20, ALU, "x")]
for k in range(6):
    a = 2 * math.pi * (k + 0.5) / 6
    hip.append(cyl(0.022, 0.05, (-0.665, math.cos(a) * 0.25, math.sin(a) * 0.25), "x", 5))
join("wh_leg_hip", hip, ALU)
for vv in bpy.data.objects["wh_leg_hip"].data.vertices:
    vv.co.z += HIP[1]                                                        # Blender z is three y

# ---- the swivel caster ----
cs = []
for sx in (-1, 1):
    cs.append(prism("leg", [(-0.22, -0.1), (0.2, -0.1), (-0.15, 1.3), (-0.6, 1.3)], sx * 0.36, sx * 0.46, STEEL, "x"))
cs.append(cyl(0.11, 1.04, (0, 0, 0), "x", 12))                                # the axle bolt
cs.append(box(-0.46, 0.46, 1.3, 1.42, -0.68, -0.08, STEEL))                   # the crown
br = lathe("sv", [(0, 1.6), (0.3, 1.6), (0.36, 1.5), (0.3, 1.42), (0, 1.42)], 20, STEEL, "y")
for vv in br.data.vertices:
    vv.co.y += 0.35                                                           # Blender y is three -z: the swivel sits ahead
cs.append(br)
cs.append(box(-0.55, 0.55, 1.6, 1.68, -0.9, 0.2, STEEL))                      # the mount plate
for bx_ in (-0.42, 0.42):
    for bz in (-0.77, 0.07):
        cs.append(cyl(0.07, 0.06, (bx_, 1.7, bz), "y", 6))
join("wh_caster", cs, STEEL)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLTF_SEPARATE", export_apply=True, export_yup=True,
                          export_normals=True, export_materials="EXPORT", use_selection=False)
print("wrote", OUT)
for o in SC.objects:
    o.data.calc_loop_triangles()
    print(" ", o.name, len(o.data.loop_triangles), "tris")
