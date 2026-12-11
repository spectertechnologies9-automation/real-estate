import { Suspense, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useLoader, useThree, invalidate } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { PngHdrLoader } from './assetLoaders'
import { getMaterials, type Materials } from './materials'
import { tour } from '../state'
import { useStreamReady } from './streamGate'
import { isBakeTarget } from './bakeRule'

/**
 * Global illumination baked in Blender Cycles (tools/bake_lightmap.py).
 *
 * Baked surfaces take ALL of their diffuse light (sun + sky + bounces) from the
 * lightmap; live lighting only adds view-dependent reflections and sun
 * highlights, so wood and marble still glint as the camera moves.
 */

const BASE = 'assets/bake/'

/** Blender's diffuse bake stores E/π; three expects irradiance E. */
const BAKE_TO_IRRADIANCE = Math.PI

function bakedVariant(src: THREE.Material, lightMap: THREE.Texture, intensity: number) {
  const m = src.clone() as THREE.MeshStandardMaterial
  m.lightMap = lightMap
  m.lightMapIntensity = intensity
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        #ifdef USE_LIGHTMAP
          // baked GI replaces ambient / hemisphere / sky-probe diffuse
          irradiance = vec3( 0.0 );
          iblIrradiance = texture2D( lightMap, vLightMapUv ).rgb * lightMapIntensity;
        #endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #ifdef USE_LIGHTMAP
          reflectedLight.directDiffuse = vec3( 0.0 ); // sun diffuse is in the bake
        #endif`,
      )
  }
  m.customProgramCacheKey = () => 'baked-gi-v1'
  return m
}

function BakedScene({ intensity }: { intensity: number }) {
  const M = getMaterials()
  const { scene: live } = useThree()
  const gltf = useGLTF(`${BASE}interior_baked.glb`, false, true)
  const lightMap = useLoader(PngHdrLoader, `${BASE}lightmap.png`)

  const baked = useMemo(() => {
    lightMap.channel = 1
    lightMap.flipY = false
    lightMap.generateMipmaps = false
    lightMap.minFilter = THREE.LinearFilter
    lightMap.magFilter = THREE.LinearFilter
    lightMap.needsUpdate = true
    const variants = new Map<string, THREE.Material>()
    const root = gltf.scene.clone(true)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const key = ((mesh.material as THREE.Material).name || '').split('.')[0] as keyof Materials
      const src = M[key]
      if (!src) {
        console.warn('[bake] unknown material', key)
        return
      }
      if (!variants.has(key)) variants.set(key, bakedVariant(src, lightMap, intensity * BAKE_TO_IRRADIANCE))
      mesh.material = variants.get(key)!
      mesh.userData.key = key
      mesh.userData.baked = true
      mesh.receiveShadow = true // live shadows still gate the sun's specular highlight
      mesh.castShadow = true
    })
    return root
  }, [gltf, lightMap, M, intensity])

  // hide the live-generated twins of everything that was baked, and pre-compile
  // the baked materials so they never hitch or flash on first sight
  const { gl, camera } = useThree()
  useEffect(() => {
    gl.initTexture(lightMap)
    gl.compile(baked, camera)
    tour.bake = 'ready'
  }, [gl, camera, baked, lightMap])
  useEffect(() => {
    const hidden: THREE.Object3D[] = []
    live.updateMatrixWorld(true)
    live.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && isBakeTarget(mesh) && !isUnder(mesh, baked)) {
        mesh.visible = false
        hidden.push(mesh)
      }
    })
    invalidate()
    return () => hidden.forEach((h) => (h.visible = true))
  }, [live, baked])

  return <primitive object={baked} />
}

function isUnder(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true
  return false
}

/** Loads the bake if one has been published to /assets/bake; otherwise renders nothing (live lighting stays). */
export function BakedInterior({ intensity = 1.85 }: { intensity?: number }) {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    if (new URLSearchParams(location.search).has('nobake')) {
      tour.bake = 'none'
      return
    }
    fetch(`${BASE}bake_report.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        tour.bake = j ? 'loading' : 'none'
        setAvailable(!!j)
      })
      .catch(() => {
        tour.bake = 'none'
        setAvailable(false)
      })
  }, [])
  const streamReady = useStreamReady()
  return available && streamReady ? (
    <Suspense fallback={null}>
      <BakedScene intensity={intensity} />
    </Suspense>
  ) : null
}
