// Turns Blood's flat instance rows into instanced meshes, one per mesh and material pair.
import * as THREE from 'three'
import { SIGN, leafDepth } from './materials.js'
import { WET } from './passes.js'
import { People, PERSON, ROWS } from './people.js'

export const WORDS = 16
const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color()
const LEAF = 17, BALL = 2, CROWD = 25
let BEAD = null
let cutout = null
const FLAT = new Set([10, 11])   // ground sheets receive shadows but never cast them
const NO_CAST = new Set([7, 11, 14, 16, 19, 26, 27, 28]) // glass, glow, water, ghost, decoy, crowd, puddle, screen
const LOOK_BACK = new Set([7, 14, 27])   // glass, water and puddles are drawn after the rest: see passes.js

function put(mesh, i, f, o) {
  m.compose(p.set(f[o + 2], f[o + 3], f[o + 4]), q.set(f[o + 5], f[o + 6], f[o + 7], f[o + 8]), s.set(f[o + 9], f[o + 10], f[o + 11]))
  mesh.setMatrixAt(i, m)
  // Colours brighter than 1 keep their hue and carry the excess as light for the bloom pass.
  // Signs carry a picture number, not a colour.
  if (f[o + 1] === SIGN) { mesh.setColorAt(i, c.setRGB(f[o + 12], f[o + 13], f[o + 14], THREE.LinearSRGBColorSpace)); return }
  const k = Math.max(1, f[o + 12], f[o + 13], f[o + 14])
  mesh.setColorAt(i, c.setRGB(f[o + 12] / k, f[o + 13] / k, f[o + 14] / k, THREE.SRGBColorSpace).multiplyScalar(k * 1.1))
}

function make(geo, mat, k, n) {
  const mesh = new THREE.InstancedMesh(geo, mat, n)
  const [g, t] = [k >> 8, k & 255]
  mesh.castShadow = !FLAT.has(g) && !NO_CAST.has(t)
  mesh.receiveShadow = t !== 11 && t !== 16
  if (LOOK_BACK.has(t)) mesh.layers.set(WET)
  if (t === LEAF) mesh.customDepthMaterial = cutout ??= leafDepth()
  return mesh
}

const SEA = 10 << 8 | 14, big = (f, rows) => f[rows[0] + 9] > 200
/** The open sea needs many small triangles near the shore for its waves, and few far out. */
function sea() {
  const g = new THREE.PlaneGeometry(1, 1, 150, 260).rotateX(-Math.PI / 2), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i) * 2; p.setX(i, (p.getX(i) + .5) ** 2.6 - .5); p.setZ(i, .5 * Math.sign(z) * Math.abs(z) ** 2) }
  return g
}

/** Scenery: built once per realm and split into tiles so distant ones are culled. */
export function buildStatic(f, geos, mats, tile = 110) {
  const group = new THREE.Group(), bins = new Map(), bead = BEAD ??= new THREE.SphereGeometry(.5, 12, 8)
  group.userData.small = []
  for (let o = 0; o < f.length; o += WORDS) {
    const big = Math.max(f[o + 9], f[o + 11]) > tile
    // Small things go in bins of their own, which `near` hides once they are too far off to matter.
    const size = Math.max(f[o + 9], f[o + 10], f[o + 11]), kind = f[o] === CROWD ? '' : size < .7 ? 'bead' : size < 1.4 ? 'small' : ''
    const key = `${(f[o] << 8) | f[o + 1]}/${kind}/${big ? 'big' : `${Math.floor(f[o + 2] / tile)},${Math.floor(f[o + 4] / tile)}`}`
    let b = bins.get(key); if (!b) bins.set(key, b = [])
    b.push(o)
  }
  for (const [key, rows] of bins) {
    const k = parseInt(key), mesh = make(k === SEA && big(f, rows) ? sea() : k >> 8 === BALL && key.includes('bead') ? bead : geos[k >> 8], mats[k & 255], k, rows.length)
    rows.forEach((o, i) => put(mesh, i, f, o))
    mesh.computeBoundingSphere()
    if (key.includes('bead') || key.includes('small')) group.userData.small.push(mesh)
    group.add(mesh)
  }
  return group
}

/** Shows only the small scenery within `reach` metres of the eye. */
export function near(group, eye, reach) {
  for (const m of group.userData.small) m.visible = m.boundingSphere.center.distanceTo(eye) - m.boundingSphere.radius < reach
}

/** Moving things: refilled every frame into meshes that grow when needed. */
export class Dynamic {
  constructor(scene, geos, mats) { Object.assign(this, { scene, geos, mats, map: new Map(), people: new People(scene) }) }
  show(on) { this.people.show(on); for (const e of this.map.values()) e.mesh.visible = on && e.n > 0 }
  update(f, eye) {
    this.people.begin(eye)
    for (const e of this.map.values()) e.n = 0
    for (let o = 0; o < f.length; o += WORDS) {
      if (f[o] === PERSON) { this.people.add(f, o); o += WORDS * (ROWS - 1); continue }
      const k = (f[o] << 8) | f[o + 1]
      let e = this.map.get(k)
      if (!e || e.n >= e.cap) {
        const cap = e ? e.cap * 2 : 32, mesh = make(this.geos[k >> 8], this.mats[k & 255], k, cap)
        mesh.frustumCulled = false
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        if (e) {
          mesh.setColorAt(0, c)
          mesh.instanceMatrix.array.set(e.mesh.instanceMatrix.array); mesh.instanceColor.array.set(e.mesh.instanceColor.array)
          this.scene.remove(e.mesh); e.mesh.dispose()
        }
        this.scene.add(mesh)
        this.map.set(k, e = { mesh, cap, n: e ? e.n : 0 })
      }
      put(e.mesh, e.n++, f, o)
    }
    this.people.end()
    for (const e of this.map.values()) {
      e.mesh.count = e.n; e.mesh.visible = e.n > 0
      e.mesh.instanceMatrix.needsUpdate = true
      if (e.mesh.instanceColor) e.mesh.instanceColor.needsUpdate = true
    }
  }
}
