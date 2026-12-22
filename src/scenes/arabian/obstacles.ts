import * as THREE from 'three'
import { CENTER, HALF } from './terrain'

// Top surface of everything solid, one metre per cell over the playable square: the carpet slides along it.
const N = HALF * 2
const grid = new Float32Array(N * N).fill(-1e3)
const cell = (x: number, z: number) => {
  const i = Math.floor(x - CENTER.x + HALF), j = Math.floor(z - CENTER.z + HALF)
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i
}
export const solidTop = (x: number, z: number) => { const c = cell(x, z); return c < 0 ? -1e3 : grid[c] }
const raise = (x: number, y: number, z: number) => { const c = cell(x, z); if (c >= 0 && y > grid[c]) grid[c] = y }

// dense meshes (rocks): the vertices alone cover every cell
export function stampPoints(geo: THREE.BufferGeometry, m: THREE.Matrix4) {
  const pos = geo.getAttribute('position')
  for (let i = 0; i < pos.count; i += 2) { a.fromBufferAttribute(pos, i).applyMatrix4(m); raise(a.x, a.y, a.z) }
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
export function stampMesh(mesh: THREE.Mesh, floor: number) {
  const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index
  const n = idx ? idx.count : pos.count
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld)
    c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld)
    if (Math.max(a.y, b.y, c.y) < floor) continue
    const steps = Math.min(64, Math.ceil(Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z)) / 0.7)) || 1
    for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) {
      const s = u / steps, t = v / steps, r = 1 - s - t
      raise(a.x * r + b.x * s + c.x * t, a.y * r + b.y * s + c.y * t, a.z * r + b.z * s + c.z * t)
    }
  }
}
