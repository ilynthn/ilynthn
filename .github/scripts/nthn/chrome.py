# NTHN source, step 4: the chrome render (Cycles, AgX). Lit by a studio HDRI seen only in reflections; the floor is a
# mirrored copy of the mark fading out with depth.
# blender -b -P chrome.py -- <mesh.npz> <out.png> <width> <samples> <hdri> <rot_deg> <exposure> <red 0|1> <gamma>
#                            <strength> <mode still|banner|card> <theme dark|light> [sweep f0:f1:frames]
#   still (README still):   ... nthn.npz still.png 1280 128 kontrast03.exr 0 -0.15 0 2.0 1.6 still dark
#   banner sweep frames:     ... nthn.npz s_%04d.png 1280 128 kontrast03.exr 0 -0.15 0 2.0 1.6 banner dark 0:25:26
#   end card:                ... nthn.npz card.png 1560 256 kontrast03.exr 0 -0.15 0 2.0 1.6 card dark|light
#     (cropped to its alpha box and scaled to 520 px wide: assets/nthn-chrome-dark.png / -light.png)
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
NPZ, OUT = a[0], a[1]
RES = int(a[2]) if len(a) > 2 else 1280
SAMPLES = int(a[3]) if len(a) > 3 else 128
HDRI = a[4]  # Poly Haven 'Studio Kontrast 03' (CC0), 2k .exr
ROT = float(a[5]) if len(a) > 5 else 0.0
EXPO = float(a[6]) if len(a) > 6 else 0.0
RED = (a[7] == '1') if len(a) > 7 else True
GAMMA = float(a[8]) if len(a) > 8 else 2.0
STRENGTH = float(a[9]) if len(a) > 9 else 1.6
MODE = a[10] if len(a) > 10 else 'still'      # still | banner | card
THEME = a[11] if len(a) > 11 else 'dark'      # dark: bright chrome; light: dark chrome for a light page
SWEEP = a[12] if len(a) > 12 else ''          # banner: 'f0:f1:frames' renders frames f0..f1 of a sweep lasting the given span

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            break
    except TypeError:
        continue
for d in prefs.devices:
    d.use = d.type != 'CPU'
sc.cycles.device = 'GPU' if any(d.use for d in prefs.devices) else 'CPU'
sc.render.film_transparent = MODE != 'still'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.sample_clamp_indirect = 4.0
sc.cycles.max_bounces = 10
sc.cycles.glossy_bounces = 8
sc.render.resolution_x, sc.render.resolution_y = RES, int(RES * 400 / 1280)
sc.render.image_settings.color_mode = 'RGBA'
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'
sc.view_settings.exposure = EXPO

S = 0.001      # font units -> metres
T = 34         # wall thickness, font units

z = np.load(NPZ)
x, y, h, tris = z['x'], z['y'], z['h'], z['tris']
x = x - (x.max() + x.min()) / 2
y = y - (y.max() + y.min()) / 2
n = len(x)
bm = bmesh.new()
fv = [bm.verts.new((x[i] * S, -(T / 2 + h[i]) * S, y[i] * S)) for i in range(n)]
bv = [bm.verts.new((x[i] * S, (T / 2 + h[i]) * S, y[i] * S)) for i in range(n)]
edges = {}
for t in tris:
    a0, a1, a2 = int(t[0]), int(t[1]), int(t[2])
    for u, v in ((a0, a1), (a1, a2), (a2, a0)):
        k = (min(u, v), max(u, v))
        edges[k] = edges.get(k, 0) + 1
    try:
        bm.faces.new((fv[a0], fv[a1], fv[a2]))
        bm.faces.new((bv[a2], bv[a1], bv[a0]))
    except ValueError:
        pass
for (u, v), c in edges.items():
    if c == 1:  # outline edge: a side wall between front and back
        try:
            bm.faces.new((fv[u], fv[v], bv[v], bv[u]))
        except ValueError:
            pass
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('nthn')
bm.to_mesh(me)
bm.free()
for p in me.polygons:
    p.use_smooth = True
me.set_sharp_from_angle(angle=math.radians(38))
mark = bpy.data.objects.new('nthn', me)
MK = bpy.data.collections.new('mark')
sc.collection.children.link(MK)
MK.objects.link(mark)
bev = mark.modifiers.new('edge', 'BEVEL')
bev.width = 2.2 * S
bev.segments = 3
bev.limit_method = 'ANGLE'
bev.angle_limit = math.radians(50)
bev.harden_normals = False

chrome = bpy.data.materials.new('chrome')
chrome.use_nodes = True
nt = chrome.node_tree
pb = next(nd for nd in nt.nodes if nd.type == 'BSDF_PRINCIPLED')
pb.inputs['Base Color'].default_value = (0.95, 0.95, 0.96, 1) if THEME == 'dark' else (0.16, 0.16, 0.17, 1)
pb.inputs['Metallic'].default_value = 1.0
pb.inputs['Roughness'].default_value = 0.08
me.materials.append(chrome)

# world: the studio HDRI in reflections, black to the camera
wd = bpy.data.worlds.new('w')
sc.world = wd
wd.use_nodes = True
wn = wd.node_tree
wn.nodes.clear()
tc = wn.nodes.new('ShaderNodeTexCoord')
mp = wn.nodes.new('ShaderNodeMapping')
mp.inputs['Rotation'].default_value = (0, 0, math.radians(ROT))
env = wn.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(HDRI)
bg = wn.nodes.new('ShaderNodeBackground')
blk = wn.nodes.new('ShaderNodeBackground')
blk.inputs['Color'].default_value = (0, 0, 0, 1)
lp = wn.nodes.new('ShaderNodeLightPath')
mix = wn.nodes.new('ShaderNodeMixShader')
o = wn.nodes.new('ShaderNodeOutputWorld')
wn.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
wn.links.new(mp.outputs['Vector'], env.inputs['Vector'])
gam = wn.nodes.new('ShaderNodeGamma')  # sinks the studio walls toward black, keeps the softboxes: harder chrome bands
gam.inputs['Gamma'].default_value = GAMMA
wn.links.new(env.outputs['Color'], gam.inputs['Color'])
wn.links.new(gam.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = STRENGTH
wn.links.new(lp.outputs['Is Camera Ray'], mix.inputs['Fac'])
wn.links.new(bg.outputs[0], mix.inputs[1])
wn.links.new(blk.outputs[0], mix.inputs[2])
wn.links.new(mix.outputs[0], o.inputs['Surface'])

# ground: pure black (no plane, so the studio never shows on it); the reflection is a mirrored copy of the mark,
# dimmed and fading with depth, seen by the camera only
zmin = (y.min()) * S
fz = zmin - 0.004
ghost = mark.copy()
ghost.data = me
ghost.modifiers.clear()
ghost.modifiers.new('edge', 'BEVEL').width = bev.width
ghost.scale = (1, 1, -1)
ghost.location = (0, 0, 2 * fz)
if MODE != 'card':
    sc.collection.objects.link(ghost)
for attr in ('visible_glossy', 'visible_diffuse', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'):
    setattr(ghost, attr, False)
gm = bpy.data.materials.new('ghost')
gm.use_nodes = True
gn = gm.node_tree
gb = next(nd for nd in gn.nodes if nd.type == 'BSDF_PRINCIPLED')
gb.inputs['Base Color'].default_value = (0.95, 0.95, 0.96, 1)
gb.inputs['Metallic'].default_value = 1.0
gb.inputs['Roughness'].default_value = 0.08
geo = gn.nodes.new('ShaderNodeNewGeometry')
sep = gn.nodes.new('ShaderNodeSeparateXYZ')
mr = gn.nodes.new('ShaderNodeMapRange')
HH = (y.max() - y.min()) * S
mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = fz, fz - 0.28 * HH
mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = 0.6, 1.0
dark = gn.nodes.new('ShaderNodeBsdfTransparent')
gmix = gn.nodes.new('ShaderNodeMixShader')
gout = next(nd for nd in gn.nodes if nd.type == 'OUTPUT_MATERIAL')
gn.links.new(geo.outputs['Position'], sep.inputs[0])
gn.links.new(sep.outputs['Z'], mr.inputs['Value'])
gn.links.new(mr.outputs['Result'], gmix.inputs['Fac'])
gn.links.new(gb.outputs[0], gmix.inputs[1])
gn.links.new(dark.outputs[0], gmix.inputs[2])
gn.links.new(gmix.outputs[0], gout.inputs['Surface'])
ghost.data = me.copy()
ghost.data.materials.clear()
ghost.data.materials.append(gm)

# the one red light: a hairline strip behind and to the right, on the mark only
if RED:
    ld = bpy.data.lights.new('red', 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size, ld.size_y = 0.01, 1.2
    ld.color = (1, 0.04, 0.06)
    ld.energy = 900
    lo = bpy.data.objects.new('red', ld)
    sc.collection.objects.link(lo)
    lo.location = (1.9, 0.6, 0.55)
    lo.rotation_euler = (Vector((0, 0, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    lo.visible_camera = False
    lo.light_linking.receiver_collection = MK

# camera: front, from just above the floor, long lens, the mark centred with black around it
cd = bpy.data.cameras.new('cam')
cd.lens = 85
cam = bpy.data.objects.new('cam', cd)
sc.collection.objects.link(cam)
sc.camera = cam
W, Hh = (x.max() - x.min()) * S, (y.max() - y.min()) * S
if MODE == 'card':   # tight on the mark, no floor
    sc.render.resolution_y = int(round(RES * Hh * 1.08 / (W * 1.03)))
aspect = sc.render.resolution_x / sc.render.resolution_y
if MODE == 'banner':
    # as wide as the old name (700 of 1280 px), centred at y 190 of 400; the floor reflection hangs below
    view_w = W * 1280 / 700
    view_h = view_w / aspect
    zc = view_h * (190 / 400 - 0.5)     # frame centre so that the mark centre (z 0) sits at y 190
elif MODE == 'card':
    view_w = W * 1.03
    view_h = view_w / aspect
    zc = 0.0
else:
    ztop, zbot = y.max() * S + 0.05 * Hh, fz - 0.31 * Hh
    view_h = max(ztop - zbot, W / 0.80 / aspect)
    view_w = view_h * aspect
    zc = (ztop + zbot) / 2
dist = (view_w / 2) / math.tan(math.atan(36 / 2 / cd.lens))
cz = fz + 0.12 * Hh  # eye just above the floor, looking level; the frame is moved with lens shift, not tilt
cam.location = (0, -dist, cz)
cam.rotation_euler = (math.radians(90), 0, 0)
cd.shift_y = (zc - cz) / view_w
cd.dof.use_dof = True
cd.dof.focus_distance = dist
cd.dof.aperture_fstop = 5.6

if SWEEP:
    f0, f1, span = (int(v) for v in SWEEP.split(':'))
    bpy.ops.mesh.primitive_plane_add(size=1)
    strip = bpy.context.active_object
    strip.scale = (0.16, 4, 1)
    strip.rotation_euler = (math.radians(90), math.radians(22), 0)
    em = bpy.data.materials.new('strip'); em.use_nodes = True
    et = em.node_tree; et.nodes.clear()
    eo = et.nodes.new('ShaderNodeOutputMaterial'); ee = et.nodes.new('ShaderNodeEmission')
    ee.inputs['Strength'].default_value = 40.0
    tr = et.nodes.new('ShaderNodeBsdfTransparent'); ad = et.nodes.new('ShaderNodeAddShader')
    et.links.new(tr.outputs[0], ad.inputs[0]); et.links.new(ee.outputs[0], ad.inputs[1])
    et.links.new(ad.outputs[0], eo.inputs['Surface'])   # light without a body: at strength 0 it is not there at all
    strip.data.materials.append(em)
    strip.visible_camera = False
    strip.visible_shadow = False
    sy = -0.30
    for k in range(f0, f1 + 1):
        u = k / max(span - 1, 1)
        e = u * u * (3 - 2 * u)                  # ease in and out
        strip.location = (-0.62 * W + 1.24 * W * e, sy, 0)
        ee.inputs['Strength'].default_value = 70.0 * math.sin(math.pi * u) ** 0.6   # dark at both ends: first = last
        sc.render.filepath = OUT % k
        bpy.ops.render.render(write_still=True)
        print('frame', k, flush=True)
else:
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
print('done', OUT)
