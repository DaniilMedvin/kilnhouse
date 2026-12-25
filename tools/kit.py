# Общее для рендеров: сцена, глина, узлы материалов, свет
# Формы повторяют src/scene/clay.ts, цвета глазури — src/data/studio.ts
import math
import os
import sys
import bpy
from mathutils import Vector

out, samples, *only = sys.argv[sys.argv.index("--") + 1:]
WALL, SEGS = 0.075, 192
SHAPES = {
    "mug": (1.25, lambda t: 0.56 + 0.05 * math.sin(t * math.pi) + 0.02 * t),
    "bowl": (0.85, lambda t: 0.42 + 0.72 * math.sin(t * 1.45) ** 0.9),
    "vase": (2.3, lambda t: 0.4 + 0.46 * math.sin(t**0.85 * math.pi) ** 1.4 + 0.2 * t**9),
}
GLAZES = {"cobalt": "1b3fb5", "celadon": "7fae95", "milk": "e9e2d2", "honey": "c67a1c"}
CLAY = "b4492a"
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples, scene.cycles.use_denoising = int(samples), True
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.world = bpy.data.worlds.new("w")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.42, 0.38, 1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.35


def lin(h):
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (*(f(int(h[k:k + 2], 16) / 255) for k in (0, 2, 4)), 1)


def smooth(mesh):
    for p in mesh.polygons:
        p.use_smooth = True


def lathe(points, material, x=0.0, y=0.0, wobble=0.0, segs=SEGS):
    verts, n = [], len(points)
    for s in range(segs):
        a = 2 * math.pi * s / segs
        for r, z in points:
            off = wobble * min(1, r * 3) * (math.cos(a + 0.7) + 0.45 * math.cos(2 * a)) * min(1, z)
            verts.append(((r + off) * math.cos(a), (r + off) * math.sin(a), z))
    faces = [(s * n + k, ((s + 1) % segs) * n + k, ((s + 1) % segs) * n + k + 1, s * n + k + 1) for s in range(segs) for k in range(n - 1)]
    me = bpy.data.meshes.new("m")
    me.from_pydata(verts, [], faces)
    smooth(me)
    me.materials.append(material)
    o = bpy.data.objects.new("m", me)
    o.location = (x, y, 0)
    scene.collection.objects.link(o)
    return o


def outline(shape, rings=140):
    height, radius = SHAPES[shape]
    t = [i / rings for i in range(rings + 1)]
    ridge = lambda k: 0.0035 * math.sin(k * height * 50 + 3 * math.sin(k * 9))
    side = [(radius(k) + ridge(k), 0.02 + (height - 0.02) * k) for k in t]
    top = radius(1) - WALL / 2
    rim = [(top + math.cos(a) * WALL / 2, height + math.sin(a) * WALL * 0.45) for a in (math.pi * k / 9 for k in range(1, 9))]
    inside = [(max(0.05, radius(k) - WALL - 0.05 * (1 - k)), max(0.1, 0.02 + (height - 0.02) * k)) for k in reversed(t)]
    return [(0.0001, 0), (radius(0) - 0.035, 0), *side, *rim, *inside, (0.0001, 0.1)]


class Nodes:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.b = self.t.nodes["Principled BSDF"]
        self.at = self.add("TexCoord").outputs["Object"]

    def add(self, kind, **props):
        n = self.t.nodes.new("ShaderNode" + kind)
        for k, v in props.items():
            if k in n.inputs:
                n.inputs[k].default_value = v
            else:
                setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def noise(self, scale, detail=3):
        n = self.add("TexNoise", Scale=scale, Detail=detail)
        self.link(self.at, n.inputs["Vector"])
        return n.outputs[0]

    def math(self, op, a, b):
        n = self.add("Math", operation=op)
        for k, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            else:
                self.link(v, n.inputs[k])
        return n.outputs[0]

    def mix(self, fac, a, b):
        n = self.add("MixRGB")
        for k, v in zip(("Fac", "Color1", "Color2"), (fac, a, b)):
            if hasattr(v, "links") or hasattr(v, "is_linked"):
                self.link(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n.outputs[0]


def clay(color, dark, rough, coat=0.0, glaze=None, height=1.0, line=0.24):
    n = Nodes("clay")
    body = n.mix(n.noise(3.2), lin(dark), lin(color))
    grain = n.noise(70, 4)
    bump = n.add("Bump", Strength=0.35, Distance=0.006)
    n.link(grain, bump.inputs["Height"])
    n.link(bump.outputs[0], n.b.inputs["Normal"])
    if not glaze:
        n.link(body, n.b.inputs["Base Color"])
        n.b.inputs["Roughness"].default_value, n.b.inputs["Coat Weight"].default_value, n.b.inputs["Coat Roughness"].default_value = rough, coat, 0.16
        return n.m
    z = n.add("SeparateXYZ")
    n.link(n.at, z.inputs[0])
    z = z.outputs["Z"]
    edge = n.math("ADD", line - 0.16, n.math("MULTIPLY", n.noise(2.6, 1), 0.3))
    step = lambda a, b, v: (lambda r: (n.link(v, r.inputs["Value"]), r.outputs[0])[1])(n.add("MapRange", **{"From Min": a, "From Max": b}))
    above = n.math("SUBTRACT", z, edge)
    # внутрь глазурь наливают целиком
    side, flat = n.add("NewGeometry").outputs["Normal"], n.add("SeparateXYZ")
    n.link(side, flat.inputs[0])
    dot = n.add("VectorMath", operation="DOT_PRODUCT")
    n.link(side, dot.inputs[0])
    n.link(n.at, dot.inputs[1])
    radial = n.math("SUBTRACT", dot.outputs["Value"], n.math("MULTIPLY", flat.outputs["Z"], z))
    inside = n.math("MAXIMUM", n.math("LESS_THAN", radial, -0.0005), n.math("GREATER_THAN", flat.outputs["Z"], 0.6))
    above = n.math("ADD", above, n.math("MULTIPLY", inside, 3))
    coated, pool, lip = step(-0.004, 0.012, above), step(0.0, 0.14, above), step(height - 0.05, height + 0.03, z)
    base = tuple(lin(glaze))
    deep, pale = (*(c * 0.45 for c in base[:3]), 1), (*(c * 0.4 + d * 0.6 for c, d in zip(base[:3], lin("b9743f")[:3])), 1)
    speck = n.math("MULTIPLY", step(0.66, 0.7, n.noise(17, 1)), 0.5)
    glass = n.mix(lip, n.mix(speck, n.mix(pool, deep, base), deep), pale)
    n.link(n.mix(coated, body, glass), n.b.inputs["Base Color"])
    n.link(n.math("SUBTRACT", 0.85, n.math("MULTIPLY", coated, 0.62)), n.b.inputs["Roughness"])
    n.link(coated, n.b.inputs["Coat Weight"])
    n.b.inputs["Coat Roughness"].default_value = 0.05
    n.link(n.math("SUBTRACT", 0.35, n.math("MULTIPLY", coated, 0.33)), bump.inputs["Strength"])
    return n.m


def area(loc, target, w, h, power, color=(1, 1, 1)):
    l = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
    l.data.shape, l.data.size, l.data.size_y, l.data.energy, l.data.color = "RECTANGLE", w, h, power, color
    l.location = loc
    l.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(l)
