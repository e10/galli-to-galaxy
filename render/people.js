// Draws every person as layers of skinned, instanced meshes: skin, hair, shirt, trousers and so on.
// Blood solves the joints (including the two-bone inverse kinematics of arms and legs) and sends
// one row of joint positions per person; this file turns them into bone matrices in a texture.
import * as THREE from 'three'
import { partMesh, S, E, W, H, K, A, HEAD, ARM } from './sculpt.js'
import { personMaterial, personDepth } from './materials.js'

export const PERSON = 26, ROWS = 4
const BONES = 15, V = THREE.Vector3, Q = THREE.Quaternion
const v = a => new V(...a), left = a => new V(-a[0], a[1], a[2])
// Where each bone turns, in the modelling pose.
const PIVOT = [new V(0, H[1], 0), new V(0, S[1], S[2]), v(HEAD)]
for (const p of [S, E, W, H, K, A]) PIVOT.push(left(p), v(p))
const dir = (a, b) => b.clone().sub(a).normalize()
const REST = { arm: [left(ARM), v(ARM)], thigh: [dir(left(H), left(K)), dir(v(H), v(K))], shin: [dir(left(K), left(A)), dir(v(K), v(A))] }

const j = Array.from({ length: 15 }, () => new V()), q = Array.from({ length: BONES }, () => new Q())
const X = new V(), Y = new V(), Z = new V(), T = new V(), D = new V(), m4 = new THREE.Matrix4(), arc = new Q(), e = new THREE.Euler(), UP = new V(0, 1, 0)

/** A rotation whose x axis follows `x` and whose y axis leans to `y`. */
function basis(out, x, y) {
  X.copy(x).normalize(); Y.copy(y).addScaledVector(X, -y.dot(X)).normalize(); Z.crossVectors(X, Y)
  return out.setFromRotationMatrix(m4.makeBasis(X, Y, Z))
}
/** Turns `rest` by the parent, then swings it the short way onto the limb from `a` to `b`. */
function swing(out, parent, rest, a, b) {
  T.copy(rest).applyQuaternion(parent); D.copy(b).sub(a)
  if (D.lengthSq() < 1e-8) return out.copy(parent)
  return out.copy(arc.setFromUnitVectors(T, D.normalize())).multiply(parent)
}
const hex = (n, c) => c.setRGB((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, THREE.SRGBColorSpace)
const tmp = new THREE.Color(), GREY = [0x17110e, 0x1d1511, 0x120e0c, 0x2a1d16, 0x17110e, 0x6f6a64, 0x100d0c, 0x241812]

const SAREE = [0xc2185b, 0x0f8f86, 0xe08a1e, 0xb3202a, 0x6a3fa0, 0x2f8f4e, 0x2a5fb0, 0xd9572f]

export class People {
  constructor(scene) {
    this.scene = scene; this.layers = new Map(); this.rows = 0; this.todo = []
    this.grow(64)
  }
  grow(n) {
    const old = this.tex
    this.cap = n; this.data = new Float32Array(BONES * 3 * 4 * n)
    this.tex = new THREE.DataTexture(this.data, BONES * 3, n, THREE.RGBAFormat, THREE.FloatType)
    if (old) { this.data.set(old.image.data); old.dispose() }
    this.uniform ??= { value: null }; this.uniform.value = this.tex
  }
  show(on) { for (const l of this.layers.values()) l.mesh.visible = on && l.n > 0 }
  begin(eye) { this.eye = eye; this.rows = 0; for (const l of this.layers.values()) l.n = 0 }
  /** Reads one person from `ROWS` instance rows starting at `o`. */
  add(f, o) {
    const g = i => f[o + Math.floor(i / 15) * 16 + i % 15 + 1], row = this.rows++
    if (row >= this.cap) this.grow(this.cap * 2)
    const flags = g(4) | 0, size = g(13) || 1, yaw = g(3)
    for (let i = 0; i < 15; i++) j[i].set(g(14 + i * 3), g(15 + i * 3), g(16 + i * 3))
    const [hip, chest, head, sl, sr, el, er, wl, wr, hl, hr, kl, kr, al, ar] = j
    // Trunk: hips and shoulders each give an axis, the spine gives the other.
    const mid = new V().addVectors(sl, sr).multiplyScalar(.5), seat = new V().addVectors(hl, hr).multiplyScalar(.5), spine = new V().subVectors(mid, seat).normalize()
    basis(q[1], new V().subVectors(sr, sl), spine)
    basis(q[0], new V().subVectors(hr, hl), new V().lerpVectors(UP, spine, .6))
    q[2].setFromEuler(e.set(g(10), g(9), 0, 'YXZ'))
    const arms = [[sl, el, wl], [sr, er, wr]], legs = [[hl, kl, al], [hr, kr, ar]], at = [seat, mid, head]
    for (let s = 0; s < 2; s++) {
      swing(q[3 + s], q[1], REST.arm[s], arms[s][0], arms[s][1])
      swing(q[5 + s], q[3 + s], REST.arm[s], arms[s][1], arms[s][2])
      q[7 + s].copy(q[5 + s])
      swing(q[9 + s], q[0], REST.thigh[s], legs[s][0], legs[s][1])
      swing(q[11 + s], q[9 + s], REST.shin[s], legs[s][1], legs[s][2])
      // Feet keep level and point where the hips point, tipped by the step.
      const hips = e.setFromQuaternion(q[0], 'YXZ').y
      q[13 + s].setFromEuler(e.set(g(11 + s), hips + (s ? -.12 : .12), 0, 'YXZ'))
      at[3 + s] = arms[s][0]; at[5 + s] = arms[s][1]; at[7 + s] = arms[s][2]; at[9 + s] = legs[s][0]; at[11 + s] = legs[s][1]; at[13 + s] = legs[s][2]
    }
    const turn = new Q().setFromAxisAngle(UP, yaw), d = this.data
    for (let b = 0; b < BONES; b++) {
      const r = q[b].premultiply(turn), t = T.copy(at[b]).applyQuaternion(turn).multiplyScalar(size)
      m4.makeRotationFromQuaternion(r); const n = m4.elements, p = PIVOT[b], k = (row * BONES + b) * 12
      for (let c = 0; c < 3; c++) {
        const a = n[c] * size, bb = n[4 + c] * size, cc = n[8 + c] * size
        d[k + c * 4] = a; d[k + c * 4 + 1] = bb; d[k + c * 4 + 2] = cc
        d[k + c * 4 + 3] = (c === 0 ? g(0) + t.x : c === 1 ? g(1) + t.y : g(2) + t.z) - a * p.x - bb * p.y - cc * p.z
      }
    }
    this.dress(flags, row, Math.hypot(g(0) - this.eye.x, g(1) + 1 - this.eye.y, g(2) - this.eye.z), [g(5), g(6), g(7), g(8)])
  }
  /** Chooses the layers one person wears. */
  dress(fl, row, far, [shirt, legs, skin, hat]) {
    const kind = fl & 3, bare = fl & 4, helmet = fl & 8, pads = fl & 16, grip = fl & 32, glove = fl & 64, ghost = !!(fl & 128), alien = fl & 256, woman = fl & 512, who = fl >> 12 & 255
    const level = far < 9 ? 0 : far < 26 ? 1 : 2, player = !bare
    const put = (part, mat, color, k = 1) => this.put(part, ghost ? 'ghost' : mat, level, row, hex(color, tmp).multiplyScalar(k), who, (woman ? 1 : 0) + (player ? 2 : 0))
    const body = alien ? 'alien' : 'skin'
    if (!alien) {
      put(woman ? 'face_w' : 'head', 'face', skin)
      const hair = bare ? hat : GREY[who & 7]
      if (!helmet) put(woman ? (kind === 2 || who % 3 === 0 ? 'bun' : 'long') : bare ? (who % 5 < 2 ? 'side' : 'short') : 'short', 'hair', hair)
      if (helmet) { put('helmet', 'gloss', hat); put('grille', 'steel', 0xc9ced6) } else if (!bare) put('cap', 'canvas', hat)
    } else if (helmet) { /* aliens wear their own heads */ }
    const long = kind === 1 || bare && kind === 0 && !woman && who % 3 === 1
    put(long || glove ? 'forearm' : grip ? 'fist' : 'open', body, skin)
    if (long && !glove) put(grip ? 'fist' : 'open', body, skin)
    if (glove) put(grip ? 'batglove' : 'keepglove', 'canvas', grip ? 0xf1ece0 : 0xd9b25a)
    if (kind === 1) { put('kurta', 'shirt', shirt); put('trousers', 'trouser', 0xe6e0d2) }
    else if (kind === 2) { const c = SAREE[who >> 2 & 7]; put('blouse', 'shirt', c, .55); put('skirt', 'silk', c); put('drape', 'silk', c) }
    else if (woman && bare) { put('tunic', 'shirt', shirt); put('trousers', 'trouser', legs) }
    else { put(long ? 'long_shirt' : 'shirt', 'shirt', shirt); put('trousers', 'trouser', legs) }
    if (pads) put('pads', 'canvas', 0xf4f0e6)
    put('shoes', 'shoe', bare ? [0x2c1f18, 0x1a1a1c, 0xd8d4ca, 0x5a3a24][who & 3] : 0xf0eee8)
  }
  put(part, mat, level, row, color, who, style) {
    // Fine meshes are built when first needed, one a frame; until then the coarser one stands in.
    while (level < 2 && !partMesh(part, level, true)) { if (!this.todo.some(t => t[0] === part && t[1] === level)) this.todo.push([part, level]); level++ }
    const key = `${part}/${mat}/${level}`
    let l = this.layers.get(key)
    if (!l || l.n >= l.cap) {
      const cap = l ? l.cap * 2 : 16, geo = new THREE.BufferGeometry().copy(partMesh(part, level)), who4 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
      geo.setAttribute('aWho', who4)
      const mesh = new THREE.InstancedMesh(geo, personMaterial(mat, this.uniform), cap), id = new THREE.Matrix4()
      for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, id)
      mesh.setColorAt(0, color); mesh.frustumCulled = false; mesh.castShadow = mat !== 'ghost'; mesh.receiveShadow = true
      mesh.customDepthMaterial = personDepth(this.uniform)
      who4.setUsage(THREE.DynamicDrawUsage)
      if (l) { who4.array.set(l.who.array); mesh.instanceColor.array.set(l.mesh.instanceColor.array); this.scene.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.dispose() }
      this.scene.add(mesh)
      this.layers.set(key, l = { mesh, who: who4, cap, n: l ? l.n : 0 })
    }
    l.who.setXYZ(l.n, row, who, style); l.mesh.setColorAt(l.n++, color)
  }
  end() {
    for (const l of this.layers.values()) {
      l.mesh.count = l.n; l.mesh.visible = l.n > 0
      if (l.n) { l.who.needsUpdate = true; l.mesh.instanceColor.needsUpdate = true }
    }
    this.tex.needsUpdate = true
    const next = this.todo.shift(); if (next) partMesh(...next)
  }
}
