# ILYNTHN in 3D liquid chrome, built from straight knife blades (ridged rhombus cross-section, needle tips).
# Source of assets/ilynthn-chrome-*.png (end card) and of the chrome frames in assets/shot01-banner.webp.
# Run: blender -b -P chrome-ilynthn.py -- <mode anim|still> <theme dark|light> <out path> [scale] [first frame]
#   anim:  1280x400 transparent PNG sequence, 74 frames at 24 fps: the word swings to face the camera, then a
#          light sweeps across it
#   still: the settled last frame at 2x, for the end card
import bpy, bmesh, math, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = argv[0] if len(argv) > 0 else 'still'
THEME = argv[1] if len(argv) > 1 else 'dark'
OUT = argv[2] if len(argv) > 2 else '//still.png'
SCALE = float(argv[3]) if len(argv) > 3 else 1.0
FRAMES = 74

# ---------- scene reset ----------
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
sc.cycles.device = 'GPU'
sc.cycles.samples = 40
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6
sc.cycles.glossy_bounces = 4
sc.render.film_transparent = True
sc.render.resolution_x = int(1280 * SCALE)
sc.render.resolution_y = int(400 * SCALE)
sc.render.fps = 24
sc.frame_start, sc.frame_end = 0, FRAMES - 1
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.render.use_motion_blur = MODE == 'anim'
sc.render.motion_blur_shutter = .5

# ---------- glyphs: blades in the x-z plane (z up), cap height 2 (z -1..1) ----------
# blade: (x0, z0, x1, z1, half width, taper-in fraction, taper-out fraction)
W = .2
def stem(x, z0=1.24, z1=-1.24, w=W, a=.2, b=.2):
    return (x, z0, x, z1, w, a, b)
def serif(x, z, half=.34, w=.065):
    return (x - half, z, x + half, z, w, .5, .5)
def barb(x, z, ang, length=.42, w=.045):
    r = math.radians(ang)
    return (x, z, x + length * math.cos(r), z + length * math.sin(r), w, .15, .85)

GLYPHS = {
    'I': (.64, [stem(.32, 1.62, -1.24, a=.32), serif(.32, .98), serif(.32, -.98), barb(.32, .3, 52)]),
    'L': (1.5, [stem(.26, 1.24, -1.0), serif(.26, .98),
                (.06, -.99, 1.24, -.99, .13, .08, .55), (1.12, -1.03, 1.66, -.5, .075, .25, .75)]),
    'Y': (1.56, [(.78, -.05, -.06, 1.26, .2, .12, .75), (.78, -.05, 1.62, 1.26, .1, .12, .75),
                 stem(.78, .08, -1.24, a=.15, b=.25), serif(.78, -.98)]),
    'N': (1.44, [stem(.16, 1.0, -1.3, w=.11, a=.1, b=.25), stem(1.28, -1.0, 1.3, w=.11, a=.1, b=.25),
                 (.12, 1.16, 1.32, -1.16, .24, .3, .3), serif(.16, .98, .26), serif(1.28, -.98, .26)]),
    'T': (1.6, [stem(.8, 1.14, -1.24), (.8, 1.0, -.26, .72, .12, .04, .8), (.8, 1.0, 1.86, .72, .12, .04, .8),
                serif(.8, -.98)]),
    'H': (1.44, [stem(.16), stem(1.28), (-.2, .04, 1.64, .04, .09, .5, .5),
                 serif(.16, .98, .26), serif(1.28, .98, .26), serif(.16, -.98, .26), serif(1.28, -.98, .26),
                 barb(1.28, -.32, -52)]),
}
WORD, TRACK = 'ILYNTHN', .48

blades = []
x = 0
for ch in WORD:
    adv, bs = GLYPHS[ch]
    for (x0, z0, x1, z1, w, a, b) in bs:
        blades.append((x0 + x, z0, x1 + x, z1, w, a, b))
    x += adv + TRACK
total = x - TRACK
blades = [(x0 - total / 2, z0, x1 - total / 2, z1, w, a, b) for (x0, z0, x1, z1, w, a, b) in blades]
RULE = (-total / 2, -1.62, total / 2, -1.62, .038, .5, .5)

# cross-section: convex halves that meet in a ridge on each face, sharp outer edges
_U = [i / 5 for i in range(-5, 6)]
SECTION = [(u, 1 - .55 * abs(u) - .45 * u * u) for u in _U] + [(u, -(1 - .55 * abs(u) - .45 * u * u)) for u in reversed(_U[1:-1])]
NS = len(SECTION)

def blade_mesh(bm, x0, z0, x1, z1, w, a, b, depth=.55, rings=26):
    """a knife blade: ridged convex section, needle tips at both ends"""
    p0, p1 = Vector((x0, 0, z0)), Vector((x1, 0, z1))
    d = (p1 - p0).normalized()
    n = Vector((-d.z, 0, d.x))  # in-plane normal
    fwd = Vector((0, -1, 0))   # toward the camera
    def width(t):
        return w * min(1, t / a if a else 1, (1 - t) / b if b else 1) ** .7
    tip0 = bm.verts.new(p0)
    tip1 = bm.verts.new(p1)
    prev = None
    ts = [i / (rings + 1) for i in range(1, rings + 1)]
    ts = sorted(set(ts + [a, 1 - b]) - {0, 1})
    for t in ts:
        c = p0.lerp(p1, t)
        hw = width(t)
        # the faces swell toward the middle of the blade, so the chrome picks up the horizon along its length
        dk = depth * (.3 + 1.1 * math.sin(math.pi * t) ** 1.3) * w / max(hw, 1e-4) * min(1, hw / w) ** .5
        ring = [bm.verts.new(c + n * (u * hw) + fwd * (v * hw * dk)) for (u, v) in SECTION]
        if prev is None:
            for i in range(NS):
                bm.faces.new((tip0, ring[(i + 1) % NS], ring[i]))
        else:
            for i in range(NS):
                bm.faces.new((prev[i], prev[(i + 1) % NS], ring[(i + 1) % NS], ring[i]))
        prev = ring
    for i in range(NS):
        bm.faces.new((prev[i], prev[(i + 1) % NS], tip1))

def make_obj(name, specs, mat):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    for s in specs:
        blade_mesh(bm, *s)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(32))
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    sc.collection.objects.link(ob)
    return ob

# ---------- materials ----------
def chrome(name, base, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    nodes.clear()
    p = nodes.new('ShaderNodeBsdfPrincipled')
    o = nodes.new('ShaderNodeOutputMaterial')
    m.node_tree.links.new(p.outputs[0], o.inputs['Surface'])
    p.inputs['Base Color'].default_value = (*base, 1)
    p.inputs['Metallic'].default_value = 1
    p.inputs['Roughness'].default_value = rough
    return m
dark = THEME == 'dark'
mat_chrome = chrome('chrome', (.96, .965, .98) if dark else (.16, .165, .18), .06 if dark else .09)
mat_red = chrome('red', (.85, .04, .07), .14)
p = next(n for n in mat_red.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
p.inputs['Emission Color'].default_value = (1, .05, .08, 1)
p.inputs['Emission Strength'].default_value = .6

root = bpy.data.objects.new('word', None)
sc.collection.objects.link(root)
word = make_obj('ilynthn', blades, mat_chrome)
rule = make_obj('rule', [RULE], mat_red)
word.parent = root
rule.parent = root

# ---------- world: a chrome horizon (bright sky band, black horizon, grey floor), seen only in reflections ----------
wd = bpy.data.worlds.new('w')
sc.world = wd
wd.use_nodes = True
nt = wd.node_tree
nt.nodes.clear()
tc = nt.nodes.new('ShaderNodeTexCoord')
sep = nt.nodes.new('ShaderNodeSeparateXYZ')
mr = nt.nodes.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value, mr.inputs['From Max'].default_value = -1, 1
ramp = nt.nodes.new('ShaderNodeValToRGB')
bg = nt.nodes.new('ShaderNodeBackground')
out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
nt.links.new(bg.outputs[0], out.inputs['Surface'])
cr = ramp.color_ramp
cr.interpolation = 'LINEAR'
# below: dim grey floor; a black horizon; just above it a hot white band; then a cooling sky
stops = [(0, (.02, .02, .025)), (.3, (.18, .19, .21)), (.47, (.01, .01, .012)), (.5, (0, 0, 0)),
         (.52, (2.2, 2.2, 2.3)), (.6, (.55, .58, .66)), (.8, (.06, .065, .08)), (1, (.5, .52, .6))]
cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
cr.elements[1].position, cr.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
for pos, col in stops[1:-1]:
    e = cr.elements.new(pos)
    e.color = (*col, 1)
bg.inputs['Strength'].default_value = 1.0

def card(name, loc, sx, sz, strength, color, target=(0, 0, 0)):
    """an emissive softbox the chrome reflects; invisible to the camera and casts no light on its own"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-sx / 2, 0, -sz / 2), (sx / 2, 0, -sz / 2), (sx / 2, 0, sz / 2), (-sx / 2, 0, sz / 2)], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    sc.collection.objects.link(ob)
    look = Vector(target) - Vector(loc)
    ob.rotation_euler = look.to_track_quat('Y', 'Z').to_euler()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    em = m.node_tree.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    o = m.node_tree.nodes.new('ShaderNodeOutputMaterial')
    m.node_tree.links.new(em.outputs[0], o.inputs['Surface'])
    ob.data.materials.append(m)
    ob.visible_camera = False
    ob.visible_shadow = False
    return ob
# softboxes: a hot one front-left, a dim one front-right (so each ridge splits into a lit and a dark facet),
# a strip overhead, red from below and behind for the rim; and a tall strip that sweeps across
card('left', (-30, -22, 6), 5, 40, 12, (1, 1, 1))
card('left2', (-18, -30, -4), 2.5, 40, 6, (1, 1, 1))
card('right', (30, -22, -2), 4, 30, 2.5, (.75, .8, .95))
card('top', (0, -10, 26), 60, 3, 6, (1, 1, 1))
card('redlow', (0, -14, -24), 60, 6, 6, (1, .06, .1))
card('redback', (0, 20, -6), 50, 5, 10, (1, .05, .1))
sweep = card('sweep', (-40, -30, 0), 3, 60, 22, (1, 1, 1))

# ---------- camera ----------
cd = bpy.data.cameras.new('cam')
cd.lens = 85
cam = bpy.data.objects.new('cam', cd)
sc.collection.objects.link(cam)
sc.camera = cam
cam.location = (0, -60, .05)
cam.rotation_euler = (math.radians(90), 0, 0)
# frame the word: about 61% of the frame width, centred a little above the middle (y 196 of 400)
fov = 2 * math.atan(36 / 2 / 85)  # sensor width 36
view_w = total / .61
cam.location.y = -(view_w / 2) / math.tan(fov / 2)
cam.location.z = .1 - (200 - 196) / 400 * view_w * 400 / 1280

def key(ob, attr, frame, value, interp='BEZIER'):
    setattr(ob, attr, value)
    ob.keyframe_insert(attr, frame=frame)
    for fc in (ob.animation_data.action.fcurves if ob.animation_data and ob.animation_data.action else []):
        for kp in fc.keyframe_points:
            if kp.co.x == frame:
                kp.interpolation = interp

# the settled pose: tipped back a little and turned, so the blades show their depth
HOLD = (0, 0, math.radians(-5))
if MODE == 'anim':
    # swing in: edge-on and pushed back, to face-on with an overshoot; then hold
    key(root, 'rotation_euler', 0, (math.radians(8), 0, math.radians(-78)))
    key(root, 'location', 0, (0, 9, 0))
    key(root, 'rotation_euler', 16, (0, 0, math.radians(4)))
    key(root, 'location', 16, (0, -.6, 0))
    key(root, 'rotation_euler', 24, HOLD)
    key(root, 'location', 24, (0, 0, 0))
    key(root, 'rotation_euler', 73, (HOLD[0], 0, HOLD[2] - math.radians(3)))
    key(root, 'location', 73, (0, -.4, 0))
    # light sweep across, frames 34-58
    key(sweep, 'location', 0, (-40, -30, 0))
    key(sweep, 'location', 34, (-40, -30, 0))
    key(sweep, 'location', 58, (40, -30, 0))
    if len(argv) > 4:  # resume from a frame
        sc.frame_start = int(argv[4])
    sc.render.filepath = OUT
    bpy.ops.render.render(animation=True)
else:
    root.rotation_euler = HOLD
    sc.render.filepath = OUT
    bpy.ops.render.render(write_still=True)
print('done', MODE, THEME, OUT)
