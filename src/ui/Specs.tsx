import { footprint, polygonArea, rooms, roomSize, roomById, fmtM, CEILING } from '../data/floorplan'

const TBC = 'To be confirmed'
const gross = polygonArea(footprint)
const winter = roomSize(roomById.winter)
const kitchen = roomSize(roomById.kitchen)

interface Spec {
  k: string
  v: string
  note?: string
  tbc?: boolean
}

const specs: Spec[] = [
  { k: 'Built-up area', v: `≈ ${gross.toFixed(0)} m² · ≈ ${(gross * 10.764).toFixed(0)} ft²`, note: 'Gross external, this level only. Scaled from furniture symbols — the plan carries no dimensions.' },
  { k: 'Carpet area', v: TBC, tbc: true, note: 'Requires measured internal dimensions.' },
  { k: 'Bedrooms', v: '3', note: 'Master with two windows; all three with closets.' },
  { k: 'Bathrooms', v: '1 + separate WC', note: 'Bathtub, vanity, WC compartment, linen closet.' },
  { k: 'Winter garden', v: `≈ ${fmtM(winter.w)} × ${fmtM(winter.d)}`, note: 'Glazed on three sides. Use as enclosed balcony is an interpretation.' },
  { k: 'Balcony', v: 'Juliet at French doors', note: 'Assumed for an upper-floor apartment — confirm.', tbc: true },
  { k: 'Kitchen', v: `≈ ${fmtM(kitchen.w)} × ${fmtM(kitchen.d)}`, note: 'L-shaped counter, range, double-bowl sink, fridge bay, island with prep sink and 3 seats. Appliance brands to be confirmed.' },
  { k: 'Internal stair', v: 'To an upper level', note: 'Upper level is not shown on the supplied plan.', tbc: true },
  { k: 'Ceiling height', v: TBC, tbc: true, note: `Visualised at ${CEILING.toFixed(2)} m.` },
  { k: 'Flooring & materials', v: TBC, tbc: true, note: 'Visualised as oak, stone and porcelain tile.' },
  { k: 'Doors', v: '1 entry · 5 internal · 1 French pair', note: 'Sizes to be confirmed.' },
  { k: 'Windows', v: '7 + winter garden glazing', note: 'Bedroom three window position unclear on the plan. Sizes to be confirmed.' },
  { k: 'Orientation, structure, services', v: TBC, tbc: true },
]

export function Specs() {
  return (
    <section className="relative z-20 bg-[#0e0e0d] text-white">
      <div className="pointer-events-none absolute -top-[40vh] left-0 h-[40vh] w-full bg-gradient-to-b from-transparent to-[#0e0e0d]" />
      <div className="mx-auto max-w-6xl px-8 py-32 md:px-14">
        <p className="mb-5 text-[10px] uppercase tracking-[0.4em] text-white/50">Specifications</p>
        <h2 className="max-w-3xl text-4xl font-light leading-tight tracking-[-0.01em] md:text-6xl">The residence, in numbers.</h2>
        <p className="mt-6 max-w-xl text-sm leading-relaxed text-white/55">
          Every figure below comes from the supplied floor plan. Where the plan is silent, the value is marked to be confirmed rather than assumed.
        </p>

        <div className="mt-20 grid gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
          {specs.map((s) => (
            <div key={s.k} className="bg-[#0e0e0d] p-7">
              <div className="text-[10px] uppercase tracking-[0.3em] text-white/45">{s.k}</div>
              <div className={`mt-3 text-2xl font-light ${s.tbc ? 'text-[#d8c3a0]' : ''}`}>{s.v}</div>
              {s.note && <p className="mt-3 text-xs leading-relaxed text-white/45">{s.note}</p>}
            </div>
          ))}
        </div>

        <h3 className="mt-28 text-[10px] uppercase tracking-[0.4em] text-white/50">Room schedule · estimated</h3>
        <table className="mt-6 w-full text-left text-sm font-light">
          <thead className="text-[10px] uppercase tracking-[0.25em] text-white/40">
            <tr>
              <th className="py-3 font-normal">Room</th>
              <th className="py-3 font-normal">Width × depth</th>
              <th className="py-3 text-right font-normal">Area</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => {
              const { w, d, area } = roomSize(r)
              return (
                <tr key={r.id} className="border-t border-white/10">
                  <td className="py-3">{r.name}</td>
                  <td className="py-3 text-white/70">
                    {fmtM(w)} × {fmtM(d)}
                  </td>
                  <td className="py-3 text-right text-white/70">≈ {area.toFixed(1)} m²</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p className="mt-6 text-xs text-white/40">
          Centre-line estimates, scaled at 16 px per foot from the bed symbols on the plan (≈ ±5 %). Not for contractual use.
        </p>
        <footer className="mt-32 flex justify-between border-t border-white/10 pt-8 text-[10px] uppercase tracking-[0.3em] text-white/35">
          <span>Residence · Level 3</span>
          <span>Visualisation · not to scale</span>
        </footer>
      </div>
    </section>
  )
}
