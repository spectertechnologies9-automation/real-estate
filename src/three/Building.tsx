import { useMemo } from 'react'
import * as THREE from 'three'
import { FLOOR_Y, LEVELS, P, SLAB, STOREY, UNIT_LEVEL, footprint } from '../data/floorplan'
import { ShellStorey } from './Apartment'
import { boxProjectUV, getMaterials } from './materials'
import { Model } from './Furniture'

/**
 * The apartment building. Interpretation (TBC with client):
 * a slender boutique block with one residence per floor, entered from an
 * open-air gallery deck on the south facade that links to a lift/stair core.
 * The tour unit is on level 3; every other storey repeats the same facade.
 */

function slabFrom(pts: [number, number][], top: number, depth: number) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(...P(x, y))))
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  g.translate(0, top, 0)
  return g
}

function BoxAt({ r, y0, h, m, cast = true }: { r: [number, number, number, number]; y0: number; h: number; m: keyof ReturnType<typeof getMaterials>; cast?: boolean }) {
  const M = getMaterials()
  const [ax, az] = P(r[0], r[1])
  const [bx, bz] = P(r[2], r[3])
  const c = new THREE.Vector3((ax + bx) / 2, y0 + h / 2, (az + bz) / 2)
  const geo = useMemo(() => boxProjectUV(new THREE.BoxGeometry(Math.abs(bx - ax), h, Math.abs(bz - az)), c), [ax, az, bx, bz, h, y0])
  return <mesh geometry={geo} position={c} material={M[m]} castShadow={cast} receiveShadow />
}

function Gallery({ level }: { level: number }) {
  const y = level * STOREY
  return (
    <group>
      {/* deck slab, flush with the finished floor */}
      <BoxAt r={[250, 506, 600, 600]} y0={y - SLAB} h={SLAB} m="slabEdge" />
      <BoxAt r={[252, 508, 598, 598]} y0={y} h={0.01} m="paving" cast={false} />
      {/* glass balustrade + handrail */}
      <BoxAt r={[380, 597, 600, 600]} y0={y} h={1.05} m="glass" cast={false} />
      <BoxAt r={[597, 506, 600, 600]} y0={y} h={1.05} m="glass" cast={false} />
      <BoxAt r={[380, 596, 600, 600]} y0={y + 1.05} h={0.04} m="brushed" />
      <BoxAt r={[596, 506, 600, 600]} y0={y + 1.05} h={0.04} m="brushed" />
      {/* soffit downlight strip */}
      <BoxAt r={[260, 590, 590, 593]} y0={y + STOREY - SLAB - 0.02} h={0.02} m="warmGlow" cast={false} />
    </group>
  )
}

function Juliet({ level }: { level: number }) {
  const y = level * STOREY
  return (
    <group>
      <BoxAt r={[772, 268, 775, 334]} y0={y + 0.05} h={1.0} m="glass" cast={false} />
      <BoxAt r={[771, 268, 776, 334]} y0={y + 1.05} h={0.04} m="brushed" />
    </group>
  )
}

function CoreTower({ x0, x1, z0, z1, h }: { x0: number; x1: number; z0: number; z1: number; h: number }) {
  const M = getMaterials()
  const c = new THREE.Vector3((x0 + x1) / 2, h / 2, (z0 + z1) / 2)
  const geo = useMemo(() => boxProjectUV(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), c), [x0, x1, z0, z1, h])
  return <mesh geometry={geo} position={c} material={M.cladding} castShadow receiveShadow />
}

export function Building() {
  const M = getMaterials()
  const roofTop = LEVELS * STOREY
  const { roof, parapetPts } = useMemo(() => {
    return { roof: slabFrom(footprint, roofTop + 0.01, 0.01), parapetPts: footprint }
  }, [roofTop])

  const [cx0, cz0] = P(250, 600)
  const [cx1, cz1] = P(380, 780)

  return (
    <group name="building">
      {Array.from({ length: LEVELS }, (_, l) =>
        l === UNIT_LEVEL ? null : <ShellStorey key={l} level={l} topSlab={l !== UNIT_LEVEL - 1} />,
      )}
      {/* roof finish + parapet */}
      <mesh geometry={roof} material={M.paving} receiveShadow />
      {parapetPts.map((p, i) => {
        const q = parapetPts[(i + 1) % parapetPts.length]
        const A = P(...p)
        const B = P(...q)
        const len = Math.hypot(B[0] - A[0], B[1] - A[1])
        return (
          <mesh
            key={i}
            position={[(A[0] + B[0]) / 2, roofTop + 0.45, (A[1] + B[1]) / 2]}
            rotation={[0, -Math.atan2(B[1] - A[1], B[0] - A[0]), 0]}
            material={M.facade}
            castShadow
          >
            <boxGeometry args={[len + 0.22, 0.9, 0.22]} />
          </mesh>
        )
      })}

      {/* galleries + juliet balconies on every residential storey */}
      {Array.from({ length: LEVELS - 1 }, (_, i) => i + 1).map((l) => (
        <group key={l}>
          <Gallery level={l} />
          <Juliet level={l} />
        </group>
      ))}

      {/* lift & stair core */}
      <CoreTower x0={cx0} x1={cx1} z0={cz0} z1={cz1} h={roofTop + 1.2} />
      <mesh position={[cx1 + 0.01, roofTop / 2, (cz0 + cz1) / 2]} material={M.glassTinted}>
        <boxGeometry args={[0.02, roofTop - 1, (cz1 - cz0) * 0.55]} />
      </mesh>

      {/* entry canopy at ground */}
      <BoxAt r={[230, 600, 620, 700]} y0={3.0} h={0.18} m="facadeDark" />

      <group name="site">
        <Site />
      </group>
      {/* warm lit lobby glow on ground floor */}
      <BoxAt r={[300, 480, 700, 495]} y0={0.2} h={2.3} m="warmGlow" cast={false} />
      <mesh position={[0, FLOOR_Y, 0]} visible={false} />
    </group>
  )
}

function Plane({ at, size, m }: { at: [number, number, number]; size: [number, number]; m: 'grass' | 'paving' | 'asphalt' }) {
  const M = getMaterials()
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(size[0], size[1])
    g.rotateX(-Math.PI / 2)
    return boxProjectUV(g, new THREE.Vector3(...at))
  }, [at, size])
  return <mesh geometry={geo} position={at} material={M[m]} receiveShadow />
}

/** simple neighbouring blocks, archviz-style context massing (not detailed on purpose) */
function Context() {
  const M = getMaterials()
  const blocks: [number, number, number, number, number][] = [
    // x, z, width, depth, height  (metres)
    [-64, 8, 14, 12, 15], [-60, -26, 16, 12, 21], // west blocks set back, east side open: window views
    [8, -44, 22, 12, 18], [-10, 58, 18, 12, 12], [-30, 80, 16, 12, 15], [-52, 44, 14, 14, 9],
    [76, 44, 16, 14, 18], [-70, -36, 18, 16, 27], [34, -60, 14, 14, 30], [-40, -60, 20, 12, 12],
  ]
  return (
    <group>
      {blocks.map(([x, z, w, d, h], i) => {
        const c = new THREE.Vector3(x, h / 2, z)
        return <ContextBlock key={i} c={c} w={w} d={d} h={h} mat={M.facade} />
      })}
    </group>
  )
}

function ContextBlock({ c, w, d, h, mat }: { c: THREE.Vector3; w: number; d: number; h: number; mat: THREE.Material }) {
  const geo = useMemo(() => boxProjectUV(new THREE.BoxGeometry(w, h, d), c), [c, w, h, d])
  return <mesh geometry={geo} position={c} material={mat} castShadow={false} receiveShadow />
}

function Site() {
  const M = getMaterials()
  return (
    <group>
      <Plane at={[8, -0.02, 6]} size={[900, 900]} m="grass" />
      {/* paved forecourt */}
      <Plane at={[8.5, -0.005, 9]} size={[26, 22]} m="paving" />
      {/* street */}
      <Plane at={[8, -0.01, 28]} size={[900, 9]} m="asphalt" />
      <Plane at={[8, -0.008, 22.6]} size={[900, 2.4]} m="paving" />
      <Context />
      {/* planters / hedges */}
      {[
        [-1, 14, 6, 1.2],
        [14, 14, 8, 1.2],
        [19.5, 4, 1.2, 10],
      ].map(([x, z, w, d], i) => (
        <group key={i}>
          <mesh position={[x, 0.25, z]} material={M.facadeDark} castShadow receiveShadow>
            <boxGeometry args={[w + 0.2, 0.5, d + 0.2]} />
          </mesh>
          <mesh position={[x, 0.52, z]} material={M.planting} receiveShadow>
            <boxGeometry args={[w, 0.04, d]} />
          </mesh>
          <Model id="shrub_02" world={[x, 0.5, z]} rot={w > d ? 0 : Math.PI / 2} scale={Math.min(1, Math.max(w, d) / 5.34)} />
        </group>
      ))}
    </group>
  )
}
