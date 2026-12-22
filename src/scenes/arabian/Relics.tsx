import { useGLTF } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { desertMaterial, noiseTex, time } from './atmosphere'
import Optional from './Optional'
import { mound, sandMaterial } from './sand'
import { actions, useArabian } from './stage'
import { LAMP_REST, carpet, cloth, genie, lamp, magic, makeSparks, metric, ripple, spout, tale } from './tale'
import { getTerrainHeight } from './terrain'

const form = { value: 0 }, unroll = { value: 0 }, wave = { value: new THREE.Vector2(1, 0) }

// ---- lamp ----
function Lamp() {
  const { scene } = useGLTF('/models/arabian/oil_lamp.glb')
  const gl = useThree((s) => s.gl)
  const { root, tip, mats } = useMemo(() => {
    const root = scene.clone(true), mats: THREE.MeshStandardMaterial[] = []
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      mat.side = THREE.FrontSide
      mat.envMapIntensity = 1.35
      mat.emissive.set('#ff9a3c')
      mat.emissiveMap = mat.map
      mat.emissiveIntensity = 0
      m.material = mat
      m.castShadow = true
      mats.push(mat)
    })
    return { root, tip: root.getObjectByName('spout_tip'), mats }
  }, [scene])
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(() => {
    for (const m of mats) m.emissiveIntensity = tale.heat * 0.9
    lamp.updateMatrixWorld()
    if (tip) tip.getWorldPosition(spout); else spout.copy(lamp.position)
  })
  const pick = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); actions.pickUp() }
  const cursor = (c: string) => () => { gl.domElement.style.cursor = useArabian.getState().stage === 'buried' ? c : '' }
  useEffect(() => useArabian.subscribe(() => { gl.domElement.style.cursor = '' }), [gl])
  return (
    <primitive object={lamp}>
      <primitive object={root} />
      {/* generous invisible target: the lamp is small on a phone */}
      <mesh onClick={pick} onPointerOver={cursor('pointer')} onPointerOut={cursor('')}><sphereGeometry args={[0.42, 12, 8]} /><meshBasicMaterial colorWrite={false} depthWrite={false} /></mesh>
    </primitive>
  )
}

// The drift the lamp is buried in: a wind-shaped mound with a scour hollow, which slumps when the lamp leaves it.
function Mound() {
  const mesh = useMemo(() => {
    const R = 1.5, n = 96, rings = 34, pts: number[] = [], idx: number[] = []
    const base = getTerrainHeight(LAMP_REST.x, LAMP_REST.z)
    const h = (x: number, z: number) => {
      const wx = x * 0.94 + z * 0.34, wz = -x * 0.34 + z * 0.94, r = Math.hypot(x, z)
      const ridge = Math.exp(-((wx + 0.12) ** 2) / (wx < -0.12 ? 0.42 : 0.1) - (wz * wz) / 0.34) * 0.29
      const scour = Math.exp(-((wx - 0.38) ** 2 + wz * wz * 0.7) / 0.05) * 0.05
      const lip = Math.exp(-((r - 0.24) ** 2) / 0.006) * 0.028 - Math.exp(-(r * r) / 0.03) * 0.045
      const fade = 1 - Math.min(1, Math.max(0, (r - 0.8) / (R - 0.8))) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (r - 0.8) / (R - 0.8))))
      return (ridge - scour + lip) * fade + 0.006
    }
    for (let j = 0; j <= rings; j++) for (let i = 0; i < n; i++) {
      const r = R * (j / rings) ** 1.15, a = (i / n) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r
      pts.push(x, h(x, z) + getTerrainHeight(LAMP_REST.x + x, LAMP_REST.z + z) - base, z)
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n
      idx.push(a, b, c, b, d, c)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    // the rim fades into the ground it lies on
    const fade = pts.flatMap((_, i) => (i % 3 ? [] : [1, 1, 1, Math.min(1, Math.max(0, (R - Math.hypot(pts[i], pts[i + 2])) / 0.45))]))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(fade, 4))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const mat = sandMaterial()
    mat.vertexColors = mat.transparent = true
    const m = new THREE.Mesh(geo, mat)
    m.position.set(LAMP_REST.x, getTerrainHeight(LAMP_REST.x, LAMP_REST.z), LAMP_REST.z)
    m.castShadow = m.receiveShadow = true
    return m
  }, [])
  useFrame(() => { mesh.scale.y = 0.12 + 0.88 * mound.value; mesh.visible = mound.value >= 0 || tale.warm })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

// A thin gold ring that breathes round the lamp while it waits to be picked up.
function FocusRing() {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uA: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy; gl_Position = projectionMatrix * mv; }',
      fragmentShader: /* glsl */ `
uniform float uTime, uA; varying vec2 vUv;
void main(){
  float r = length(vUv), a = atan(vUv.y, vUv.x), b = 0.72 + 0.03 * sin(uTime * 2.2), w = fwidth(r) * 1.2;
  float ring = smoothstep(w * 1.4, 0.0, abs(r - b)) * (0.35 + 0.65 * smoothstep(-0.2, 0.9, sin(a * 2.0 - uTime * 1.3)));
  float ticks = smoothstep(w * 2.0, 0.0, abs(r - b - 0.075)) * step(0.86, fract(a / 6.28318 * 24.0));
  gl_FragColor = vec4(vec3(1.7, 1.15, 0.5) * (ring + ticks * 0.6) * uA, 1.0);
}`,
    }))
    m.position.copy(LAMP_REST)
    m.renderOrder = 9
    return m
  }, [])
  useFrame((_, dt) => {
    const u = (mesh.material as THREE.ShaderMaterial).uniforms.uA, want = useArabian.getState().stage === 'buried' ? 1 : 0
    u.value += (want - u.value) * Math.min(1, dt * 5)
    mesh.visible = u.value > 0.01 || tale.warm
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

// ---- smoke: a rising, turning column of soft billboards, turquoise into amber ----
function Smoke({ n, at, amount, span, radius, size, swirl, rate }: { n: number; at: THREE.Vector3; amount: () => number; span: number; radius: number; size: number; swirl: number; rate: number }) {
  const mesh = useMemo(() => {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), r = new Float32Array(n * 4)
    g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv'))
    for (let i = 0; i < r.length; i++) r[i] = Math.random()
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4))
    g.instanceCount = n
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uNoise: { value: noiseTex }, uAt: { value: at }, uAmt: { value: 0 }, uK: { value: new THREE.Vector4(span, radius, size, swirl) }, uRate: { value: rate } },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
attribute vec4 aRnd; uniform float uTime, uAmt, uRate; uniform vec3 uAt; uniform vec4 uK; varying vec2 vUv; varying float vA, vL, vS;
void main(){
  float l = fract(uTime * uRate * (0.7 + 0.6 * aRnd.w) + aRnd.x);
  float ang = aRnd.y * 6.28318 + l * uK.w + uTime * 0.9;
  float R = uK.y * (0.12 + sin(l * 2.7) * (0.55 + 0.55 * aRnd.z));
  vec3 p = uAt + vec3(cos(ang) * R, l * uK.x, sin(ang) * R);
  float s = uK.z * (0.35 + l * 1.1) * (0.7 + 0.6 * aRnd.z), rot = aRnd.x * 6.28 + uTime * (aRnd.w - 0.5), c = cos(rot), sn = sin(rot);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += vec2(position.x * c - position.y * sn, position.x * sn + position.y * c) * s;
  vUv = uv; vL = l; vS = aRnd.z;
  vA = uAmt * smoothstep(0.0, 0.12, l) * smoothstep(1.0, 0.45, l) * smoothstep(0.1, 0.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: /* glsl */ `
uniform float uTime; uniform sampler2D uNoise; varying vec2 vUv; varying float vA, vL, vS;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  vec2 w = texture2D(uNoise, vUv * 0.3 + vS * 3.0 + uTime * 0.02).rg - 0.5;
  float n = texture2D(uNoise, vUv * 0.42 + w * 0.5 + vS * 9.0).r * 0.62 + texture2D(uNoise, vUv * 1.2 - w * 0.4).g * 0.38;
  float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 1.5) * vA;
  vec3 teal = vec3(0.05, 0.52, 0.55), amber = vec3(1.0, 0.46, 0.14);
  vec3 c = mix(teal, amber, smoothstep(0.25, 0.8, vS * 0.6 + vL * 0.4)) * (0.45 + n * 1.1);
  gl_FragColor = vec4(c * a * 0.42, a * 0.42);
}`,
    }))
    m.frustumCulled = false
    m.renderOrder = 7
    return m
  }, [n, at, span, radius, size, swirl, rate])
  useFrame(() => {
    const a = amount()
    ;(mesh.material as THREE.ShaderMaterial).uniforms.uAmt.value = a
    mesh.visible = a > 0.004 || tale.warm
  })
  useLayoutEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}

// ---- genie: woven out of the smoke through a burning edge, his tail always half vapour ----
const DISSOLVE = {
  vertexHead: 'uniform float uForm; varying vec3 vLP;',
  vertex: /* glsl */ `
  vLP = position;
  float tl = 1.0 - smoothstep(0.0, 1.9, position.y);
  transformed.x += (sin(uTime * 1.9 + position.y * 2.6) * 0.13 + sin(uTime * 3.1 + position.y * 5.0) * 0.04) * tl;
  transformed.z += cos(uTime * 1.5 + position.y * 2.1) * 0.10 * tl;
  transformed += normal * 0.006 * sin(uTime * 1.6) * smoothstep(1.9, 2.6, position.y);`,
  fragmentHead: 'uniform float uForm; varying vec3 vLP; float gEdge;',
  color: /* glsl */ `
  float dn = texture2D(uNoise, vLP.xy * 0.42 + uTime * 0.015).r * 0.55 + texture2D(uNoise, vLP.zy * 0.9 - uTime * 0.03).g * 0.45;
  float th = uForm * 1.75 - vLP.y * 0.17 - dn * 0.62 + 0.02;
  if (th < 0.0) discard;
  float tailN = texture2D(uNoise, vec2((vLP.x + vLP.z) * 1.1, vLP.y * 0.38 - uTime * 0.09)).r;
  float tailT = 0.46 + smoothstep(0.0, 0.85, vLP.y) * 0.6; // torn lengthways into strands, never sliced level
  if (tailN > tailT) discard;
  gEdge = smoothstep(0.075, 0.0, th) * step(uForm, 0.985) + smoothstep(0.16, 0.0, tailT - tailN) * 0.35;`,
  end: /* glsl */ `
  float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.5);
  outgoingLight += vec3(0.10, 0.62, 0.62) * fr * 0.4 + vec3(0.25, 2.6, 2.4) * gEdge + vec3(0.02, 0.10, 0.11) * smoothstep(1.6, 0.2, vLP.y);`,
}
const NECK = new THREE.Vector3(0, 3.18, 0), turned = new THREE.Vector3()
function Genie() {
  const { scene } = useGLTF('/models/arabian/genie.glb')
  const { root, head, owned } = useMemo(() => {
    const root = new THREE.Group(), head = new THREE.Group(), owned: { dispose(): void }[] = []
    root.add(head)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const src = m.material as THREE.MeshStandardMaterial, mat = src.clone()
      desertMaterial(mat, { key: 'genie', uniforms: { uForm: form }, ...DISSOLVE })
      const mesh = new THREE.Mesh(metric(m, scene), mat)
      mesh.name = o.name
      const tint = mesh.geometry.getAttribute('color')
      if (src.name === 'genie_skin' && tint) { // only red is occlusion here; the other channels are a mask
        const ao = new Float32Array(tint.count * 3)
        for (let i = 0; i < tint.count; i++) ao.fill(tint.getX(i), i * 3, i * 3 + 3)
        mesh.geometry.setAttribute('color', new THREE.BufferAttribute(ao, 3))
      }
      mesh.frustumCulled = false
      owned.push(mesh.geometry, mat)
      ;(o.parent?.name === 'head' ? head : root).add(mesh)
    })
    return { root, head, owned }
  }, [scene])
  useLayoutEffect(() => () => owned.forEach((o) => o.dispose()), [owned])
  useFrame(({ clock }) => {
    form.value = tale.warm ? 1 : tale.form
    genie.visible = tale.form > 0.001 || tale.warm
    const t = clock.elapsedTime, talk = useArabian.getState().speaking ? 1 : 0.35
    head.rotation.set((Math.sin(t * 1.7) * 0.035 + Math.sin(t * 2.9) * 0.02) * talk + 0.05, Math.sin(t * 0.6) * 0.1, Math.sin(t * 0.9) * 0.025 * talk)
    head.position.copy(NECK).sub(turned.copy(NECK).applyEuler(head.rotation)) // the head meshes are modelled in body space
  })
  return <primitive object={genie}><primitive object={root} /></primitive>
}

// ---- carpet ----
const CLOTH = {
  vertexHead: 'uniform float uUnroll; uniform vec2 uWave;',
  vertex: /* glsl */ `
  {
    vec3 q = transformed; float ax = abs(q.x) / 1.1;
    float edge = 0.35 + 0.65 * min(1.0, ax), front = 0.55 + 0.45 * max(0.0, -q.z / 1.7);
    q.y += uWave.x * edge * front * (sin(q.z * 2.6 + uWave.y) * 0.055 + sin(q.z * 5.1 + q.x * 1.9 + uWave.y * 1.7) * 0.018) - pow(ax, 4.0) * 0.05;
    float zf = mix(2.1, -2.2, uUnroll), s = zf - q.z;
    if (s > 0.0) { // still on the roll: wrap the cloth round a tightening spiral
      float R = 0.10 + 0.17 * (1.0 - uUnroll), a = s / R, rr = max(R - s * 0.012, 0.03);
      q.z = zf - sin(a) * (rr - q.y); q.y = R - cos(a) * (rr - q.y);
    }
    transformed = q;
  }`,
}
function Carpet() {
  const { scene } = useGLTF('/models/arabian/flying_carpet.glb')
  const { root, tassels, owned } = useMemo(() => {
    const root = new THREE.Group(), owned: { dispose(): void }[] = [], tassels: { o: THREE.Object3D; x: number; z: number; y: number }[] = []
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const tassel = /tassel/.test(o.name) || /tassel/.test(o.parent?.name ?? '')
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      const geo = metric(m, scene), mesh = new THREE.Mesh(geo, mat)
      mat.envMapIntensity = 0.9
      if (!tassel) desertMaterial(mat, { key: 'cloth', uniforms: { uUnroll: unroll, uWave: wave }, ...CLOTH })
      mesh.frustumCulled = false
      if (tassel) { // hang each one from its own corner so it can swing
        const c = geo.boundingBox!.getCenter(new THREE.Vector3())
        c.y = geo.boundingBox!.max.y
        geo.translate(-c.x, -c.y, -c.z)
        mesh.position.copy(c)
        tassels.push({ o: mesh, x: c.x, z: c.z, y: c.y })
      }
      owned.push(geo, mat)
      root.add(mesh)
    })
    return { root, tassels, owned }
  }, [scene])
  useLayoutEffect(() => () => owned.forEach((o) => o.dispose()), [owned])
  useFrame((_, dt) => {
    ripple.phase += dt * (2.4 + ripple.speed * 5)
    wave.value.set(ripple.amp, ripple.phase)
    unroll.value = tale.warm ? 1 : tale.unroll
    carpet.visible = tale.unroll > 0.001 || tale.warm
    for (const t of tassels) {
      const out = Math.min(1, Math.max(0, (tale.unroll * 4.3 - 2.1 + t.z) * 3))
      t.o.visible = out > 0 || tale.warm
      t.o.scale.setScalar(Math.max(0.001, tale.warm ? 1 : out))
      t.o.position.y = t.y + cloth(t.x, t.z)
      t.o.rotation.x = 0.35 * ripple.speed + Math.sin(ripple.phase * 1.3 + t.x * 3 + t.z) * 0.16 // streams back with the wind
      t.o.rotation.z = Math.sin(ripple.phase * 0.9 + t.z * 2) * 0.12
    }
  })
  return <primitive object={carpet}><primitive object={root} /></primitive>
}

const WARM = new THREE.Color('#ffb45e'), COOL = new THREE.Color('#a8dcff')

export default function Relics() {
  const sparks = useMemo(() => makeSparks(), [])
  const light = useRef<THREE.PointLight>(null)
  useLayoutEffect(() => () => { (sparks.material as THREE.Material).dispose() }, [sparks])
  useFrame(() => {
    light.current!.position.copy(magic); light.current!.intensity = tale.glow
    light.current!.color.lerpColors(WARM, COOL, tale.form) // amber for the lamp, moonlit for the genie
  })
  return (
    <>
      <Mound />
      <FocusRing />
      <Optional name="oil_lamp.glb"><Lamp /></Optional>
      <Optional name="genie.glb"><Genie /></Optional>
      <Optional name="flying_carpet.glb"><Carpet /></Optional>
      <Smoke n={46} at={spout} amount={() => tale.wisp} span={0.55} radius={0.07} size={0.13} swirl={7} rate={0.34} />
      <Smoke n={150} at={genie.position} amount={() => tale.vortex} span={4.4} radius={1.25} size={1.5} swirl={6} rate={0.3} />
      <primitive object={sparks} />
      <pointLight ref={light} color="#ffb45e" distance={16} decay={1.7} intensity={0} />
    </>
  )
}
