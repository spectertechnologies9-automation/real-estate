import * as THREE from 'three'

/**
 * Shared by the bake exporter and the runtime: a procedural mesh is replaced by
 * its baked twin only if it is tagged `bake__` and is at least this large.
 * Small pieces (lamps, pendants, handles, pillows) stay live-lit — baking them
 * would shred the lightmap atlas into thousands of tiny islands.
 */
export const BAKE_MIN_SIZE = 0.6

const box = new THREE.Box3()
const size = new THREE.Vector3()

/** exterior skins stay live-lit so every storey of the facade matches */
const LIVE_KEYS = new Set(['facade', 'slabEdge', 'facadeDark'])

export function isBakeTarget(mesh: THREE.Mesh) {
  if (!mesh.name.startsWith('bake__')) return false
  if (LIVE_KEYS.has(mesh.name.split('__')[1])) return false
  // transparent pieces (glass) are never exported to the bake, so never hide them
  if ((mesh.material as THREE.Material).transparent) return false
  box.setFromObject(mesh)
  box.getSize(size)
  return Math.max(size.x, size.y, size.z) >= BAKE_MIN_SIZE
}
