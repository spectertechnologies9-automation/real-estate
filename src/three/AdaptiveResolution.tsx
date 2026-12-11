import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

/**
 * Adaptive render resolution that only measures frames rendered back-to-back
 * while the camera is moving. (An fps monitor would misread render-on-demand
 * idle time as a slow GPU and drop resolution after every pause.)
 */
export function AdaptiveResolution({ min = 0.6, max }: { min?: number; max: number }) {
  const acc = useRef({ t: 0, n: 0 })
  useFrame((state, dt) => {
    // a gap means the loop was idle: discard, it says nothing about GPU speed
    if (dt > 0.1 || dt <= 0) {
      acc.current = { t: 0, n: 0 }
      return
    }
    const a = acc.current
    a.t += dt
    a.n++
    if (a.n < 45) return
    const avg = a.t / a.n
    const dpr = state.viewport.dpr
    if (avg > 1 / 40 && dpr > min) state.setDpr(Math.max(min, +(dpr - 0.15).toFixed(2)))
    else if (avg < 1 / 57 && dpr < max) state.setDpr(Math.min(max, +(dpr + 0.1).toFixed(2)))
    acc.current = { t: 0, n: 0 }
  })
  return null
}
