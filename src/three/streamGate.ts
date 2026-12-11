import { useEffect, useState } from 'react'
import { tour } from '../state'

/**
 * True once the exterior textures have finished downloading. Interior models and
 * the light bake wait for it, so they don't compete for bandwidth with what the
 * loading screen is waiting on.
 */
export function useStreamReady() {
  const [ready, setReady] = useState(tour.texturesReady)
  useEffect(() => {
    if (ready) return
    const id = setInterval(() => tour.texturesReady && setReady(true), 150)
    return () => clearInterval(id)
  }, [ready])
  return ready
}
