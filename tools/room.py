# Задний план первого экрана и печь: blender --background --python tools/room.py -- <папка> <выборки> [room-day room-fire kiln-cold kiln-fire] [scale=0.3]
# Камера та же, что в src/scene/studio.ts. Ось: x вправо, y от зрителя, z вверх, единица 10 см
import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import CLAY, GLAZES, Nodes, area, clay, lathe, lin, only, out, outline, scene, smooth

SCALE = next((float(a[6:]) for a in only if a.startswith("scale=")), 1)
only = [a for a in only if not a.startswith("scale=")]
wants = lambda *names: not only or any(n in only for n in names)
FLOOR, WALL, SHELF = -0.88, 4.4, 3.6
random.seed(7)
background = scene.world.node_tree.nodes["Background"].inputs

cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
scene.collection.objects.link(cam)
scene.camera = cam
cam.location = (0, -12, 2.5)
cam.rotation_euler = (Vector((0, 0, 1.22)) - cam.location).to_track_quat("-Z", "Y").to_euler()
cam.data.sensor_fit, cam.data.angle = "VERTICAL", math.radians(28)


def shot(name, w, h, shift=0.0, border=None, clear=False):
    cam.data.shift_x = shift
    r = scene.render
    r.resolution_x, r.resolution_y = int(w * SCALE), int(h * SCALE)
    r.film_transparent, r.image_settings.color_mode = clear, "RGBA" if clear else "RGB"
    r.use_border = r.use_crop_to_border = bool(border)
    if border:
        r.border_min_x, r.border_min_y, r.border_max_x, r.border_max_y = border
    r.filepath = os.path.join(out, name + ".png")
    bpy.ops.render.render(write_still=True)


def add(mesh, material, at=(0, 0, 0), turn=(0, 0, 0)):
    if material and not mesh.materials:
        mesh.materials.append(material)
    o = bpy.data.objects.new("o", mesh)
    o.location, o.rotation_euler = at, turn
    scene.collection.objects.link(o)
    return o


def block(w, d, h, bevel=0.012, rough=0.0):
    """Брусок с фаской; rough мнёт его, как обожжённый кирпич"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if rough:
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=3, use_grid_fill=True)
    sharp = [e for e in bm.edges if e.calc_face_angle(0) > 0.5]
    bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=2, profile=0.6, affect="EDGES")
    for v in bm.verts:
        v.co += Vector([random.uniform(-rough, rough) for _ in range(3)])
    me = bpy.data.meshes.new("b")
    bm.to_mesh(me)
    bm.free()
    smooth(me)
    return me


def bar(a, b, r, material):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b - a).length, location=(a + b) / 2, vertices=20)
    o = bpy.context.object
    o.rotation_euler = (b - a).to_track_quat("Z", "Y").to_euler()
    o.data.materials.append(material)
    smooth(o.data)
    return o


def ring(at, r, thick, material, turn=(math.pi / 2, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(location=at, rotation=turn, major_radius=r, minor_radius=thick, major_segments=64, minor_segments=10)
    o = bpy.context.object
    o.scale = scale
    o.data.materials.append(material)
    smooth(o.data)


def textured(base, dark, rough, scale=(1, 1, 1), grain=6.0, bump=0.4, depth=0.02, fine=60.0, metal=0.0, world=True):
    """Пятна двух цветов, зерно и рельеф"""
    n = Nodes("t")
    where = n.add("NewGeometry").outputs["Position"] if world else n.at
    m = n.add("Mapping")
    m.inputs["Scale"].default_value = scale
    n.link(where, m.inputs["Vector"])
    n.at = m.outputs[0]
    big, small = n.noise(grain, 6), n.noise(fine, 4)
    fac = n.add("MapRange", **{"From Min": 0.36, "From Max": 0.66})
    n.link(big, fac.inputs["Value"])
    n.link(n.mix(fac.outputs[0], lin(dark), lin(base)), n.b.inputs["Base Color"])
    b = n.add("Bump", Strength=bump, Distance=depth)
    n.link(n.math("ADD", big, n.math("MULTIPLY", small, 0.35)), b.inputs["Height"])
    n.link(b.outputs[0], n.b.inputs["Normal"])
    n.b.inputs["Roughness"].default_value, n.b.inputs["Metallic"].default_value = rough, metal
    return n.m


iron = textured("4a3a33", "2a1d18", 0.5, bump=0.25, metal=0.6, fine=90)


def lamp(kind, at, power, color=(1, 1, 1), size=0.3, aim=None):
    l = bpy.data.objects.new("l", bpy.data.lights.new("l", kind))
    l.data.energy, l.data.color, l.location = power, color, at
    if kind == "POINT":
        l.data.shadow_soft_size = size
    else:
        l.data.angle = size
        l.rotation_euler = Vector(aim).to_track_quat("-Z", "Y").to_euler()
    l.visible_camera = False
    scene.collection.objects.link(l)
    return l


def wipe():
    for o in list(scene.collection.objects):
        if o != cam:
            bpy.data.objects.remove(o)


# ---------- Мастерская ----------
def room():
    plaster = textured("bb4d2b", "ad4526", 0.92, grain=0.8, bump=0.5, depth=0.05, fine=9)
    wall = add(block(40, 0.4, 16, 0.001), plaster, (0, WALL + 0.2, FLOOR + 8))
    wall.data.materials[0] = plaster
    wood = textured("9a5c34", "6b3a1f", 0.62, scale=(0.35, 5, 5), grain=3, bump=0.35, depth=0.02, fine=22)
    planks = textured("a4472a", "8f3b21", 0.7, scale=(5, 0.3, 1), grain=2.4, bump=0.3, depth=0.015, fine=20)
    add(block(40, 24, 0.1, 0.001), iron, (0, WALL - 12, FLOOR - 0.13))
    for k in range(48):
        add(block(0.785, 24, 0.1, 0.012), planks, (-18.8 + k * 0.8, WALL - 12, FLOOR - 0.05 - random.uniform(0, 0.006)))
    add(block(40, 0.12, 0.34, 0.03), textured("a04326", "8f3a20", 0.6, bump=0.2), (0, WALL - 0.06, FLOOR + 0.17))

    tone = lambda name: clay("c8895c", "b87a4e", 0.85, glaze=GLAZES[name], height=1, line=0.24)
    raw, bisque = clay("cdc1ad", "b9ab95", 0.95), clay("d99a78", "c78461", 0.92)
    looks = {"raw": raw, "bisque": bisque}

    def jar(shape, x, z, wide, tall, name, y=SHELF - 0.05):
        height = {"mug": 1.25, "bowl": 0.85, "vase": 2.3}[shape]
        look = looks.get(name) or clay("c8895c", "b87a4e", 0.85, glaze=GLAZES.get(name, name), height=height, line=0.36 if shape == "vase" else 0.24)
        o = lathe(outline(shape), look, x, y, wobble=0.014)
        o.location.z, o.scale, o.rotation_euler.z = z, (wide, wide, tall), random.uniform(0, 6)

    shelves = [(1.75, 2.45), (2.35, 0.75)]
    for left, z in shelves:
        add(block(12, 0.95, 0.1, 0.012), wood, (left + 6, SHELF, z - 0.05))
        for x in (left + 0.45, left + 3.4, left + 6.4):
            add(block(0.07, 0.035, 0.52), iron, (x, WALL - 0.02, z - 0.36))
            add(block(0.07, 0.72, 0.035), iron, (x, WALL - 0.36, z - 0.118))
            bar((x, WALL - 0.06, z - 0.55), (x, WALL - 0.6, z - 0.13), 0.02, iron)
    top, low = shelves[0][1], shelves[1][1]
    for row in [("vase", 2.28, top, 0.5, 0.5, "raw"), ("bowl", 3.2, top, 0.46, 0.44, "bisque"), ("bowl", 3.2, top + 0.17, 0.45, 0.44, "raw"), ("vase", 4.08, top, 0.42, 0.6, "cobalt"),
                ("mug", 4.8, top, 0.5, 0.42, "milk"), ("vase", 5.6, top, 0.62, 0.46, "bisque"), ("bowl", 6.7, top, 0.5, 0.5, "celadon"), ("vase", 7.7, top, 0.45, 0.55, "raw"), ("mug", 8.6, top, 0.5, 0.42, "honey"),
                ("mug", 2.82, low, 0.5, 0.42, "bisque"), ("mug", 3.5, low, 0.5, 0.42, "raw"), ("mug", 3.5, low + 0.53, 0.5, 0.42, "raw"), ("mug", 4.18, low, 0.5, 0.42, "celadon"), ("bowl", 5.1, low, 0.52, 0.5, "milk"),
                ("vase", 6.05, low, 0.5, 0.42, "3a2f2a"), ("mug", 6.9, low, 0.5, 0.42, "raw"), ("bowl", 7.9, low, 0.52, 0.5, "cobalt")]:
        jar(*row)
    # кисти в кружке
    for k in range(5):
        a = random.uniform(-0.28, 0.28)
        bar((2.82 + a * 0.3, SHELF - 0.05, low + 0.1), (2.82 + a, SHELF - 0.05 + random.uniform(-0.15, 0.15), low + random.uniform(0.95, 1.2)), 0.018, wood)
    jar("vase", 4.35, FLOOR, 0.78, 0.56, "raw", 3.3)
    jar("vase", 5.9, FLOOR, 0.9, 0.44, "bisque", 3.5)

    # рейка с инструментом
    rail, near = 1.62, WALL - 0.1
    add(block(1.95, 0.09, 0.15, 0.015), wood, (-2.55, WALL - 0.05, rail))
    for kind, x, long in [("loop", -3.3, 0.62), ("stick", -3.0, 0.8), ("loop", -2.68, 0.75), ("stick", -2.4, 0.6), ("wire", -1.95, 0.5)]:
        y = near - 0.14
        bar((x, near, rail), (x, near - 0.2, rail + 0.03), 0.022, iron)
        if kind == "wire":
            ring((x, y, rail - 0.32), 0.24, 0.009, iron, scale=(0.8, 1.35, 1))
            for side in (-1, 1):
                bar((x + side * 0.03, y, rail - 0.6), (x + side * 0.11, y, rail - 0.86), 0.034, wood)
            continue
        bar((x, y, rail - 0.04), (x + random.uniform(-0.02, 0.02), y + 0.03, rail - long), 0.036, wood)
        bar((x, y + 0.02, rail - long + 0.12), (x, y + 0.03, rail - long - 0.04), 0.04, iron)
        if kind == "loop":
            ring((x, y + 0.03, rail - long - 0.15), 0.085, 0.012, iron, scale=(1, 1.4, 1))
    # ведро со шликером
    tin = textured("8d8a84", "6c645c", 0.45, grain=3, bump=0.15, metal=0.7)
    pail = lathe([(0.0001, 0.02), (0.36, 0.02), (0.37, 0), (0.5, 0.86), (0.53, 0.88), (0.5, 0.9), (0.47, 0.86), (0.35, 0.06), (0.0001, 0.06)], tin, -3.55, 3.1)
    pail.location.z = FLOOR
    slip = lathe([(0.0001, 0.7), (0.45, 0.7)], textured("b7ab98", "a39680", 0.25), -3.55, 3.1)
    slip.location.z = FLOOR
    ring((-3.55, 3.1, FLOOR + 0.8), 0.52, 0.012, iron, turn=(1.15, 0, 0.3))
    bar((-3.7, 3.1, FLOOR + 0.3), (-3.2, 3.25, FLOOR + 1.6), 0.035, wood)

    if wants("room-day"):
        # окно в левой стене: солнце проходит только через шесть стёкол
        x, blind = -16, []
        y0, y1, z0, z1 = -6.35, -4.4, 6.75, 10.5
        def shade(ya, yb, za, zb):
            o = add(block(0.1, yb - ya, zb - za, 0.001), iron, (x, (ya + yb) / 2, (za + zb) / 2))
            o.visible_camera = o.visible_diffuse = o.visible_glossy = False
            blind.append(o)
        shade(-40, y0, -2, 30), shade(y1, 20, -2, 30), shade(y0, y1, -2, z0), shade(y0, y1, z1, 30)
        shade((y0 + y1) / 2 - 0.05, (y0 + y1) / 2 + 0.05, z0, z1)
        for k in (1, 2):
            z = z0 + (z1 - z0) * k / 3
            shade(y0, y1, z - 0.06, z + 0.06)
        lamp("SUN", (0, 0, 9), 5.2, (1, 0.82, 0.6), 0.012, (1, 0.6, -0.42))
        background[0].default_value, background[1].default_value = (1, 0.86, 0.78, 1), 0.85
        area((-6.5, -3, 6), (3, 4, 0.8), 5, 6, 420, (1, 0.95, 0.9))
        shot("room-day", 3400, 1260, -0.4)
        for o in [*blind, *[o for o in scene.collection.objects if o.type == "LIGHT"]]:
            bpy.data.objects.remove(o)
    if wants("room-fire"):
        background[1].default_value = 0.0
        lamp("POINT", (0, 0.6, 1.0), 520, (1, 0.36, 0.09), 1.1)
        shot("room-fire", 3400, 1260, -0.4)
    wipe()


# ---------- Печь ----------
WIDE, SPRING, FRONT, DEEP = 1.62, 1.62, -0.45, 1.95
ROW = (SPRING - FLOOR) / 9
SILL = FLOOR + 2 * ROW


def brickwork(colors, dirt, rough, glassy=0.0):
    """Кирпич: каждому свой оттенок, поры, сколы и сажа у проёма"""
    n = Nodes("brick")
    ramp = n.add("ValToRGB")
    ramp.color_ramp.interpolation = "LINEAR"
    while len(ramp.color_ramp.elements) < len(colors):
        ramp.color_ramp.elements.new(0.5)
    for k, c in enumerate(colors):
        e = ramp.color_ramp.elements[k]
        e.position, e.color = k / (len(colors) - 1), lin(c)
    n.link(n.add("ObjectInfo").outputs["Random"], ramp.inputs[0])
    n.at = n.add("NewGeometry").outputs["Position"]
    band = lambda v, a, b: (lambda r: (n.link(v, r.inputs["Value"]), r.outputs[0])[1])(n.add("MapRange", **{"From Min": a, "From Max": b}))
    patch, grit, pores = n.noise(3.1, 5), n.noise(38, 5), n.noise(16, 2)
    color = n.mix(n.math("MULTIPLY", band(patch, 0.45, 0.7), 0.5), ramp.outputs[0], lin(dirt))
    pale = n.math("MULTIPLY", band(n.noise(5.5, 6), 0.56, 0.72), 0.32)
    color = n.mix(pale, color, lin("d8b79c"))
    pit = band(pores, 0.36, 0.27)
    color = n.mix(n.math("MULTIPLY", pit, 0.65), color, lin("3a1a10"))
    if not glassy:
        # сажа: гуще всего над сводом, куда выходит пламя
        xyz = n.add("SeparateXYZ")
        n.link(n.at, xyz.inputs[0])
        up = n.math("MAXIMUM", n.math("SUBTRACT", xyz.outputs["Z"], SPRING), 0.0)
        far = n.math("SQRT", n.math("ADD", n.math("POWER", n.math("ABSOLUTE", xyz.outputs["X"], 0), 2), n.math("POWER", up, 2)), 0)
        edge = n.math("ADD", n.math("SUBTRACT", far, WIDE), n.math("MULTIPLY", n.math("SUBTRACT", patch, 0.5), 0.5))
        soot = n.math("MULTIPLY", band(edge, 0.42, -0.02), n.math("ADD", n.math("MULTIPLY", band(xyz.outputs["Z"], 0.9, 3.4), 0.55), 0.3))
        color = n.mix(soot, color, lin("1b100c"))
    n.link(color, n.b.inputs["Base Color"])
    n.b.inputs["Roughness"].default_value = rough
    n.b.inputs["Coat Weight"].default_value, n.b.inputs["Coat Roughness"].default_value = glassy, 0.35
    b = n.add("Bump", Strength=0.75, Distance=0.022)
    n.link(n.math("SUBTRACT", n.math("ADD", n.math("MULTIPLY", grit, 0.55), n.math("MULTIPLY", patch, 0.9)), n.math("MULTIPLY", pit, 0.9)), b.inputs["Height"])
    n.link(b.outputs[0], n.b.inputs["Normal"])
    return n.m


def kiln():
    red = brickwork(["8a3a22", "a94d2e", "b9623d", "97452b", "c27448"], "6b2c1a", 0.9)
    fire = brickwork(["d9b48a", "c99e72", "e3c39c", "bd8f66"], "8d5f41", 0.75, 0.25)
    mortar = textured("9d8a7a", "77655a", 0.98, grain=7, bump=0.8, depth=0.03, fine=45)
    sooty = textured("7a6350", "3f2c22", 0.98, grain=4, bump=0.8, depth=0.03, fine=45)
    shapes = {}

    def brick(size, look, at, turn=0.0):
        key = (size, look.name)
        shapes.setdefault(key, [block(*size, 0.016, 0.0042) for _ in range(5)])
        o = add(random.choice(shapes[key]), look, at, (random.gauss(0, 0.006), turn + random.gauss(0, 0.007), random.gauss(0, 0.006)))
        o.location.y += random.uniform(-0.016, 0.016)

    thick, seam = ROW - 0.032, 0.03
    deep = 0.5
    mid = FRONT + deep / 2
    # пяты арки: перевязка через ряд
    for row in range(9):
        z = FLOOR + ROW * (row + 0.5)
        for side in (-1, 1):
            if row % 2:
                brick((0.6, deep, thick), red, (side * (WIDE + 0.31), mid, z))
            else:
                for k in (0, 1):
                    brick((0.285, deep, thick), red, (side * (WIDE + 0.1525 + k * 0.315), mid, z))
    # замок и два кольца свода
    count = 25
    for k in range(count):
        a = math.pi * (k + 0.5) / count
        r = WIDE + 0.215
        width = math.pi * r / count - seam
        brick((0.41, deep, round(width, 3)), red, (math.cos(a) * r, mid, SPRING + math.sin(a) * r), -a)
    for k in range(17):
        a = math.pi * (k + 0.5) / 17
        r = WIDE + 0.525
        brick((0.15, deep, round(math.pi * r / 17 - seam, 3)), red, (math.cos(a) * r, mid, SPRING + math.sin(a) * r), -a)
    # низ с двумя топками
    for row in (0, 1):
        z = FLOOR + ROW * (row + 0.5)
        xs = [-1.35, -0.81, -0.27, 0.27, 0.81, 1.35] if row == 0 else [-1.42, 0.0, 1.42]
        for x in xs:
            brick((0.51 if row == 0 else (0.37 if x else 0.62), deep, thick), red, (x, mid, z))
    for side in (-1, 1):
        x = side * 0.775
        for k in range(6):
            bar((x - 0.38 + k * 0.152, FRONT + 0.1, SILL - ROW), (x - 0.38 + k * 0.152, FRONT + 0.1, SILL), 0.017, iron)
    add(block(3.3, 0.62, 0.11, 0.02, 0.002), iron, (0, FRONT + 0.27, SILL + 0.05))

    # раствор: утоплен за кирпичом
    arc = [(math.cos(math.pi * k / 60), math.sin(math.pi * k / 60)) for k in range(61)]
    inner = [(WIDE + 0.012, FLOOR)] + [(c * (WIDE + 0.012), SPRING + s * (WIDE + 0.012)) for c, s in arc] + [(-WIDE - 0.012, FLOOR)]
    outer = [(WIDE + 0.59, FLOOR)] + [(c * (WIDE + 0.59), SPRING + s * (WIDE + 0.59)) for c, s in arc] + [(-WIDE - 0.59, FLOOR)]
    n = len(inner)
    front, back = FRONT + 0.035, FRONT + deep
    verts = [(x, y, z) for y in (front, back) for line in (inner, outer) for x, z in line]
    faces = []
    for k in range(n - 1):
        a, b, c, d = k, k + 1, n + k, n + k + 1
        faces += [(a, b, d, c), (2 * n + a, 2 * n + c, 2 * n + d, 2 * n + b), (a, 2 * n + a, 2 * n + b, b), (c, d, 2 * n + d, 2 * n + c)]
    me = bpy.data.meshes.new("mortar")
    me.from_pydata(verts, [], faces)
    add(me, mortar)
    add(block(WIDE * 2 + 0.1, deep - 0.08, ROW, 0.001), mortar, (0, mid + 0.03, FLOOR + ROW / 2))

    # нутро: огнеупор
    lining = DEEP - (FRONT + deep)
    tube = bpy.data.meshes.new("tube")
    line = [(WIDE + 0.03, FLOOR)] + [(c * (WIDE + 0.03), SPRING + s * (WIDE + 0.03)) for c, s in arc] + [(-WIDE - 0.03, FLOOR)]
    tube.from_pydata([(x, y, z) for y in (back - 0.02, DEEP + 0.1) for x, z in line], [], [(k, k + 1, len(line) + k + 1, len(line) + k) for k in range(len(line) - 1)])
    add(tube, sooty)
    cap = bpy.data.meshes.new("cap")
    cap.from_pydata([(x, DEEP + 0.08, z) for x, z in line], [], [tuple(range(len(line)))])
    add(cap, sooty)
    per = lining / 4
    for row in range(2, 9):
        z = FLOOR + ROW * (row + 0.5)
        for side in (-1, 1):
            for k in range(5):
                y = back + per * (k + (0.5 if row % 2 else 0))
                if y < DEEP + 0.1:
                    brick((0.2, round(per - 0.026, 3), thick + 0.008), fire, (side * (WIDE + 0.1), y, z))
        for k in range(8):
            brick((0.44, 0.2, thick + 0.008), fire, (-1.645 + k * 0.47 + (0.235 if row % 2 else 0) - 0.1, DEEP + 0.09, z))
    for row in range(9, 16):
        z = FLOOR + ROW * (row + 0.5)
        for k in range(8):
            x = -1.745 + k * 0.47 + (0.235 if row % 2 else 0)
            if math.hypot(max(0, abs(x) - 0.22), z + thick / 2 - SPRING) < WIDE + 0.1:
                brick((0.44, 0.2, thick + 0.008), fire, (x, DEEP + 0.09, z))
    for k in range(20):
        a = math.pi * (k + 0.5) / 20
        for j in range(5):
            y = back + per * (j + (0.5 if k % 2 else 0))
            if y < DEEP + 0.1:
                brick((0.2, round(per - 0.026, 3), 0.232), fire, (math.cos(a) * (WIDE + 0.1), y, SPRING + math.sin(a) * (WIDE + 0.1)), -a)
    add(block(3.4, lining + 0.6, 0.1, 0.001), sooty, (0, back + lining / 2, SILL - 0.02))

    # топки под подом: глухие, с углями
    add(block(3.3, 0.1, 0.7, 0.001), sooty, (0, 0.62, FLOOR + 0.3))
    add(block(3.3, 1.1, 0.06, 0.001), sooty, (0, 0.1, SILL - ROW - 0.03))

    # полка на столбиках и угли вокруг
    plate = lathe([(0.0001, -0.1), (1.27, -0.1), (1.3, -0.08), (1.3, -0.02), (1.28, 0), (0.0001, 0)], textured("c9a98a", "a98566", 0.9, grain=5, bump=0.5))
    for x, y in ((-0.85, -0.25), (0.85, -0.25), (0, 0.9), (-0.7, 0.6), (0.7, 0.6)):
        add(block(0.2, 0.2, 0.26, 0.015, 0.002), fire, (x, y, -0.2))
    coal = Nodes("coal")
    coal.at = coal.add("NewGeometry").outputs["Position"]
    heat = coal.add("MapRange", **{"From Min": 0.44, "From Max": 0.68})
    coal.link(coal.noise(7, 4), heat.inputs["Value"])
    coal.b.inputs["Base Color"].default_value, coal.b.inputs["Roughness"].default_value = lin("1d1512"), 0.95
    coal.b.inputs["Emission Color"].default_value = (1, 1, 1, 1)
    glow = coal.math("MULTIPLY", heat.outputs[0], 0.0)
    coal.link(glow, coal.b.inputs["Emission Strength"])
    lumps = [block(*(random.uniform(0.12, 0.24) for _ in range(3)), 0.03, 0.014) for _ in range(8)]
    for _ in range(330):
        x, y = random.uniform(-1.55, 1.55), random.uniform(0.02, DEEP - 0.05)
        pile = 0.05 + 0.24 * max(0, abs(x) - 0.7) + 0.22 * max(0, y - 0.9)
        add(random.choice(lumps), coal.m, (x, y, SILL + 0.06 + random.uniform(0, pile)), tuple(random.uniform(0, 6) for _ in range(3)))
    for _ in range(90):
        add(random.choice(lumps), coal.m, (random.choice((-1, 1)) * 0.775 + random.uniform(-0.4, 0.4), random.uniform(-0.1, 0.45), SILL - ROW + 0.04 + random.uniform(0, 0.06)), tuple(random.uniform(0, 6) for _ in range(3)))
    logwood = textured("4a3023", "120c0a", 0.95, scale=(5, 0.6, 5), grain=3, bump=0.9, depth=0.05)
    for x, y, z, turn in ((-1.38, 0.95, 0.02, 0.1), (1.36, 0.9, 0.02, -0.12), (-1.3, 1.1, 0.22, -0.16), (1.4, 1.1, 0.22, 0.1), (0.5, 1.72, 0.0, 1.5), (-0.5, 1.75, 0.03, 1.65)):
        d = Vector((math.sin(turn), math.cos(turn), 0)) * 0.62
        bar(Vector((x, y, z)) - d, Vector((x, y, z)) + d, 0.12, logwood)

    # стальная стяжка по своду с болтами
    strap = textured("55463e", "2d211c", 0.48, grain=5, bump=0.3, metal=0.75)
    r = WIDE + 0.625
    path = [(r, FLOOR)] + [(c * r, SPRING + s * r) for c, s in arc] + [(-r, FLOOR)]
    me = bpy.data.meshes.new("strap")
    k2 = len(path)
    me.from_pydata([(x * f, y, SPRING + (z - SPRING) * f if z > SPRING else z) for f in (1, 1.018) for y in (FRONT + 0.02, FRONT + 0.3) for x, z in path], [],
                   [q for k in range(k2 - 1) for q in ((k, k + 1, 2 * k2 + k + 1, 2 * k2 + k), (2 * k2 + k, 2 * k2 + k + 1, 3 * k2 + k + 1, 3 * k2 + k), (k, k2 + k, k2 + k + 1, k + 1))])
    add(me, strap)
    for z in (-0.35, 0.75):
        for side in (-1, 1):
            add(block(0.66, 0.03, 0.1, 0.008), strap, (side * (WIDE + 0.31), FRONT - 0.03, z))
            for dx in (-0.24, 0.24):
                bar((side * (WIDE + 0.31) + dx, FRONT - 0.03, z), (side * (WIDE + 0.31) + dx, FRONT - 0.075, z), 0.03, strap)

    ground = add(block(30, 14, 0.1, 0.001), textured("8f3b21", "7a301a", 0.8), (0, FRONT - 6, FLOOR - 0.05))
    ground.visible_camera = False
    frame = (0.08, 0.1, 0.92, 0.97)
    if wants("kiln-cold"):
        background[0].default_value, background[1].default_value = (1, 0.86, 0.78, 1), 0.35
        area((-6, -7, 6), (0, 0, 1.4), 2.5, 4, 950, (1, 0.95, 0.88))
        area((6, -5, 3), (0, 0, 1), 3, 4, 110, (1, 0.6, 0.4))
        shot("kiln-cold", 1800, 1800, 0, frame, True)
        for o in [o for o in scene.collection.objects if o.type == "LIGHT"]:
            bpy.data.objects.remove(o)
    if wants("kiln-fire"):
        # белый свет: цвет каления накладывает шейдер по температуре
        background[1].default_value = 0.0
        glow.node.inputs[1].default_value = 2.6
        for x in (-1.25, 1.25):
            lamp("POINT", (x, 0.95, 0.75), 15, size=0.22)
        lamp("POINT", (0, 1.55, 0.6), 17, size=0.25)
        lamp("POINT", (0, 0.7, 2.7), 9, size=0.3)
        for x in (-0.775, 0.775):
            lamp("POINT", (x, 0.0, SILL - 0.16), 3, size=0.05)
        lamp("POINT", (0, -1.9, 1.0), 26, size=0.8)
        shot("kiln-fire", 1800, 1800, 0, frame, True)


if wants("room-day", "room-fire"):
    room()
if wants("kiln-cold", "kiln-fire"):
    kiln()
