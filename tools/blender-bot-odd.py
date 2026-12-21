#!/usr/bin/env python3
"""Build the 0.1.34 odd bodies (models/bot-odd.glb) in Blender from code. Original work for Scrapline (Longlight Interactive).

  python3 -m venv /tmp/bvenv && /tmp/bvenv/bin/pip install bpy           # Blender as a Python module (bpy 5.x, Python 3.13)
  /tmp/bvenv/bin/python tools/blender-bot-odd.py /tmp/odk/odd.gltf       # writes a .gltf + .bin
  python3 tools/pack-model.py /tmp/odk/odd.gltf models/bot-odd.glb       # quantize and pack, as for every model

On Full and Ultra, vis/bot-wheels.js swaps the leg in for the coded shape of the shuffler legs (Lite keeps the code). The shell,
the ring and the meltybrain's tooth were here too until the December 2026 pass: vis/bot-spin.js now draws them in code on
every tier. The piece is a top-level object in three.js axes (y up, the bot's front at -z); the game scales it to the size it
wants, so the sim's sizes still rule, and puts its own materials on (the colours here are only for Blender):
  odd_leg     a shuffler leg on its own foot (y 0 the floor): x is scaled by the leg's width, y and z by its height. A
              rubber foot (x -0.8..0.8, z -0.42..0.42), a strut to y 0.9 and a cam round the x axis at y 0.82
Nothing random. Lite never loads the file; until it lands (or if it fails) the coded shapes stand in.
"""
import math, sys
import bpy, bmesh

OUT = sys.argv[-1] if sys.argv[-1].endswith(".gltf") else "/tmp/bot-odd.gltf"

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


STEEL = mat("od-steel", 0xb8bcc2, 1.0, 0.35)
ALU = mat("od-alu", 0xc9ccd0, 1.0, 0.45)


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


def sel(*objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def apply(o):
    sel(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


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


def barrel(prof, n, frame, m, name):
    """a solid turned round its own axis: prof [(r, a), ...] closed at both ends, placed by frame(u, p, q) -> three point"""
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


RUB = mat("od-rubber", 0x2a2a2e, 0.0, 0.9)


# ---- a shuffler leg ----
lg = [box(-0.8, 0.8, 0.0, 0.08, -0.42, 0.42, RUB, "foot")]
for x in (-0.6, 0.6):
    for z in (-0.3, 0.3):
        lg.append(box(x - 0.12, x + 0.12, -0.012, 0.0, z - 0.06, z + 0.06, RUB, "tread"))
lg.append(box(-0.3, 0.3, 0.08, 0.14, -0.2, 0.2, ALU, "ankle"))
lg.append(box(-0.25, 0.25, 0.1, 0.9, -0.06, 0.06, ALU, "strut"))
lg.append(barrel([(0, -0.45), (0.2, -0.45), (0.2, 0.45), (0, 0.45)], 20, lambda u, p, q: (u, 0.82 + p, 0.06 + q), STEEL, "cam"))
lg.append(barrel([(0, -0.55), (0.05, -0.55), (0.05, 0.55), (0, 0.55)], 10, lambda u, p, q: (u, 0.82 + p, q), STEEL, "axle"))
join("odd_leg", lg, ALU)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLTF_SEPARATE", export_apply=True, export_yup=True,
                          export_normals=True, export_materials="EXPORT", use_selection=False)
print("wrote", OUT)
