import * as THREE from 'three'
import { invalidate } from '@react-three/fiber'
import { tour } from '../state'

/**
 * Photo-scanned PBR materials (Poly Haven, CC0). Textures are 1k web copies made
 * by scripts in assets pipeline; each one is tiled at its real-world size because
 * every surface in the scene carries metre-based UVs (see boxProjectUV).
 */

/** textures load through their own manager so the loading screen can wait for
 * them without also waiting for the streamed interior models */
export const textureManager = new THREE.LoadingManager(() => {
  tour.texturesReady = true
  invalidate()
})
const loader = new THREE.TextureLoader(textureManager)
const cache = new Map<string, THREE.Texture>()

function tex(id: string, kind: 'diff' | 'nor' | 'rough', sizeM: number) {
  const key = `${id}/${kind}`
  let t = cache.get(key)
  if (!t) {
    t = loader.load(`assets/tex/${id}/${kind}.webp`, () => invalidate())
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(1 / sizeM, 1 / sizeM)
    t.anisotropy = 8
    if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace
    cache.set(key, t)
  }
  return t
}

interface PbrOpts extends THREE.MeshPhysicalMaterialParameters {
  normalStrength?: number
  physical?: boolean
  /** keep the scan's weave/relief but not its dye colour */
  noColorMap?: boolean
}

/** real-world tile size in metres, from Poly Haven's published dimensions */
const SIZE = {
  laminate_floor_02: 1.7,
  painted_plaster_wall: 2.0,
  marble_01: 1.5,
  marble_tiles: 2.0,
  terrazzo_tiles: 2.0,
  concrete_tile_facade: 2.09,
  walnut_veneer: 1.8,
  rough_linen: 0.27,
  fabric_leather_02: 0.5,
  leafy_grass: 5.0,
  asphalt_02: 3.0,
  rectangular_paving: 2.0,
} as const
type TexId = keyof typeof SIZE

function pbr(id: TexId, opts: PbrOpts = {}) {
  const { normalStrength = 1, physical = false, noColorMap = false, ...rest } = opts
  const s = SIZE[id]
  const params = {
    map: noColorMap ? null : tex(id, 'diff', s),
    normalMap: tex(id, 'nor', s),
    roughnessMap: tex(id, 'rough', s),
    normalScale: new THREE.Vector2(normalStrength, normalStrength),
    ...rest,
  }
  return physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params)
}

/**
 * Box-project metre UVs onto a geometry from its own vertex positions/normals,
 * so a 1.7 m plank texture is 1.7 m on every wall, floor or furniture panel.
 */
export function boxProjectUV(g: THREE.BufferGeometry, offset = new THREE.Vector3()) {
  const pos = g.getAttribute('position')
  let nor = g.getAttribute('normal')
  if (!nor) {
    g.computeVertexNormals()
    nor = g.getAttribute('normal')
  }
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x
    const y = pos.getY(i) + offset.y
    const z = pos.getZ(i) + offset.z
    const ax = Math.abs(nor.getX(i))
    const ay = Math.abs(nor.getY(i))
    const az = Math.abs(nor.getZ(i))
    if (ay >= ax && ay >= az) {
      uv[i * 2] = x
      uv[i * 2 + 1] = z
    } else if (ax >= az) {
      uv[i * 2] = z
      uv[i * 2 + 1] = y
    } else {
      uv[i * 2] = x
      uv[i * 2 + 1] = y
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}

/** clean porcelain tile colour map: 30 cm tiles, 2 mm light-grey grout (2×2 tiles per 0.6 m repeat) */
function groutTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  const n = 2
  const ts = 512 / n
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 238 + ((i * 7 + j * 3) % 5) - 2 // faint tile-to-tile variation
      g.fillStyle = `rgb(${v},${v - 2},${v - 5})`
      g.fillRect(i * ts, j * ts, ts, ts)
    }
  g.fillStyle = 'rgb(196,192,186)'
  const gw = 4
  for (let i = 0; i <= n; i++) {
    g.fillRect(i * ts - gw / 2, 0, gw, 512)
    g.fillRect(0, i * ts - gw / 2, 512, gw)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1 / 0.6, 1 / 0.6)
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

let built: ReturnType<typeof build> | null = null
export function getMaterials() {
  if (!built) built = build()
  return built
}

function build() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)
  const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p)

  return {
    // architecture
    plaster: pbr('painted_plaster_wall', { color: '#eeebe5', normalStrength: 0.35, noColorMap: true }),
    ceiling: pbr('painted_plaster_wall', { color: '#f4f2ee', normalStrength: 0.2, noColorMap: true }),
    facade: pbr('painted_plaster_wall', { color: '#ebe5da', normalStrength: 0.7 }),
    cladding: pbr('concrete_tile_facade', { color: '#ffffff', normalStrength: 0.9 }),
    slabEdge: pbr('painted_plaster_wall', { color: '#cbc4b8', normalStrength: 0.5 }),
    facadeDark: std({ color: '#2f2e2c', roughness: 0.55, metalness: 0.3 }),
    oak: pbr('laminate_floor_02', { normalStrength: 0.6, envMapIntensity: 0.9 }),
    tile: new THREE.MeshPhysicalMaterial({ map: groutTexture(), roughness: 0.25, clearcoat: 0.4, clearcoatRoughness: 0.12 }),
    stone: pbr('terrazzo_tiles', { normalStrength: 0.5 }),
    marble: pbr('marble_01', { physical: true, clearcoat: 0.6, clearcoatRoughness: 0.12, normalStrength: 0.3 }),

    // joinery & furniture
    walnut: pbr('walnut_veneer', { normalStrength: 0.4 }),
    oakFurniture: pbr('walnut_veneer', { color: '#f3dcc0', normalStrength: 0.4 }),
    cabinetry: phys({ color: '#e4dfd6', roughness: 0.42, clearcoat: 0.15 }),
    lacquer: phys({ color: '#f1efea', roughness: 0.35, clearcoat: 0.3 }),
    linen: pbr('rough_linen', { color: '#f2efe9', normalStrength: 0.8, noColorMap: true }),
    fabricLight: pbr('rough_linen', { color: '#e2dbcf', normalStrength: 0.8, noColorMap: true }),
    fabricWarm: pbr('rough_linen', { color: '#b9a189', normalStrength: 0.8, noColorMap: true }),
    fabricDark: pbr('fabric_leather_02', { color: '#5a4b40' }),

    // metals, glass, ceramics
    metalBlack: std({ color: '#1d1d1d', roughness: 0.35, metalness: 0.9 }),
    brushed: std({ color: '#d8d3ca', roughness: 0.42, metalness: 0.85, envMapIntensity: 0.3 }),
    porcelain: phys({ color: '#fbfbf9', roughness: 0.08, clearcoat: 1 }),
    frame: std({ color: '#2b2a28', roughness: 0.4, metalness: 0.6 }),
    glass: phys({
      color: '#dfe9ea',
      roughness: 0.02,
      metalness: 0,
      transparent: true,
      opacity: 0.12,
      envMapIntensity: 1.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    glassTinted: phys({ color: '#4f5c60', roughness: 0.04, metalness: 0.55, envMapIntensity: 1.3 }),
    interiorVoid: std({ color: '#1b1a18', roughness: 1 }),
    warmGlow: std({ color: '#fff3dc', emissive: '#ffdcaa', emissiveIntensity: 1.2 }),
    screen: phys({ color: '#0b0b0c', roughness: 0.1, clearcoat: 1 }),
    mirror: phys({ color: '#d7d9d8', roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.2 }),
    sheer: std({ color: '#f4ecdf', roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.45 }),
    ceramic: std({ color: '#d2c3b0', roughness: 0.55 }),

    // site
    grass: pbr('leafy_grass', { color: '#a9c47e', normalStrength: 0.8 }),
    planting: pbr('leafy_grass', { color: '#6f8f4c', normalStrength: 1 }),
    paving: pbr('rectangular_paving', { normalStrength: 0.7 }),
    asphalt: pbr('asphalt_02', { normalStrength: 0.7 }),
    foliage: std({ color: '#4d6236', roughness: 0.9 }),
    foliageDark: std({ color: '#36472a', roughness: 0.9 }),
    bark: std({ color: '#4a3b2e', roughness: 1 }),
    plant: std({ color: '#3f5a33', roughness: 0.8 }),
  }
}
export type Materials = ReturnType<typeof getMaterials>
