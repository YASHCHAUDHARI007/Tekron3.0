import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { travelAudio } from '../audio/travelAudio'
import { useApp } from '../store/useApp'
import Hangar from './Hangar'
import Portal, { PORTAL_POS } from './Portal'
import { HOVER, rig } from './rig'
import Ship, { ModelBoundary } from './Ship'
import Tunnel from './Tunnel'

const v = new THREE.Vector3()
const look = new THREE.Vector3()
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const mix = (out: THREE.Vector3, p: THREE.Vector3, q: THREE.Vector3, t: number) => out.copy(p).lerp(q, t)

// Three framings blended by rig.zoom (hub -> era) and rig.chase (-> behind the ship).
function CameraRig() {
  useFrame((s) => {
    const cam = s.camera as THREE.PerspectiveCamera
    const t = s.clock.elapsedTime
    const portrait = s.size.width < s.size.height
    const sy = HOVER + rig.lift
    // hub: high three-quarter view, ship in front, portal looming behind
    if (portrait) {
      a.set(3.6, 5.2, 19 + Math.sin(t * 0.12) * 0.4)
      look.set(-1.2, 2.2, -8)
    } else {
      a.set(5.2, 3.3, 11.5 + Math.sin(t * 0.12) * 0.4)
      look.set(-2.4, 2.3, -10)
    }
    // era select: low hero angle under the ship
    if (portrait) b.set(2.4, 0.9, 15.5)
    else b.set(4.6, 0.75, 11.5)
    mix(v, a, b, rig.zoom)
    const lookE = portrait ? b.set(-0.6, 4.2, -12) : b.set(-1.4, 3.5, -12)
    look.lerp(lookE, rig.zoom)
    // chase: behind and slightly below the ship
    // one continuous chase framing, rear three-quarter; push > 0 closes in on the exit, push < 0 pulls back for hyper
    const back = 8.5 - rig.push * 3.2
    a.set(rig.camX + Math.sin(t * 0.7) * 0.35, sy + 1.25 + rig.camY + Math.max(rig.push, 0) * 2.0, rig.shipZ + back * (portrait ? 1.35 : 1))
    v.lerp(a, rig.chase)
    look.lerp(b.set(0, sy + 0.55 + Math.max(rig.push, 0) * 2.6, rig.shipZ - 14), rig.chase) // push: look over the hull at the exit
    // homecoming: low beside the pad, eyes between the portal and the ship, easing into the hub view as it lands
    if (rig.dock > 0) {
      v.lerp(portrait ? a.set(1.6, 1.0, 20) : a.set(4.8, 1.2, 13.5), rig.dock)
      a.set(rig.shipX, sy + 0.7, rig.shipZ).lerp(b.set(0, 5.2, -28), 0.4)
      look.lerp(a, rig.dock)
    }
    // rumble: summed sines, not random, so it reads as a vibration rather than noise
    const sh = rig.shake * 0.12
    v.x += (Math.sin(t * 37) + Math.sin(t * 23.1)) * sh
    v.y += (Math.sin(t * 41.3) + Math.sin(t * 19.7)) * sh
    cam.position.copy(v)
    cam.lookAt(look)
    cam.rotateZ((rig.bank + rig.roll * rig.warp) * 0.5 * rig.chase) // camera leans with the ship's bank
    if (cam.fov !== rig.fov) {
      cam.fov = rig.fov
      cam.updateProjectionMatrix()
    }
  })
  return null
}

// The voyage's sound swells as the ship nears the black portal and lasts until the era takes over. Nothing on the way home.
function Sound() {
  useFrame(() => {
    const near = rig.dock > 0 ? 0 : Math.min(1, Math.max(0, (-rig.shipZ - 8) / 24))
    travelAudio.frame(Math.max(rig.warp, near), rig.speed, rig.exit)
  })
  return null
}

function Lights() {
  const key = useRef<THREE.DirectionalLight>(null)
  const top = useRef<THREE.DirectionalLight>(null)
  const portal = useRef<THREE.PointLight>(null)
  const tunnel = useRef<THREE.DirectionalLight>(null)
  const rim = useRef<THREE.DirectionalLight>(null)
  useFrame(() => {
    tunnel.current!.intensity = rig.warp * (2.0 + rig.throttle * 0.3)
    rim.current!.intensity = rig.warp * 5.5
    const lab = rig.warp < 0.5 ? 1 : 0
    top.current!.intensity = 1.5 * (1 - 0.6 * rig.dim) * lab
    key.current!.intensity = 0.9 * (1 - 0.5 * rig.dim) * lab
    portal.current!.intensity = rig.portal * rig.portal * 420 * lab
  })
  return (
    <>
      <hemisphereLight args={['#aab4c8', '#000000', 0.18]} />
      <directionalLight ref={top} position={[0, 14, 2]} color="#eef3ff" />
      <directionalLight ref={key} position={[-8, 6, 12]} color="#dfe5f0" />
      {/* rim behind and above the ship, toward the camera */}
      <spotLight position={[0, 10, -14]} angle={0.45} penumbra={1} intensity={160} distance={40} color="#f2f5ff" />
      {/* tunnel key: the black void has no fixtures, so the hull needs its own cool light */}
      <directionalLight ref={tunnel} position={[6, 8, -6]} color="#dbe4ff" intensity={0} />
      {/* cold rim from far ahead: traces the black hull's silhouette against the void */}
      <directionalLight ref={rim} position={[-4, 5, -30]} color="#f4f7ff" intensity={0} />
      <pointLight ref={portal} position={[0, 6, -27]} distance={45} decay={2} color="#e6ecff" />
    </>
  )
}

// The ripple of light a ship throws off the portal's rim on its way through.
function RimWave() {
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
uniform float uK; varying vec2 vP;
void main(){
  float r = length(vP), d = r - mix(0.26, 0.96, uK);
  float edge = smoothstep(0.02, 0.0, abs(d)), tail = smoothstep(-0.2, 0.0, d) * step(d, 0.0);
  float k = (edge * 5.0 + tail * tail * 1.1) * (1.0 - uK);
  gl_FragColor = vec4(vec3(0.9, 0.94, 1.0) * k, 1.0);
}`,
  }), [])
  useEffect(() => () => mat.dispose(), [mat])
  useFrame(() => {
    mesh.current!.visible = rig.wave > 0.001 && rig.wave < 0.999
    mat.uniforms.uK.value = rig.wave
  })
  return <mesh ref={mesh} material={mat} position={[PORTAL_POS[0], PORTAL_POS[1], PORTAL_POS[2] + 0.9]} scale={26}><planeGeometry /></mesh>
}

function Post() {
  return (
    <EffectComposer multisampling={2}>
      <Bloom luminanceThreshold={0.92} luminanceSmoothing={0.08} intensity={0.75} mipmapBlur />
      <Vignette offset={0.32} darkness={0.75} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}

// Mounts once everything above it in the Suspense has loaded; flags ready after two drawn frames, so the preloader
// lifts onto a rendered hangar, not a blank canvas mid shader compile.
function Ready() {
  const n = useRef(0)
  useFrame(() => {
    if (++n.current === 2) useApp.getState().set({ ready: true })
  })
  return null
}

export default function Lab({ frameloop }: { frameloop: 'always' | 'never' }) {
  const [dpr, setDpr] = useState(1.5)
  return (
    <Canvas
      frameloop={frameloop}
      dpr={[1, dpr]}
      camera={{ fov: 40, near: 0.1, far: 320, position: [7, 4.4, 15] }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onCreated={(st) => {
        st.gl.toneMappingExposure = 1.1
        st.gl.localClippingEnabled = true // the ship is cut at the portal's face (portalClip.ts)
        if (import.meta.env.DEV) Object.assign(window, { __r3f: st })
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.5)} />
      <color attach="background" args={['#000000']} />
      <fogExp2 attach="fog" args={['#030405', 0.012]} />
      <Lights />
      <Suspense fallback={null}>
        {/* dark studio IBL: linear overhead strips and cool silver side bounce so bevels catch light */}
        <Environment resolution={256} frames={1}>
          {[-14, -6, 2, 10].map((z) => (
            <Lightformer key={z} form="rect" intensity={5} color="#ffffff" position={[0, 10, z]} rotation-x={Math.PI / 2} scale={[18, 0.6, 1]} />
          ))}
          <Lightformer form="rect" intensity={1.4} color="#c9d3e6" position={[-12, 4, 0]} rotation-y={Math.PI / 2} scale={[20, 6, 1]} />
          <Lightformer form="rect" intensity={1.1} color="#c9d3e6" position={[12, 4, 0]} rotation-y={-Math.PI / 2} scale={[20, 6, 1]} />
          <Lightformer form="ring" intensity={2.5} color="#ffffff" position={[0, 5, -22]} scale={6} />
        </Environment>
        <ModelBoundary name="lab_chamber.glb"><Hangar /></ModelBoundary>
        <ModelBoundary name="black_portal.glb"><Portal /></ModelBoundary>
        <RimWave />
        <Ship />
        <Tunnel />
        <Ready />
      </Suspense>
      <CameraRig />
      <Sound />
      <Post />
    </Canvas>
  )
}
