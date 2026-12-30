// Unit meshes, about 1 metre across. The order matches the M_* constants in game/draw/batch.blood.
import * as THREE from 'three'
import { spectator } from './sculpt.js'
import { RoundedBoxGeometry } from '../vendor/three/jsm/geometries/RoundedBoxGeometry.js'

const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n)
// Repeatable random numbers, so every load builds the same leaves.
function dice(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

/** Joins geometries into one plain triangle list. */
function merge(list) {
  const out = { position: [], normal: [], uv: [] }
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0, n = g.attributes.position.count
    out.position.push(...g.attributes.position.array); out.normal.push(...g.attributes.normal.array)
    if (g.attributes.uv) out.uv.push(...g.attributes.uv.array); else for (let i = 0; i < n * 2; i++) out.uv.push(0)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2))
  return g
}
/** Turns triangles to face outward and rebuilds normals. */
function outward(g) {
  const p = g.attributes.position, ix = g.index?.array ?? Array.from({ length: p.count }, (_, i) => i), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let vol = 0
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]); vol += a.dot(b.cross(c)) }
  if (vol < 0) { const f = Array.from(ix); for (let i = 0; i < f.length; i += 3) [f[i], f[i + 1]] = [f[i + 1], f[i]]; g.setIndex(f) }
  g.computeVertexNormals()
  return g
}
const at = (g, x, y, z, sx = 1, sy = sx, sz = sx) => g.scale(sx, sy, sz).translate(x, y, z)

/** Bends every vertex, then rebuilds smooth normals. */
function sculpt(g, f) {
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals()
  return g
}

function box() {
  const g = new RoundedBoxGeometry(1, 1, 1, 2, .025)
  // Marks boxes for the shader, which gives them the same bevel in metres at every size.
  g.setAttribute('aBox', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1))
  return g
}
function hill() {
  // Same smoothstep profile as `ground_at` in game/world/realm.blood.
  const pts = []
  for (let i = 32; i >= 0; i--) { const r = i / 32, t = 1 - r; pts.push([r, t * t * (3 - 2 * t)]) }
  return lathe(pts, 48)
}
const rock = () => sculpt(new THREE.IcosahedronGeometry(.5, 3), v => v.multiplyScalar(1 + .16 * Math.sin(v.x * 13 + 1) * Math.cos(v.y * 11) + .1 * Math.sin(v.z * 17 + 2) + .05 * Math.sin(v.x * 31 + v.y * 27)))
function prism() {
  const s = new THREE.Shape([new THREE.Vector2(-.5, -.5), new THREE.Vector2(.5, -.5), new THREE.Vector2(0, .5)])
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5)
}
const wheel = () => lathe([[.3, -.36], [.33, -.46], [.42, -.5], [.48, -.4], [.5, -.2], [.5, .2], [.48, .4], [.42, .5], [.33, .46], [.3, .36]], 28).rotateZ(Math.PI / 2)
function rim() {
  const parts = [lathe([[.44, -.5], [.5, -.5], [.5, .5], [.44, .5], [.42, .2], [.42, -.2], [.44, -.5]], 28), at(new THREE.CylinderGeometry(.13, .13, .9, 14), 0, 0, 0)]
  for (let i = 0; i < 5; i++) for (const y of [-.36, .36]) parts.push(new THREE.BoxGeometry(.11, .12, .4).translate(0, y, .26).rotateY(i * Math.PI * .4))
  return merge(parts).rotateZ(Math.PI / 2)
}
const capsule = () => lathe([[.001, -.56], [.22, -.545], [.38, -.5], [.47, -.42], [.5, -.3], [.5, .3], [.47, .42], [.38, .5], [.22, .545], [.001, .56]], 14)

// People. Each part runs along +y and faces -z.
const limb = () => lathe([[.001, -.56], [.3, -.54], [.46, -.47], [.5, -.34], [.49, -.12], [.43, .12], [.37, .32], [.36, .46], [.27, .53], [.001, .55]], 14)
function torso() {
  // Rings of height, half width, half depth and forward shift, from hips to neck.
  const rings = [[-.53, .3, .2, 0], [-.5, .4, .27, 0], [-.34, .41, .28, 0], [-.14, .38, .255, .01], [.06, .42, .28, -.01], [.24, .48, .31, -.02], [.36, .49, .29, -.01], [.44, .42, .24, 0], [.5, .27, .19, .01], [.55, .15, .14, .02]]
  const n = 22, pos = [], idx = []
  for (const [y, w, d, z] of rings) for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = .78
    pos.push(Math.sign(c) * Math.abs(c) ** e * w, y, Math.sign(s) * Math.abs(s) ** e * d + z)
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * (n + 1) + i, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  return outward(g)
}
const bump = (d, w) => Math.exp(-d * d / (w * w))
function head() {
  const face = sculpt(new THREE.SphereGeometry(.5, 30, 24), v => {
    const y = v.y, front = Math.max(0, -v.z * 2)
    if (y < 0) { v.x *= 1 + y * .5; v.z *= 1 + y * (v.z > 0 ? .75 : .16) }     // jaw and nape
    if (v.z > 0) v.z *= 1.06                                                  // back of the skull
    v.z -= front * .1 * bump(v.x, .055) * bump(y + .06, .11)                   // nose
    v.z -= front * .03 * bump(y - .12, .05) * bump(v.x, .24)                   // brow
    v.z += front * .06 * bump(y - .02, .06) * bump(Math.abs(v.x) - .17, .08)   // eye sockets
    v.z -= front * .035 * bump(y + .25, .035) * bump(v.x, .11)                 // lips
    v.z -= front * .05 * bump(y + .42, .08) * bump(v.x, .13)                   // chin
  })
  const ear = s => at(new THREE.SphereGeometry(.5, 10, 8), s * .485, -.02, .04, .09, .24, .15)
  return merge([face, ear(1), ear(-1)])
}
function hair() {
  const g = new THREE.SphereGeometry(.545, 26, 20).toNonIndexed(), p = g.attributes.position, keep = []
  for (let i = 0; i < p.count; i += 3) {
    let y = 0, z = 0
    for (let k = 0; k < 3; k++) { y += p.getY(i + k) / 3; z += p.getZ(i + k) / 3 }
    if (y > (z < -.05 ? .2 : z < .12 ? .02 : -.2)) for (let k = 0; k < 3; k++) keep.push(p.getX(i + k), p.getY(i + k), p.getZ(i + k) * (p.getZ(i + k) > 0 ? 1.06 : 1))
  }
  const o = new THREE.BufferGeometry()
  o.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3))
  o.setAttribute('normal', new THREE.Float32BufferAttribute(keep.map(v => v * 1.83), 3))
  return o
}
const shoe = () => sculpt(new THREE.SphereGeometry(.5, 18, 12), v => {
  if (v.y < -.3) v.y = -.3
  if (v.z < 0) v.y *= v.y > 0 ? 1 + v.z * .9 : 1       // the toe is lower than the ankle
  v.x *= .85 - .3 * bump(v.z - .12, .2)
})
function hand() {
  const parts = [at(new THREE.SphereGeometry(.5, 12, 10), 0, -.1, 0, .8, .66, .42)]
  for (let i = 0; i < 4; i++) parts.push(new THREE.CapsuleGeometry(.09, .34, 3, 8).rotateX(-.3).translate((i - 1.5) * .19, .3 - Math.abs(i - 1.4) * .05, -.08))
  parts.push(new THREE.CapsuleGeometry(.1, .24, 3, 8).rotateZ(.7).translate(-.42, .02, -.1))
  return merge(parts)
}

// Vehicles. A side outline in (z, y) is swept across x, with rounded shoulders and leaning sides.
function loft(outline, lean = 0, round = .045) {
  const c = outline.reduce((s, p) => [s[0] + p[0] / outline.length, s[1] + p[1] / outline.length], [0, 0])
  const rows = [[-.5, 1 - round], [-.475, 1 - round * .3], [-.42, 1], [.42, 1], [.475, 1 - round * .3], [.5, 1 - round]], n = outline.length
  const pos = [], idx = []
  const put = (x, k, p) => { const y = c[1] + (p[1] - c[1]) * k; pos.push(x * (1 - lean * Math.max(0, y)), y - .5, c[0] + (p[0] - c[0]) * k) }
  for (const [x, k] of rows) for (const p of outline) put(x, k, p)
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n) }
  const skin = new THREE.BufferGeometry()
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skin.setIndex(idx); outward(skin)
  const flat = outline.map(p => new THREE.Vector2(p[0], p[1])), tris = THREE.ShapeUtils.triangulateShape(flat, []), cap = []
  for (const s of [-1, 1]) {
    const from = pos.length / 3
    for (const p of outline) put(s * .5, 1 - round, p)
    const pts = pos.slice(from * 3)
    for (const t of tris) for (const i of s < 0 ? t : [t[0], t[2], t[1]]) cap.push(...pts.slice(i * 3, i * 3 + 3))
  }
  const side = new THREE.BufferGeometry()
  side.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3)); outward(side)
  return merge([skin, side])
}
const arch = (z, rz, ry) => Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI; return [z + Math.cos(a) * rz, .04 + Math.sin(a) * ry] })
const car = () => loft([[-.46, .04], [-.49, .16], [-.5, .4], [-.49, .56], [-.455, .68], [-.36, .78], [-.24, .86], [-.17, .91], [-.05, .95], [.12, .98], [.3, .98], [.41, .95], [.47, .87], [.495, .68], [.5, .4], [.48, .14], [.45, .04], ...arch(.31, .094, .62), ...arch(-.31, .094, .62)], .07)
const CABIN = [[-.5, 0], [-.4, .36], [-.27, .8], [-.2, .94], [-.1, 1], [.14, 1], [.26, .93], [.36, .7], [.5, 0]]
const cabin = () => loft(CABIN, .24, .03)
function roof() {
  const top = loft([[-.255, .84], [-.2, .97], [-.1, 1.05], [.14, 1.05], [.27, .97], [.33, .8], [.24, .9], [.13, .97], [-.1, .97], [-.18, .9]], .24, .02)
  const post = (z0, y0, z1, y1, w) => [-1, 1].map(s => {
    const a = new THREE.Vector3(s * .5 * (1 - .24 * y0) * 1.01, y0 - .5, z0), b = new THREE.Vector3(s * .5 * (1 - .24 * y1) * 1.01, y1 - .5, z1), d = b.clone().sub(a)
    return new THREE.BoxGeometry(.035, d.length(), w).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  })
  return merge([top, ...post(-.49, 0, -.23, .9, .03), ...post(.01, 0, .01, .99, .04), ...post(.47, 0, .3, .88, .08)])
}

// Plants. Leaves are cards; the shader cuts leaf shapes out of them. A `uv.x` of -1 marks solid parts.
function leaves(n = 120) {
  const r = dice(7), parts = [], up = new THREE.Vector3()
  const core = new THREE.IcosahedronGeometry(.33, 1); core.attributes.uv.array.fill(-1); parts.push(core)
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + .5) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y), k = .36 + r() * .14
    up.set(Math.cos(a) * s, y, Math.sin(a) * s)
    const g = new THREE.PlaneGeometry(.34, .34)
    g.rotateZ(r() * 6.28).rotateX((r() - .5) * 1.5).rotateY((r() - .5) * 1.5)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), up)).translate(up.x * k, up.y * k, up.z * k)
    // Light the crown as one round shape instead of as separate cards.
    const p = g.attributes.position, m = g.attributes.normal, v = new THREE.Vector3()
    for (let j = 0; j < 4; j++) { v.fromBufferAttribute(p, j).normalize().lerp(up, .3).normalize(); m.setXYZ(j, v.x, v.y, v.z) }
    parts.push(g)
  }
  return merge(parts)
}
function frond() {
  // A palm branch along +y that droops toward -z, with leaflets on both sides.
  const parts = [], n = 22
  const bend = t => new THREE.Vector3(0, t - .5, -.32 * t * t)
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const t = (i + 1) / n, b = bend(t), l = .3 * Math.sin(Math.min(1, t * 1.15 + .1) * Math.PI * .92) + .05
    const g = new THREE.BufferGeometry(), e = [b.x + s * l, b.y + l * .55, b.z - l * .5]
    g.setAttribute('position', new THREE.Float32BufferAttribute([b.x, b.y - .022, b.z, ...e, b.x, b.y + .022, b.z], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, .1, 1, s * .4, .1, .9, 0, .1, 1], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, -1, -1, -1, -1], 2))
    parts.push(g)
  }
  return merge(parts)
}

/** One wing of a bird, hinged at x = 0 and swept back toward the tip. */
function wing() {
  const g = new THREE.BufferGeometry(), p = [0,0,-.16, .5,.04,-.2, 0,0,.14, .5,.04,-.2, .52,.04,.08, 0,0,.14, .5,.04,-.2, 1,0,.12, .52,.04,.08], q = []
  for (let i = 0; i < 27; i += 9) { q.push(...p.slice(i, i + 9), ...p.slice(i, i + 3), ...p.slice(i + 6, i + 9), ...p.slice(i + 3, i + 6)) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3 * 2), 2)); g.computeVertexNormals()
  return g
}

export function makeMeshes() {
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const disc = new THREE.CircleGeometry(.5, 64).rotateX(-Math.PI / 2)
  return [
    box(),
    lathe([[.001, -.5], [.47, -.5], [.5, -.47], [.5, .47], [.47, .5], [.001, .5]], 18),
    new THREE.SphereGeometry(.5, 24, 16),
    new THREE.ConeGeometry(.5, 1, 20),
    capsule(),
    wheel(),
    prism(),
    new THREE.SphereGeometry(.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    rock(),
    new THREE.TorusGeometry(.5, .03, 8, 48).rotateX(Math.PI / 2),
    flat, disc, leaves(), hill(),
    torso(), limb(), head(), hair(), shoe(), hand(),
    car(), cabin(), roof(), frond(), rim(), spectator(),
    new THREE.BufferGeometry(), // 26 marks people: see people.js
    wing(),
  ]
}
