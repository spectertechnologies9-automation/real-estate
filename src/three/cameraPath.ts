import * as THREE from 'three'
import { EYE, FLOOR_Y, P, STOREY, UNIT_LEVEL } from '../data/floorplan'
import { tour } from '../state'

/**
 * One continuous camera journey: tower → chosen floor → (white cut) → dollhouse
 * view of the residence → down through the open ceiling → every room.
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

// residence centre (plan) and the floor's mid height, for exterior framing
const [cx, cz] = P(460, 260)
const YZ = FLOOR_Y + 1.5
const [fx, fz] = P(430, 440) // foyer

export const keyframes: KF[] = [
  // ── Scene 1: the tower (hover to pick a floor) ──
  ext([62, 7, 80], [cx, 30, cz], { room: 'hero', hfov: 58, pace: 0.2 }),
  // ── Scene 2: fly to the chosen floor on the facade ──
  ext([34, YZ + 3, 40], [cx, YZ, cz], { hfov: 50, pace: 0.2 }),
  ext([17, YZ + 0.4, 19], [cx, YZ, cz - 1], { hfov: 46, pace: 0.45 }),
  // ── Scene 3: (white cut) the residence as a dollhouse model, ceiling off ──
  ext([cx + 11, FLOOR_Y + 10, cz + 13], [cx, FLOOR_Y, cz], { hfov: 52, room: 'dollhouse', pace: 0.55 }),
  ext([cx - 10, FLOOR_Y + 10.5, cz + 12], [cx, FLOOR_Y, cz], { hfov: 52, room: 'dollhouse', pace: 0.55 }),
  // ── descend through the open ceiling into the foyer ──
  ext([fx, FLOOR_Y + 4.2, fz + 1.2], [fx, FLOOR_Y + 0.6, fz - 2.5], { hfov: 70, pace: 0.7 }),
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



/** keyframe indices of the story beats */
export const IDX = { hero: 0, approach: 1, facade: 2, dollhouse: 3, orbit: 4, descend: 5, foyer: 6 }
/** the white cut happens halfway between the facade close-up and the dollhouse view */
export const flashProgress = (kfProgress[IDX.facade] + kfProgress[IDX.dollhouse]) / 2
export const flashHalfWidth = (kfProgress[IDX.dollhouse] - kfProgress[IDX.facade]) * 0.38

export function sample(p: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  p = Number.isFinite(p) ? THREE.MathUtils.clamp(p, 0, 1) : 0
  let i = 0
  while (i < kfProgress.length - 2 && kfProgress[i + 1] < p) i++
  const span = kfProgress[i + 1] - kfProgress[i]
  const u = span > 0 ? (p - kfProgress[i]) / span : 0
  const t = (i + u) / (keyframes.length - 1)
  posCurve.getPoint(t, outPos)
  lookCurve.getPoint(t, outLook)
  // exterior shots aim at the floor the visitor picked (every level shares the plan);
  // the offset eases in from the hero shot and drops away under the white cut
  if (p < flashProgress && tour.pickedLevel !== UNIT_LEVEL) {
    const k = THREE.MathUtils.clamp(p / kfProgress[IDX.approach], 0, 1)
    const dy = (tour.pickedLevel - UNIT_LEVEL) * STOREY * (k * k * (3 - 2 * k))
    outPos.y += dy
    outLook.y += dy
  }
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

