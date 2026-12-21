import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useApp } from '../store/useApp'
import { HOVER, rig } from './rig'

const URL = '/models/stealth_starship.glb'
const LENGTH = 7.4 // largest horizontal dimension in scene units: a hero prop
// Engine bell centres on the normalised hull (raycast from the rendered model, mirrored); specific to this GLB.
const NOZZLES: [number, number, number][] = [
  [-0.36, 1.65, 3.66], [0.36, 1.65, 3.66], [-1.1, 1.3, 3.05], [1.1, 1.3, 3.05], [-1.38, 0.58, 2.93], [1.38, 0.58, 2.93],
]
// Inner bell radius per nozzle, from a vertex slice just inside each exit plane: main pair, mid pair, outboard pair.
const BELL = [0.16, 0.16, 0.115, 0.115, 0.095, 0.095]
const RECESS = 0.12 // plumes start this far inside the bell, so the fire comes out of the metal
const NOSE_YAW = -Math.PI / 2 // the model flies along its local -X; this turns the nose onto -Z (toward the portal)

// Any model that fails to load hides itself and raises the on-screen reload notice.
export class ModelBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.error(`${this.props.name} failed to load`, err)
    useApp.getState().set({ loadError: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

type SkinUniforms = {
  uNormMatrix: { value: THREE.Matrix4 }
  uTime: { value: number }
  uThr: { value: number }
  uDecalTex: { value: THREE.Texture }
}

// High-res Tekron 3.0 emblem + wordmark + "A JOURNEY THROUGH TIME" decal texture.
function createDecalTexture() {
  const cv = document.createElement('canvas')
  cv.width = 1024
  cv.height = 384
  const ctx = cv.getContext('2d')!
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8

  let emblemImg: HTMLImageElement | null = null
  let wordmarkImg: HTMLImageElement | null = null

  const redraw = () => {
    ctx.clearRect(0, 0, cv.width, cv.height)

    // Left chronometer emblem ring
    const cx = 176
    const cy = 192
    const r = 128
    ctx.save()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()

    ctx.lineWidth = 2.5
    ctx.strokeStyle = 'rgba(255, 38, 68, 0.92)'
    ctx.beginPath()
    ctx.arc(cx, cy, r - 18, 0, Math.PI * 2)
    ctx.stroke()

    // Chronometer dial ticks
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2
      const inner = i % 4 === 0 ? r - 14 : r - 8
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 70, 95, 0.8)'
      ctx.lineWidth = i % 4 === 0 ? 3 : 1.5
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner)
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2))
      ctx.stroke()
    }

    if (emblemImg) {
      ctx.beginPath()
      ctx.arc(cx, cy, r - 22, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(emblemImg, cx - (r - 22), cy - (r - 22), (r - 22) * 2, (r - 22) * 2)
    }
    ctx.restore()

    // Wordmark: "Tekron 3.0"
    const wx = 336
    const wy = 92
    const ww = 650
    const wh = 98
    if (wordmarkImg) {
      ctx.drawImage(wordmarkImg, wx, wy, ww, wh)
    } else {
      ctx.fillStyle = '#f5f9ff'
      ctx.font = '700 108px "Instrument Sans", system-ui, sans-serif'
      ctx.fillText('Tekron 3.0', wx, wy + 86)
    }

    // Tagline: "A JOURNEY THROUGH TIME"
    ctx.fillStyle = 'rgba(255, 245, 248, 0.98)'
    ctx.font = '600 28px "Instrument Sans", system-ui, sans-serif'
    const tagline = 'A JOURNEY THROUGH TIME'
    const step = 28.5
    for (let i = 0; i < tagline.length; i++) {
      ctx.fillText(tagline[i], wx + 10 + i * step, 256)
    }

    // Thin neon-red underline accent
    const grad = ctx.createLinearGradient(wx, 0, wx + ww, 0)
    grad.addColorStop(0, 'rgba(255, 28, 62, 0.98)')
    grad.addColorStop(0.7, 'rgba(255, 190, 200, 0.92)')
    grad.addColorStop(1, 'rgba(255, 28, 62, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(wx + 8, 282, ww - 20, 5)

    tex.needsUpdate = true
  }

  redraw()

  const eImg = new Image()
  eImg.onload = () => { emblemImg = eImg; redraw() }
  eImg.src = '/images/tekron-emblem-core.png'

  const wImg = new Image()
  wImg.onload = () => { wordmarkImg = wImg; redraw() }
  wImg.src = '/images/tekron-wordmark.png'

  return tex
}

// Object-space procedural aerospace skin: liquid obsidian carbon armor, brushed machined-titanium leading edges,
// smoked-iridium mirror canopy, Tekron 3.0 illuminated wing/hull decals, and electric cyan-ice neon accents.
function createHullMaterial(orig: THREE.MeshStandardMaterial, normMatrix: THREE.Matrix4, shared: { uTime: { value: number }; uThr: { value: number }; uDecalTex: { value: THREE.Texture } }) {
  const uniforms: SkinUniforms = {
    uNormMatrix: { value: normMatrix },
    uTime: shared.uTime,
    uThr: shared.uThr,
    uDecalTex: shared.uDecalTex,
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 1.0,
    metalness: 1.0,
    roughnessMap: orig.roughnessMap,
    metalnessMap: orig.metalnessMap,
    normalMap: orig.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.8,
    ior: 1.55,
  })
  mat.customProgramCacheKey = () => 'tekron-ship-skin-v4-crimson'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNormMatrix = uniforms.uNormMatrix
    shader.uniforms.uTime = uniforms.uTime
    shader.uniforms.uThr = uniforms.uThr
    shader.uniforms.uDecalTex = uniforms.uDecalTex
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uNormMatrix;
        varying vec3 vShipPos;
        varying vec3 vShipNorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vShipPos = (uNormMatrix * vec4(position, 1.0)).xyz;
        vShipNorm = normalize(mat3(uNormMatrix) * normal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uThr;
        uniform sampler2D uDecalTex;
        varying vec3 vShipPos;
        varying vec3 vShipNorm;
        float shipHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec4 sampleBoxDecal(vec2 uv) {
          float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
          return texture2D(uDecalTex, clamp(uv, 0.0, 1.0)) * inside;
        }`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        // Detect canopy/glass from the GLB's original metallic-roughness map before overwriting PBR channels.
        float isCanopy = smoothstep(0.55, 0.85, metalnessFactor) * (1.0 - smoothstep(0.15, 0.42, roughnessFactor));

        float sx = vShipPos.x;
        float ax = abs(sx);
        float z = vShipPos.z;
        vec3 sn = normalize(vShipNorm);
        float topMask = smoothstep(-0.08, 0.3, sn.y);
        float bellyMask = smoothstep(0.05, -0.35, sn.y);

        // Blockbuster high-contrast stealth livery: Liquid Obsidian + Brushed Chrome-Silver + Candy-Crimson Metallic + Neon Red.
        float sweep = z - ax * 0.92;
        float diagA = z * 0.72 + ax * 0.68;
        float diagB = z * 0.48 - ax * 0.88;
        float weave = sin(sx * 165.0 + z * 165.0) * sin(sx * 165.0 - z * 165.0);
        float brush = 0.5 + 0.5 * sin(sx * 280.0 + sin(z * 16.0) * 1.4);

        // Precision armor plate grid & recessed panel seams.
        vec2 plateCoord = vec2(ax * 1.9, sweep * 1.2);
        vec2 plateId = floor(plateCoord);
        vec2 plateF = fract(plateCoord);
        float plateRnd = shipHash(plateId);
        float seamX = min(plateF.x, 1.0 - plateF.x);
        float seamY = min(plateF.y, 1.0 - plateF.y);
        float seam = 1.0 - smoothstep(0.01, 0.032, min(seamX, seamY));

        // 1. Candy-Crimson Metallic Armor Zones (swept leading-edge blades, wingtip wedges, dorsal bridge, aft nacelles)
        float crimsonWing = smoothstep(1.92, 1.98, ax) * smoothstep(-1.55, -1.48, diagB) * (1.0 - smoothstep(0.65, 0.72, diagB));
        float crimsonLead = smoothstep(-2.45, -2.38, sweep) * (1.0 - smoothstep(-1.62, -1.55, sweep)) * smoothstep(0.45, 0.75, ax);
        float crimsonBridge = (1.0 - smoothstep(0.62, 0.68, ax)) * smoothstep(-2.2, -2.1, z) * (1.0 - smoothstep(-0.45, -0.38, z)) * smoothstep(0.1, 0.25, sn.y);
        float crimsonAft = smoothstep(0.85, 0.92, ax) * (1.0 - smoothstep(1.65, 1.72, ax)) * smoothstep(1.7, 1.78, z) * (1.0 - smoothstep(3.05, 3.12, z));
        float crimsonMask = clamp(max(max(crimsonWing, crimsonLead), max(crimsonBridge, crimsonAft)), 0.0, 1.0);

        // 2. Brushed Aerospace Chrome-Silver Zones (dorsal ridge, nacelle shoulders, swept inner wing facet)
        float chromeFacet = smoothstep(0.12, 0.16, diagA) * (1.0 - smoothstep(0.75, 0.79, diagA)) * (1.0 - crimsonMask);
        float chromeSpine = (1.0 - smoothstep(0.28, 0.36, ax)) * smoothstep(0.25, 0.55, sn.y) * smoothstep(-0.4, 0.1, z) * (1.0 - smoothstep(2.4, 2.75, z));
        float chromeShoulder = smoothstep(0.48, 0.56, ax) * (1.0 - smoothstep(0.82, 0.9, ax)) * smoothstep(0.22, 0.45, sn.y) * smoothstep(-1.2, -0.5, z);
        float chromeMask = clamp(max(chromeFacet, max(chromeSpine, chromeShoulder)), 0.0, 1.0) * (1.0 - crimsonMask);

        // 3. Crisp Racing-White Pinstripes
        float stripeA = smoothstep(0.04, 0.014, abs(ax - 0.44)) * smoothstep(-2.4, -1.8, z) * (1.0 - smoothstep(2.4, 2.8, z)) * topMask;
        float stripeB = smoothstep(0.038, 0.012, abs(sweep + 1.48)) * smoothstep(0.6, 0.85, ax) * (1.0 - smoothstep(2.85, 3.1, ax)) * topMask;
        float stripeMask = clamp(max(stripeA, stripeB), 0.0, 1.0);

        // High-contrast blockbuster materials
        vec3 obsidian = vec3(0.024, 0.027, 0.035) + vec3(0.006) * plateRnd + vec3(0.005) * weave;
        vec3 candyCrimson = vec3(0.44, 0.016, 0.038) + vec3(0.06, 0.004, 0.008) * plateRnd;
        vec3 brushedChrome = vec3(0.68, 0.73, 0.80) + vec3(0.06) * plateRnd + vec3(0.04) * brush;
        vec3 racingWhite = vec3(0.92, 0.95, 1.0);

        vec3 hullAlbedo = mix(obsidian, brushedChrome, chromeMask);
        hullAlbedo = mix(hullAlbedo, candyCrimson, crimsonMask);
        hullAlbedo = mix(hullAlbedo, racingWhite, stripeMask);
        hullAlbedo *= 1.0 - seam * 0.65;

        // Tekron 3.0 + "A JOURNEY THROUGH TIME" decals on both upper wings and belly.
        vec2 rWingUv = vec2((sx - 0.88) / 1.92, (1.44 - z) / 0.72);
        vec2 lWingUv = vec2((sx + 2.80) / 1.92, (1.44 - z) / 0.72);
        vec2 bellyUv = vec2((sx + 0.95) / 1.90, (0.55 - z) / 0.72);
        vec4 wingDecal = max(sampleBoxDecal(rWingUv), sampleBoxDecal(lWingUv)) * topMask;
        vec4 bellyDecal = sampleBoxDecal(bellyUv) * bellyMask;
        vec4 decal = max(wingDecal, bellyDecal);
        hullAlbedo = mix(hullAlbedo, decal.rgb, decal.a * 0.98);

        float hullRough = mix(0.24 + 0.06 * plateRnd - 0.04 * weave, 0.15 + 0.05 * brush, chromeMask);
        hullRough = mix(hullRough, 0.17, crimsonMask);
        hullRough = mix(hullRough, 0.12, max(stripeMask, decal.a));
        hullRough = clamp(hullRough + seam * 0.35 + bellyMask * 0.06, 0.06, 0.82);

        float hullMetal = mix(0.75, 0.96, chromeMask);
        hullMetal = mix(hullMetal, 0.88, crimsonMask);
        hullMetal = mix(hullMetal, 0.3, max(stripeMask, decal.a));

        // Smoked-iridium crimson-tinted mirror canopy.
        vec3 canopyAlbedo = vec3(0.045, 0.012, 0.022);
        diffuseColor.rgb = mix(hullAlbedo, canopyAlbedo, isCanopy);
        roughnessFactor = mix(hullRough, 0.035, isCanopy);
        metalnessFactor = mix(hullMetal, 0.98, isCanopy);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Blazing Neon-Red HDR plasma light accents across the entire airframe.
        float eSx = vShipPos.x;
        float eAx = abs(eSx);
        float eZ = vShipPos.z;
        vec3 eN = normalize(vShipNorm);
        float eTop = smoothstep(-0.08, 0.3, eN.y);
        float eBelly = smoothstep(0.05, -0.35, eN.y);
        float eSweep = eZ - eAx * 0.92;

        // 1. Full swept leading-edge crimson plasma blades (nose to wingtips)
        float leadNeon = smoothstep(0.058, 0.014, abs(eSweep + 2.38)) * smoothstep(0.28, 0.65, eAx) * (1.0 - smoothstep(3.35, 3.65, eAx));
        // 2. Dorsal spine twin reactor conduits with traveling energy pulse
        float pulseWave = 0.62 + 0.38 * sin(eZ * 4.8 - uTime * 6.5);
        float spineNeon = smoothstep(0.042, 0.01, abs(eAx - 0.25)) * smoothstep(-1.3, -0.8, eZ) * (1.0 - smoothstep(3.0, 3.35, eZ)) * eTop * pulseWave;
        // 3. Swept Valkyrie wing-circuit chevrons
        float circuitNeon = smoothstep(0.038, 0.009, abs(eSweep + 0.88)) * smoothstep(0.75, 1.05, eAx) * (1.0 - smoothstep(2.85, 3.15, eAx)) * eTop;
        float outerChevron = smoothstep(0.034, 0.008, abs(eZ - 1.95 - (eAx - 1.8) * 0.55)) * smoothstep(1.65, 1.95, eAx) * (1.0 - smoothstep(3.0, 3.25, eAx)) * eTop;
        // 4. Wingtip & outer strake neon blades
        float wingtipNeon = smoothstep(2.92, 3.10, eAx) * (1.0 - smoothstep(0.03, 0.07, abs(eN.y))) * smoothstep(0.45, 0.85, eZ) * (1.0 - smoothstep(2.9, 3.25, eZ));
        // 5. Aft engine cowl & thruster-collar vents (blaze with throttle)
        float cowlGrille = 0.5 + 0.5 * sin(eAx * 42.0);
        float aftVents = smoothstep(2.45, 2.62, eZ) * (1.0 - smoothstep(3.32, 3.52, eZ)) * smoothstep(0.25, 0.42, eAx) * (1.0 - smoothstep(1.58, 1.75, eAx)) * smoothstep(0.1, 0.45, eN.y) * smoothstep(0.55, 0.88, cowlGrille);
        // 6. Ventral / belly neon reactor rails for the low hero angle
        float bellyNeon = smoothstep(0.048, 0.012, abs(eAx - 0.68)) * smoothstep(-1.8, -1.2, eZ) * (1.0 - smoothstep(2.4, 2.8, eZ)) * eBelly;
        float bellyCross = smoothstep(0.04, 0.01, abs(eSweep + 1.55)) * smoothstep(0.55, 0.85, eAx) * (1.0 - smoothstep(2.5, 2.8, eAx)) * eBelly;

        float thrBoost = 1.0 + min(uThr, 2.4) * 0.85;
        float breath = 0.88 + 0.12 * sin(uTime * 2.8);
        vec3 neonRed = vec3(3.85, 0.06, 0.16);
        vec3 neonHotCore = vec3(4.2, 0.45, 0.55);

        float neonMask = clamp(leadNeon * 1.25 + spineNeon * 1.3 + circuitNeon * 1.05 + outerChevron * 1.1 + wingtipNeon * 1.4 + bellyNeon * 1.2 + bellyCross * 1.0, 0.0, 2.0);
        totalEmissiveRadiance += neonRed * neonMask * breath * thrBoost * (1.0 - isCanopy);
        totalEmissiveRadiance += neonHotCore * aftVents * 1.35 * thrBoost * (1.0 - isCanopy);

        // 7. Illuminated Tekron 3.0 wing & belly decals (crisp white-silver with subtle crimson-white glow)
        vec2 eRWingUv = vec2((eSx - 0.88) / 1.92, (1.44 - eZ) / 0.72);
        vec2 eLWingUv = vec2((eSx + 2.80) / 1.92, (1.44 - eZ) / 0.72);
        vec2 eBellyUv = vec2((eSx + 0.95) / 1.90, (0.55 - eZ) / 0.72);
        vec4 eWingDecal = max(sampleBoxDecal(eRWingUv), sampleBoxDecal(eLWingUv)) * eTop;
        vec4 eBellyDecal = sampleBoxDecal(eBellyUv) * eBelly;
        vec4 eDecal = max(eWingDecal, eBellyDecal);
        totalEmissiveRadiance += vec3(1.55, 1.35, 1.45) * eDecal.a * (0.85 + 0.25 * thrBoost) * (1.0 - isCanopy);`,
      )
  }
  return mat
}

// Normalise any GLB: nose to -Z, centred on X/Z, bottom resting on y=0, largest span = LENGTH.
function useShip() {
  const { scene } = useGLTF(URL)
  return useMemo(() => {
    const model = scene.clone(true)
    model.rotation.y = NOSE_YAW
    const wrap = new THREE.Group().add(model)
    const box = new THREE.Box3().setFromObject(wrap)
    const size = box.getSize(new THREE.Vector3())
    const scale = LENGTH / Math.max(size.x, size.z)
    const c = box.getCenter(new THREE.Vector3())
    model.position.set(-c.x, -box.min.y, -c.z).multiplyScalar(scale)
    model.scale.setScalar(scale)
    wrap.updateMatrixWorld(true)
    const owned: THREE.Material[] = []
    const decalTex = createDecalTexture()
    const skinShared = { uTime: { value: 0 }, uThr: { value: 0.12 }, uDecalTex: { value: decalTex } }
    model.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = createHullMaterial(mesh.material as THREE.MeshStandardMaterial, mesh.matrixWorld.clone(), skinShared)
      mesh.material = mat
      owned.push(mat)
    })
    return { model, owned, decalTex, skinShared, dims: size.multiplyScalar(scale) }
  }, [scene])
}

// Supersonic plasma plume. A unit open tube (+Y = downstream, radius 1) is scaled to the bell's inner radius and
// reshaped in the vertex shader; fresnel feathers every rim so no edge ever reads as a pipe.
const NOISE = /* glsl */ `
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * n3(p); p = p * 2.07 + 1.7; a *= 0.5; } return v; }`
const flameVert = /* glsl */ `
uniform float uTime, uThr, uLen, uCore, uPuff, uStretch; varying float vAlong, vFace, vTheta, vSeed;
${NOISE}
void main(){
  float along = clamp(position.y + 0.5, 0.0, 1.0);
  float th = atan(position.z, position.x);
  vSeed = modelMatrix[3].x * 3.1 + modelMatrix[3].y * 1.7;
  // idle is a 0.2 m shimmer inside the bell; thrust draws it out into a lance
  float len = uLen * (0.08 + max(uThr - 0.12, 0.0) * 1.15) * (0.35 + 0.65 / uStretch);
  float roar = min(max(uThr - 0.4, 0.0), 1.0);
  len *= 1.0 + 0.05 * roar * (sin(uTime * 169.6 + vSeed) + sin(uTime * 257.6 + vSeed * 2.0)); // 27 Hz + 41 Hz combustion flicker
  float turb = fbm3(vec3(cos(th) * 1.5, sin(th) * 1.5, along * 6.0 - uTime * 22.0) + vSeed) - 0.5;
  float r = uCore > 0.5
    ? 0.6 * pow(1.0 - along, 0.9) * (1.0 + turb * 0.12)                                   // razor-tight core
    : (0.95 + 0.3 * sin(along * 2.4)) * pow(1.0 - along, 0.6) * (1.0 + turb * (0.3 + 1.3 * along)); // licking mantle
  r *= 1.0 + uPuff * 2.2 * exp(-along * 5.0);
  vec3 p = vec3(cos(th) * r, along * len * (1.0 + uPuff * 0.4), sin(th) * r);
  vec3 n = normalize(normalMatrix * vec3(cos(th), 0.0, sin(th)));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vFace = abs(dot(n, normalize(-mv.xyz)));
  vAlong = along; vTheta = th;
  gl_Position = projectionMatrix * mv;
}`
// Output runs well past 1: the post chain's ACES curve flattens anything near 1 into milky grey, so the fire is
// pushed into HDR where it saturates to white and bloom gives it real incandescence.
const flameFrag = /* glsl */ `
uniform float uTime, uThr, uCore, uPuff; varying float vAlong, vFace, vTheta, vSeed;
${NOISE}
void main(){
  float along = clamp(vAlong, 0.0, 1.0);
  float thr = min(uThr, 2.6);
  vec3 col; float k;
  if (uCore > 0.5) {
    float face = pow(clamp(vFace, 0.0, 1.0), 1.6);
    float diamonds = pow(max(0.0, sin(along * 22.0 - uTime * 35.0)), 4.0); // Mach shock nodes
    float throat = exp(-along * 6.0);
    k = pow(1.0 - along, 2.2) * face * (0.35 + throat * 1.2 + diamonds * 0.9 * min(thr, 1.5));
    col = vec3(3.8, 4.1, 4.8) * k * (0.25 + thr * 0.55);
  } else {
    float face = pow(clamp(vFace, 0.0, 1.0), 1.3);
    float n = fbm3(vec3(cos(vTheta) * 2.2, sin(vTheta) * 2.2, along * 7.0 - uTime * 24.0) + vSeed);
    float eroded = smoothstep(0.28, 0.85, n + 0.28 * (1.0 - along)); // breaks into tongues toward the tail
    k = eroded * pow(1.0 - along, 1.4) * face;
    float ion = clamp(smoothstep(0.08, 0.6, along) + (1.0 - face) * 0.6, 0.0, 1.0);
    col = mix(vec3(2.4), vec3(0.75, 0.88, 1.0) * 1.3, ion) * k * (0.15 + thr * 0.5); // white core -> #BFE0FF fringe
  }
  col *= 1.0 + uPuff * 2.5;
  gl_FragColor = vec4(col, clamp(k, 0.0, 1.0));
}`

// Incandescent glow inside each bell: a hot disc with a brighter lip, breathing at idle, blazing with thrust.
const bellFrag = /* glsl */ `
uniform float uTime, uThr; varying vec2 vUv;
void main(){
  float r = length(vUv - 0.5) * 2.0;
  float disc = smoothstep(1.0, 0.35, r);
  float lip = smoothstep(0.62, 0.85, r) * smoothstep(1.0, 0.88, r);
  float breath = 0.85 + 0.15 * sin(uTime * 3.1) + 0.06 * sin(uTime * 31.0);
  float k = (disc + lip * 0.8) * breath * (0.9 + min(uThr, 2.6) * 1.4);
  gl_FragColor = vec4(vec3(3.2, 3.4, 3.9) * k, clamp(k, 0.0, 1.0));
}`
const bellVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

// Supersonic needle sparks: 1-2 px slivers shot straight back along the thrust axis, gone within 0.15 s.
const emberVert = /* glsl */ `
uniform float uTime, uThr;
attribute vec3 aAnchor; attribute vec3 aRnd; attribute vec2 aCorner;
varying float vA; varying float vX; varying float vY;
void main(){
  float life = fract(aRnd.x + uTime * (6.7 * (0.8 + aRnd.y * 0.4))); // ~0.15 s lifetime
  float alive = step(aRnd.z, clamp((uThr - 0.6) / 1.4, 0.0, 1.0));
  float reach = 1.5 + uThr * 3.5;
  float len = 0.25 + uThr * 0.5;
  vec3 p = aAnchor + vec3(0.0, 0.0, life * reach + aCorner.y * len * 0.5);
  float w = 0.004 + aRnd.y * 0.004;
  if (aRnd.z > 0.5) p.x += aCorner.x * w; else p.y += aCorner.x * w; // half lie flat, half stand up: visible from any side
  vA = alive * (1.0 - life); vX = aCorner.x; vY = aCorner.y * 0.5 + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const emberFrag = /* glsl */ `varying float vA; varying float vX; varying float vY;
void main(){ float a = vA * (1.0 - abs(vX)) * smoothstep(1.0, 0.3, vY) * smoothstep(0.0, 0.2, vY); gl_FragColor = vec4(vec3(3.0) * a, a); }`

function Needles({ nozzles }: { nozzles: [number, number, number][] }) {
  const per = 36
  const n = nozzles.length * per
  const [geo, mat] = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const anchor = new Float32Array(n * 12), rnd = new Float32Array(n * 12), corner = new Float32Array(n * 8)
    const idx = new Uint32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const k = Math.floor(i / per), e = nozzles[k]
      const r = [Math.random(), Math.random(), Math.random()]
      const ja = Math.random() * Math.PI * 2, jr = Math.sqrt(Math.random()) * BELL[k] * 0.7
      for (let v = 0; v < 4; v++) {
        anchor.set([e[0] + Math.cos(ja) * jr, e[1] + Math.sin(ja) * jr, e[2] + 0.05], (i * 4 + v) * 3)
        rnd.set(r, (i * 4 + v) * 3)
        corner.set([v % 2 ? 1 : -1, v < 2 ? -1 : 1], (i * 4 + v) * 2)
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6)
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3))
    g.setAttribute('aAnchor', new THREE.BufferAttribute(anchor, 3))
    g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3))
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
    g.setIndex(new THREE.BufferAttribute(idx, 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: emberVert, fragmentShader: emberFrag, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uThr: { value: 0 } },
    })
    return [g, m] as const
  }, [nozzles, n])
  useFrame((s) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime
    mat.uniforms.uThr.value = rig.throttle
  })
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose() }, [geo, mat])
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

// Plasma wake: a soft strip streaming back from a nozzle, bent by the turn rate so it trails the curve.
const wakeVert = /* glsl */ `
uniform float uTurn, uLen, uVert; varying float vAlong; varying float vX;
void main(){
  float along = clamp(position.y + 0.5, 0.0, 1.0);
  float z = along * uLen;
  float w = position.x * (0.025 + along * 0.11); // thin wisps, never chunky
  vec3 p = mix(vec3(w, 0.0, z), vec3(0.0, w, z), uVert); // two crossed strips read as a volume from any side
  p.x -= uTurn * z * z * 0.9; // a left turn leaves the wake curving off to the left behind
  vAlong = along; vX = position.x * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const wakeFrag = /* glsl */ `
uniform float uGain; varying float vAlong; varying float vX;
void main(){
  float a = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.6) * pow(1.0 - min(abs(vX), 1.0), 2.0) * smoothstep(0.0, 0.06, vAlong);
  a = clamp(a * uGain, 0.0, 1.0);
  gl_FragColor = vec4(vec3(0.93, 0.95, 1.0) * a * 1.6, a);
}`
const WAKES: [number, number, number][] = [[-1.38, 0.58, 3.1], [1.38, 0.58, 3.1]]
const STRIP = new THREE.PlaneGeometry(1, 1, 1, 48)

function Wakes() {
  const mats = useMemo(() => [0, 1].map((v) => new THREE.ShaderMaterial({
    vertexShader: wakeVert, fragmentShader: wakeFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, fog: false, uniforms: { uTurn: { value: 0 }, uLen: { value: 10 }, uVert: { value: v }, uGain: { value: 0 } },
  })), [])
  useLayoutEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  useFrame(() => {
    for (const m of mats) {
      m.uniforms.uTurn.value = rig.turn
      m.uniforms.uLen.value = 4 + rig.speed * 9 // draws out in the surge, never past the lens
      m.uniforms.uGain.value = rig.warp * Math.max(0, rig.throttle - 0.3) * (0.3 + rig.speed * 0.5)
    }
  })
  return <>{WAKES.map((p, i) => mats.map((m, j) => <mesh key={`${i}-${j}`} position={p} geometry={STRIP} material={m} frustumCulled={false} />))}</>
}

const flameMat = (core: boolean, len: number) => new THREE.ShaderMaterial({
  vertexShader: flameVert, fragmentShader: flameFrag, transparent: true, depthWrite: false, fog: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uThr: { value: 0.12 }, uLen: { value: len }, uCore: { value: core ? 1 : 0 }, uPuff: { value: 0 }, uStretch: { value: 1 } },
})
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 28, 48, true)
const DISC = new THREE.CircleGeometry(1, 40)

function Starship() {
  const ship = useShip()
  const g = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const rear = useRef<THREE.PointLight>(null)
  const under = useRef<THREE.PointLight>(null)
  const pool = useRef<THREE.Mesh>(null)
  const flames = useMemo(() => [flameMat(true, 2.2), flameMat(false, 3.1)], []) // mantle 1.4x the core
  const bell = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: bellVert, fragmentShader: bellFrag, transparent: true, depthWrite: false, fog: false,
    blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uThr: { value: 0.12 } },
  }), [])
  useLayoutEffect(() => () => { ship.owned.forEach((m) => m.dispose()); ship.decalTex.dispose(); flames.forEach((m) => m.dispose()); bell.dispose() }, [ship, flames, bell])
  useFrame((s) => {
    const t = s.clock.elapsedTime
    const o = g.current!
    const idle = 1 - Math.min(1, rig.lift) // micro-hover settles as the ship climbs
    const inertia = Math.sin(t * 1.3) * 0.05 + Math.sin(t * 3.1) * 0.015 * rig.lift
    const w = rig.warp // in the wormhole: piloted drift through the currents, banking into the curve
    o.position.set(w * (Math.sin(t * 0.53) * 0.3 + Math.sin(t * 1.21) * 0.08), HOVER + rig.lift + inertia * (0.4 + idle) + w * Math.sin(t * 0.71 + 1) * 0.18, rig.shipZ)
    o.rotation.set(
      rig.pitch + Math.sin(t * 0.9) * 0.012 + w * Math.sin(t * 0.45) * 0.03,
      rig.yaw + w * rig.roll * -0.12, // nose tucks slightly into the turn
      rig.bank + Math.sin(t * 0.7) * 0.015 + w * (rig.roll + Math.sin(t * 1.6) * 0.04),
      'YXZ',
    )
    body.current!.scale.set(rig.pinch, rig.pinch, rig.stretch)
    // high-G vibration: summed fast sines on the hull only, so flames and camera stay steady
    const j = rig.jitter * 0.014
    body.current!.position.set((Math.sin(t * 91) + Math.sin(t * 67.3)) * j, (Math.sin(t * 83.7) + Math.sin(t * 59.1)) * j, -(rig.stretch - 1) * ship.dims.z * 0.5) // tail stays put; the ship elongates forward
    const breath = 0.85 + 0.15 * Math.sin(t * 2.4)
    for (const m of flames) {
      m.uniforms.uTime.value = t
      m.uniforms.uThr.value = rig.throttle
      m.uniforms.uPuff.value = rig.puff
      m.uniforms.uStretch.value = rig.stretch
    }
    bell.uniforms.uTime.value = t
    bell.uniforms.uThr.value = rig.throttle
    ship.skinShared.uTime.value = t
    ship.skinShared.uThr.value = rig.throttle
    const thr = rig.throttle + rig.puff * 1.5
    const flicker = 0.85 + 0.15 * Math.sin(t * 194.8) * Math.sin(t * 106.8) // 31 Hz x 17 Hz thrust flicker on the pad
    rear.current!.intensity = 4 + thr * 45 * breath * flicker
    under.current!.intensity = 2 + thr * 24 * breath * flicker // white-silver wash on the deck at lift-off
    const lab = rig.warp < 0.5
    pool.current!.visible = lab
    pool.current!.position.set(0, 0.36 - (HOVER + rig.lift), 0)
    ;(pool.current!.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.25 + rig.throttle * 0.45) / (1 + rig.lift * 0.6)
  })
  const { dims } = ship
  return (
    <group ref={g}>
      <group ref={body}>
        <primitive object={ship.model} />
        {NOZZLES.map((p, i) => (
          <group key={i} position={p}>
            {/* glow disc on the bell face; plumes rooted RECESS inside it, unit tube +Y turned onto +Z and scaled to the bell */}
            <mesh position-z={0.012} scale={BELL[i] * 1.1} geometry={DISC} material={bell} />
            {flames.map((m, j) => (
              <mesh key={j} position-z={-RECESS} rotation-x={Math.PI / 2} scale={[BELL[i], 1, BELL[i]]} geometry={TUBE} material={m} frustumCulled={false} />
            ))}
          </group>
        ))}
      </group>
      <Needles nozzles={NOZZLES} />
      <Wakes />
      <pointLight ref={rear} position={[0, dims.y * 0.5, dims.z / 2 + 0.6]} color="#cfdcff" distance={12} decay={2} />
      <pointLight ref={under} position={[0, -0.2, 0]} color="#e4ebff" distance={6} decay={2} />
      <pointLight position={[0, 0.35, 0]} color="#ff1a38" intensity={3.2} distance={6.5} decay={2} />
      {/* hover-light pool on the deck under the chassis */}
      <mesh ref={pool} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[dims.x * 0.42, 48]} />
        <meshBasicMaterial color="#dfe8ff" transparent depthWrite={false} blending={THREE.AdditiveBlending} alphaMap={poolTex} fog={false} />
      </mesh>
    </group>
  )
}

const poolTex = (() => {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, '#555')
  gr.addColorStop(1, '#000')
  c.fillStyle = gr
  c.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(cv)
})()

export default function Ship() {
  return (
    <ModelBoundary name={URL}>
      <Starship />
    </ModelBoundary>
  )
}

useGLTF.preload(URL)
