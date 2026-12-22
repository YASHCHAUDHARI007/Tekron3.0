import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { ARABIAN_EVENTS, type ArabianEvent, type PalaceId } from '../../data/arabianEvents'
import { gateFlare, type FireSpot } from './Fire'
import { material } from './materials'
import Optional from './Optional'
import { stampMesh } from './obstacles'
import { metric } from './tale'
import { getTerrainHeight } from './terrain'
import { useArabian } from './stage'

// Where each gate is, for the proximity banner and teleport. The model's `gate_anchor` replaces these on load.
export const gates = Object.fromEntries(ARABIAN_EVENTS.map((e) => [e.id, new THREE.Vector3(e.x + Math.sin(e.yaw) * 30, getTerrainHeight(e.x, e.z) + 2, e.z + Math.cos(e.yaw) * 30)])) as Record<PalaceId, THREE.Vector3>

function Palace({ e, index, onFires }: { e: ArabianEvent; index: number; onFires: (id: PalaceId, f: FireSpot[]) => void }) {
  const { scene } = useGLTF(e.model)
  const { root, rings } = useMemo(() => {
    const root = scene.clone(true), rings: THREE.Object3D[] = []
    root.position.set(e.x, getTerrainHeight(e.x, e.z) - 0.35, e.z) // the sand has crept up the plinth
    root.rotation.y = e.yaw
    root.updateMatrixWorld(true)
    const banners: THREE.Mesh[] = []
    root.traverse((o) => {
      if (/^ring_\d$/.test(o.name)) rings.push(o)
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      if ((mesh.material as THREE.Material).name === 'cloth_banner') banners.push(mesh)
      mesh.material = material((mesh.material as THREE.Material).name)
      mesh.castShadow = mesh.receiveShadow = true
    })
    for (const m of banners) { // the wind shader moves these in metres
      const flat = new THREE.Mesh(metric(m, root), m.material)
      flat.castShadow = true
      m.removeFromParent()
      root.add(flat)
    }
    return { root, rings: rings.sort((a, b) => a.name.localeCompare(b.name)) }
  }, [scene, e])
  useLayoutEffect(() => {
    const fires: FireSpot[] = []
    root.traverse((o) => {
      if (/^fire_\d/.test(o.name)) fires.push({ p: o.getWorldPosition(new THREE.Vector3()), size: 1.15, group: index })
      if (o.name === 'gate_anchor') o.getWorldPosition(gates[e.id])
      if ((o as THREE.Mesh).isMesh && !o.name.startsWith('ring')) stampMesh(o as THREE.Mesh, root.position.y + 0.8)
    })
    onFires(e.id, fires)
  }, [root, e, index, onFires])
  useFrame((_, dt) => {
    rings.forEach((r, i) => r.rotateOnAxis(AXES[i % 3], dt * (i % 2 ? -1 : 1) * (0.16 + i * 0.07)))
  })
  return <primitive object={root} />
}
const AXES = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]

export default function Palaces({ onFires }: { onFires: (id: PalaceId, f: FireSpot[]) => void }) {
  useFrame((_, dt) => {
    const g = useArabian.getState().gate, k = 1 - Math.exp(-dt * 3)
    ARABIAN_EVENTS.forEach((e, i) => gateFlare.value.setComponent(i, gateFlare.value.getComponent(i) + ((g === e.id ? 1 : 0) - gateFlare.value.getComponent(i)) * k))
  })
  return <>{ARABIAN_EVENTS.map((e, i) => <Optional key={e.id} name={e.model}><Palace e={e} index={i} onFires={onFires} /></Optional>)}</>
}
