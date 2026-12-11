import * as THREE from 'three'
import { EYE, FLOOR_Y, P } from '../data/floorplan'

/**
 * One continuous camera journey: street → gallery deck → front door → every room.
 * Interior keyframes are in plan pixels (so the route literally follows the
 * floor plan's door openings); exterior keyframes are in world metres.
 */
interface KF {
  pos: THREE.Vector3
  look: THREE.Vector3
  room?: string
  /** relative pacing weight: >1 lingers, <1 moves faster */
  pace?: number
  /** horizontal field of view in degrees */
  hfov: number
}

const Y = FLOOR_Y + EYE
const ext = (p: [number, number, number], l: [number, number, number], o: Partial<KF> = {}): KF => ({
  pos: new THREE.Vector3(...p),
  look: new THREE.Vector3(...l),
  hfov: 52,
  pace: 0.35,
  ...o,
})
const int = (px: [number, number], lk: [number, number], o: Partial<KF> & { ly?: number } = {}): KF => {
  const [x, z] = P(...px)
  const [lx, lz] = P(...lk)
  return {
    pos: new THREE.Vector3(x, Y, z),
    look: new THREE.Vector3(lx, o.ly ?? Y - 0.12, lz),
    hfov: 84,
    pace: 1,
    ...o,
  }
}

const [doorX] = P(430, 500)

export const keyframes: KF[] = [
  // ── Scene 1: establishing exterior ──
  ext([36, 3.2, 40], [7, 9.5, 3], { room: 'hero', pace: 0.8 }),
  ext([30, 6.5, 31], [7.5, 10, 4]),
  ext([20, 9.6, 22], [8, 10.5, 6]),
  // ── Scene 2: approach the selected residence on its gallery ──
  ext([11.5, Y + 0.4, 15.5], [doorX, Y, 8.5], { hfov: 60 }),
  ext([doorX + 0.3, Y, 11.6], [doorX, Y - 0.05, 6], { hfov: 66, room: 'arrival', pace: 0.6 }),
  ext([doorX, Y, 9.55], [doorX, Y - 0.08, 5], { hfov: 74, pace: 0.9 }),
  // threshold
  int([430, 478], [430, 330], { pace: 0.9 }),
  // ── Scene 3: interior ──
  int([430, 430], [430, 300], { room: 'foyer', pace: 1.4 }),
  int([432, 360], [520, 300]),
  int([480, 292], [660, 360]),
  int([610, 282], [700, 470], { room: 'living', pace: 1.4 }),
  int([705, 300], [590, 430], { room: 'living', pace: 1.4 }),
  int([700, 238], [560, 120], { room: 'kitchen', pace: 1.3 }),
  int([530, 228], [640, 80], { room: 'kitchen', pace: 1.3 }),
  int([665, 222], [735, 90]),
  int([722, 100], [860, 60], { room: 'winter', pace: 1.3 }),
  int([820, 70], [840, 230], { room: 'winter', pace: 1.3 }),
  int([725, 78], [600, 240]),
  int([694, 236], [450, 282]),
  int([560, 285], [300, 282]),
  int([420, 284], [250, 282], { room: 'hall' }),
  int([300, 282], [222, 240], { room: 'hall' }),
  int([229, 247], [120, 180]),
  int([165, 205], [40, 150], { room: 'bed1', pace: 1.4 }),
  int([195, 100], [50, 230], { room: 'bed1', pace: 1.4 }),
  int([182, 192], [250, 262]),
  int([224, 245], [320, 284]),
  int([340, 286], [372, 232]),
  int([371, 245], [385, 150]),
  int([362, 192], [430, 90], { room: 'bed2', pace: 1.4 }),
  int([330, 118], [440, 205], { room: 'bed2', pace: 1.4 }),
  int([371, 248], [300, 292]),
  int([292, 292], [222, 318]),
  int([224, 318], [120, 400]),
  int([165, 380], [40, 470], { room: 'bed3', pace: 1.4 }),
  int([150, 340], [60, 470], { room: 'bed3', pace: 1.4 }),
  int([224, 318], [314, 300]),
  int([296, 302], [314, 380]),
  int([314, 342], [262, 446], { room: 'bath', pace: 1.2 }),
  int([320, 402], [248, 366], { room: 'bath', pace: 1.6 }),
]

const posCurve = new THREE.CatmullRomCurve3(keyframes.map((k) => k.pos), false, 'centripetal')
const lookCurve = new THREE.CatmullRomCurve3(keyframes.map((k) => k.look), false, 'centripetal')

/** cumulative pacing so scroll distance reflects distance walked + turning */
const cumulative: number[] = [0]
for (let i = 1; i < keyframes.length; i++) {
  const a = keyframes[i - 1]
  const b = keyframes[i]
  const dist = a.pos.distanceTo(b.pos)
  const da = a.look.clone().sub(a.pos).setY(0).normalize()
  const db = b.look.clone().sub(b.pos).setY(0).normalize()
  const turn = Math.acos(THREE.MathUtils.clamp(da.dot(db), -1, 1))
  const pace = ((a.pace ?? 1) + (b.pace ?? 1)) / 2
  cumulative.push(cumulative[i - 1] + (dist + turn * 1.1 + 0.25) * pace)
}
const total = cumulative[cumulative.length - 1]
export const kfProgress = cumulative.map((c) => c / total)



export function sample(p: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  p = Number.isFinite(p) ? THREE.MathUtils.clamp(p, 0, 1) : 0
  let i = 0
  while (i < kfProgress.length - 2 && kfProgress[i + 1] < p) i++
  const span = kfProgress[i + 1] - kfProgress[i]
  const u = span > 0 ? (p - kfProgress[i]) / span : 0
  const t = (i + u) / (keyframes.length - 1)
  posCurve.getPoint(t, outPos)
  lookCurve.getPoint(t, outLook)
  const a = keyframes[i]
  const b = keyframes[i + 1]
  // ease FOV with smoothstep for a lens-like transition
  const s = u * u * (3 - 2 * u)
  const hfov = a.hfov + (b.hfov - a.hfov) * s
  // which room label (if any) should be showing
  let room = ''
  if (a.room && a.room === b.room) room = a.room
  else if (a.room && u < 0.4) room = a.room
  else if (b.room && u > 0.6) room = b.room
  return { hfov, room, index: i, u }
}

/** progress at which the camera is right at the front door */
export const doorProgress = kfProgress[6]
export const arrivalProgress = kfProgress[4]

