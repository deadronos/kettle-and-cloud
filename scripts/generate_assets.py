"""
Blender 5.x procedural cozy 3D asset generator for Kettle & Cloud.
Run with:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/generate_assets.py
"""

import math
import os
import bpy
from mathutils import Vector

OUT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public", "assets", "models"))
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.72, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def set_smooth(obj):
    if obj.type == "MESH" and obj.data.polygons:
        for p in obj.data.polygons:
            p.use_smooth = True


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def add_cylinder(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def add_sphere(name, radius, loc, mat, scale=(1, 1, 1), segments=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def add_cone(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), verts=24):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def add_torus(name, major_r, minor_r, loc, mat, rot=(0, 0, 0), major_seg=28, minor_seg=12):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def add_tube_curve(name, points, radius, mat, bevel_res=6):
    curve_data = bpy.data.curves.new(name + "_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    assign_mat(obj, mat)
    set_smooth(obj)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_materials="EXPORT",
        export_normals=True,
        export_apply=True,
    )
    print(f"Exported {path}")


# ---------------------------------------------------------------------------
# 1. Room Shell (Cozy Tea Room Diorama)
# ---------------------------------------------------------------------------
def build_room_shell():
    clear_scene()
    wood_dark = make_mat("WoodDark", (0.24, 0.15, 0.09), roughness=0.65)
    wood_warm = make_mat("WoodWarm", (0.45, 0.29, 0.16), roughness=0.6)
    tatami = make_mat("Tatami", (0.72, 0.68, 0.49), roughness=0.88)
    tatami_trim = make_mat("TatamiTrim", (0.22, 0.29, 0.22), roughness=0.8)
    plaster = make_mat("Plaster", (0.93, 0.89, 0.81), roughness=0.9)
    shoji_paper = make_mat("ShojiPaper", (0.98, 0.94, 0.84), roughness=0.85, emission=(1.0, 0.92, 0.75), emission_strength=0.18)
    stone = make_mat("HearthStone", (0.32, 0.31, 0.30), roughness=0.86)

    # Main floor base
    add_box("FloorBase", (6.8, 5.4, 0.34), (0, 0, -0.17), wood_dark, bevel=0.04)
    # Tatami mat center
    add_box("TatamiMat", (5.9, 4.5, 0.04), (0, 0, 0.02), tatami, bevel=0.008)
    # Tatami cloth border
    add_box("TatamiBorderN", (6.02, 0.08, 0.045), (0, 2.26, 0.022), tatami_trim, bevel=0.005)
    add_box("TatamiBorderS", (6.02, 0.08, 0.045), (0, -2.26, 0.022), tatami_trim, bevel=0.005)
    add_box("TatamiBorderE", (0.08, 4.58, 0.045), (2.98, 0, 0.022), tatami_trim, bevel=0.005)
    add_box("TatamiBorderW", (0.08, 4.58, 0.045), (-2.98, 0, 0.022), tatami_trim, bevel=0.005)

    # Back wall (at +Y in Blender => -Z in Three.js glTF export!)
    # Note: Blender +Y maps to -Z in Three.js, +Z maps to +Y, +X maps to +X.
    # Let's build with Blender Z-up, back wall at Y = +2.55 (Three.js Z = -2.55), left wall at X = -3.25.
    add_box("BackWallLeft", (2.2, 0.16, 3.4), (-2.2, 2.55, 1.7), plaster, bevel=0.01)
    add_box("BackWallRight", (1.8, 0.16, 3.4), (2.4, 2.55, 1.7), plaster, bevel=0.01)
    add_box("BackWallBottom", (2.6, 0.16, 0.85), (0.2, 2.55, 0.425), plaster, bevel=0.01)
    add_box("BackWallTop", (2.6, 0.16, 0.55), (0.2, 2.55, 3.125), plaster, bevel=0.01)

    # Shoji window inset on back wall
    add_box("ShojiGlow", (2.5, 0.04, 2.0), (0.2, 2.59, 1.85), shoji_paper, bevel=0.0)
    # Shoji lattice mullions
    for x_pos in [-1.05, -0.42, 0.2, 0.82, 1.45]:
        add_box(f"ShojiV_{x_pos:.2f}", (0.045, 0.09, 2.02), (x_pos, 2.53, 1.85), wood_dark, bevel=0.004)
    for z_pos in [0.85, 1.35, 1.85, 2.35, 2.85]:
        add_box(f"ShojiH_{z_pos:.2f}", (2.54, 0.09, 0.045), (0.2, 2.53, z_pos), wood_dark, bevel=0.004)

    # Left wall (X = -3.25)
    add_box("LeftWall", (0.16, 5.2, 3.4), (-3.25, 0.0, 1.7), plaster, bevel=0.01)
    # Timber corner & trim posts
    for px, py in [(-3.2, 2.5), (3.25, 2.5), (-3.2, -2.5), (-1.08, 2.5), (1.48, 2.5)]:
        add_box(f"Post_{px}_{py}", (0.16, 0.16, 3.55), (px, py, 1.76), wood_dark, bevel=0.015)

    # Baseboards
    add_box("BaseboardBack", (6.5, 0.1, 0.18), (0.0, 2.46, 0.09), wood_dark, bevel=0.01)
    add_box("BaseboardLeft", (0.1, 5.1, 0.18), (-3.16, 0.0, 0.09), wood_dark, bevel=0.01)

    # Overhead cedar ceiling beams (open rafters so clouds float cleanly under them!)
    add_box("TopBeamBack", (6.7, 0.2, 0.18), (0.0, 2.5, 3.48), wood_dark, bevel=0.015)
    add_box("TopBeamLeft", (0.2, 5.2, 0.18), (-3.2, 0.0, 3.48), wood_dark, bevel=0.015)
    for y_beam in [1.4, 0.0, -1.4]:
        add_box(f"Rafter_{y_beam}", (6.5, 0.13, 0.14), (0.0, y_beam, 3.48), wood_warm, bevel=0.012)

    # Hearth stone platform on the left (Blender X=-1.8, Y=-0.4 => Three.js X=-1.8, Z=+0.4)
    add_box("HearthSlab", (1.65, 1.5, 0.16), (-1.75, -0.45, 0.08), stone, bevel=0.03)
    add_box("HearthTrim", (1.76, 1.62, 0.08), (-1.75, -0.45, 0.04), wood_dark, bevel=0.015)

    # Raised cedar herb bench near the sunlit shoji window (Blender X=0.15, Y=+1.35 => Three.js X=0.15, Z=-1.35)
    add_box("HerbBenchTop", (3.6, 1.05, 0.09), (0.15, 1.35, 0.46), wood_warm, bevel=0.02)
    for lx in [-1.5, 0.15, 1.8]:
        for ly in [0.95, 1.75]:
            add_box(f"BenchLeg_{lx}_{ly}", (0.1, 0.1, 0.44), (lx, ly, 0.22), wood_dark, bevel=0.01)

    # Low Chabudai tea table on the right (Blender X=+1.65, Y=-0.65 => Three.js X=+1.65, Z=+0.65)
    add_box("TeaTableTop", (1.85, 1.35, 0.09), (1.65, -0.65, 0.42), wood_warm, bevel=0.025)
    for lx in [0.9, 2.4]:
        for ly in [-1.15, -0.15]:
            add_box(f"TableLeg_{lx}_{ly}", (0.1, 0.1, 0.40), (lx, ly, 0.20), wood_dark, bevel=0.012)

    export_glb("room_shell.glb")


# ---------------------------------------------------------------------------
# 2. Cast-Iron Tetsubin Kettle + Ember Brazier
# ---------------------------------------------------------------------------
def build_kettle():
    clear_scene()
    iron = make_mat("CastIron", (0.12, 0.12, 0.13), roughness=0.52, metallic=0.65)
    brass = make_mat("Brass", (0.76, 0.57, 0.24), roughness=0.35, metallic=0.85)
    ceramic = make_mat("BrazierCeramic", (0.48, 0.28, 0.20), roughness=0.68)
    ash = make_mat("Ash", (0.22, 0.20, 0.19), roughness=0.95)
    ember = make_mat("Ember", (1.0, 0.32, 0.06), roughness=0.5, emission=(1.0, 0.38, 0.07), emission_strength=3.2)

    # Ceramic brazier bowl
    add_cone("BrazierBody", 0.34, 0.44, 0.26, (0, 0, 0.13), ceramic, verts=28)
    add_torus("BrazierRim", 0.43, 0.035, (0, 0, 0.26), ceramic)
    add_cylinder("AshBed", 0.38, 0.04, (0, 0, 0.22), ash)

    # Glowing embers
    ember_offsets = [
        (0.0, 0.0, 0.24, 0.09),
        (0.11, 0.08, 0.24, 0.07),
        (-0.12, 0.06, 0.24, 0.065),
        (0.06, -0.11, 0.24, 0.075),
        (-0.08, -0.09, 0.24, 0.06),
    ]
    for i, (ex, ey, ez, er) in enumerate(ember_offsets):
        add_sphere(f"Ember_{i}", er, (ex, ey, ez), ember, scale=(1.2, 0.9, 0.55), segments=12, rings=8)

    # Trivet iron ring
    add_torus("Trivet", 0.27, 0.018, (0, 0, 0.285), iron)

    # Tetsubin kettle body
    add_sphere("KettleBody", 0.34, (0, 0, 0.49), iron, scale=(1.06, 1.06, 0.72), segments=28, rings=18)
    add_torus("KettleRidge", 0.355, 0.016, (0, 0, 0.49), iron)
    # Lid
    add_cylinder("KettleCollar", 0.18, 0.04, (0, 0, 0.71), iron)
    add_sphere("KettleLid", 0.175, (0, 0, 0.73), iron, scale=(1.0, 1.0, 0.35))
    add_sphere("LidKnob", 0.042, (0, 0, 0.805), brass, scale=(1.0, 1.0, 0.85))

    # Spout curving up and right (+X)
    spout_pts = [
        (0.28, 0.0, 0.48),
        (0.39, 0.0, 0.53),
        (0.45, 0.0, 0.65),
        (0.49, 0.0, 0.74),
    ]
    add_tube_curve("KettleSpout", spout_pts, 0.042, iron)

    # Arched bail handle
    handle_pts = []
    for i in range(15):
        t = i / 14.0
        ang = math.pi * t
        hx = math.cos(ang) * 0.24
        hz = 0.68 + math.sin(ang) * 0.34
        handle_pts.append((hx, 0.0, hz))
    add_tube_curve("KettleHandle", handle_pts, 0.018, iron)

    export_glb("kettle.glb")


# ---------------------------------------------------------------------------
# 3. Hammered Copper Kettle (Upgrade Kettle)
# ---------------------------------------------------------------------------
def build_copper_kettle():
    clear_scene()
    copper = make_mat("Copper", (0.78, 0.42, 0.24), roughness=0.28, metallic=0.88)
    wood = make_mat("HandleWood", (0.28, 0.16, 0.09), roughness=0.65)
    brass = make_mat("StoveBrass", (0.72, 0.55, 0.22), roughness=0.38, metallic=0.8)
    ember = make_mat("FlameGlow", (1.0, 0.46, 0.12), roughness=0.4, emission=(1.0, 0.48, 0.14), emission_strength=3.4)

    # Brass warmer stand
    add_cylinder("StoveBase", 0.29, 0.18, (0, 0, 0.09), brass)
    add_sphere("FlameCore", 0.11, (0, 0, 0.17), ember, scale=(1.0, 1.0, 0.65))

    # Pear-shaped copper body
    add_cone("CopperLower", 0.31, 0.24, 0.24, (0, 0, 0.32), copper, verts=28)
    add_sphere("CopperBelly", 0.31, (0, 0, 0.32), copper, scale=(1.0, 1.0, 0.58), segments=28, rings=16)
    add_cone("CopperUpper", 0.26, 0.16, 0.22, (0, 0, 0.52), copper, verts=28)
    add_sphere("CopperLid", 0.165, (0, 0, 0.64), copper, scale=(1.0, 1.0, 0.42))
    add_sphere("CopperKnob", 0.04, (0, 0, 0.72), wood)

    # Graceful gooseneck spout
    spout_pts = [
        (0.24, 0.0, 0.32),
        (0.38, 0.0, 0.36),
        (0.42, 0.0, 0.54),
        (0.50, 0.0, 0.68),
    ]
    add_tube_curve("GooseneckSpout", spout_pts, 0.026, copper)

    # Side wooden handle
    handle_pts = [
        (-0.20, 0.0, 0.56),
        (-0.38, 0.0, 0.55),
        (-0.42, 0.0, 0.41),
        (-0.27, 0.0, 0.32),
    ]
    add_tube_curve("CopperHandle", handle_pts, 0.025, wood)

    export_glb("copper_kettle.glb")


# ---------------------------------------------------------------------------
# 4. Fluffy Stylized Tea Cloud
# ---------------------------------------------------------------------------
def build_cloud():
    clear_scene()
    cloud_mat = make_mat("CloudCream", (0.97, 0.96, 0.93), roughness=0.92, emission=(0.95, 0.94, 0.98), emission_strength=0.14)

    puffs = [
        (0.0, 0.0, 0.08, 0.34, (1.15, 0.95, 0.85)),
        (-0.34, 0.04, 0.0, 0.26, (1.05, 0.9, 0.8)),
        (0.35, -0.03, 0.01, 0.27, (1.05, 0.9, 0.82)),
        (-0.16, 0.14, 0.16, 0.25, (1.0, 0.95, 0.9)),
        (0.18, -0.10, 0.15, 0.24, (1.0, 0.92, 0.88)),
        (0.0, -0.16, 0.02, 0.23, (1.1, 0.85, 0.78)),
        (-0.52, -0.02, -0.05, 0.17, (1.0, 0.9, 0.8)),
        (0.54, 0.04, -0.04, 0.18, (1.0, 0.9, 0.8)),
    ]
    for i, (px, py, pz, r, sc) in enumerate(puffs):
        add_sphere(f"Puff_{i}", r, (px, py, pz), cloud_mat, scale=sc, segments=18, rings=12)

    export_glb("cloud.glb")


# ---------------------------------------------------------------------------
# 5. Cedar Herb Planter Box
# ---------------------------------------------------------------------------
def build_planter():
    clear_scene()
    cedar = make_mat("CedarBox", (0.56, 0.35, 0.19), roughness=0.72)
    cedar_trim = make_mat("CedarTrim", (0.36, 0.21, 0.11), roughness=0.68)
    soil = make_mat("RichSoil", (0.20, 0.14, 0.09), roughness=0.95)

    add_box("PlanterBody", (0.74, 0.56, 0.26), (0, 0, 0.13), cedar, bevel=0.018)
    add_box("PlanterRim", (0.80, 0.62, 0.05), (0, 0, 0.255), cedar_trim, bevel=0.012)
    add_sphere("SoilMound", 0.32, (0, 0, 0.24), soil, scale=(1.05, 0.78, 0.26), segments=18, rings=10)

    export_glb("planter.glb")


# ---------------------------------------------------------------------------
# 6. Four Distinct Botanical Herbs
# ---------------------------------------------------------------------------
def build_herb_chamomile():
    clear_scene()
    stem = make_mat("ChamoStem", (0.28, 0.52, 0.24), roughness=0.75)
    petal = make_mat("ChamoPetal", (0.99, 0.98, 0.93), roughness=0.65)
    center = make_mat("ChamoCenter", (0.96, 0.76, 0.16), roughness=0.55)

    stems = [
        (0.0, 0.0, 0.42, 0.04, 0.02),
        (-0.14, 0.06, 0.35, -0.22, 0.12),
        (0.15, -0.05, 0.37, 0.24, -0.10),
        (-0.07, -0.12, 0.31, -0.10, -0.20),
        (0.08, 0.12, 0.33, 0.12, 0.20),
    ]
    for idx, (tx, ty, h, rx, ry) in enumerate(stems):
        pts = [(tx * 0.2, ty * 0.2, 0.0), (tx * 0.65, ty * 0.65, h * 0.55), (tx, ty, h)]
        add_tube_curve(f"Stem_{idx}", pts, 0.014, stem, bevel_res=4)
        # Leaves along stem
        add_sphere(f"LeafA_{idx}", 0.055, (tx * 0.55 + 0.04, ty * 0.55, h * 0.38), stem, scale=(1.5, 0.5, 0.35))
        add_sphere(f"LeafB_{idx}", 0.05, (tx * 0.55 - 0.04, ty * 0.55 + 0.02, h * 0.52), stem, scale=(1.3, 0.5, 0.35))
        # Flower head
        add_sphere(f"Center_{idx}", 0.042, (tx, ty, h + 0.02), center, scale=(1.0, 1.0, 0.65), segments=12, rings=8)
        for p in range(7):
            ang = p * (2 * math.pi / 7.0)
            px = tx + math.cos(ang) * 0.068
            py = ty + math.sin(ang) * 0.068
            add_sphere(f"Petal_{idx}_{p}", 0.032, (px, py, h + 0.012), petal, scale=(1.35, 0.72, 0.32), segments=10, rings=8)

    export_glb("herb_chamomile.glb")


def build_herb_mint():
    clear_scene()
    stem = make_mat("MintStem", (0.18, 0.46, 0.25), roughness=0.72)
    leaf = make_mat("MintLeaf", (0.20, 0.68, 0.38), roughness=0.58)
    tip = make_mat("MintTip", (0.45, 0.84, 0.48), roughness=0.52)

    stalks = [
        (0.0, 0.0, 0.40),
        (-0.13, 0.05, 0.34),
        (0.13, -0.06, 0.35),
        (0.04, 0.11, 0.30),
        (-0.06, -0.11, 0.29),
    ]
    for idx, (sx, sy, h) in enumerate(stalks):
        add_cylinder(f"MintStalk_{idx}", 0.014, h, (sx, sy, h * 0.5), stem, verts=10)
        for tier in range(3):
            zh = 0.12 + tier * (h * 0.28)
            rot_base = tier * (math.pi / 2.0) + idx * 0.6
            mat = tip if tier == 2 else leaf
            sc = 1.0 - tier * 0.18
            for side in [-1, 1]:
                ang = rot_base + (0 if side == 1 else math.pi)
                lx = sx + math.cos(ang) * 0.075 * sc
                ly = sy + math.sin(ang) * 0.075 * sc
                obj = add_sphere(f"MintLeaf_{idx}_{tier}_{side}", 0.055 * sc, (lx, ly, zh), mat, scale=(1.45, 0.95, 0.26), segments=12, rings=8)
                obj.rotation_euler = (0.2 * side, 0.2, ang)

    export_glb("herb_mint.glb")


def build_herb_jasmine():
    clear_scene()
    wood = make_mat("JasStem", (0.26, 0.44, 0.22), roughness=0.72)
    leaf = make_mat("JasLeaf", (0.19, 0.48, 0.26), roughness=0.52)
    blossom = make_mat("JasBlossom", (0.99, 0.97, 0.90), roughness=0.45, emission=(1.0, 0.95, 0.80), emission_strength=0.18)
    gold = make_mat("JasGold", (0.95, 0.78, 0.28), roughness=0.45)

    branches = [
        (0.0, 0.0, 0.44),
        (-0.15, 0.07, 0.38),
        (0.16, 0.04, 0.39),
        (-0.08, -0.13, 0.34),
        (0.10, -0.11, 0.35),
    ]
    for idx, (bx, by, h) in enumerate(branches):
        pts = [(bx * 0.15, by * 0.15, 0.0), (bx * 0.6, by * 0.6, h * 0.55), (bx, by, h)]
        add_tube_curve(f"JasBranch_{idx}", pts, 0.015, wood, bevel_res=4)
        for k in range(3):
            ang = idx * 1.1 + k * 2.1
            add_sphere(
                f"JasLeaf_{idx}_{k}",
                0.058,
                (bx * 0.55 + math.cos(ang) * 0.06, by * 0.55 + math.sin(ang) * 0.06, h * (0.35 + k * 0.18)),
                leaf,
                scale=(1.4, 0.72, 0.25),
                segments=10,
                rings=8,
            )
        # Star blossom
        add_sphere(f"JasCore_{idx}", 0.025, (bx, by, h + 0.02), gold, segments=10, rings=8)
        for p in range(5):
            ang = p * (2 * math.pi / 5.0)
            add_sphere(
                f"JasPetal_{idx}_{p}",
                0.036,
                (bx + math.cos(ang) * 0.055, by + math.sin(ang) * 0.055, h + 0.018),
                blossom,
                scale=(1.45, 0.65, 0.28),
                segments=10,
                rings=8,
            )

    export_glb("herb_jasmine.glb")


def build_herb_matcha():
    clear_scene()
    trunk = make_mat("MatchaTrunk", (0.34, 0.24, 0.16), roughness=0.8)
    bush = make_mat("MatchaBush", (0.14, 0.42, 0.20), roughness=0.58)
    bud = make_mat("MatchaBud", (0.50, 0.78, 0.26), roughness=0.48)
    camellia = make_mat("CamelliaPink", (0.96, 0.68, 0.74), roughness=0.55, emission=(0.98, 0.72, 0.78), emission_strength=0.14)

    add_cylinder("Trunk", 0.035, 0.18, (0, 0, 0.09), trunk, verts=12)
    foliage = [
        (0.0, 0.0, 0.28, 0.17, bush),
        (-0.14, 0.06, 0.23, 0.13, bush),
        (0.14, -0.05, 0.24, 0.13, bush),
        (0.03, 0.12, 0.25, 0.12, bush),
        (-0.05, -0.11, 0.22, 0.12, bush),
        (0.0, 0.02, 0.39, 0.11, bud),
        (-0.11, -0.04, 0.33, 0.085, bud),
        (0.11, 0.06, 0.34, 0.085, bud),
    ]
    for i, (fx, fy, fz, r, m) in enumerate(foliage):
        add_sphere(f"Canopy_{i}", r, (fx, fy, fz), m, scale=(1.15, 1.05, 0.82), segments=14, rings=10)

    # Blush camellia blossoms
    for i, (cx, cy, cz) in enumerate([(0.09, -0.09, 0.35), (-0.12, 0.08, 0.33), (0.02, 0.10, 0.41)]):
        add_sphere(f"Camellia_{i}", 0.048, (cx, cy, cz), camellia, scale=(1.1, 1.1, 0.65), segments=12, rings=8)

    export_glb("herb_matcha.glb")


# ---------------------------------------------------------------------------
# 7. Porcelain Teapot
# ---------------------------------------------------------------------------
def build_teapot():
    clear_scene()
    celadon = make_mat("CeladonGlaze", (0.76, 0.87, 0.81), roughness=0.22, metallic=0.04)
    gold_trim = make_mat("GoldTrim", (0.85, 0.68, 0.30), roughness=0.3, metallic=0.8)

    add_cylinder("TeapotFoot", 0.14, 0.04, (0, 0, 0.02), celadon)
    add_sphere("TeapotBody", 0.24, (0, 0, 0.20), celadon, scale=(1.08, 1.08, 0.84), segments=28, rings=18)
    add_torus("GoldBand", 0.14, 0.012, (0, 0, 0.37), gold_trim)
    add_sphere("TeapotLid", 0.135, (0, 0, 0.38), celadon, scale=(1.0, 1.0, 0.45))
    add_sphere("TeapotKnob", 0.036, (0, 0, 0.455), gold_trim)

    # Spout (+X)
    spout_pts = [
        (0.20, 0.0, 0.18),
        (0.31, 0.0, 0.22),
        (0.36, 0.0, 0.33),
        (0.41, 0.0, 0.37),
    ]
    add_tube_curve("TeapotSpout", spout_pts, 0.032, celadon)

    # Ear handle (-X)
    handle_pts = [
        (-0.20, 0.0, 0.31),
        (-0.34, 0.0, 0.31),
        (-0.37, 0.0, 0.20),
        (-0.29, 0.0, 0.11),
        (-0.20, 0.0, 0.12),
    ]
    add_tube_curve("TeapotHandle", handle_pts, 0.024, celadon)

    export_glb("teapot.glb")


# ---------------------------------------------------------------------------
# 8. Teacup on Wooden Saucer
# ---------------------------------------------------------------------------
def build_teacup():
    clear_scene()
    saucer_wood = make_mat("SaucerWood", (0.38, 0.23, 0.13), roughness=0.58)
    cup_glaze = make_mat("CupCream", (0.95, 0.91, 0.84), roughness=0.26)
    tea_liquid = make_mat("TeaAmber", (0.68, 0.46, 0.16), roughness=0.12, emission=(0.76, 0.54, 0.18), emission_strength=0.25)

    add_cylinder("Saucer", 0.16, 0.024, (0, 0, 0.012), saucer_wood, verts=24)
    add_cone("CupBody", 0.085, 0.115, 0.15, (0, 0, 0.098), cup_glaze, verts=24)
    add_torus("CupRim", 0.112, 0.012, (0, 0, 0.172), cup_glaze)
    add_cylinder("TeaSurface", 0.098, 0.012, (0, 0, 0.155), tea_liquid, verts=24)

    export_glb("teacup.glb")


# ---------------------------------------------------------------------------
# 9. Hanging Paper Lantern (Chochin)
# ---------------------------------------------------------------------------
def build_lantern():
    clear_scene()
    wood = make_mat("LanternWood", (0.24, 0.14, 0.08), roughness=0.65)
    paper = make_mat("LanternPaper", (1.0, 0.88, 0.66), roughness=0.8, emission=(1.0, 0.76, 0.42), emission_strength=1.5)

    add_cylinder("Cord", 0.012, 0.45, (0, 0, 0.50), wood, verts=10)
    add_cylinder("TopCap", 0.12, 0.04, (0, 0, 0.27), wood)
    add_sphere("LanternGlow", 0.22, (0, 0, 0.08), paper, scale=(1.0, 1.0, 1.15), segments=24, rings=16)
    add_cylinder("BottomCap", 0.11, 0.04, (0, 0, -0.12), wood)
    add_cylinder("Tassel", 0.025, 0.14, (0, 0, -0.20), wood, verts=10)

    export_glb("lantern.glb")


# ---------------------------------------------------------------------------
# 10. Sleeping Calico Tea Cat on Zabuton Cushion
# ---------------------------------------------------------------------------
def build_tea_cat():
    clear_scene()
    cushion = make_mat("CushionSage", (0.45, 0.56, 0.46), roughness=0.88)
    cream = make_mat("CatCream", (0.96, 0.91, 0.82), roughness=0.78)
    ginger = make_mat("CatGinger", (0.85, 0.50, 0.22), roughness=0.76)
    charcoal = make_mat("CatCharcoal", (0.24, 0.22, 0.24), roughness=0.76)

    # Round zabuton cushion
    add_sphere("Cushion", 0.42, (0, 0, 0.07), cushion, scale=(1.05, 1.05, 0.24), segments=24, rings=12)
    # Curled cat body
    add_sphere("CatBody", 0.24, (-0.02, 0.02, 0.21), cream, scale=(1.18, 0.95, 0.68), segments=20, rings=14)
    # Calico patches
    add_sphere("PatchGinger", 0.13, (-0.11, 0.07, 0.27), ginger, scale=(1.1, 0.9, 0.6), segments=14, rings=10)
    add_sphere("PatchDark", 0.10, (0.04, -0.09, 0.26), charcoal, scale=(1.0, 0.9, 0.55), segments=14, rings=10)
    # Head tucked on paws
    add_sphere("CatHead", 0.145, (0.18, 0.08, 0.24), cream, scale=(1.05, 1.0, 0.92), segments=18, rings=12)
    # Ears
    add_cone("EarL", 0.05, 0.006, 0.10, (0.16, 0.16, 0.36), ginger, rot=(-0.2, 0.15, 0), verts=10)
    add_cone("EarR", 0.05, 0.006, 0.10, (0.22, 0.01, 0.36), charcoal, rot=(0.2, 0.15, 0), verts=10)
    # Curled tail
    tail_pts = [
        (-0.24, -0.04, 0.18),
        (-0.26, -0.18, 0.17),
        (-0.12, -0.25, 0.16),
        (0.06, -0.22, 0.16),
    ]
    add_tube_curve("CatTail", tail_pts, 0.042, ginger)

    export_glb("tea_cat.glb")


if __name__ == "__main__":
    build_room_shell()
    build_kettle()
    build_copper_kettle()
    build_cloud()
    build_planter()
    build_herb_chamomile()
    build_herb_mint()
    build_herb_jasmine()
    build_herb_matcha()
    build_teapot()
    build_teacup()
    build_lantern()
    build_tea_cat()
    print("All Kettle & Cloud 3D assets generated successfully!")
