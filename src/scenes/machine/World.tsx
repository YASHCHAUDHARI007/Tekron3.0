import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import type { Rig } from './rig'

const MODEL = '/models/ship.glb'
const DOOR_OPEN = (125 * Math.PI) / 180

/* ---------- sky ---------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `
    varying vec3 vD;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
    void main(){
      float y = vD.y;
      vec3 c = mix(vec3(0.66,0.34,0.49), vec3(1.0,0.62,0.42), smoothstep(0.0,0.05,y));
      c = mix(c, vec3(0.45,0.2,0.55), smoothstep(0.04,0.28,y));
      c = mix(c, vec3(0.1,0.12,0.40), smoothstep(0.2,0.6,y));
      c = mix(c, vec3(0.03,0.04,0.16), smoothstep(0.5,1.0,y));
      float sun = pow(max(dot(vD, normalize(vec3(-0.25,0.03,-1.0))),0.0), 90.0);
      c += vec3(1.0,0.7,0.4)*sun*0.9 + vec3(1.0,0.5,0.35)*pow(max(dot(vD, normalize(vec3(-0.25,0.03,-1.0))),0.0), 8.0)*0.25;
      vec3 sp = floor(vD*260.0);
      c += step(0.9972, h(sp)) * smoothstep(0.3,0.6,y) * 0.8;
      gl_FragColor = vec4(c,1.);
    }`,
})

/* ---------- city skyline: instanced boxes, windows from world position ---------- */
const cityMat = new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `
    varying vec3 vW; varying vec3 vN;
    void main(){
      vec4 w = modelMatrix * instanceMatrix * vec4(position,1.);
      vW = w.xyz; vN = normal;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vW; varying vec3 vN;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    void main(){
      vec2 g = vec2((vW.x + vW.z)*0.8, vW.y*0.5);
      vec2 cell = floor(g); vec2 f = fract(g);
      float win = step(0.22,f.x)*step(f.x,0.78)*step(0.25,f.y)*step(f.y,0.75);
      float lit = step(0.64, h(cell));
      float side = 1.0 - step(0.7, vN.y);
      vec3 wc = mix(vec3(1.0,0.78,0.45), vec3(0.45,0.85,1.0), step(0.8, h(cell+3.3)));
      vec3 c = vec3(0.07,0.07,0.2) + vec3(0.18,0.08,0.2) * smoothstep(60.0, 0.0, vW.y) * 0.5;
      c += side*win*lit*wc*0.95;
      float d = distance(vW, cameraPosition);
      c = mix(c, vec3(0.66,0.34,0.49), 1.0 - exp(-pow(d*0.0028, 2.0)));
      gl_FragColor = vec4(c,1.);
    }`,
})

function City() {
  const ref = useRef<THREE.InstancedMesh>(null)
  useEffect(() => {
    const m = ref.current!
    const o = new THREE.Object3D()
    let s = 7
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 300; i++) {
      const a = (-0.95 + 1.9 * r()) * 1 // radians off -Z
      const rad = 300 + r() * 170
      const h = 10 + Math.pow(r(), 2.4) * 85
      const w = 10 + r() * 20
      o.position.set(Math.sin(a) * rad, h / 2 - 1, -Math.cos(a) * rad)
      o.scale.set(w, h, w * (0.8 + r() * 0.6))
      o.rotation.y = r() * 0.4
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }, [])
  return <instancedMesh ref={ref} args={[undefined, undefined, 300]} material={cityMat} frustumCulled={false}><boxGeometry /></instancedMesh>
}

/* ---------- landing pad ---------- */
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.25, 'rgba(255,255,255,.55)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

function Pad() {
  const tex = useMemo(glowTexture, [])
  const lights = useMemo(() => {
    const pts: number[] = []
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      pts.push(Math.cos(a) * 21.2, 0.25, Math.sin(a) * 21.2)
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2
      pts.push(Math.cos(a) * 14, 0.12, Math.sin(a) * 14)
    }
    return new Float32Array(pts)
  }, [])
  const mat = useRef<THREE.PointsMaterial>(null)
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = 0.75 + 0.25 * Math.sin(clock.elapsedTime * 2.2)
  })
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.6}>
        <circleGeometry args={[800, 48]} />
        <meshStandardMaterial color="#0d1038" roughness={0.9} />
      </mesh>
      <mesh position-y={-0.3}>
        <cylinderGeometry args={[23, 24, 0.6, 64]} />
        <meshStandardMaterial color="#1b1f58" metalness={0.5} roughness={0.55} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[21.6, 22.6, 96]} />
        <meshStandardMaterial color="#f2c14e" metalness={1} roughness={0.3} emissive="#f2c14e" emissiveIntensity={0.15} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[13.6, 14, 96]} />
        <meshBasicMaterial color="#5ce1ff" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[7.2, 7.5, 96]} />
        <meshBasicMaterial color="#f2c14e" />
      </mesh>
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lights, 3]} />
        </bufferGeometry>
        <pointsMaterial ref={mat} map={tex} color="#7be8ff" size={1.4} sizeAttenuation transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  )
}

/* ---------- engine flame ---------- */
const flameMat = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uT;
      void main(){
        float k = 1.0 - vUv.y;
        float flick = 0.85 + 0.15*sin(uT*60.0 + vUv.y*18.0);
        vec3 c = mix(vec3(0.2,0.75,1.0), vec3(1.0), pow(k,3.0));
        gl_FragColor = vec4(c, pow(k,1.4)*flick);
      }`,
  })

/* ---------- ship ---------- */
function ShipModel({ rig, onReady }: { rig: Rig; onReady: () => void }) {
  const { scene } = useGLTF(MODEL)
  const root = useRef<THREE.Group>(null)
  const flames = useRef<THREE.Mesh[]>([])
  const glow = useRef<THREE.PointLight>(null)
  const mats = useMemo(() => [flameMat(), flameMat()], [])
  const flameGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.02, 0.5, 1, 20, 1, true)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0, 0.5)
    return g
  }, [])

  const model = useMemo(() => {
    // centre and scale by bounding box so any dropped-in GLB renders at the same size on the pad
    const m = scene.clone(true)
    const box = new THREE.Box3().setFromObject(m)
    const size = box.getSize(new THREE.Vector3())
    const c = box.getCenter(new THREE.Vector3())
    const s = 13 / Math.max(size.x, size.z)
    m.scale.setScalar(s)
    m.position.set(-c.x * s, -box.min.y * s, -c.z * s)
    const wrap = new THREE.Group()
    wrap.add(m)
    wrap.updateMatrixWorld(true)
    m.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mm = mesh.material as THREE.MeshStandardMaterial
      if (mm.name === 'Canopy') {
        mm.transparent = true
        mm.opacity = 0.72
        mm.depthWrite = false
      }
      mm.envMapIntensity = 1.2
    })
    const nb = new THREE.Box3().setFromObject(wrap)
    const door = m.getObjectByName('Door') ?? null
    const eng = ['Engine_L', 'Engine_R'].map((n) => m.getObjectByName(n))
    const engines = eng.map((e, i) =>
      e ? e.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3((i ? 1 : -1) * size.x * s * 0.22, (nb.max.y + nb.min.y) / 2 * 0.8, nb.max.z),
    )
    rig.info = {
      length: nb.max.z - nb.min.z,
      stern: nb.max.z,
      eye: new THREE.Vector3(0, nb.min.y + (nb.max.y - nb.min.y) * 0.58, nb.min.z + (nb.max.z - nb.min.z) * 0.38),
      engines,
    }
    return { wrap, door, door0: door?.rotation.x ?? 0 }
  }, [scene, rig])

  useEffect(() => {
    onReady()
    return () => {
      flameGeo.dispose()
      mats.forEach((x) => x.dispose())
    }
  }, [onReady, flameGeo, mats])

  useFrame(({ clock }) => {
    const g = root.current
    if (!g) return
    g.visible = !rig.inside
    g.position.copy(rig.shipPos)
    g.rotation.set(rig.pitch, 0, rig.roll)
    if (model.door) model.door.rotation.x = model.door0 + rig.door * DOOR_OPEN
    flames.current.forEach((f, i) => {
      if (!f) return
      f.visible = rig.flame > 0.01
      f.scale.set(1, 1, Math.max(0.01, rig.flame * (7 + Math.sin(clock.elapsedTime * 40 + i) * 0.7)))
      ;(f.material as THREE.ShaderMaterial).uniforms.uT.value = clock.elapsedTime
    })
    if (glow.current) glow.current.intensity = rig.flame * 900 * Math.max(0, 1 - rig.shipPos.y / 25)
  })

  return (
    <group ref={root}>
      <primitive object={model.wrap} />
      {rig.info.engines.map((p, i) => (
        <mesh key={i} ref={(el) => void (el && (flames.current[i] = el))} geometry={flameGeo} material={mats[i]} position={p} visible={false} frustumCulled={false} />
      ))}
      <pointLight ref={glow} color="#7be8ff" position={[0, -1, 2]} intensity={0} distance={60} decay={2} />
    </group>
  )
}

// If the GLB is missing or broken, a plain stand-in keeps the scene working.
class ShipBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? (
      <mesh position-y={2}>
        <capsuleGeometry args={[1.6, 8, 8, 16]} />
        <meshStandardMaterial color="#1b2370" metalness={0.5} roughness={0.4} />
      </mesh>
    ) : (
      this.props.children
    )
  }
}

/* ---------- cockpit frame, attached to the camera ---------- */
function Cockpit({ rig }: { rig: Rig }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const g = useRef<THREE.Group>(null)
  useEffect(() => {
    scene.add(camera)
    const grp = g.current!
    camera.add(grp)
    return () => {
      camera.remove(grp)
      scene.remove(camera)
    }
  }, [camera, scene])
  useFrame(() => {
    if (g.current) g.current.visible = rig.inside
  })
  const navy = { color: '#10133a', metalness: 0.6, roughness: 0.45 } as const
  return (
    <group ref={g} visible={false}>
      <mesh position={[0, -0.78, -1.15]} rotation-x={-0.5}>
        <boxGeometry args={[3.2, 0.5, 1.2]} />
        <meshStandardMaterial {...navy} />
      </mesh>
      <mesh position={[0, -0.545, -0.9]} rotation-x={-0.5}>
        <boxGeometry args={[3.2, 0.03, 0.04]} />
        <meshStandardMaterial color="#f2c14e" metalness={1} roughness={0.3} emissive="#f2c14e" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[-0.7, -0.52, -1.05]} rotation-x={-0.5}>
        <boxGeometry args={[0.5, 0.012, 0.22]} />
        <meshBasicMaterial color="#5ce1ff" />
      </mesh>
      <mesh position={[0.7, -0.52, -1.05]} rotation-x={-0.5}>
        <boxGeometry args={[0.5, 0.012, 0.22]} />
        <meshBasicMaterial color="#f2c14e" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 1.25, 0.05, -1.4]} rotation-z={s * -0.38}>
            <boxGeometry args={[0.16, 2.4, 0.2]} />
            <meshStandardMaterial {...navy} />
          </mesh>
          <mesh position={[s * 1.12, 0.05, -1.3]} rotation-z={s * -0.38}>
            <boxGeometry args={[0.025, 2.4, 0.03]} />
            <meshStandardMaterial color="#f2c14e" metalness={1} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.82, -1.3]}>
        <boxGeometry args={[2.6, 0.2, 0.5]} />
        <meshStandardMaterial {...navy} />
      </mesh>
      <mesh position={[0, 0.7, -1.1]}>
        <boxGeometry args={[2.4, 0.02, 0.03]} />
        <meshBasicMaterial color="#5ce1ff" />
      </mesh>
    </group>
  )
}

/* ---------- time tunnel: full-screen shader with RGB split and glitch bursts ---------- */
const tunnelMat = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uGlitch: { value: 0 },
    uOn: { value: 0 },
    uA: { value: new THREE.Vector3() },
    uB: { value: new THREE.Vector3() },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform float uTime, uAspect, uGlitch, uOn;
    uniform vec3 uA, uB;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    vec3 tun(vec2 p, float t){
      float r = length(p) + 1e-3;
      float a = atan(p.y, p.x);
      float z = 0.35 / r;
      float ang = (a/6.28318 + 0.5) * 56.0 + z*0.12*sin(t*0.7);
      float id = floor(ang), fr = fract(ang);
      float hh = hash(vec2(id, 3.1));
      float d = fract(z*0.22 - t*(0.8 + hh*1.6) + hh*9.0);
      float streak = smoothstep(0.0, 0.03, d) * pow(1.0 - d, 3.0);
      float w = smoothstep(0.24, 0.0, abs(fr - 0.5));
      vec3 hue = mix(uA, uB, hh);
      float ring = pow(0.5 + 0.5*sin(z*3.2 - t*7.0), 8.0) * 0.4;
      vec3 c = uA*0.06 + hue*streak*w*step(0.2, hh)*1.9 + mix(uA, uB, 0.5)*ring*smoothstep(0.0, 0.3, r);
      c += uB * exp(-r*2.6) * 0.55 + vec3(1.0) * exp(-r*9.0) * 0.8;
      return c * smoothstep(0.0, 0.05, r);
    }
    void main(){
      vec2 uv = vUv;
      vec2 p = (uv - 0.5) * vec2(uAspect, 1.0) * 2.0;
      float t = uTime;
      float row = floor(uv.y*28.0), tt = floor(t*14.0);
      float gate = step(1.0 - 0.14*uGlitch - 0.015, hash(vec2(row, tt)));
      p.x += gate * (hash(vec2(row, tt+7.0)) - 0.5) * (0.25 + 0.6*uGlitch);
      float split = 0.012 + 0.05*uGlitch + 0.008*sin(t*3.0);
      vec3 col = vec3(tun(p*(1.0+split), t).r, tun(p, t).g, tun(p*(1.0-split), t).b);
      vec2 blk = floor(uv * vec2(14.0, 8.0));
      float bm = step(1.0 - 0.09*uGlitch - 0.004, hash(blk + floor(t*9.0)));
      col = mix(col, col.brg*1.5 + 0.08, bm);
      col *= 0.9 + 0.1*sin(gl_FragCoord.y*1.6);
      col *= 1.0 - 0.5*dot(uv-0.5, uv-0.5)*2.0;
      if (uOn < 0.5) discard;
      gl_FragColor = vec4(col, 1.0);
    }`,
})

function Tunnel({ rig }: { rig: Rig }) {
  const mesh = useRef<THREE.Mesh>(null)
  const frames = useRef(0)
  const size = useThree((s) => s.size)
  useFrame(() => {
    const u = tunnelMat.uniforms
    u.uTime.value = rig.time
    u.uAspect.value = size.width / size.height
    u.uOn.value = rig.tunnel ? 1 : 0
    // base glitch plus short random bursts
    u.uGlitch.value = Math.min(1, rig.glitch + 0.5 * Math.pow(Math.max(0, Math.sin(rig.time * 2.3) * Math.sin(rig.time * 5.1)), 3))
    u.uA.value.copy(rig.tint[0])
    u.uB.value.copy(rig.tint[1])
    // render once while hidden-by-discard so the program compiles before the cutscene needs it
    if (mesh.current) mesh.current.visible = frames.current++ < 3 || rig.tunnel
  })
  return (
    <mesh ref={mesh} renderOrder={-100} frustumCulled={false} material={tunnelMat}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

/* ---------- camera driver ---------- */
function RigDriver({ rig }: { rig: Rig }) {
  useFrame((state, dt) => {
    rig.time += Math.min(dt, 0.05)
    const t = rig.time
    const cam = state.camera as THREE.PerspectiveCamera
    const s = rig.shake
    cam.position.set(
      rig.cam.x + Math.sin(t * 0.7) * 0.03 + (Math.sin(t * 53) + Math.sin(t * 37)) * 0.12 * s,
      rig.cam.y + Math.sin(t * 0.9) * 0.025 + (Math.sin(t * 47) + Math.sin(t * 61)) * 0.12 * s,
      rig.cam.z + (Math.sin(t * 41)) * 0.08 * s,
    )
    cam.lookAt(rig.look)
    if (cam.fov !== rig.fov) {
      cam.fov = rig.fov
      cam.updateProjectionMatrix()
    }
  })
  return null
}

export default function World({ rig, onReady, onQuality }: { rig: Rig; onReady: () => void; onQuality: (factor: number) => void }) {
  const env = useRef<THREE.Group>(null)
  useFrame(() => {
    if (env.current) env.current.visible = !rig.tunnel
  })
  return (
    <>
      <PerformanceMonitor onChange={({ factor }) => onQuality(factor)} />
      <color attach="background" args={['#0d1038']} />
      <fogExp2 attach="fog" args={['#a8567e', 0.0028]} />
      <RigDriver rig={rig} />
      <group ref={env}>
        <mesh material={skyMat} frustumCulled={false}>
          <sphereGeometry args={[600, 32, 16]} />
        </mesh>
        <City />
        <Pad />
      </group>
      <hemisphereLight args={['#9a8cf0', '#2a2f70', 1.8]} />
      <directionalLight position={[-40, 14, -90]} intensity={4} color="#ffa070" />
      <directionalLight position={[30, 40, 60]} intensity={0.7} color="#9fb4ff" />
      <Environment resolution={64} frames={1} environmentIntensity={0.7}>
      <Lightformer form="rect" intensity={4} color="#ff9a6a" position={[-6, 2, -10]} scale={[14, 4, 1]} />
      <Lightformer form="rect" intensity={2} color="#5ce1ff" position={[8, 6, 8]} scale={[8, 3, 1]} />
      <Lightformer form="rect" intensity={1.5} color="#8f7be0" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
      </Environment>
      <ShipBoundary onFail={onReady}>
        <Suspense fallback={null}>
          <ShipModel rig={rig} onReady={onReady} />
        </Suspense>
      </ShipBoundary>
      <Cockpit rig={rig} />
      <Tunnel rig={rig} />
    </>
  )
}
