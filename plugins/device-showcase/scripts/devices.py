"""
Models an iPhone 18 Pro Max and a MacBook Pro 16 from their published
dimensions and renders them empty, with Blender and Cycles.

  blender -b --factory-startup --python devices.py -- phone silver --out DIR
  blender -b --factory-startup --python devices.py -- mac silver --out DIR

The outline of the display goes to a JSON file, projected into the pixels of
the render. compose.py puts a real screen in that outline.

Ready renders of every finish are in assets/devices, so this script is only
needed for another finish, another angle or another size.

1 Blender unit = 1 cm. x right, y up, z towards the viewer. The camera looks
straight ahead from the height of the ground, so everything that touches the
ground touches the same straight line at any rotation.
"""
import argparse
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

# ---------------------------------------------------------------- dimensions
# iPhone 18 Pro Max: 78.0 x 163.4 x 8.75 mm, 1320 x 2868 px at 460 ppi.
PHONE = dict(w=7.80, h=16.34, d=0.875, r=1.285)
PHONE_SCREEN = (1320 / 460 * 2.54, 2868 / 460 * 2.54)
PHONE_SCREEN_R = 1.03
PHONE_CAMERA_CM = 95.0

# MacBook Pro 16 (2026): 355.5 x 244.2 x 16 mm, 3472 x 2266 px.
MAC = dict(w=35.55, depth=24.42, base=1.02, lid=0.42, lid_h=23.95, r=1.05)
MAC_SCREEN = (34.72, 22.66)
MAC_SCREEN_R = 0.72
MAC_SCREEN_TOP = 0.42
MAC_ISLAND = dict(w=1.32, h=0.60, top=0.20)
MAC_CAMERA_CM = 154.0

# Degrees around the vertical axis. A positive angle shows the right side.
VIEWS = {"front": 0, "left": 27, "right": -27}

FINISHES = {
    "black": dict(color=(0.052, 0.052, 0.057), rough=0.30),
    "silver": dict(color=(0.74, 0.75, 0.77), rough=0.24),
    "glacier": dict(color=(0.33, 0.45, 0.60), rough=0.27),
    "burgundy": dict(color=(0.118, 0.034, 0.042), rough=0.28),
    "space-black": dict(color=(0.060, 0.061, 0.066), rough=0.34),
}

# ------------------------------------------------------------------ geometry


def bezier(p0, p1, p2, p3, n):
    points = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        points.append(
            tuple(
                u**3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t**3 * d
                for a, b, c, d in zip(p0, p1, p2, p3)
            )
        )
    return points


def outline(w, h, r, n=14):
    """Rounded rectangle with the continuous corners Apple uses. Clockwise."""
    hw, hh = w / 2, h / 2
    r = min(r, min(hw, hh) / 1.528665)

    def corner(sx, sy):
        def f(x, y):
            return (sx * (hw - x * r), sy * (hh - y * r))

        points = [f(1.528665, 0)]
        points += bezier(f(1.528665, 0), f(1.088493, 0), f(0.868407, 0), f(0.631494, 0.074911), n)
        points += bezier(f(0.631494, 0.074911), f(0.372824, 0.169060), f(0.169060, 0.372824), f(0.074911, 0.631494), n)
        points += bezier(f(0.074911, 0.631494), f(0, 0.868407), f(0, 1.088493), f(0, 1.528665), n)
        return points

    return corner(1, 1) + corner(1, -1)[::-1] + corner(-1, -1) + corner(-1, 1)[::-1]


def capsule(w, h, n=24):
    """A pill: w wide, h high."""
    r = min(w, h) / 2
    points = []
    for cx, cy, start in (
        (w / 2 - r, h / 2 - r, 90),
        (w / 2 - r, -h / 2 + r, 0),
        (-w / 2 + r, -h / 2 + r, -90),
        (-w / 2 + r, h / 2 - r, 180),
    ):
        for i in range(n + 1):
            a = math.radians(start - 90 * i / n)
            points.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return points


def loft(name, rings, material, smooth=True):
    """Joins rings of equal length into a closed solid. Each ring is a list of 3D points."""
    n = len(rings[0])
    vertices = [point for ring in rings for point in ring]
    faces = [tuple(range(n)), tuple(reversed(range((len(rings) - 1) * n, len(rings) * n)))]
    for k in range(len(rings) - 1):
        a, b = k * n, (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((a + i, b + i, b + j, a + j))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if smooth:
        for polygon in mesh.polygons:
            polygon.use_smooth = len(polygon.vertices) == 4
        obj.modifiers.new("Weighted", "WEIGHTED_NORMAL")
    return obj


def slab(name, w, h, r, z0, z1, front, back, material, steps=10, center=(0, 0)):
    """A plate between z0 and z1. `front` and `back` are the radii of its edges."""
    levels = [(z0, 0)]
    if back:
        levels = []
        for i in range(steps + 1):
            a = math.pi / 2 * i / steps
            levels.append((z0 + back * (1 - math.cos(a)), back * (1 - math.sin(a))))
    if front:
        for i in range(steps + 1):
            a = math.pi / 2 * i / steps
            levels.append((z1 - front * (1 - math.sin(a)), front * (1 - math.cos(a))))
    else:
        levels.append((z1, 0))
    rings = []
    for z, inset in levels:
        ring = outline(w - 2 * inset, h - 2 * inset, max(r - inset, 0.02))
        rings.append([(x + center[0], y + center[1], z) for x, y in ring])
    return loft(name, rings, material)


# ----------------------------------------------------------------- materials


def principled(name, **inputs):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    for key, value in inputs.items():
        node.inputs[key.replace("_", " ")].default_value = value
    return material, node


def metal(name, finish):
    """Anodised aluminium: metallic, with a very fine grain."""
    spec = FINISHES[finish]
    material, node = principled(name, Base_Color=(*spec["color"], 1), Metallic=1.0, Roughness=spec["rough"])
    tree = material.node_tree
    noise = tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 260
    noise.inputs["Detail"].default_value = 2
    bump = tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.035
    bump.inputs["Distance"].default_value = 0.004
    position = tree.nodes.new("ShaderNodeTexCoord")
    tree.links.new(position.outputs["Object"], noise.inputs["Vector"])
    tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    tree.links.new(bump.outputs["Normal"], node.inputs["Normal"])
    return material


def black(name, rough):
    material, node = principled(name, Base_Color=(0.0035, 0.0035, 0.004, 1), Roughness=rough)
    # The front glass carries an anti-reflective coating.
    node.inputs["Specular IOR Level"].default_value = 0.16
    return material


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


# -------------------------------------------------------------------- phone


def button(name, y0, y1, side, material, width=0.27, out=0.045):
    """A button on the side of the phone, between y0 and y1 from the top."""
    centre = PHONE["h"] / 2 - (y0 + y1) / 2
    face = side * PHONE["w"] / 2
    rings = []
    for x, inset in ((-0.03, 0.0), (out - 0.015, 0.0), (out - 0.004, 0.006), (out, 0.018)):
        ring = capsule(width - 2 * inset, y1 - y0 - 2 * inset)
        rings.append([(face + side * x, centre + v, u) for u, v in ring])
    return loft(name, rings, material)


def build_phone(finish):
    p = PHONE
    z = p["d"] / 2
    body = metal("Body", finish)
    glass = black("Glass", 0.06)
    band, _ = principled("Band", Base_Color=(*(c * 0.55 for c in FINISHES[finish]["color"]), 1), Roughness=0.45)
    slit, _ = principled("Slit", Base_Color=(0.001, 0.001, 0.001, 1), Roughness=0.9)
    # A thin dark seam sits between the frame and the front glass.
    seam = 0.118
    parts = [
        slab("Frame", p["w"], p["h"], p["r"], -z, z, 0.17, 0.22, body, steps=16),
        slab("Seam", p["w"] - 2 * seam + 0.012, p["h"] - 2 * seam + 0.012, p["r"] - seam, z - 0.05, z - 0.004, 0, 0, glass),
        slab("Glass", p["w"] - 2 * seam - 0.008, p["h"] - 2 * seam - 0.008, p["r"] - seam - 0.004, z - 0.05, z + 0.006, 0.022, 0, glass, steps=8),
        button("Action", 3.08, 3.76, -1, body),
        button("Volume up", 4.26, 5.37, -1, body),
        button("Volume down", 5.70, 6.81, -1, body),
        button("Side", 4.66, 6.41, 1, body),
        button("Camera control", 9.80, 11.45, 1, body, width=0.30, out=0.006),
    ]
    earpiece = capsule(1.15, 0.035)
    parts.append(loft("Earpiece", [[(x, y + p["h"] / 2 - 0.150, z + dz) for x, y in earpiece] for dz in (0.004, 0.0075)], slit))
    for y in (p["h"] / 2 - 1.72, -p["h"] / 2 + 1.72):
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (p["w"] / 2 - 0.0385), y, 0))
            strip = bpy.context.object
            strip.scale = (0.08, 0.085, p["d"] - 0.30)
            strip.data.materials.append(band)
            parts.append(strip)
    phone = empty("Phone")
    for part in parts:
        part.parent = phone
    # The phone stands on the ground.
    phone.location.y = p["h"] / 2
    w, h = PHONE_SCREEN
    face = z + 0.006
    marks = {
        "display": [(x, y, face) for x, y in outline(w, h, PHONE_SCREEN_R)],
        "corners": [(-w / 2, h / 2, face), (w / 2, h / 2, face), (w / 2, -h / 2, face), (-w / 2, -h / 2, face)],
    }
    return phone, marks


# ------------------------------------------------------------------ MacBook


def build_mac_base(finish, mac):
    """The base, built flat: an outline seen from above, lofted along y. Returns the height of the deck."""
    m = MAC
    body = metal("Base", finish)
    rubber = black("Rubber", 0.6)
    feet, top_edge, bottom_edge = 0.14, 0.10, 0.62
    levels = []
    for i in range(15):
        a = math.pi / 2 * i / 14
        levels.append((feet + bottom_edge * (1 - math.cos(a)), bottom_edge * (1 - math.sin(a))))
    for i in range(9):
        a = math.pi / 2 * i / 8
        levels.append((feet + m["base"] - top_edge * (1 - math.sin(a)), top_edge * (1 - math.cos(a))))
    rings = []
    for y, inset in levels:
        ring = outline(m["w"] - 2 * inset, m["depth"] - 2 * inset, max(m["r"] - inset * 0.6, 0.2))
        rings.append([(x, y, z) for x, z in ring])
    base = loft("Base", rings, body)
    # The scoop at the front edge that opens the lid.
    deck = feet + m["base"]
    notch = outline(6.2, 1.2, 0.30)
    scoop = loft(
        "Scoop",
        [
            [(x * 0.965, deck - 0.30, m["depth"] / 2 + z * 0.62) for x, z in notch],
            [(x * 1.03, deck + 0.05, m["depth"] / 2 + z) for x, z in notch],
        ],
        body,
        smooth=False,
    )
    cut = base.modifiers.new("Scoop", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.solver = "EXACT"
    cut.object = scoop
    base.modifiers.move(base.modifiers.find("Scoop"), 0)
    scoop.hide_render = True
    parts = [base, scoop]
    for sx in (-1, 1):
        for sz in (-1, 1):
            foot = (sx * (m["w"] / 2 - 3.0), (feet + 0.06) / 2, sz * (m["depth"] / 2 - 2.6))
            bpy.ops.mesh.primitive_cylinder_add(radius=0.85, depth=feet + 0.06, vertices=64, location=foot, rotation=(math.pi / 2, 0, 0))
            bpy.context.object.data.materials.append(rubber)
            parts.append(bpy.context.object)
    hinge = (0, deck - 0.02, -m["depth"] / 2 + 0.42)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.26, depth=m["w"] - 7.0, vertices=48, location=hinge, rotation=(0, math.pi / 2, 0))
    bpy.context.object.data.materials.append(rubber)
    parts.append(bpy.context.object)
    for part in parts:
        part.parent = mac
    return parts, deck


def build_mac_lid(finish, mac, deck):
    """The lid, upright on its hinge."""
    m = MAC
    lid = empty("Lid", mac)
    lid.location = (0, deck, -m["depth"] / 2 + 0.42)
    cy = m["lid_h"] / 2 + 0.06
    rim = 0.075
    parts = [
        slab("Lid shell", m["w"], m["lid_h"], m["r"], -m["lid"], 0.0, 0.05, 0.16, metal("Lid", finish), center=(0, cy)),
        slab("Lid glass", m["w"] - 2 * rim, m["lid_h"] - 2 * rim, m["r"] - rim, -0.05, 0.012, 0.012, 0, black("Lid glass", 0.06), center=(0, cy), steps=4),
    ]
    for part in parts:
        part.parent = lid
    w, h = MAC_SCREEN
    sy = cy + m["lid_h"] / 2 - MAC_SCREEN_TOP - h / 2
    face = 0.012
    island_y = sy + h / 2 - MAC_ISLAND["top"] - MAC_ISLAND["h"] / 2
    marks = {
        "display": [(x, y + sy, face) for x, y in outline(w, h, MAC_SCREEN_R)],
        "corners": [(-w / 2, sy + h / 2, face), (w / 2, sy + h / 2, face), (w / 2, sy - h / 2, face), (-w / 2, sy - h / 2, face)],
        "island": [(x, y + island_y, face) for x, y in capsule(MAC_ISLAND["w"], MAC_ISLAND["h"])],
    }
    return lid, parts, marks


# ------------------------------------------------------------------- studio


def softbox(location, size, power, look_at):
    data = bpy.data.lights.new("Softbox", "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = size
    data.energy = power
    light = bpy.data.objects.new("Softbox", data)
    bpy.context.collection.objects.link(light)
    light.location = location
    light.rotation_euler = (Vector(look_at) - Vector(location)).to_track_quat("-Z", "Y").to_euler()


def studio(s, front):
    """
    A light room, s cm in scale, with a dim wall behind the camera: metal picks
    up the bright sides and the glass, which mirrors the camera side, stays black.
    """
    softbox((-2.4 * s, 0.9 * s, 0.7 * s), (0.7 * s, 3.4 * s), 26 * s * s, (0, 0.5 * s, 0))
    softbox((2.4 * s, 0.9 * s, 0.5 * s), (0.5 * s, 3.4 * s), 22 * s * s, (0, 0.5 * s, 0))
    softbox((0, 3.0 * s, 0.9 * s), (3.4 * s, 1.0 * s), 26 * s * s, (0, 0.6 * s, 0))
    world = bpy.data.worlds.new("Room")
    bpy.context.scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    background = next(n for n in tree.nodes if n.type == "BACKGROUND")
    direction = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["Generated"], direction.inputs["Vector"])

    def ramp(source, stops):
        remap = tree.nodes.new("ShaderNodeMapRange")
        remap.inputs["From Min"].default_value = -1
        remap.inputs["From Max"].default_value = 1
        node = tree.nodes.new("ShaderNodeValToRGB")
        tree.links.new(source, remap.inputs["Value"])
        tree.links.new(remap.outputs["Result"], node.inputs["Fac"])
        node.color_ramp.interpolation = "EASE"
        while len(node.color_ramp.elements) < len(stops):
            node.color_ramp.elements.new(0.5)
        for element, (at, value) in zip(node.color_ramp.elements, stops):
            element.position = (at + 1) / 2
            element.color = (value, value * 1.01, value * 1.03, 1)
        return node

    # z is towards the camera, y is up.
    depth = ramp(direction.outputs["Z"], [(-1.0, 0.75), (-0.2, 1.0), (0.35, 0.80), (0.75, front * 1.3), (1.0, front)])
    height = ramp(direction.outputs["Y"], [(-1.0, 0.10), (-0.12, 0.30), (0.06, 0.62), (0.45, 1.0), (1.0, 1.15)])
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    first, second = (i for i in mix.inputs if i.type == "RGBA")
    tree.links.new(depth.outputs["Color"], first)
    tree.links.new(height.outputs["Color"], second)
    tree.links.new(next(o for o in mix.outputs if o.type == "RGBA"), background.inputs["Color"])


def camera(distance, frame, px_per_cm):
    """Looks straight ahead from the ground. `frame` is left, right, bottom, top in cm at z = 0."""
    left, right, bottom, top = frame
    w, h = right - left, top - bottom
    data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", data)
    bpy.context.collection.objects.link(cam)
    cam.location = (0, 0, distance)
    if h > w:
        data.sensor_fit = "VERTICAL"
        data.sensor_height = 24
        data.lens = 24 * distance / h
    else:
        data.sensor_fit = "HORIZONTAL"
        data.sensor_width = 36
        data.lens = 36 * distance / w
    data.shift_x = (left + right) / 2 / max(w, h)
    data.shift_y = (bottom + top) / 2 / max(w, h)
    data.clip_end = distance * 4
    scene = bpy.context.scene
    scene.camera = cam
    scene.render.resolution_x = round(w * px_per_cm)
    scene.render.resolution_y = round(h * px_per_cm)
    scene.render.resolution_percentage = 100
    return cam


def use_gpu(scene):
    """Takes the first kind of GPU this machine has. Without one, Cycles stays on the CPU."""
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        found = [device for device in preferences.devices if device.type == kind]
        if found:
            for device in preferences.devices:
                device.use = device.type == kind
            scene.cycles.device = "GPU"
            return


def settings(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    use_gpu(scene)
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.01
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 6
    scene.render.film_transparent = True
    scene.render.filter_size = 1.2
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.view_settings.view_transform = "Khronos PBR Neutral"


def measure(path, marks, holder, cam, **data):
    """Writes the outlines in pixels of the render, with the origin at the top left."""
    scene = bpy.context.scene
    width, height = scene.render.resolution_x, scene.render.resolution_y
    bpy.context.view_layer.update()
    for key, points in marks.items():
        projected = (world_to_camera_view(scene, cam, holder.matrix_world @ Vector(point)) for point in points)
        data[key] = [(round(v.x * width, 2), round((1 - v.y) * height, 2)) for v in projected]
    path.write_text(json.dumps({"size": [width, height], **data}))


def render(path):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    print("RENDERED", path)


def main():
    parser = argparse.ArgumentParser(prog="devices.py", description="Renders empty devices for compose.py.")
    parser.add_argument("device", choices=("phone", "mac"))
    parser.add_argument("finish", choices=tuple(FINISHES))
    parser.add_argument("--out", type=Path, default=Path("devices"), help="folder for the pictures")
    parser.add_argument("--samples", type=int, default=128)
    parser.add_argument("--scale", type=float, default=1.0, help="1 gives a phone 1061 x 2076 px and a MacBook 2267 px wide")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    # Blender resolves a relative path from its own folder, not from the shell.
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    settings(args.samples)
    if args.device == "phone":
        studio(16.34, front=0.16)
        phone, marks = build_phone(args.finish)
        cam = camera(PHONE_CAMERA_CM, (-4.35, 4.35, -0.12, 16.9), 122 * args.scale)
        for view, degrees in VIEWS.items():
            phone.rotation_euler = (0, math.radians(degrees), 0)
            measure(out / f"phone-{view}.json", marks, phone, cam)
            render(out / f"phone-{args.finish}-{view}.png")
        return

    studio(25.0, front=0.62)
    mac = empty("Mac")
    base_parts, deck = build_mac_base(args.finish, mac)
    lid, lid_parts, marks = build_mac_lid(args.finish, mac, deck)
    # The plane of the lid is the reference for the scale of the frame.
    mac.location.z = MAC["depth"] / 2 - 0.42
    cam = camera(MAC_CAMERA_CM, (-22.6, 22.6, -0.15, 25.6), 50.16 * args.scale)
    measure(out / "mac.json", marks, lid, cam, distance_over_width=MAC_CAMERA_CM / MAC["w"])
    # The page turns the lid in CSS, so the lid and the base are two pictures.
    for part, hidden in (("lid", base_parts), ("base", lid_parts)):
        for obj in base_parts + lid_parts:
            obj.visible_camera = obj not in hidden
        render(out / f"mac-{args.finish}-{part}.png")


main()
