import { bake } from './terrain'

const b = bake()
postMessage(b, { transfer: [b.xs.buffer, b.zs.buffer, b.heights.buffer, b.normals.buffer, b.map.buffer] })
