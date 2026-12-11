/**
 * Web textures from the 2k Poly Haven sources: colour maps 1024 px, normal and
 * roughness 512 px, all WebP. Only maps the materials actually sample.
 *   node tools/prep_textures.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'assets-src', 'polyhaven', 'tex')
const dst = path.join(root, 'public', 'assets', 'tex')
const ALL = ['diff', 'nor', 'rough']
const USED = {
  painted_plaster_wall: ALL, concrete_tile_facade: ALL, laminate_floor_02: ALL, terrazzo_tiles: ALL,
  marble_01: ALL, walnut_veneer: ALL, rough_linen: ['nor', 'rough'], fabric_leather_02: ALL,
  leafy_grass: ALL, rectangular_paving: ALL, asphalt_02: ALL,
}
const SIZE = { diff: 1024, nor: 512, rough: 512 }
const Q = { diff: 82, nor: 90, rough: 80 }

fs.rmSync(dst, { recursive: true, force: true })
let total = 0
for (const [id, kinds] of Object.entries(USED)) {
  fs.mkdirSync(path.join(dst, id), { recursive: true })
  for (const k of kinds) {
    const out = path.join(dst, id, `${k}.webp`)
    await sharp(path.join(src, id, `${k}_2k.jpg`)).resize(SIZE[k], SIZE[k]).webp({ quality: Q[k] }).toFile(out)
    total += fs.statSync(out).size
  }
}
console.log('textures', (total / 1048576).toFixed(2), 'MB')
