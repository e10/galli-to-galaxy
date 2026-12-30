// Real blades of grass around the camera. One patch follows the player and grows only inside the
// lawns that Blood's scenery lists. Outfields are mown flat, so round sheets grow none.
import * as THREE from 'three'
import { bladeMaterial, AREAS, HOLES } from './materials.js'
import { WORDS } from './instances.js'

const SIDE = 190, SIZE = 46   // tufts along one edge, and metres covered

export class Grass {
  constructor(scene) {
    const pos = [], nor = [], idx = []
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, x = Math.cos(a) * .02 * i, z = Math.sin(a) * .02 * i, c = Math.cos(a * 1.7) * .011, s = Math.sin(a * 1.7) * .011, bx = Math.cos(a * 2.3) * .35, bz = Math.sin(a * 2.3) * .35, k = pos.length / 3, h = .65 + .35 * Math.abs(Math.sin(i * 5.1))
      pos.push(x - c, 0, z - s, x + c, 0, z + s, x - c * .7 + bx * .05, h * .55, z - s * .7 + bz * .05, x + c * .7 + bx * .05, h * .55, z + s * .7 + bz * .05, x + bx * .16, h, z + bz * .16)
      for (let j = 0; j < 5; j++) nor.push(bx * .5, 1, bz * .5)
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4)
    }
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2))
    g.setIndex(idx); g.instanceCount = SIDE * SIDE
    this.mat = bladeMaterial(SIDE, SIZE)
    this.mesh = new THREE.Mesh(g, this.mat)
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true
    scene.add(this.mesh)
    this.lawns = []; this.holes = []
  }
  /** Finds lawns (grass sheets) and holes in them (pitches, ponds, paths) in the scenery rows. */
  scan(f) {
    this.lawns = []; this.holes = []
    for (let o = 0; o < f.length; o += WORDS) {
      const mesh = f[o], mat = f[o + 1], w = f[o + 9], d = f[o + 11]
      if (mesh !== 10 && mesh !== 11 || f[o + 3] < 0) continue
      const spot = { x: f[o + 2], z: f[o + 4], w: w / 2, d: d / 2, y: f[o + 3], c: new THREE.Color().setRGB(f[o + 12], f[o + 13], f[o + 14], THREE.SRGBColorSpace) }
      if (mat === 3 && w < 400) { if (mesh === 10) this.lawns.push(spot) }
      else if (mat !== 0 && mat !== 1 && w < 60 && d < 200) this.holes.push(spot)
    }
  }
  update(x, z, on) {
    const near = list => list.map(l => [Math.hypot(Math.max(0, Math.abs(l.x - x) - l.w), Math.max(0, Math.abs(l.z - z) - l.d)), l]).filter(e => e[0] < SIZE / 2).sort((a, b) => a[0] - b[0] || b[1].y - a[1].y).map(e => e[1])
    const a = on ? near(this.lawns).slice(0, AREAS) : [], u = this.mat.userData.u
    this.mesh.visible = a.length > 0
    if (!a.length) return
    const h = near(this.holes).slice(0, HOLES)
    u.uFocus.value.set(x, z)
    for (let i = 0; i < AREAS; i++) { const l = a[i]; u.uArea.value[i].set(l?.x ?? 0, l?.z ?? 0, l ? l.w : -1, l?.d ?? 0); u.uTone.value[i].set(l?.c.r ?? 0, l?.c.g ?? 0, l?.c.b ?? 0, l?.y ?? 0) }
    for (let i = 0; i < HOLES; i++) { const l = h[i]; u.uHole.value[i].set(l?.x ?? 0, l?.z ?? 0, l ? l.w : -1, l?.d ?? 0) }
  }
}
