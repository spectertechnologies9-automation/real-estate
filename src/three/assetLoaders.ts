import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

/**
 * Loaders for host-friendly asset formats (see tools/pack_assets.mjs):
 * plain static hosts and claude.ai artifacts serve .json and .png, not .glb / .hdr.
 */

/** *.glb.json → GLTF. The GLB is carried as base64 inside JSON and parsed in memory. */
export class GlbJsonLoader extends THREE.Loader<GLTF> {
  load(url: string, onLoad: (g: GLTF) => void, _onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const full = this.manager.resolveURL(this.path + url)
    this.manager.itemStart(full)
    fetch(full)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${full}`)
        return r.json()
      })
      .then((j: { format: string; data: string }) => {
        const bin = Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0))
        new GLTFLoader(this.manager).parse(
          bin.buffer,
          '',
          (g) => {
            onLoad(g)
            this.manager.itemEnd(full)
          },
          (e) => {
            onError?.(e)
            this.manager.itemError(full)
            this.manager.itemEnd(full)
          },
        )
      })
      .catch((e) => {
        onError?.(e)
        this.manager.itemError(full)
        this.manager.itemEnd(full)
      })
  }
}

/**
 * sqrt-encoded PNG → linear HDR DataTexture (HalfFloat, linear-filterable in WebGL2).
 * Range is fixed per asset by the encoder: value = stored² × range.
 */
export class PngHdrLoader extends THREE.Loader<THREE.DataTexture> {
  static RANGES: Record<string, number> = { sky: 8, lightmap: 6 }

  load(url: string, onLoad: (t: THREE.DataTexture) => void, _onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const full = this.manager.resolveURL(this.path + url)
    const range = Object.entries(PngHdrLoader.RANGES).find(([k]) => url.includes(k))?.[1] ?? 8
    this.manager.itemStart(full)
    fetch(full)
      .then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${full}`)
        return r.blob()
      })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then((bmp) => {
        const { width: w, height: h } = bmp
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const g = c.getContext('2d', { willReadFrequently: true })!
        g.drawImage(bmp, 0, 0)
        const src = g.getImageData(0, 0, w, h).data
        // decode table: 256 entries, stored² × range, pre-converted to half floats
        const lut = new Uint16Array(256)
        for (let i = 0; i < 256; i++) lut[i] = THREE.DataUtils.toHalfFloat((i / 255) ** 2 * range)
        const one = THREE.DataUtils.toHalfFloat(1)
        const data = new Uint16Array(w * h * 4)
        // rows stay top-first, exactly like three's HDRLoader output; orientation is
        // then chosen per use with texture.flipY (sky: true, lightmap UVs: false)
        for (let i = 0; i < w * h * 4; i += 4) {
          data[i] = lut[src[i]]
          data[i + 1] = lut[src[i + 1]]
          data[i + 2] = lut[src[i + 2]]
          data[i + 3] = one
        }
        const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType)
        t.colorSpace = THREE.LinearSRGBColorSpace
        t.minFilter = THREE.LinearFilter
        t.magFilter = THREE.LinearFilter
        t.generateMipmaps = false
        t.flipY = true // HDRLoader default; BakedInterior overrides to false for lightmap UVs
        t.needsUpdate = true
        onLoad(t)
        this.manager.itemEnd(full)
      })
      .catch((e) => {
        onError?.(e)
        this.manager.itemError(full)
        this.manager.itemEnd(full)
      })
  }
}
