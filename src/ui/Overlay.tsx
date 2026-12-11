import { useEffect, useRef, useState } from 'react'
import { fmtFt, fmtM, polygonArea, footprint, roomById, roomSize, rooms } from '../data/floorplan'
import { tour } from '../state'
import { kfProgress } from '../three/cameraPath'

const est = polygonArea(footprint)

/** Reads frame-hot state via rAF and only re-renders when the active room changes. */
export function Overlay() {
  const [room, setRoom] = useState('hero')
  const heroRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const cueRef = useRef<HTMLDivElement>(null)
  const waitRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    let last = ''
    const loop = () => {
      const p = tour.current
      const r = p < 0.012 ? 'hero' : tour.room
      if (r !== last) {
        last = r
        setRoom(r)
      }
      if (heroRef.current) {
        const o = Math.max(0, 1 - p / 0.03)
        heroRef.current.style.opacity = String(o)
        heroRef.current.style.transform = `translateY(${(1 - o) * -24}px)`
        heroRef.current.style.visibility = o <= 0.001 ? 'hidden' : 'visible'
      }
      if (cueRef.current) cueRef.current.style.opacity = String(Math.max(0, 1 - p / 0.006))
      if (barRef.current) barRef.current.style.transform = `scaleY(${p})`
      if (waitRef.current) {
        const waiting = !tour.interiorReady && tour.target > kfProgress[3]
        waitRef.current.style.opacity = waiting ? '1' : '0'
        if (waiting) waitRef.current.textContent = `Preparing interior · ${Math.round(tour.loadProgress)}%`
      }
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="pointer-events-none fixed inset-0 z-10 isolate select-none text-white">
      {/* Scene 1 — hero */}
      <div ref={heroRef} className="absolute inset-0 flex flex-col justify-between p-8 md:p-14 will-change-transform">
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/45 via-black/15 to-transparent md:from-black/35" />
        <header className="flex items-center justify-between text-[11px] uppercase tracking-[0.32em] text-white/80">
          <span>Residence · Level 3</span>
          <span className="hidden md:block">Name &amp; location to be confirmed</span>
        </header>
        <div className="max-w-3xl">
          <p className="mb-5 text-[11px] uppercase tracking-[0.4em] text-white/70">A three-bedroom residence</p>
          <h1 className="text-5xl font-light leading-[1.02] tracking-[-0.02em] md:text-[5.6rem]">
            Light from
            <br />
            three directions.
          </h1>
          <div className="mt-10 flex flex-wrap gap-x-10 gap-y-3 text-sm text-white/85">
            <Stat k="Bedrooms" v="3" />
            <Stat k="Bathroom" v="1 + separate WC" />
            <Stat k="Gross area" v={`≈ ${Math.round(est)} m²`} sub="estimated" />
            <Stat k="Winter garden" v="Glazed · 3 sides" />
          </div>
        </div>
        <div ref={cueRef} className="flex items-center gap-3 text-[11px] uppercase tracking-[0.32em] text-white/80">
          <span className="relative block h-9 w-[1px] overflow-hidden bg-white/25">
            <span className="absolute inset-x-0 top-0 h-3 animate-[cue_2.2s_ease-in-out_infinite] bg-white" />
          </span>
          Scroll to enter
        </div>
      </div>

      {/* progress spine */}
      <div className="absolute right-6 top-1/2 hidden h-40 w-[1px] -translate-y-1/2 bg-white/20 md:block">
        <div ref={barRef} className="h-full w-full origin-top bg-white" style={{ transform: 'scaleY(0)' }} />
      </div>

      <RoomCard id={room} />

      {/* shown only if the visitor reaches the front door before the interior has streamed in */}
      <div
        ref={waitRef}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 rounded-full bg-black/35 px-5 py-2 text-[11px] uppercase tracking-[0.25em] text-white/85 backdrop-blur-md transition-opacity duration-500"
        style={{ opacity: 0 }}
      />
    </div>
  )
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.3em] text-white/55">{k}</div>
      <div className="mt-1 text-lg font-light">
        {v} {sub && <span className="text-[10px] uppercase tracking-[0.2em] text-white/50">{sub}</span>}
      </div>
    </div>
  )
}

function RoomCard({ id }: { id: string }) {
  const [shown, setShown] = useState(id)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(false)
    const t = setTimeout(() => {
      setShown(id)
      setVisible(!!id && id !== 'hero')
    }, 320)
    return () => clearTimeout(t)
  }, [id])

  const r = roomById[shown]
  const content =
    shown === 'arrival' ? (
      <>
        <Eyebrow>Level 3 · Gallery</Eyebrow>
        <h2 className="text-4xl font-light tracking-[-0.01em] md:text-5xl">Your front door</h2>
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/75">
          Reached from an open-air gallery linked to the lift core. Building arrangement is a visualisation assumption.
        </p>
      </>
    ) : r ? (
      <>
        <Eyebrow>
          {String(rooms.indexOf(r) + 1).padStart(2, '0')} / {String(rooms.length).padStart(2, '0')}
        </Eyebrow>
        <h2 className="text-4xl font-light tracking-[-0.01em] md:text-5xl">{r.name}</h2>
        <Dims id={r.id} />
        <ul className="mt-5 space-y-1.5 text-sm text-white/80">
          {r.features.map((f) => (
            <li key={f} className="flex gap-3">
              <span className="mt-[9px] block h-[1px] w-3 shrink-0 bg-white/50" />
              {f}
            </li>
          ))}
        </ul>
        {r.note && <p className="mt-4 text-[11px] italic text-white/55">{r.note}</p>}
      </>
    ) : null

  return (
    <div
      className="absolute bottom-8 left-8 max-w-md transition-all duration-700 ease-out md:bottom-14 md:left-14"
      style={{ opacity: visible ? 1 : 0, transform: `translateY(${visible ? 0 : 16}px)`, filter: `blur(${visible ? 0 : 6}px)` }}
    >
      <div className="rounded-sm bg-black/25 p-6 backdrop-blur-md md:p-8">{content}</div>
    </div>
  )
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-[10px] uppercase tracking-[0.4em] text-white/60">{children}</p>
}

function Dims({ id }: { id: string }) {
  const r = roomById[id]
  const { w, d, area } = roomSize(r)
  return (
    <div className="mt-4 flex items-baseline gap-4 font-light">
      <span className="text-xl">
        {fmtM(w)} × {fmtM(d)}
      </span>
      <span className="text-sm text-white/65">
        {fmtFt(w)} × {fmtFt(d)} · ≈ {area.toFixed(1)} m²
      </span>
      <span className="rounded-full border border-white/30 px-2 py-[1px] text-[9px] uppercase tracking-[0.2em] text-white/70">est.</span>
    </div>
  )
}
