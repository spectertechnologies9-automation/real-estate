import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, useLoader } from '@react-three/fiber'
import { PngHdrLoader } from './assetLoaders'
import { Environment, useProgress } from '@react-three/drei'
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, SMAA } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Apartment } from './Apartment'
import { Building } from './Building'
import { Furniture, Details } from './Furniture'
import { BakedInterior } from './BakedInterior'
import { exposureEffect } from './ExposureEffect'
import { sample, kfProgress } from './cameraPath'
import { tour, type Tier } from '../state'
import { FLOOR_Y } from '../data/floorplan'

// sun direction measured from the HDRI's brightest pixel (u 0.595, elevation 47.9°)
const SUN = (() => {
  const phi = (0.5950927734375 - 0.5) * Math.PI * 2
  const el = THREE.MathUtils.degToRad(47.856)
  return new THREE.Vector3(Math.cos(phi) * Math.cos(el), Math.sin(el), Math.sin(phi) * Math.cos(el)).multiplyScalar(36)
})()
const TARGET = new THREE.Vector3(8.5, FLOOR_Y, 4)

function CameraRig() {
  const { camera, size } = useThree()
  const pos = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const smoothLook = useRef<THREE.Vector3 | null>(null)

  useFrame((state, rawDt) => {
    const dt = THREE.MathUtils.clamp(rawDt, 0, 1 / 20)
    const prevDoor = tour.doorOpen
    // critically-damped follow of the scroll target: fast scrolls glide instead of jump
    // the camera waits on the gallery until the interior has streamed in
    const goal = tour.interiorReady ? tour.target : Math.min(tour.target, kfProgress[4])
    tour.current = THREE.MathUtils.damp(tour.current, goal, 4.2, dt)
    if (Math.abs(tour.current - goal) < 2e-5) tour.current = goal
    const { hfov, room } = sample(tour.current, pos, look)
    tour.room = room

    // second-order smoothing on the look target removes residual rotational jerk
    if (!Number.isFinite(tour.current)) tour.current = tour.target
    if (!smoothLook.current || !(smoothLook.current.distanceTo(look) <= 3)) smoothLook.current = look.clone()
    smoothLook.current.lerp(look, 1 - Math.exp(-12 * dt))
    if (import.meta.env.DEV) Object.assign(window, { __cam: camera, __look: smoothLook.current, __scene: state.scene, __gl: state.gl })

    camera.position.copy(pos)
    camera.lookAt(smoothLook.current)

    // keep horizontal FOV constant across aspect ratios (portrait phones get taller FOV)
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    const v = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfov) / 2) / aspect))
    const fov = Math.min(v, 100)
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov
      cam.updateProjectionMatrix()
    }

    // front door opens as the camera walks up the gallery
    const a = kfProgress[4]
    const b = kfProgress[5]
    const d = THREE.MathUtils.clamp((tour.current - a) / (b - a), 0, 1)
    tour.doorOpen = d * d * (3 - 2 * d)

    // photographic auto-exposure: open up ~1 stop as the camera crosses the threshold,
    // the way an interior photographer exposes for the room, not the sky
    const e0 = kfProgress[5]
    const e1 = kfProgress[7]
    const k = THREE.MathUtils.clamp((tour.current - e0) / (e1 - e0), 0, 1)
    const inside = k * k * (3 - 2 * k)
    exposureEffect.exposure = 1 + inside * (tour.bake === 'ready' ? 0.4 : 0.95)

    // shadows are static except while the front door swings
    if (tour.doorOpen !== prevDoor) state.gl.shadowMap.needsUpdate = true

    // keep rendering only while something is still moving (frameloop="demand")
    const settling = tour.current !== goal || smoothLook.current.distanceToSquared(look) > 1e-8
    if (settling) state.invalidate()
  })
  return null
}

/**
 * When every streamed interior asset has arrived (models, bake), compile all
 * materials and upload all textures in one go, then open the front door.
 */
function InteriorWarmup() {
  const { gl, scene, camera, invalidate } = useThree()
  const { active, progress } = useProgress()
  const done = useRef(false)
  useEffect(() => {
    tour.loadProgress = progress
  }, [progress])
  useEffect(() => {
    const id = setInterval(() => {
      if (done.current || active || progress < 100) return
      if (tour.bake === 'unknown' || tour.bake === 'loading') return
      done.current = true
      gl.compile(scene, camera)
      scene.traverse((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
        if (!mat) return
        for (const m of Array.isArray(mat) ? mat : [mat])
          for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) gl.initTexture(v as THREE.Texture)
      })
      tour.interiorReady = true
      invalidate()
    }, 250)
    return () => clearInterval(id)
  }, [active, progress, gl, scene, camera, invalidate])
  return null
}

function Sun({ tier }: { tier: Tier }) {
  const ref = useRef<THREE.DirectionalLight>(null)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const l = ref.current!
    l.target.position.copy(TARGET)
    l.target.updateMatrixWorld()
    const c = l.shadow.camera as THREE.OrthographicCamera
    c.left = -17
    c.right = 17
    c.top = 17
    c.bottom = -17
    c.near = 1
    c.far = 90
    c.updateProjectionMatrix()
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  const map = tier === 'low' ? 1024 : 2048
  return (
    <directionalLight
      ref={ref}
      position={TARGET.clone().add(SUN)}
      intensity={3.4}
      color="#fff1de"
      castShadow
      shadow-mapSize={[map, map]}
      shadow-bias={-0.0003}
      shadow-normalBias={0.03}
    />
  )
}

/** photographed sky (sqrt-encoded PNG → HDR), used as background and image-based light */
function SkyEnvironment() {
  const sky = useLoader(PngHdrLoader, 'assets/hdri/sky_2k.png')
  sky.mapping = THREE.EquirectangularReflectionMapping
  return <Environment map={sky} background environmentIntensity={1.15} backgroundIntensity={1.0} />
}

export function Scene({ tier }: { tier: Tier }) {
  return (
    <>
            <fog attach="fog" args={['#cdd6dc', 70, 240]} />
      {/* real photographed sky (Poly Haven HDRI, CC0): lights the scene and is visible through every window */}
      <SkyEnvironment />
      <hemisphereLight args={['#e4ecf2', '#d9cfc0', 0.55]} />
      <Sun tier={tier} />

      <Building />
      <Apartment />
      <Furniture />
      <Details />
      <BakedInterior />
      <InteriorWarmup />
      <CameraRig />

      {tier !== 'low' ? (
        <EffectComposer multisampling={0}>
          {tier === 'high' ? <N8AO halfRes quality="performance" aoRadius={0.7} intensity={2.2} distanceFalloff={0.6} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={0.92} intensity={0.3} levels={5} />
          <primitive object={exposureEffect} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <Vignette offset={0.25} darkness={0.45} />
          <SMAA />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0}>
          <primitive object={exposureEffect} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
    </>
  )
}
