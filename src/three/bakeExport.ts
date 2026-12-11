import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { isBakeTarget } from './bakeRule'

/**
 * DEV ONLY. Exports the static interior (to be baked) plus surrounding
 * occluders as a GLB for the Blender light-bake pipeline.
 *
 *   bake__<materialKey>__<n>  → receives a lightmap
 *   occ__<n>                  → only casts shadow / bounces light in the bake
 *
 * Glass is omitted so daylight passes through the openings.
 */

// approximate albedo of each photo material (for physically sensible bounce colour)
const ALBEDO: Record<string, string> = {
  plaster: '#e8e4dd', ceiling: '#eeebe6', facade: '#e2dcd1', oak: '#b78f66', tile: '#d8d4ce', stone: '#cfc7bb',
  marble: '#e4e1dc', walnut: '#6e4d36', oakFurniture: '#d9b994', cabinetry: '#e4dfd6', lacquer: '#f1efea',
  linen: '#f2efe9', fabricLight: '#e2dbcf', fabricWarm: '#b9a189', fabricDark: '#5a4b40', metalBlack: '#1d1d1d',
  brushed: '#bdbbb6', porcelain: '#f6f6f4', frame: '#2b2a28', screen: '#0b0b0c', ceramic: '#d2c3b0',
  slabEdge: '#cbc4b8', facadeDark: '#2f2e2c',
}

function isUnder(o: THREE.Object3D, name: string) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.name === name) return true
  return false
}

export async function exportBakeScene(scene: THREE.Scene) {
  scene.updateMatrixWorld(true)
  const out = new THREE.Scene()
  const mats = new Map<string, THREE.Material>()
  const matFor = (key: string) => {
    if (!mats.has(key)) {
      const m =
        key === 'warmGlow'
          ? new THREE.MeshStandardMaterial({ color: '#fff3dc', emissive: '#ffdcaa', emissiveIntensity: 1 })
          : new THREE.MeshStandardMaterial({ color: ALBEDO[key] ?? '#9a9893', roughness: 0.9 })
      m.name = key
      mats.set(key, m)
    }
    return mats.get(key)!
  }
  let nb = 0
  let no = 0
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible || isUnder(mesh, 'site')) return
    const mat = mesh.material as THREE.Material
    if ((mat as THREE.MeshStandardMaterial).transparent) return // glass, overlays
    const isBake = isBakeTarget(mesh)
    const isOcc = !isBake && (mesh.name.startsWith('bake__') || mesh.name.startsWith('occ__') || mesh.userData.occluder || isUnder(mesh, 'building'))
    if (!isBake && !isOcc) return
    const src = mesh.geometry as THREE.BufferGeometry
    const g = new THREE.BufferGeometry()
    for (const a of ['position', 'normal', 'uv'] as const) if (src.getAttribute(a)) g.setAttribute(a, src.getAttribute(a).clone())
    if (src.index) g.setIndex(src.index.clone())
    g.applyMatrix4(mesh.matrixWorld)
    const key = isBake ? mesh.name.split('__')[1] : 'occ'
    const m = new THREE.Mesh(g, isBake ? matFor(key) : key === 'warmGlow' ? matFor('warmGlow') : matFor('occ'))
    m.name = isBake ? `bake__${key}__${nb++}` : `occ__${no++}`
    out.add(m)
  })
  const exporter = new GLTFExporter()
  const glb = (await exporter.parseAsync(out, { binary: true })) as ArrayBuffer
  const res = await fetch('/__bake/upload', { method: 'POST', body: glb })
  return { bake: nb, occluders: no, bytes: glb.byteLength, server: await res.text() }
}
