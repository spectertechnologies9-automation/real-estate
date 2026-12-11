import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  CEILING, FLOOR_Y, P, SLAB, STOREY, M_PER_PX, EXT_T,
  walls, footprint, stairHole, rooms, insideFootprint, type Wall,
} from '../data/floorplan'
import { boxProjectUV, getMaterials, type Materials } from './materials'
import { tour } from '../state'

type MatKey = keyof Materials
type Bucket = Partial<Record<MatKey, THREE.BufferGeometry[]>>

interface DoorDesc {
  id?: string
  hinge: [number, number]
  base: number
  width: number
  sign: number
}

function box(b: Bucket, mat: MatKey, x: number, y: number, z: number, l: number, h: number, t: number, rotY: number) {
  if (l <= 0.001 || h <= 0.001) return
  const g = new THREE.BoxGeometry(l, h, t)
  g.rotateY(rotY)
  g.translate(x, y, z)
  boxProjectUV(g)
  ;(b[mat] ??= []).push(g)
}

/**
 * Turn one wall centre-line + its openings into solid pieces, glass, frames and
 * door descriptors. `shellOnly` renders the facade of non-tour storeys.
 */
function buildWall(w: Wall, y0: number, b: Bucket, doors: DoorDesc[], shellOnly: boolean) {
  const A = P(...w.a)
  const B = P(...w.b)
  const dx = B[0] - A[0]
  const dz = B[1] - A[1]
  const len = Math.hypot(dx, dz)
  const ux = dx / len
  const uz = dz / len
  const rot = -Math.atan2(dz, dx)
  const t = w.t
  const H = w.height ?? (shellOnly ? STOREY - SLAB : CEILING)
  const wallMat: MatKey = shellOnly || w.ext ? (shellOnly ? 'facade' : 'plaster') : 'plaster'
  const dom = Math.abs(w.b[0] - w.a[0]) >= Math.abs(w.b[1] - w.a[1]) ? 0 : 1
  const toS = (c: number) => ((c - w.a[dom]) / (w.b[dom] - w.a[dom])) * len

  const nx = -uz
  const nz = ux
  // which side of the wall faces outside (for the facade skin on the tour level)
  // probe 0.6 m to the +normal side of the wall's midpoint: inside the footprint → skin goes the other way
  const probe = 0.6 / M_PER_PX
  const mxp = (w.a[0] + w.b[0]) / 2
  const myp = (w.a[1] + w.b[1]) / 2
  const outSign = insideFootprint(mxp + nx * probe, myp + nz * probe) ? -1 : 1
  const skin = !shellOnly && !!w.ext
  const piece = (mat: MatKey, s0: number, s1: number, h0: number, h1: number, thick = t, off = 0) => {
    const s = (s0 + s1) / 2
    box(b, mat, A[0] + ux * s + nx * off, y0 + (h0 + h1) / 2, A[1] + uz * s + nz * off, s1 - s0, h1 - h0, thick, rot)
    if (skin && mat === wallMat) {
      const o = outSign * (t / 2 + 0.011)
      // facade skin continues over the slab edges so storeys read as one building
      const hh0 = h0 === 0 ? -SLAB : h0
      const hh1 = h1 >= H ? STOREY : h1
      box(b, 'facade', A[0] + ux * s + nx * o, y0 + (hh0 + hh1) / 2, A[1] + uz * s + nz * o, s1 - s0, hh1 - hh0, 0.02, rot)
    }
  }

  const ops = (w.openings ?? [])
    .map((o) => {
      const a = toS(o.from)
      const c = toS(o.to)
      return { o, s0: Math.min(a, c), s1: Math.max(a, c), sf: toS(o.from), st: toS(o.to) }
    })
    .sort((p, q) => p.s0 - q.s0)

  // wall ends overlap the perpendicular wall, but stop 4 mm short of its face so no
  // two faces are ever coplanar (coplanar faces flicker and bake black)
  const ext = t / 2 - 0.004
  let cursor = -ext
  for (const { o, s0, s1, sf, st } of ops) {
    if (s0 > cursor) piece(wallMat, cursor, s0, 0, H)
    const sill = o.sill ?? 0
    const head = Math.min(o.head ?? 2.1, H)
    if (sill > 0) piece(wallMat, s0, s1, 0, sill)
    if (head < H) piece(wallMat, s0, s1, head, H)

    if (o.kind === 'window' || o.kind === 'french') {
      const glassMat: MatKey = shellOnly ? 'glassTinted' : 'glass'
      const fw = 0.05
      piece(glassMat, s0, s1, sill, head, 0.012)
      piece('frame', s0, s1, head - fw, head, 0.07)
      piece('frame', s0, s1, sill, sill + fw, 0.07)
      piece('frame', s0, s0 + fw, sill, head, 0.07)
      piece('frame', s1 - fw, s1, sill, head, 0.07)
      const width = s1 - s0
      const mullions = o.kind === 'french' ? 1 : Math.max(0, Math.round(width / 1.3) - 1)
      for (let i = 1; i <= mullions; i++) {
        const m = s0 + (width * i) / (mullions + 1)
        piece('frame', m - fw / 2, m + fw / 2, sill, head, 0.07)
      }
      if (!shellOnly && sill > 0.3 && w.ext) {
        // stone window board on the inside
        piece('stone', s0 - 0.04, s1 + 0.04, sill - 0.03, sill, t + 0.06)
      }
    } else if (o.kind === 'closet' && !shellOnly) {
      const n = Math.max(2, Math.round((s1 - s0) / 0.55))
      const pw = (s1 - s0) / n
      for (let i = 0; i < n; i++) piece('cabinetry', s0 + i * pw + 0.004, s0 + (i + 1) * pw - 0.004, 0.02, head, 0.03)
    } else if (o.kind === 'door' && !shellOnly) {
      const hs = o.hinge === 'to' ? st : sf
      const os = o.hinge === 'to' ? sf : st
      const hinge: [number, number] = [A[0] + ux * hs, A[1] + uz * hs]
      const other: [number, number] = [A[0] + ux * os, A[1] + uz * os]
      const vx = other[0] - hinge[0]
      const vz = other[1] - hinge[1]
      const base = Math.atan2(-vz, vx)
      let sign = 1
      if (o.into) {
        const I = P(...o.into)
        // +90° about Y maps (x,z) → (z,-x)
        sign = vz * (I[0] - hinge[0]) + -vx * (I[1] - hinge[1]) > 0 ? 1 : -1
      }
      doors.push({ id: o.id, hinge, base, width: Math.hypot(vx, vz) - 0.02, sign })
      // painted architrave (door trim) on each room-facing side of the opening
      const sides = w.ext ? [-outSign] : [1, -1]
      const cw = 0.065
      for (const sg of sides) {
        const off = sg * (t / 2 + 0.008)
        piece('lacquer', s0 - cw, s0, 0, head + cw, 0.016, off)
        piece('lacquer', s1, s1 + cw, 0, head + cw, 0.016, off)
        piece('lacquer', s0 - cw, s1 + cw, head, head + cw, 0.016, off)
      }
    } else if (o.kind === 'door' && shellOnly) {
      piece('facadeDark', s0, s1, 0, head, t * 0.5)
    }
    cursor = s1
  }
  if (len + ext > cursor) piece(wallMat, cursor, len + ext, 0, H)
}

function shapeFrom(pts: [number, number][], holes: [number, number][][] = []) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(...P(x, y))))
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(...P(x, y)))))
  return s
}

/** extruded slab whose TOP face sits at y */
function slab(pts: [number, number][], y: number, depth: number, holes: [number, number][][] = []) {
  const g = new THREE.ExtrudeGeometry(shapeFrom(pts, holes), { depth, bevelEnabled: false })
  g.rotateX(Math.PI / 2)
  g.translate(0, y, 0)
  return g
}

function MergedMeshes({ bucket, shadows = true, tag = 'bake' }: { bucket: Bucket; shadows?: boolean; tag?: 'bake' | 'occ' }) {
  const M = getMaterials()
  const merged = useMemo(
    () =>
      (Object.entries(bucket) as [MatKey, THREE.BufferGeometry[]][]).map(([k, gs]) => {
        const g = mergeGeometries(gs.map((x) => x.toNonIndexed()), false)!
        gs.forEach((x) => x.dispose())
        return { k, g }
      }),
    [bucket],
  )
  return (
    <>
      {merged.map(({ k, g }) => {
        const transparent = k === 'glass'
        return (
          <mesh
            key={k}
            name={`${tag}__${k}`}
            geometry={g}
            material={M[k]}
            castShadow={shadows && !transparent}
            receiveShadow={!transparent}
          />
        )
      })}
    </>
  )
}

function Door({ d, animated }: { d: DoorDesc; animated: boolean }) {
  const M = getMaterials()
  const ref = useRef<THREE.Group>(null)
  const restAngle = animated ? 0 : 1.45
  useFrame(() => {
    if (!animated || !ref.current) return
    ref.current.rotation.y = d.base + d.sign * tour.doorOpen * 1.55
  })
  return (
    <group ref={ref} position={[d.hinge[0], FLOOR_Y, d.hinge[1]]} rotation={[0, d.base + d.sign * restAngle, 0]}>
      <mesh name={animated ? 'live__door' : 'bake__lacquer'} position={[d.width / 2, 1.04, 0]} material={animated ? M.walnut : M.lacquer} castShadow receiveShadow>
        <boxGeometry args={[d.width, 2.08, 0.045]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} name={animated ? 'live__handle' : 'bake__brushed'} position={[d.width - 0.08, 1.0, s * 0.045]} material={M.brushed}>
          <boxGeometry args={[0.14, 0.018, 0.018]} />
        </mesh>
      ))}
    </group>
  )
}

function Stair() {
  const M = getMaterials()
  const geo = useMemo(() => {
    const b: Bucket = {}
    const [x0, z0] = P(470, 335)
    const [x1, z1] = P(570, 498)
    const n = 14
    const rise = STOREY / n
    const run = (z1 - z0) / n
    const w = x1 - x0 - 0.04
    const cx = (x0 + x1) / 2
    for (let i = 0; i < n; i++) {
      const top = FLOOR_Y + rise * (i + 1)
      const z = z0 + run * (i + 0.5)
      box(b, 'plaster', cx, (FLOOR_Y + top - 0.04) / 2, z, w, top - 0.04 - FLOOR_Y, run, 0)
      box(b, 'oak', cx, top - 0.02, z + 0.01, w + 0.02, 0.04, run + 0.03, 0)
    }
    return b
  }, [])
  // sloped glass balustrade on the open (east) side
  const [x1, z0] = P(570, 335)
  const [, z1] = P(570, 498)
  const runLen = z1 - z0
  const ang = Math.atan2(STOREY, runLen)
  const len = Math.hypot(runLen, STOREY)
  return (
    <group>
      <MergedMeshes bucket={geo} />
      <mesh
        position={[x1 - 0.03, FLOOR_Y + STOREY / 2 + 0.55, (z0 + z1) / 2]}
        rotation={[ang, 0, 0]}
        material={M.glass}
      >
        <boxGeometry args={[0.012, 1.0, len]} />
      </mesh>
      <mesh position={[x1 - 0.03, FLOOR_Y + STOREY / 2 + 1.06, (z0 + z1) / 2]} rotation={[ang, 0, 0]} material={M.brushed}>
        <boxGeometry args={[0.04, 0.03, len]} />
      </mesh>
    </group>
  )
}

/** Fully modelled tour level */
export function Apartment() {
  const M = getMaterials()
  const { bucket, doors, floors } = useMemo(() => {
    const b: Bucket = {}
    const d: DoorDesc[] = []
    for (const w of walls) buildWall(w, FLOOR_Y, b, d, false)

    const floors = {
      base: slab(footprint, FLOOR_Y, SLAB),
      ceiling: slab(footprint, FLOOR_Y + CEILING + SLAB, SLAB, [stairHole]),
      tile: [] as THREE.BufferGeometry[],
      stone: [] as THREE.BufferGeometry[],
    }
    for (const r of rooms) {
      if (r.finish === 'oak') continue
      const [x0, y0, x1, y1] = r.rect
      const pts: [number, number][] =
        r.id === 'winter'
          ? [[700, 14], [900, 14], [900, 238], [762, 238], [762, 58], [700, 58]]
          : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
      floors[r.finish].push(slab(pts, FLOOR_Y + 0.006, 0.006))
    }
    return { bucket: b, doors: d, floors }
  }, [])

  return (
    <group>
      <MergedMeshes bucket={bucket} />
      <mesh name="bake__oak" geometry={floors.base} material={M.oak} receiveShadow />
      <mesh name="bake__ceiling" geometry={floors.ceiling} material={M.ceiling} receiveShadow castShadow />
      {floors.tile.map((g, i) => <mesh key={'t' + i} name="bake__tile" geometry={g} material={M.tile} receiveShadow />)}
      {floors.stone.map((g, i) => <mesh key={'s' + i} name="bake__stone" geometry={g} material={M.stone} receiveShadow />)}
      {doors.map((d, i) => <Door key={i} d={d} animated={d.id === 'front'} />)}
      <Stair />
      <Skirting />
      <WallCaps />
    </group>
  )
}

/** crisp white wall tops, shown only in the dollhouse (ceiling-off) view like a cut model */
function WallCaps() {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (const w of walls) {
      if (w.height) continue
      const A = P(...w.a)
      const B = P(...w.b)
      const dx = B[0] - A[0]
      const dz = B[1] - A[1]
      const len = Math.hypot(dx, dz) + w.t
      const g = new THREE.BoxGeometry(len, 0.01, w.t + (w.ext ? 0.045 : 0.004))
      g.rotateY(-Math.atan2(dz, dx))
      g.translate((A[0] + B[0]) / 2, FLOOR_Y + CEILING + 0.006, (A[1] + B[1]) / 2)
      parts.push(g.toNonIndexed())
    }
    // closed cupboards get a lid too (no light reaches inside, they'd read as black holes)
    for (const [x0, y0, x1, y1] of [[243, 58, 285, 147], [243, 147, 285, 232], [348, 408, 395, 500]] as const) {
      const [ax, az] = P(x0, y0)
      const [bx, bz] = P(x1, y1)
      const g = new THREE.BoxGeometry(bx - ax, 0.01, bz - az)
      g.translate((ax + bx) / 2, FLOOR_Y + CEILING + 0.005, (az + bz) / 2)
      parts.push(g.toNonIndexed())
    }
    return mergeGeometries(parts, false)!
  }, [])
  return (
    <mesh name="live__caps" geometry={geo} visible={false} userData={{ dollhouseOnly: true }}>
      <meshBasicMaterial color="#f1efea" toneMapped={false} />
    </mesh>
  )
}

/** slim skirting along exterior walls for a finished look */
function Skirting() {
  const geo = useMemo(() => {
    const b: Bucket = {}
    const inset = EXT_T / 2 + 0.006
    for (const w of walls.filter((x) => x.ext)) {
      const A = P(...w.a)
      const B = P(...w.b)
      const dx = B[0] - A[0]
      const dz = B[1] - A[1]
      const len = Math.hypot(dx, dz)
      // inward normal: whichever side of the wall lies inside the footprint
      let nx = -dz / len
      let nz = dx / len
      const mx = (A[0] + B[0]) / 2
      const mz = (A[1] + B[1]) / 2
      const probe = 0.6 / M_PER_PX
      if (!insideFootprint((w.a[0] + w.b[0]) / 2 + nx * probe, (w.a[1] + w.b[1]) / 2 + nz * probe)) { nx = -nx; nz = -nz }
      box(b, 'lacquer', mx + nx * inset, FLOOR_Y + 0.05, mz + nz * inset, len, 0.1, 0.012, -Math.atan2(dz, dx))
    }
    return b
  }, [])
  return <MergedMeshes bucket={geo} shadows={false} />
}

/** Facade-only storey (all other floors of the building) */
export function ShellStorey({ level, topSlab = true }: { level: number; topSlab?: boolean }) {
  const M = getMaterials()
  const { bucket, floor } = useMemo(() => {
    const b: Bucket = {}
    const y = level * STOREY
    for (const w of walls.filter((x) => x.ext)) buildWall(w, y, b, [], true)
    return { bucket: b, floor: slab(footprint, y + STOREY, SLAB) }
  }, [level])
  return (
    <group>
      <MergedMeshes bucket={bucket} tag="occ" />
      {topSlab && <mesh geometry={floor} material={M.slabEdge} castShadow receiveShadow />}
    </group>
  )
}

export const PX = M_PER_PX
