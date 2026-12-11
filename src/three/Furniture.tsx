import { useMemo } from 'react'
import type { ReactNode } from 'react'
import * as THREE from 'three'
import { useLoader } from '@react-three/fiber'
import { GlbJsonLoader } from './assetLoaders'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { FLOOR_Y, P } from '../data/floorplan'
import { boxProjectUV, getMaterials, type Materials } from './materials'

type MK = keyof Materials
const HALF_PI = Math.PI / 2

/** plan-pixel rectangle → centre + size in metres */
function rect(x0: number, y0: number, x1: number, y1: number) {
  const [ax, az] = P(x0, y0)
  const [bx, bz] = P(x1, y1)
  return { cx: (ax + bx) / 2, cz: (az + bz) / 2, w: Math.abs(bx - ax), d: Math.abs(bz - az) }
}

/** built-in joinery / soft furnishing block with metre UVs so textures keep real scale */
function Blk({ r, y = 0, h, m, round = 0, shadow = true }: { r: [number, number, number, number]; y?: number; h: number; m: MK; round?: number; shadow?: boolean }) {
  const M = getMaterials()
  const { cx, cz, w, d } = rect(...r)
  const cy = FLOOR_Y + y + h / 2
  const geo = useMemo(() => {
    const rr = Math.min(round, h / 2 - 0.001, w / 2 - 0.001, d / 2 - 0.001)
    const g = round > 0 ? new RoundedBoxGeometry(w, h, d, 3, rr) : new THREE.BoxGeometry(w, h, d)
    return boxProjectUV(g, new THREE.Vector3(cx, cy, cz))
  }, [w, h, d, round, cx, cy, cz])
  return <mesh name={`bake__${m}`} geometry={geo} position={[cx, cy, cz]} material={M[m]} castShadow={shadow} receiveShadow />
}

function Cyl({ at, y, h, r, m, rt, seg = 32 }: { at: [number, number]; y: number; h: number; r: number; m: MK; rt?: number; seg?: number }) {
  const M = getMaterials()
  const [x, z] = P(...at)
  return (
    <mesh name={`bake__${m}`} position={[x, FLOOR_Y + y + h / 2, z]} material={M[m]} castShadow receiveShadow>
      <cylinderGeometry args={[rt ?? r, r, h, seg]} />
    </mesh>
  )
}

function Sph({ at, y, r, m, sx = 1, sy = 1, sz = 1 }: { at: [number, number]; y: number; r: number; m: MK; sx?: number; sy?: number; sz?: number }) {
  const M = getMaterials()
  const [x, z] = P(...at)
  return (
    <mesh name={`bake__${m}`} position={[x, FLOOR_Y + y, z]} scale={[sx, sy, sz]} material={M[m]} castShadow>
      <sphereGeometry args={[r, 32, 20]} />
    </mesh>
  )
}

/** Photo-scanned Poly Haven model (CC0), real-world scale, origin at its base */
export function Model({ id, at, y = 0, rot = 0, scale = 1, world }: { id: string; at?: [number, number]; y?: number; rot?: number; scale?: number; world?: [number, number, number] }) {
  const { scene } = useLoader(GlbJsonLoader, `assets/models/${id}.glb.json`)
  const obj = useMemo(() => {
    const c = scene.clone(true)
    c.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        mesh.receiveShadow = true
        mesh.userData.occluder = true
      }
    })
    return c
  }, [scene])
  const pos: [number, number, number] = world ?? (() => {
    const [x, z] = P(...at!)
    return [x, FLOOR_Y + y, z] as [number, number, number]
  })()
  return <primitive object={obj} position={pos} rotation={[0, rot, 0]} scale={scale} />
}

function Lamp({ at, y = 0.5 }: { at: [number, number]; y?: number }) {
  return (
    <>
      <Cyl at={at} y={y} h={0.28} r={0.07} rt={0.05} m="ceramic" />
      <Cyl at={at} y={y + 0.28} h={0.2} r={0.15} rt={0.11} m="warmGlow" />
    </>
  )
}

function Pendant({ at, drop = 1.95 }: { at: [number, number]; drop?: number }) {
  return (
    <>
      <Cyl at={at} y={drop + 0.18} h={2.7 - drop - 0.18} r={0.004} m="metalBlack" seg={6} />
      <Cyl at={at} y={drop} h={0.18} r={0.13} rt={0.05} m="metalBlack" />
      <Sph at={at} y={drop + 0.01} r={0.06} m="warmGlow" />
    </>
  )
}

function Bed({ r, head, pillows }: { r: [number, number, number, number]; head: 'w' | 'n'; pillows: number }) {
  const [x0, y0, x1, y1] = r
  const hb: [number, number, number, number] = head === 'w' ? [x0 - 6, y0 - 4, x0 + 1, y1 + 4] : [x0 - 4, y0 - 6, x1 + 4, y0 + 1]
  const duvet: [number, number, number, number] = head === 'w' ? [x0 + 24, y0 - 1, x1 + 1, y1 + 1] : [x0 - 1, y0 + 24, x1 + 1, y1 + 1]
  const throwR: [number, number, number, number] = head === 'w' ? [x1 - 22, y0 - 2, x1 + 2, y1 + 2] : [x0 - 2, y1 - 22, x1 + 2, y1 + 2]
  const pil: ReactNode[] = []
  for (let i = 0; i < pillows; i++) {
    if (head === 'w') {
      const span = (y1 - y0 - 6) / pillows
      pil.push(<Blk key={i} r={[x0 + 3, y0 + 3 + i * span, x0 + 20, y0 + 3 + (i + 1) * span - 3]} y={0.53} h={0.14} m="linen" round={0.06} />)
    } else {
      const span = (x1 - x0 - 6) / pillows
      pil.push(<Blk key={i} r={[x0 + 3 + i * span, y0 + 3, x0 + 3 + (i + 1) * span - 3, y0 + 20]} y={0.53} h={0.14} m="linen" round={0.06} />)
    }
  }
  return (
    <>
      <Blk r={hb} y={0} h={1.15} m="fabricWarm" round={0.04} />
      <Blk r={[x0, y0, x1, y1]} y={0.08} h={0.22} m="walnut" round={0.01} />
      <Blk r={[x0 + 1, y0 + 1, x1 - 1, y1 - 1]} y={0.3} h={0.23} m="linen" round={0.05} />
      <Blk r={duvet} y={0.5} h={0.05} m="fabricLight" round={0.025} />
      <Blk r={throwR} y={0.545} h={0.02} m="fabricWarm" round={0.008} />
      {pil}
    </>
  )
}

export function Furniture() {
  return (
    <group>
      {/* ── Master bedroom (queen, headboard west) ── */}
      <Bed r={[30, 115, 135, 195]} head="w" pillows={2} />
      <Blk r={[22, 90, 46, 112]} h={0.5} m="walnut" round={0.01} />
      <Blk r={[22, 198, 46, 220]} h={0.5} m="walnut" round={0.01} />
      <Lamp at={[34, 101]} />
      <Lamp at={[34, 209]} />
      <Blk r={[150, 120, 230, 200]} h={0.012} m="fabricLight" shadow={false} />
      <Model id="potted_plant_02" at={[215, 82]} />

      {/* ── Bedroom two (twin, headboard north) + desk ── */}
      <Bed r={[393, 65, 445, 165]} head="n" pillows={1} />
      <Blk r={[450, 64, 466, 88]} h={0.5} m="walnut" round={0.01} />
      <Lamp at={[458, 76]} />
      <Blk r={[300, 64, 360, 82]} y={0.72} h={0.035} m="oakFurniture" round={0.005} />
      <Blk r={[302, 65, 306, 81]} h={0.72} m="metalBlack" />
      <Blk r={[354, 65, 358, 81]} h={0.72} m="metalBlack" />
      <Model id="dining_chair_02" at={[330, 100]} rot={Math.PI} />
      <Model id="potted_plant_04" at={[350, 72]} y={0.755} />

      {/* ── Bedroom three (headboard west) + full-width wardrobe ── */}
      <Bed r={[25, 425, 130, 495]} head="w" pillows={2} />
      <Blk r={[24, 263, 186, 294]} h={2.3} m="cabinetry" />
      <Blk r={[25, 400, 47, 420]} h={0.5} m="walnut" round={0.01} />
      <Lamp at={[36, 410]} />
      <Model id="potted_plant_02" at={[218, 478]} />

      {/* ── Kitchen ── */}
      <Blk r={[485, 62, 695, 95]} h={0.86} m="cabinetry" />
      <Blk r={[483, 61, 697, 97]} y={0.86} h={0.04} m="marble" />
      <Blk r={[485, 95, 515, 185]} h={0.86} m="cabinetry" />
      <Blk r={[483, 95, 517, 186]} y={0.86} h={0.04} m="marble" />
      <Blk r={[488, 124, 514, 161]} y={0.9} h={0.006} m="screen" />
      <Blk r={[588, 66, 622, 88]} y={0.895} h={0.008} m="brushed" />
      <Cyl at={[605, 64]} y={0.9} h={0.34} r={0.014} m="brushed" seg={12} />
      <Blk r={[485, 62, 582, 80]} y={1.45} h={0.75} m="cabinetry" />
      <Blk r={[628, 62, 695, 80]} y={1.45} h={0.75} m="cabinetry" />
      <Blk r={[483, 187, 517, 230]} h={2.05} m="brushed" round={0.01} />
      <Model id="potted_plant_04" at={[680, 76]} y={0.9} />
      {/* island */}
      <Blk r={[558, 150, 647, 190]} h={0.88} m="walnut" />
      <Blk r={[553, 146, 652, 196]} y={0.88} h={0.04} m="marble" round={0.005} />
      <Blk r={[565, 156, 580, 170]} y={0.915} h={0.008} m="brushed" />
      {[568, 602, 636].map((x) => <Model key={x} id="bar_chair_round_01" at={[x, 211]} rot={Math.PI} />)}
      <Pendant at={[575, 170]} />
      <Pendant at={[603, 170]} />
      <Pendant at={[631, 170]} />

      {/* ── Living room ── */}
      <Blk r={[600, 330, 742, 462]} h={0.012} m="fabricWarm" shadow={false} />
      <Model id="sofa_02" at={[603, 391]} rot={HALF_PI} />
      <Model id="modern_coffee_table_01" at={[668, 392]} rot={HALF_PI} />
      <Model id="ceramic_vase_01" at={[668, 380]} y={0.39} />
      <Model id="modern_arm_chair_01" at={[671, 466]} rot={Math.PI} />
      <Model id="side_table_01" at={[604, 456]} />
      <Model id="potted_plant_01" at={[742, 476]} />
      {/* media wall */}
      <Blk r={[730, 345, 757, 432]} h={0.42} m="walnut" />
      <Blk r={[755, 352, 758, 426]} y={0.95} h={0.78} m="screen" />
      <Cyl at={[590, 470]} y={0} h={1.6} r={0.012} m="metalBlack" seg={8} />
      <Cyl at={[590, 470]} y={1.5} h={0.22} r={0.18} rt={0.14} m="warmGlow" />

      {/* ── Winter garden · dining ── */}
      <Model id="dining_table" at={[830, 128]} rot={HALF_PI} />
      {[98, 128, 158].map((y) => <Model key={'w' + y} id="dining_chair_02" at={[786, y]} rot={HALF_PI} />)}
      {[98, 128, 158].map((y) => <Model key={'e' + y} id="dining_chair_02" at={[874, y]} rot={-HALF_PI} />)}
      <Model id="ceramic_vase_01" at={[830, 128]} y={0.877} />
      <Pendant at={[830, 128]} drop={1.75} />
      <Model id="potted_plant_02" at={[882, 222]} />
      <Model id="potted_plant_01" at={[882, 32]} />

      {/* ── Bathroom ── porcelain wall tiling to 2.4 m (inside faces of the bath walls) */}
      {/* faces: west x≈246.2 · south y≈494.2 · north y≈333.2 · WC wall x≈333.8 · linen wall x≈344.8 */}
      <Blk r={[246.2, 334, 247, 494]} h={2.4} m="tile" />
      <Blk r={[247, 493.4, 344, 494.2]} h={2.4} m="tile" />
      <Blk r={[247, 333.2, 292, 334]} h={2.4} m="tile" />
      <Blk r={[333, 334, 333.8, 371]} h={2.4} m="tile" />
      <Blk r={[246, 333, 288, 390]} y={0.2} h={0.65} m="walnut" />
      <Blk r={[245, 331, 290, 392]} y={0.85} h={0.04} m="marble" />
      <Sph at={[266, 361]} y={0.9} r={0.2} m="porcelain" sy={0.3} sz={1.2} />
      <Cyl at={[250, 361]} y={0.89} h={0.22} r={0.012} m="brushed" seg={10} />
      <Blk r={[244, 336, 246, 386]} y={1.1} h={0.85} m="brushed" />
      <Model id="potted_plant_04" at={[262, 385]} y={0.89} />
      {/* bathtub */}
      <Blk r={[246, 414, 290, 420]} h={0.56} m="porcelain" />
      <Blk r={[246, 488, 290, 494]} h={0.56} m="porcelain" />
      <Blk r={[246, 414, 252, 494]} h={0.56} m="porcelain" />
      <Blk r={[284, 414, 290, 494]} h={0.56} m="porcelain" />
      <Blk r={[252, 420, 284, 488]} h={0.18} m="porcelain" />
      {/* WC */}
      <Blk r={[380, 336, 393, 366]} h={0.8} m="porcelain" round={0.02} />
      <Sph at={[366, 351]} y={0.32} r={0.19} m="porcelain" sx={1.25} sy={0.55} />
      <Cyl at={[368, 351]} y={0} h={0.3} r={0.13} rt={0.15} m="porcelain" />
    </group>
  )
}

for (const id of [
  'sofa_02', 'modern_arm_chair_01', 'modern_coffee_table_01', 'side_table_01', 'dining_table', 'dining_chair_02',
  'bar_chair_round_01', 'potted_plant_01', 'potted_plant_02', 'potted_plant_04', 'ceramic_vase_01', 'shrub_02',
]) useLoader.preload(GlbJsonLoader, `assets/models/${id}.glb.json`)
