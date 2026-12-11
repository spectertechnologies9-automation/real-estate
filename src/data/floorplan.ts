/**
 * SINGLE SOURCE OF TRUTH for the apartment.
 *
 * Every coordinate below is traced from the uploaded floor plan image in its own
 * pixel space. The drawing carries NO dimension strings, so scale was calibrated
 * from furniture symbols (queen bed ≈ 80" ≈ 105 px, twin bed ≈ 75" ≈ 100 px)
 * → 16 px per foot. All derived sizes are therefore ESTIMATES (≈ ±5 %) and are
 * flagged as such everywhere they surface in the UI.
 *
 * When confirmed dimensions arrive, only PX_PER_FT / the coordinates here change;
 * geometry, camera path, overlays and specs all rebuild from this file.
 */

export const PX_PER_FT = 16
export const M_PER_PX = 0.3048 / PX_PER_FT
const ORIGIN = { x: 20, y: 58 }

/** plan pixel → world metres on the XZ plane (x = east, z = south) */
export const P = (x: number, y: number): [number, number] => [
  (x - ORIGIN.x) * M_PER_PX,
  (y - ORIGIN.y) * M_PER_PX,
]

// ── Vertical assumptions (NOT on the plan → TBC) ───────────────────────────
export const STOREY = 3.0 // floor-to-floor, assumed
export const CEILING = 2.7 // clear ceiling height, assumed
export const SLAB = 0.3
export const UNIT_LEVEL = 12 // modelled residence; every level shares this plan (demo tower)
export const FLOOR_Y = UNIT_LEVEL * STOREY
export const LEVELS = 20 // ground + 19 residential levels (demo tower)
export const EYE = 1.6

export const EXT_T = 0.22
export const INT_T = 0.12

export type OpeningKind = 'window' | 'door' | 'gap' | 'closet' | 'french'
export interface Opening {
  /** absolute plan coordinate along the wall's dominant axis */
  from: number
  to: number
  kind: OpeningKind
  sill?: number
  head?: number
  /** doors: hinge end and a plan point inside the room the leaf swings into */
  hinge?: 'from' | 'to'
  into?: [number, number]
  id?: string
  uncertain?: boolean
}
export interface Wall {
  a: [number, number]
  b: [number, number]
  t: number
  ext?: boolean
  height?: number
  openings?: Opening[]
}

const W = (from: number, to: number, o: Partial<Opening> = {}): Opening => ({
  from,
  to,
  kind: 'window',
  sill: 0.9,
  head: 2.2,
  ...o,
})
const D = (from: number, to: number, o: Partial<Opening> = {}): Opening => ({
  from,
  to,
  kind: 'door',
  sill: 0,
  head: 2.1,
  ...o,
})

// ── Walls (centre-lines traced from the plan) ─────────────────────────────
export const walls: Wall[] = [
  // exterior
  { a: [20, 58], b: [20, 500], t: EXT_T, ext: true, openings: [W(68, 112), W(198, 244)] },
  { a: [20, 58], b: [700, 58], t: EXT_T, ext: true, openings: [W(345, 395), W(582, 628, { sill: 1.05 })] },
  { a: [700, 58], b: [700, 14], t: EXT_T, ext: true },
  { a: [700, 14], b: [900, 14], t: EXT_T, ext: true, openings: [W(735, 865, { sill: 0.45, head: 2.4 })] },
  { a: [900, 14], b: [900, 238], t: EXT_T, ext: true, openings: [W(40, 212, { sill: 0.45, head: 2.4 })] },
  { a: [900, 238], b: [765, 238], t: EXT_T, ext: true, openings: [W(775, 890, { sill: 0.45, head: 2.4 })] },
  {
    a: [765, 238],
    b: [765, 500],
    t: EXT_T,
    ext: true,
    openings: [{ from: 272, to: 330, kind: 'french', sill: 0, head: 2.2, id: 'french' }],
  },
  {
    a: [765, 500],
    b: [20, 500],
    t: EXT_T,
    ext: true,
    openings: [
      W(650, 700),
      D(405, 455, { hinge: 'from', into: [430, 450], id: 'front' }),
      W(108, 182, { uncertain: true }), // obscured by watermark
    ],
  },

  // closets between bedroom 1 and bedroom 2
  { a: [243, 58], b: [243, 232], t: INT_T, openings: [{ from: 150, to: 222, kind: 'closet', sill: 0, head: 2.2 }] },
  { a: [285, 58], b: [285, 232], t: INT_T, openings: [{ from: 66, to: 140, kind: 'closet', sill: 0, head: 2.2 }] },
  { a: [243, 147], b: [285, 147], t: INT_T },
  // bedroom 2
  { a: [285, 232], b: [470, 232], t: INT_T, openings: [D(352, 390, { hinge: 'to', into: [370, 200] })] },
  { a: [470, 58], b: [470, 232], t: INT_T },
  // bedroom 1 / bedroom 3 split and angled hall doors
  { a: [20, 258], b: [205, 258], t: INT_T },
  { a: [205, 258], b: [243, 232], t: INT_T, openings: [D(205, 243, { hinge: 'to', into: [180, 225] })] },
  { a: [205, 258], b: [188, 282], t: INT_T },
  { a: [188, 282], b: [205, 306], t: INT_T },
  { a: [205, 306], b: [243, 330], t: INT_T, openings: [D(205, 243, { hinge: 'to', into: [180, 335] })] },
  // bathroom
  { a: [243, 330], b: [243, 500], t: INT_T },
  { a: [243, 330], b: [395, 330], t: INT_T, openings: [D(293, 335, { hinge: 'to', into: [315, 362] })] },
  { a: [395, 330], b: [395, 500], t: INT_T },
  { a: [337, 330], b: [337, 408], t: INT_T, openings: [D(372, 406, { hinge: 'to', into: [362, 390] })] },
  { a: [337, 408], b: [395, 408], t: INT_T },
  { a: [348, 408], b: [348, 500], t: INT_T, openings: [{ from: 415, to: 490, kind: 'closet', sill: 0, head: 2.2 }] },
  // stair enclosure (foyer side)
  { a: [468, 330], b: [468, 500], t: INT_T },
  // hatched wall between kitchen and winter garden → read as a knee wall (TBC)
  { a: [762, 90], b: [762, 222], t: 0.18, height: 1.05 },
]

/** outer footprint (for slabs, ceilings, building shell) */
export const footprint: [number, number][] = [
  [20, 58], [700, 58], [700, 14], [900, 14], [900, 238], [765, 238], [765, 500], [20, 500],
]
export const stairHole: [number, number][] = [
  [470, 335], [570, 335], [570, 498], [470, 498],
]

// ── Rooms (used for floor finishes, overlays, specs) ─────────────────────
export interface Room {
  id: string
  name: string
  rect: [number, number, number, number] // x0,y0,x1,y1 in plan px (centre-lines)
  finish: 'oak' | 'stone' | 'tile'
  features: string[]
  note?: string
}

export const rooms: Room[] = [
  {
    id: 'foyer',
    name: 'Entrance Foyer',
    rect: [395, 330, 468, 500],
    finish: 'oak',
    features: ['Main entry door on the south facade', 'Opens north into the central hall'],
  },
  {
    id: 'living',
    name: 'Living Room',
    rect: [570, 240, 762, 500],
    finish: 'oak',
    features: ['French doors to the east', 'South-facing window', 'Open to kitchen and stair'],
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    rect: [470, 58, 762, 240],
    finish: 'oak',
    features: ['L-shaped counter with range', 'Double-bowl sink under north window', 'Island with prep sink · 3 seats'],
  },
  {
    id: 'winter',
    name: 'Winter Garden · Dining',
    rect: [762, 14, 900, 238],
    finish: 'stone',
    features: ['Glazed on three sides', 'Knee wall to kitchen (to be confirmed)'],
    note: 'Use as dining / enclosed balcony is an interpretation — confirm',
  },
  {
    id: 'hall',
    name: 'Central Hall',
    rect: [243, 232, 470, 330],
    finish: 'oak',
    features: ['Distributes to all three bedrooms and the bath'],
  },
  {
    id: 'bed1',
    name: 'Master Bedroom',
    rect: [20, 58, 243, 258],
    finish: 'oak',
    features: ['Two west-facing windows', 'Reach-in closet', 'Fits a queen bed'],
  },
  {
    id: 'bed2',
    name: 'Bedroom Two',
    rect: [285, 58, 470, 232],
    finish: 'oak',
    features: ['North-facing window', 'Reach-in closet'],
  },
  {
    id: 'bed3',
    name: 'Bedroom Three',
    rect: [20, 258, 243, 500],
    finish: 'oak',
    features: ['Full-width wardrobe with sliding doors', 'Window position unclear on plan'],
  },
  {
    id: 'bath',
    name: 'Bathroom',
    rect: [243, 330, 395, 500],
    finish: 'tile',
    features: ['Vanity and bathtub', 'Separate WC compartment', 'Linen closet'],
  },
]

export const roomById = Object.fromEntries(rooms.map((r) => [r.id, r]))

export function roomSize(r: Room) {
  const w = (r.rect[2] - r.rect[0]) * M_PER_PX
  const d = (r.rect[3] - r.rect[1]) * M_PER_PX
  return { w, d, area: w * d }
}

export function polygonArea(pts: [number, number][]) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[(i + 1) % pts.length]
    a += x1 * y2 - x2 * y1
  }
  return Math.abs(a / 2) * M_PER_PX * M_PER_PX
}

export const fmtM = (m: number) => `${m.toFixed(1)} m`
export const fmtFt = (m: number) => {
  const inches = Math.round(m / 0.0254)
  return `${Math.floor(inches / 12)}′${inches % 12}″`
}

/** is a plan-pixel point inside the building footprint? (even-odd rule) */
export function insideFootprint(x: number, y: number) {
  let inside = false
  for (let i = 0, j = footprint.length - 1; i < footprint.length; j = i++) {
    const [xi, yi] = footprint[i]
    const [xj, yj] = footprint[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
