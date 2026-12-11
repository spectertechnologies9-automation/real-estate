import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, advance, invalidate } from '@react-three/fiber'
import { AdaptiveResolution } from './three/AdaptiveResolution'
import * as THREE from 'three'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Scene } from './three/Scene'
import { Overlay } from './ui/Overlay'
import { Specs } from './ui/Specs'
import { detectTier, tour } from './state'
import { textureManager, getMaterials } from './three/materials'

gsap.registerPlugin(ScrollTrigger)

// kick off the material textures right away so they download alongside the sky
getMaterials()

// Dev-only: lets automated checks step the scene when the page is not on screen.
if (import.meta.env.DEV) {
  Object.assign(window, {
    __tour: tour,
    __exportBake: async () => {
      const { exportBakeScene } = await import('./three/bakeExport')
      return exportBakeScene((window as unknown as { __scene: THREE.Scene }).__scene)
    },
    __renderAt: (p: number, frames = 3) => {
      tour.target = tour.current = p
      let t = performance.now()
      for (let i = 0; i < frames; i++) advance((t += 16))
      document.body.dataset.debugReady = '1'
    },
  })
}

/**
 * Signals readiness only after every asset has downloaded, every material has
 * compiled and every texture has been uploaded to the GPU — so no room ever
 * hitches or flashes the first time it comes into view.
 */
function ReadySignal({ assetsDone, onReady }: { assetsDone: boolean; onReady: () => void }) {
  const warmed = useRef(false)
  const n = useRef(0)
  useFrame((state) => {
    // reveal as soon as the sky (Suspense) and the materials are in; the interior streams afterwards
    if (!assetsDone) {
      invalidate()
      return
    }
    if (!warmed.current) {
      warmed.current = true
      state.gl.compile(state.scene, state.camera)
      state.scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (!mat) return
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) state.gl.initTexture(v as THREE.Texture)
        }
      })
    }
    n.current++
    if (n.current < 12) invalidate()
    if (n.current === 12) onReady()
  })
  return null
}

export default function App() {
  const tier = useMemo(detectTier, [])
  const maxDpr = Math.min(window.devicePixelRatio, tier === 'high' ? 1.5 : tier === 'medium' ? 1.1 : 0.85)
  const [framesReady, setFramesReady] = useState(false)
  const [texturesReady, setTexturesReady] = useState(false)
  useEffect(() => {
    const id = setInterval(() => tour.texturesReady && setTexturesReady(true), 100)
    return () => clearInterval(id)
  }, [])
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    textureManager.onProgress = (_url, loaded, total) => setProgress((loaded / Math.max(total, 1)) * 100)
  }, [])
  const ready = framesReady
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.85, touchMultiplier: 1.3, smoothWheel: true })
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const st = ScrollTrigger.create({
      trigger: '#tour',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (s) => {
        tour.target = s.progress
        invalidate()
      },
      onLeave: () => {
        tour.finished = true
        setPaused(true)
      },
      onEnterBack: () => {
        tour.finished = false
        setPaused(false)
      },
    })
    // clicking a floor on the hero tower glides the scroll to the dollhouse beat
    const goto = (e: Event) => {
      const p = (e as CustomEvent<number>).detail
      lenis.scrollTo(st.start + p * (st.end - st.start), { duration: 3.2, easing: (t: number) => 1 - Math.pow(1 - t, 3) })
    }
    window.addEventListener('tour:goto', goto)
    if (!ready) lenis.stop()
    else lenis.start()
    return () => {
      window.removeEventListener('tour:goto', goto)
      st.kill()
      gsap.ticker.remove(tick)
      lenis.destroy()
    }
  }, [ready])

  return (
    <>
      <div className="fixed inset-0 bg-[#0e0e0d]">
        <Canvas
          frameloop={import.meta.env.DEV && new URLSearchParams(location.search).has('shot') ? 'never' : paused ? 'never' : 'demand'}
          shadows
          flat
          dpr={maxDpr}
          camera={{ fov: 50, near: 0.05, far: 600, position: [36, 3.2, 40] }}
          gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: import.meta.env.DEV && location.search.includes('shot') }}
          onCreated={({ gl }) => {
            gl.shadowMap.type = THREE.PCFShadowMap
          }}
        >
          {!(import.meta.env.DEV && location.search.includes('shot')) && <AdaptiveResolution max={maxDpr} />}
          <Suspense fallback={null}>
            <Scene tier={tier} />
            <ReadySignal assetsDone={texturesReady} onReady={() => setFramesReady(true)} />
          </Suspense>
        </Canvas>
      </div>

      <Overlay />
      <section id="tour" aria-label="Scroll-controlled tour" style={{ height: '2200vh' }} />
      <Specs />

      <div
        className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e0e0d] text-white transition-opacity duration-[1400ms]"
        style={{ opacity: ready ? 0 : 1, display: import.meta.env.DEV && new URLSearchParams(location.search).has('shot') ? 'none' : undefined }}
      >
        <p className="text-[10px] uppercase tracking-[0.5em] text-white/60">Preparing residence</p>
        <div className="mt-6 h-[1px] w-40 overflow-hidden bg-white/15">
          <div className="h-full bg-white transition-[width] duration-300" style={{ width: `${Math.max(4, progress)}%` }} />
        </div>
        <p className="mt-4 text-[10px] tabular-nums tracking-[0.3em] text-white/40">{Math.round(progress)}%</p>
      </div>
    </>
  )
}
