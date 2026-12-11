"""
Encode a Radiance .hdr as an 8-bit PNG the browser can decode back to HDR:
  stored = sqrt(clamp(value / RANGE, 0, 1))      (per channel, plus ±0.5 LSB dither)
  value  = stored² × RANGE                       (decoded in src/three/assetLoaders.ts)

  blender -b --factory-startup -P tools/hdr_to_png.py -- <in.hdr> <out.png> <range>
"""
import bpy, sys
import numpy as np

src, dst, rng = sys.argv[sys.argv.index('--') + 1:][:3]
RANGE = float(rng)
img = bpy.data.images.load(src)
w, h = img.size
px = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(px)
px = px.reshape(-1, 4)
rgb = np.sqrt(np.clip(px[:, :3] / RANGE, 0.0, 1.0))
rgb = np.clip(rgb + (np.random.random(rgb.shape).astype(np.float32) - 0.5) / 255.0, 0.0, 1.0)
out = bpy.data.images.new('enc', w, h, alpha=False, float_buffer=False)
out.colorspace_settings.name = 'Non-Color'
flat = np.concatenate([rgb, np.ones((rgb.shape[0], 1), np.float32)], axis=1).ravel()
out.pixels.foreach_set(flat)
out.filepath_raw = dst
out.file_format = 'PNG'
out.save()
print('ENCODED', dst, w, h, 'range', RANGE, 'clipped%', round(float((px[:, :3] > RANGE).mean() * 100), 3))
