# Картинки для страницы: blender --background --python tools/pots.py -- <папка> <выборки> [имена]
import math
import os
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import CLAY, GLAZES, Nodes, area, clay, lathe, lin, only, out, outline, scene, smooth

def handle(material):
    curve = bpy.data.curves.new("h", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u = "3D", 0.075, 10, 24
    s = curve.splines.new("BEZIER")
    points = [(0.54, 1.0), (0.98, 0.92), (0.95, 0.5), (0.55, 0.3)]
    s.bezier_points.add(len(points) - 1)
    for p, (x, z) in zip(s.bezier_points, points):
        p.co, p.handle_left_type, p.handle_right_type = (x, 0, z), "AUTO", "AUTO"
    o = bpy.data.objects.new("h", curve)
    curve.materials.append(material)
    o.rotation_euler.z = -0.45
    o.scale.y = 1.5
    scene.collection.objects.link(o)


# --- Стена и стол одним листом, окно слева ---
paper = Nodes("paper")
paper.b.inputs["Base Color"].default_value, paper.b.inputs["Roughness"].default_value = lin(CLAY), 0.9
sheet = [(-9, 0)] + [(5 + 3 * math.sin(a), 3 - 3 * math.cos(a)) for a in (k * math.pi / 40 for k in range(21))] + [(8, 14)]
me = bpy.data.meshes.new("s")
me.from_pydata([(x, y, z) for y, z in sheet for x in (-16, 16)], [], [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(sheet) - 1)])
smooth(me)
me.materials.append(paper.m)
scene.collection.objects.link(bpy.data.objects.new("s", me))




area((-7.2, -4.4, 6.4), (0, 0, 0.6), 2.6, 5, 1150, (1, 0.97, 0.92))
area((4, -5, 5), (0, 0, 0.5), 5, 5, 130)
area((0, 3, 7), (0, 5, 1), 8, 4, 260)
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
scene.collection.objects.link(cam)
scene.camera = cam


def shot(name, w, h, target, far, lens=70, pitch=0.3):
    d = Vector((0, -math.cos(pitch), math.sin(pitch)))
    cam.location, cam.data.lens = Vector(target) + d * far, lens
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = os.path.join(out, name + ".png")
    bpy.ops.render.render(write_still=True)


wants = lambda name: not only or name in only
RAW = {"wet": ("8f8374", "7b7062", 0.42, 0.55), "dry": ("d3c8b6", "c3b7a4", 0.95, 0), "bisque": ("d99a78", "cc8a68", 0.92, 0)}


def pot(name, shape, material, w, h, target, far, pitch=0.3, wobble=0.012, mug=False, wheel=False):
    if not wants(name):
        return
    before = set(scene.collection.objects)
    lathe(outline(shape), material, wobble=wobble)
    if mug:
        handle(material)
    if wheel:
        metal, tub = Nodes("metal"), Nodes("tub")
        metal.b.inputs["Base Color"].default_value, metal.b.inputs["Metallic"].default_value, metal.b.inputs["Roughness"].default_value = lin("b8b0a4"), 0.6, 0.4
        tub.b.inputs["Base Color"].default_value, tub.b.inputs["Roughness"].default_value = lin("5f2314"), 0.4
        lathe([(0.0001, 0), *[(0.28 + k * 0.2 + d, z) for k in range(7) for d, z in ((0, 0), (0.005, -0.01), (0.02, -0.01), (0.025, 0))], (1.66, 0), (1.7, -0.03), (1.7, -0.11), (0.0001, -0.12)], metal.m)
        lathe([(0.0001, -0.6), (2.2, -0.6), (2.42, -0.52), (2.5, -0.3), (2.52, -0.08), (2.56, -0.04), (2.6, -0.08), (2.58, -0.35), (2.48, -0.66), (2.24, -0.74), (0.0001, -0.74)], tub.m)
        for o in set(scene.collection.objects) - before:
            o.location.z += 0.75
    shot(name, w, h, target, far, pitch=pitch)
    for o in set(scene.collection.objects) - before:
        bpy.data.objects.remove(o)


for key, (color, dark, rough, coat) in RAW.items():
    pot("p-" + key, "bowl", clay(color, dark, rough, coat), 1000, 1000, (0, 0, 0.42), 7.6, 0.42)
pot("p-glazed", "bowl", clay("c8895c", "b87a4e", 0.85, glaze=GLAZES["cobalt"], height=0.85), 1000, 1000, (0, 0, 0.42), 7.6, 0.42)
pot("ex-mug", "mug", clay("c8895c", "b87a4e", 0.85, glaze=GLAZES["milk"], height=1.25), 720, 900, (0.12, 0, 0.72), 8.6, mug=True, wobble=0.022)
pot("ex-bowl", "bowl", clay("c8895c", "b87a4e", 0.85, glaze=GLAZES["celadon"], height=0.85), 720, 900, (0, 0, 0.6), 10.4)
pot("ex-vase", "vase", clay("c8895c", "b87a4e", 0.85, glaze=GLAZES["honey"], height=2.3, line=0.42), 720, 900, (0, 0, 1.12), 11)
pot("hero", "vase", clay("c8895c", "b87a4e", 0.85, glaze=GLAZES["cobalt"], height=2.3, line=0.42), 1100, 1100, (0, 0, 1.55), 13, 0.22, wheel=True)
