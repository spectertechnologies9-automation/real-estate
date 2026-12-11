"""
Global-illumination light bake for the residence tour.

  blender -b --factory-startup -P tools/bake_lightmap.py -- <scene_for_bake.glb> <out_dir> <size> <samples>

Input  : GLB exported by the running site (window.__exportBake()) — meshes named
         bake__<material>__<n> receive light, occ__<n> only block/bounce it.
Output : <out_dir>/interior_baked.glb  (bake meshes with UV1 = lightmap UVs)
         <out_dir>/lightmap.hdr        (irradiance, linear, denoised)
         <out_dir>/bake_report.json
Light  : sun matching the HDRI sun direction + uniform sky dome.
"""
import bpy, sys, os, math, json, time
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
GLB, OUT = os.path.abspath(args[0]), os.path.abspath(args[1])
SIZE = int(args[2]) if len(args) > 2 else 2048
SAMPLES = int(args[3]) if len(args) > 3 else 256
os.makedirs(OUT, exist_ok=True)
t0 = time.time()
log = lambda *a: print('[bake]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=GLB)
scene = bpy.context.scene
vl = bpy.context.view_layer

# ── renderer: Cycles on the RTX GPU ─────────────────────────────────────
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for backend in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        if any(d.type == backend for d in prefs.devices):
            break
    except Exception:
        continue
for d in prefs.devices:
    d.use = d.type == prefs.compute_device_type
scene.cycles.device = 'GPU'
scene.cycles.samples = SAMPLES
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 6
scene.cycles.glossy_bounces = 2
scene.cycles.transparent_max_bounces = 4
log('device', prefs.compute_device_type, [d.name for d in prefs.devices if d.use])

# ── lighting: sun from the HDRI's measured direction + sky dome ─────────
# three.js (x,y,z, Y-up)  →  Blender after glTF import (x, -z, y)
phi = (0.5950927734375 - 0.5) * math.pi * 2
el = math.radians(47.856)
d3 = Vector((math.cos(phi) * math.cos(el), math.sin(el), math.sin(phi) * math.cos(el)))
d_bl = Vector((d3.x, -d3.z, d3.y)).normalized()
sun_data = bpy.data.lights.new('Sun', 'SUN')
sun_data.energy = 5.0
sun_data.angle = math.radians(1.2)
sun_data.color = (1.0, 0.95, 0.88)
sun = bpy.data.objects.new('Sun', sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (-d_bl).to_track_quat('-Z', 'Y').to_euler()

world = bpy.data.worlds.new('Sky')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background') or world.node_tree.nodes.new('ShaderNodeBackground')
bg.inputs['Color'].default_value = (0.58, 0.72, 1.0, 1.0)
bg.inputs['Strength'].default_value = 0.65

# ── interior ceiling lights (listing photos are shot with the lights on) ──
# plan px → three (x, z) → Blender (x, -z); ceiling at FLOOR_Y + CEILING
M_PER_PX = 0.3048 / 16
# ceiling height derived from the exported geometry (lowest bake surface = finished floor),
# so the lights follow the residence to whatever level it sits on
_floor = min((o.matrix_world @ Vector(c)).z for o in scene.objects if o.type == 'MESH' and o.name.startswith('bake__') for c in o.bound_box)
CEIL_Z = _floor + 2.7 - 0.03
print('[bake] floor at', round(_floor, 2), 'ceiling lights at', round(CEIL_Z, 2), flush=True)
ROOM_LIGHTS = [  # (plan x, plan y, watts) — modest fill where daylight exists, main light where it doesn't
    (430, 420, 10), (360, 282, 12), (300, 440, 6), (366, 368, 3), (660, 370, 10),
    (600, 140, 14), (130, 160, 8), (375, 145, 8), (130, 380, 8), (830, 128, 6),
]
for i, (px, py, w) in enumerate(ROOM_LIGHTS):
    ld = bpy.data.lights.new(f'Ceiling{i}', 'AREA')
    ld.shape = 'DISK'
    ld.size = 0.45
    ld.energy = w
    ld.color = (1.0, 0.86, 0.72)  # ~3000 K
    lo = bpy.data.objects.new(f'Ceiling{i}', ld)
    lo.location = ((px - 20) * M_PER_PX, -((py - 58) * M_PER_PX), CEIL_Z)
    scene.collection.objects.link(lo)

# ── objects ──────────────────────────────────────────────────────────────
bake_objs = [o for o in scene.objects if o.type == 'MESH' and o.name.startswith('bake__')]
log('bake objects', len(bake_objs), 'occluders', sum(1 for o in scene.objects if o.name.startswith('occ__')))
# join every bake surface into ONE mesh: material slots (named by material key)
# survive, and a single-object unwrap is reliable in background mode
bpy.ops.object.select_all(action='DESELECT')
for o in bake_objs:
    o.select_set(True)
vl.objects.active = bake_objs[0]
bpy.ops.object.join()
baked = vl.objects.active
baked.name = 'interior_baked'
# weld split triangles back into whole surfaces, then re-split hard edges so
# corners keep crisp normals (islands = real surfaces, not single triangles)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.mesh.select_all(action='DESELECT')
bpy.ops.mesh.edges_select_sharp(sharpness=math.radians(30))
bpy.ops.mesh.edge_split(type='EDGE')
# rejoin triangle pairs into quads so each rectangle is one lightmap cell (no diagonal seams)
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.tris_convert_to_quads(face_threshold=math.radians(5), shape_threshold=math.radians(180))
bpy.ops.object.mode_set(mode='OBJECT')
log('joined', len(baked.data.polygons), 'faces,', len(baked.material_slots), 'materials')

# ── lightmap UVs ──────────────────────────────────────────────────────────
uv = baked.data.uv_layers.get('Lightmap') or baked.data.uv_layers.new(name='Lightmap')
baked.data.uv_layers.active = uv
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
# Smart UV Project on the welded mesh: every flat connected surface becomes ONE
# island (seams only at real corners), islands scaled by true area, small margin.
UV_MODE = os.environ.get('BAKE_UV', 'smart')
if UV_MODE == 'smart':
    bpy.ops.uv.smart_project(angle_limit=math.radians(40), margin_method='FRACTION', island_margin=2.0 / SIZE,
                             area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
else:
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False,
                             PREF_BOX_DIV=16, PREF_MARGIN_DIV=0.12)
bpy.ops.object.mode_set(mode='OBJECT')
# report atlas usage
import bmesh
bm = bmesh.new()
bm.from_mesh(baked.data)
luv = bm.loops.layers.uv['Lightmap']
used = 0.0
for f in bm.faces:
    pts = [l[luv].uv for l in f.loops]
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    used += abs(a) / 2
bm.free()
log('uv packed in', round(time.time() - t0, 1), 's; atlas coverage', round(used, 3))
bake_objs = [baked]

# ── bake target: one float atlas for every bake material ────────────────
img = bpy.data.images.new('Lightmap', SIZE, SIZE, float_buffer=True, alpha=False)
bake_mats = {s.material for o in bake_objs for s in o.material_slots if s.material}
for mat in bake_mats:
    mat.use_nodes = True
    nt = mat.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    uvn = nt.nodes.new('ShaderNodeUVMap')
    uvn.uv_map = 'Lightmap'
    nt.links.new(uvn.outputs['UV'], tex.inputs['Vector'])
    for n in nt.nodes:
        n.select = False
    tex.select = True
    nt.nodes.active = tex

scene.cycles.bake_type = 'DIFFUSE'
bake = scene.render.bake
bake.use_pass_direct = True
bake.use_pass_indirect = True
bake.use_pass_color = False
bake.margin = 8
bake.margin_type = 'EXTEND'
bpy.ops.object.select_all(action='DESELECT')
for o in bake_objs:
    o.select_set(True)
vl.objects.active = bake_objs[0]
tb = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True)
log('baked', SIZE, 'px', SAMPLES, 'spp in', round(time.time() - tb, 1), 's')

import tempfile
raw_path = os.path.join(tempfile.gettempdir(), 'residence_lightmap_raw.hdr')  # not shipped
img.filepath_raw = raw_path
img.file_format = 'HDR'
img.save()

# ── denoise (OpenImageDenoise via compositor), fall back to raw ─────────
final_path = os.path.join(OUT, 'lightmap.hdr')
denoised = False
try:
    src = bpy.data.images.load(raw_path)
    tree = bpy.data.node_groups.new('BakeDenoise', 'CompositorNodeTree')
    scene.compositing_node_group = tree
    n_in = tree.nodes.new('CompositorNodeImage')
    n_in.image = src
    n_dn = tree.nodes.new('CompositorNodeDenoise')
    n_out = tree.nodes.new('NodeGroupOutput')
    tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    tree.links.new(n_in.outputs['Image'], n_dn.inputs['Image'])
    tree.links.new(n_dn.outputs['Image'], n_out.inputs[0])
    try:
        n_dn.prefilter = 'NONE'
    except Exception:
        pass
    scene.render.resolution_x = SIZE
    scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.image_settings.file_format = 'HDR'
    scene.render.filepath = final_path
    # render nothing but the compositor
    for o in list(scene.objects):
        o.hide_render = True
    scene.cycles.samples = 1
    bpy.ops.render.render(write_still=True)
    denoised = os.path.exists(final_path)
except Exception as e:
    log('denoise unavailable:', repr(e))
if not denoised:
    import shutil
    shutil.copyfile(raw_path, final_path)
log('denoised' if denoised else 'raw (not denoised)')

# ── export baked geometry (both UV sets, no materials: the site assigns its own) ─
for o in list(scene.objects):
    o.hide_render = False
bpy.ops.object.select_all(action='DESELECT')
for o in bake_objs:
    o.select_set(True)
glb_out = os.path.join(OUT, 'interior_baked.glb')
bpy.ops.export_scene.gltf(
    filepath=glb_out, export_format='GLB', use_selection=True, export_materials='EXPORT', export_image_format='NONE',
    export_texcoords=True, export_normals=True, export_apply=True, export_yup=True,
)
json.dump({
    'size': SIZE, 'samples': SAMPLES, 'denoised': denoised, 'faces': len(baked.data.polygons),
    'seconds': round(time.time() - t0, 1), 'sun_energy': sun_data.energy, 'sky_strength': 0.65, 'ceiling_lights': len(ROOM_LIGHTS),
}, open(os.path.join(OUT, 'bake_report.json'), 'w'), indent=2)
log('done in', round(time.time() - t0, 1), 's')
