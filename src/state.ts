/**
 * Frame-hot state lives in a plain mutable object (not React state) so the
 * camera, door and overlay loops can read it every frame without re-rendering.
 */
export const tour = {
  /** 0..1 raw scroll progress of the tour track */
  target: 0,
  /** 0..1 damped progress actually used by the camera */
  current: 0,
  /** 0..1 how open the front door is */
  doorOpen: 0,
  /** active room id or '' */
  room: '',
  /** tour has been scrolled past (canvas can pause) */
  finished: false,
  /** light bake status: unknown until checked, then none | loading | ready */
  bake: 'unknown' as 'unknown' | 'none' | 'loading' | 'ready',
  /** exterior materials downloaded (gates the loading screen) */
  texturesReady: false,
  /** interior models + bake downloaded, compiled and uploaded (gates walking through the door) */
  interiorReady: false,
  /** 0..100 download progress of the streamed interior */
  loadProgress: 0,
  /** floor under the pointer on the hero tower (0 = none) */
  hoverLevel: 0,
  /** floor the visitor chose (defaults to the modelled residence's level) */
  pickedLevel: 12,
}

export type Tier = 'high' | 'medium' | 'low'

/**
 * Quality tier from the actual GPU, not CPU core count (a 16-thread laptop CPU
 * said nothing about its 4 GB RTX 3050). Override with ?q=low|medium|high.
 */
export function detectTier(): Tier {
  if (typeof window === 'undefined') return 'medium'
  const forced = new URLSearchParams(location.search).get('q')
  if (forced === 'low' || forced === 'medium' || forced === 'high') return forced
  let gpu = ''
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    gpu = (ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '').toLowerCase()
  } catch {
    /* ignore */
  }
  const integrated = /intel|uhd|iris|radeon\(tm\) graphics|vega|apple m1|mali|adreno|powervr|swiftshader|llvmpipe/.test(gpu)
  const highEnd = /rtx (30[6-9]0|40[6-9]0|50[6-9]0)|rx (6[7-9]|7[7-9]|9[07])\d\d/.test(gpu)
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  if (coarse || integrated || cores <= 4 || mem <= 4) return 'low'
  if (highEnd && !gpu.includes('laptop')) return 'high'
  return 'medium'
}
