/**
 * Converts web assets into types every static host (and claude.ai artifacts) can serve:
 *   *.glb → *.glb.json   ({ format: "glb-base64", data }) decoded by GlbJsonLoader
 *   *.hdr → *.png        (sqrt-encoded HDR, decoded by PngHdrLoader) via Blender
 * Sources stay in assets-src/; outputs go to public/assets/.
 *
 *   node tools/pack_assets.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pub = path.join(root, 'public', 'assets')
const BLENDER = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe'

function packGlb(file) {
  const data = fs.readFileSync(file).toString('base64')
  const out = file + '.json'
  fs.writeFileSync(out, JSON.stringify({ format: 'glb-base64', data }))
  fs.unlinkSync(file)
  console.log('packed', path.relative(root, out), Math.round(fs.statSync(out).size / 1024) + 'K')
}

function encodeHdr(file, range) {
  const out = file.replace(/\.hdr$/, '.png')
  const log = execFileSync(BLENDER, ['-b', '--factory-startup', '-P', path.join(root, 'tools', 'hdr_to_png.py'), '--', file, out, String(range)], { encoding: 'utf8' })
  console.log(log.split('\n').find((l) => l.startsWith('ENCODED')) ?? log)
  fs.unlinkSync(file)
}

// GLB → base64 JSON only for hosts that refuse .glb (claude.ai artifacts): node tools/pack_assets.mjs --artifact
if (process.argv.includes('--artifact')) {
  for (const dir of ['models', 'bake']) {
    for (const f of fs.readdirSync(path.join(pub, dir))) if (f.endsWith('.glb')) packGlb(path.join(pub, dir, f))
  }
}
const ranges = { 'hdri/sky_2k.hdr': 8, 'bake/lightmap.hdr': 6 }
for (const [rel, range] of Object.entries(ranges)) {
  const f = path.join(pub, rel)
  if (fs.existsSync(f)) encodeHdr(f, range)
}
