// Sculpts people out of smooth solids. A shape is a function giving the distance to its surface in
// metres; `net` turns one into triangles. Everything is modelled once, standing with arms held out,
// and people.js bends it into each pose.
import * as THREE from 'three'

const { min, max, abs, sqrt, hypot, sin, cos, atan2, PI, sign } = Math
const clamp = (x, a, b) => x < a ? a : x > b ? b : x
const step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

// Joint positions in the modelling pose. Left is -x, front is -z.
export const ARM = [.574, -.819, 0]
export const S = [.175, 1.43, .005], E = [.341, 1.192, .005], W = [.49, .979, .005]
export const H = [.09, .90, 0], K = [.1, .49, -.008], A = [.105, .085, .012]
export const HEAD = [0, 1.655, 0], CHEST = [0, 1.43, .005], PELVIS = [0, .90, 0]

/** A limb between two points, thinning from `ra` to `rb`. */
function cap(a, b, ra, rb = ra) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = dx * dx + dy * dy + dz * dz || 1e-9
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) / l, 0, 1)
    return hypot(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t)
  }
}
function ell(c, r) {
  return (x, y, z) => {
    const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = sqrt(a * a + b * b + d * d)
    if (k < 1e-6) return -min(r[0], r[1], r[2])
    return k * (k - 1) / hypot(a / r[0], b / r[1], d / r[2])
  }
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25 }
/** Joins shapes with a fillet about `k` wide. */
const soft = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d }
const cut = (f, g, k = .008) => (x, y, z) => -smin(-f(x, y, z), g(x, y, z), k)
/** Mirrors the right side onto the left. */
const both = f => (x, y, z) => f(abs(x), y, z)
const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Naive surface nets: one vertex per crossed cell, placed at the mean crossing. */
function net(f, lo, hi, h) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, v = new Float32Array(nx * ny * nz)
  // Blocks whose middle is far from the surface are filled with that one distance.
  const B = 6, skip = B * h * 1.35
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const m = f(lo[0] + (i0 + 2.5) * h, lo[1] + (j0 + 2.5) * h, lo[2] + (k0 + 2.5) * h), empty = abs(m) > skip
    for (let k = k0; k < min(k0 + B, nz); k++) for (let j = j0; j < min(j0 + B, ny); j++) for (let i = i0; i < min(i0 + B, nx); i++) v[i + nx * (j + ny * k)] = empty ? m : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], step3 = [1, nx, nx * ny]
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + nx * (j + ny * k)
    let c = 0, x = 0, y = 0, z = 0
    const edge = (a, b, ax, ay, az, dx, dy, dz) => { const p = v[a], q = v[b]; if (p < 0 === q < 0) return; const t = p / (p - q); c++; x += ax + dx * t; y += ay + dy * t; z += az + dz * t }
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
      edge(o + a * nx + b * nx * ny, o + 1 + a * nx + b * nx * ny, 0, a, b, 1, 0, 0)
      edge(o + a + b * nx * ny, o + a + nx + b * nx * ny, a, 0, b, 0, 1, 0)
      edge(o + a + b * nx, o + a + b * nx + nx * ny, a, b, 0, 0, 0, 1)
    }
    if (c) { id[o] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h) }
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + nx * (j + ny * k)
    for (let d = 0; d < 3; d++) {
      const inside = v[o] < 0
      if (inside === v[o + step3[d]] < 0) continue
      const u = step3[(d + 1) % 3], w = step3[(d + 2) % 3], q = [id[o], id[o - u], id[o - u - w], id[o - w]]
      if (min(...q) < 0) continue
      if (inside) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2])
    }
  }
  const nor = new Float32Array(pos.length), e = h * .6
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2]
    // One step toward the true surface sharpens small features.
    let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e)
    const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l
    const d = clamp(f(x, y, z), -h * .4, h * .4)
    pos[i] -= a * d; pos[i + 1] -= b * d; pos[i + 2] -= c * d
    nor[i] = a; nor[i + 1] = b; nor[i + 2] = c
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx)
  return g
}

// Torso rows: height, half width, half depth, how far back the middle sits.
const TRUNK_M = [[.42, .215, .16, 0], [.62, .2, .15, .004], [.80, .176, .13, .01], [.90, .172, .124, .014], [1.0, .16, .112, .008], [1.1, .15, .104, .002], [1.2, .156, .108, -.004], [1.3, .17, .116, -.004], [1.38, .172, .108, .002], [1.44, .13, .082, .01], [1.49, .078, .066, .012]]
const TRUNK_W = [[.42, .225, .17, 0], [.62, .212, .16, .004], [.80, .19, .138, .014], [.90, .184, .13, .018], [1.0, .15, .108, .01], [1.1, .132, .096, .002], [1.2, .142, .1, -.002], [1.3, .152, .104, .002], [1.38, .158, .098, .004], [1.44, .12, .076, .01], [1.49, .07, .06, .012]]
const bust = both(ell([.063, 1.275, -.066], [.062, .066, .058]))
const trunkW = (x, y, z, grow = 0) => smin(trunk(x, y, z, grow, TRUNK_W), bust(x, y, z) - grow, .05)
function trunk(x, y, z, grow = 0, TRUNK = TRUNK_M) {
  const n = TRUNK.length, yy = clamp(y, TRUNK[0][0], TRUNK[n - 1][0])
  let i = 0; while (i < n - 2 && TRUNK[i + 1][0] < yy) i++
  const a = TRUNK[i], b = TRUNK[i + 1], t = step(a[0], b[0], yy) * .5 + (yy - a[0]) / (b[0] - a[0]) * .5
  const w = a[1] + (b[1] - a[1]) * t + grow, d = a[2] + (b[2] - a[2]) * t + grow, zz = z - a[3] - (b[3] - a[3]) * t
  const e = (abs(x / w) ** 2.3 + abs(zz / d) ** 2.3) ** (1 / 2.3), s = (e - 1) * min(w, d) * .92
  return y === yy ? s : hypot(max(s, 0), y - yy) + min(s, 0)
}
/** Soft creases where cloth gathers. */
const crease = (x, y, z, k = 1) => k * (.0035 * sin(y * 46 + x * 21 + sin(z * 30 + x * 14) * 1.7) + .0028 * sin(y * 23 - x * 39 + z * 25))

const neck = cap([0, 1.42, .018], [0, 1.59, .012], .06, .054)
const skull = soft(.035, ell([0, 1.706, .012], [.0745, .083, .096]), ell([0, 1.635, -.026], [.061, .083, .068]))
/** `w` is 0 for a square jaw, heavy brow and broad nose; 1 for a softer, narrower face. */
function face(w) {
  const m = (a, b) => a + (b - a) * w
  const head = w ? soft(.035, ell([0, 1.706, .012], [.073, .083, .095]), ell([0, 1.638, -.026], [.0565, .078, .066])) : skull
  const f = soft(.022, head,
    both(cap([m(.045, .038), 1.592, -.012], [m(.012, .006), m(1.561, 1.566), m(-.07, -.068)], m(.02, .018), m(.021, .0175))),   // jaw to chin
    both(ell([.043, m(1.628, 1.632), -.058], [m(.024, .023), .022, m(.028, .029)])),                                      // cheekbones
    both(cap([.014, 1.678, m(-.093, -.0895)], [.044, 1.676, m(-.074, -.0715)], m(.0085, .0075))))                         // brow
  const sockets = both(ell([.031, 1.655, -.101], [.017, .0105, .014]))
  const nose = soft(.012, cap([0, 1.662, m(-.094, -.0925)], [0, m(1.622, 1.625), m(-.113, -.1085)], m(.0065, .005), m(.0105, .0082)), both(ell([m(.0125, .0095), m(1.617, 1.62), m(-.1, -.098)], [m(.0085, .0068), .007, .0115])))
  const lips = soft(.006, both(cap([0, 1.5965, -.0985], [.019, 1.594, -.089], m(.0062, .0068), .003)), both(cap([0, 1.5865, -.0965], [.015, 1.5885, -.0885], m(.0074, .0084), .003)))
  const eyes = both(ell([.031, 1.655, -.0795], [.0145, .0125, .0125]))
  const ears = both(cut(ell([m(.0775, .0745), 1.65, .012], [.0105, .031, .02]), ell([.086, 1.652, .006], [.008, .021, .011]), .006))
  const throat = w ? cap([0, 1.42, .018], [0, 1.59, .012], .052, .045) : neck
  return soft(.012, soft(.03, soft(.004, soft(.007, soft(.014, cut(f, sockets, .014), nose), lips), eyes), throat), ears)
}
const crown = grow => ell([0, 1.704, .012], [.0755 + grow, .0855 + grow, .097 + grow])
/** Height of the hairline at each depth, front to back. */
const line = z => z < -.075 ? 1.724 : z < -.035 ? 1.724 - (z + .075) * .5 : z < .0 ? 1.704 - (z + .035) * 1.35 : z < .03 ? 1.657 - z * .7 : 1.636 - (z - .03) * .55
const locks = (x, y, z) => .0022 * sin(atan2(x, z) * 34 + y * 40) + .0016 * sin(x * 210 + z * 130)
const hairShort = (x, y, z) => { const d = crown(.0125 + .008 * step(1.72, 1.78, y))(x, y, z) + locks(x, y, z); return -smin(-d, y - line(z) - .003 * sin(x * 160), .01) }
const hairSide = (x, y, z) => { const d = smin(crown(.014)(x, y, z), ell([.018, 1.765, -.03], [.066, .036, .075])(x, y, z), .03) + locks(x, y, z) * 1.6; return -smin(-d, y - line(z) - .012 * step(-.02, -.09, z) * sin(x * 38 + 1), .01) }
const drop = cut(ell([0, 1.60, .04], [.092, .2, .072]), (x, y, z) => max(-(z + .018 + (1.68 - y) * .02), 0) - 1e-3 + (z + .012) , .01)
/** Hair drawn back from a centre parting. */
const part = (x, z) => line(z) - .006 + .036 * step(-.03, -.075, z) * step(.075, 0, abs(x))
const hairLong = (x, y, z) => { const d = smin(-smin(-(crown(.013)(x, y, z)), y - part(x, z), .01), drop(x, y, z), .02); return d + locks(x, y, z) * 1.4 }
const hairBun = (x, y, z) => { const d = -smin(-(crown(.010)(x, y, z)), y - part(x, z), .01); return smin(d, ell([0, 1.665, .128], [.044, .042, .036])(x, y, z), .014) + locks(x, y, z) }
const capShell = (x, y, z) => { const d = -smin(-(crown(.021)(x, y, z)), y - 1.712 + z * .1, .006); const b = ell([0, 1.712 - (abs(x) ** 2) * 3, -.125], [.074, .0075, .085])(x, y, z); return min(smin(d, b, .008), ell([0, 1.812, .012], [.008, .006, .008])(x, y, z)) }

// The hand, in its own axes: `u` out along the arm, `v` toward the thigh, `w` across the knuckles.
function hand(grow, closed) {
  const [cx, cy] = ARM, p = []
  const at = (u, v, w) => [W[0] + cx * u + cy * v, W[1] + cy * u - cx * v, W[2] + w]
  const FW = [-.029, -.0095, .0105, .029], FL = [.066, .076, .071, .054]
  p.push(cap(at(-.02, 0, 0), at(.03, .001, 0), .0265 + grow, .024 + grow))
  for (const w of [-.024, 0, .023]) p.push(cap(at(.02, .002, w * .7), at(.085, .002, w), .0135 + grow, .0125 + grow))
  FW.forEach((w, i) => {
    const l = FL[i]
    if (closed) p.push(cap(at(.085, .002, w), at(.098, .032, w), .0105 + grow), cap(at(.098, .032, w), at(.062, .047, w), .0095 + grow), cap(at(.062, .047, w), at(.05, .03, w), .0085 + grow))
    else p.push(cap(at(.085, .002, w), at(.085 + l * .55, .008, w * 1.08), .0098 + grow, .0088 + grow), cap(at(.085 + l * .55, .008, w * 1.08), at(.085 + l, .024, w * 1.08), .0088 + grow, .0074 + grow))
  })
  if (closed) p.push(cap(at(.02, .008, -.03), at(.055, .034, -.046), .013 + grow, .011 + grow), cap(at(.055, .034, -.046), at(.078, .054, -.02), .011 + grow, .0095 + grow))
  else p.push(cap(at(.018, .006, -.028), at(.052, .017, -.052), .0135 + grow, .0105 + grow), cap(at(.052, .017, -.052), at(.082, .021, -.058), .0105 + grow, .0085 + grow))
  return soft(.0075, ...p)
}
const forearm = soft(.02, cap(along(S, E, .4), E, .047, .041), cap(E, along(E, W, .4), .042, .041), cap(along(E, W, .35), W, .041, .0265))
const arms = (closed, bare) => both(bare ? soft(.012, forearm, hand(0, closed)) : forearm)

function sleeve(t, r0, r1) {
  const end = t <= 1 ? along(S, E, t) : along(E, W, t - 1)
  const f = t <= 1 ? cap(S, end, r0, r1) : soft(.03, cap(S, E, r0, .053), cap(E, end, .053, r1))
  return { f, hem: (x, y) => (x - end[0]) * ARM[0] + (y - end[1]) * ARM[1] }
}
/** Shirts are solid inside: arms and neck simply come out through them. */
function shirt(hemY, t, r1, flare = 0, body = trunk, loose = .02) {
  const s = sleeve(t, .056, r1), yoke = soft(.03, cap([.05, 1.462, .014], [S[0] - .015, S[1] - .002, S[2]], .042, .05), cap([.03, 1.44, .012], [.1, 1.4, .01], .06, .06))
  return (x0, y, z) => {
    const x = abs(x0)
    let d = smin(body(x, y, z, .004 + loose * step(1.06, .9, y) + flare * step(1.05, .5, y)), yoke(x, y, z), .035)
    let a = s.f(x, y, z)
    a = -smin(-a, -s.hem(x, y), .006)
    d = smin(d, a, .028)
    d += crease(x0, y, z, .45 + 1.1 * step(1.12, .95, y) + .8 * step(.2, .3, x))
    d = -smin(-d, y - hemY, .008)
    const tilt = y - 1.482 - z * .3
    return smin(d, max(neck(x, y, z) - .0125, abs(tilt) - .016), .007)   // collar
  }
}
function trousers(x0, y, z) {
  const x = abs(x0)
  let d = smin(cap([H[0], .88, .004], K, .092, .066)(x, y, z), cap(K, [A[0], .06, A[2]], .064, .057)(x, y, z), .03)
  d = smin(d, ell([.068, .885, .05], [.082, .095, .082])(x, y, z), .04)
  d = smin(d, y > .8 ? max(trunk(x, y, z, -.004), .8 - y) : 1, .05)
  d += crease(x0, y, z, .5 + 1.5 * step(.22, .1, y) + 1.2 * step(.09, .0, abs(y - .5)) + .8 * step(.78, .86, y))
  return -smin(-smin(d, 9, .01), min(y - .055, 1.03 - y), .006)
}
const shoe = both((x, y, z) => {
  const toe = .102 + max(0, -z) * .06
  let d = smin(cap([.103, .052, .05], [.108, .045, -.06], .038, .041)(x, y, z), ell([toe, .036, -.128], [.045, .034, .066])(x, y, z), .035)
  d = smin(d, cap([A[0], .06, .02], [A[0], .105, .018], .041, .043)(x, y, z), .02)
  const sole = max(hypot(max(abs(x - .106) - (.03 + .012 * step(.06, -.1, z) - .014 * step(-.12, -.19, z)), 0), max(abs(z + .058) - .115, 0)) - .018, abs(y - .02) - .012)
  return smin(-smin(-d, y - .012, .004), sole, .003)
})
const kurtaBody = shirt(.5, 1.86, .041, .035)
function kurta(x, y, z) {
  const side = max(.006 - abs(z - .01), 0) * step(.86, .8, y)          // slits
  return kurtaBody(x, y, z) + side * 3
}
function skirt(x, y, z) {
  const t = step(1.04, .05, y), a = atan2(x, -z), front = step(1.3, .2, abs(a))
  const w = .156 + .03 * step(1.02, .88, y) + .036 * t, d = .114 + .03 * step(1.02, .88, y) + .05 * t, e = (hypot(x / w, (z - .008) / d) - 1) * min(w, d)
  return -smin(-(e + (.0075 * sin(a * 21) * front + .005 * sin(a * 9 + y * 5)) * (.25 + t)), min(y - .035, 1.05 - y), .008)
}
function drape(x, y, z) {
  // A band from the left shoulder across to the right hip, with the loose end hanging behind.
  const q = (x + .115) * .846 + (y - 1.44) * .533, body = smin(trunkW(x, y, z, .006), cap([-.05, 1.462, .014], [-S[0] + .015, S[1], S[2]], .044, .052)(x, y, z), .04)
  const fold = .0035 * sin(q * 150 + y * 6), band = max(abs(q + .012) - .092 + .022 * step(1.2, 1.44, y), .97 - y)
  const tail = max(abs(x + .115) - .07, .6 - y, y - 1.45, -z)
  return min(-smin(-(body - .015 - fold), -band, .006), -smin(-(trunkW(x, y, z, .03 + .03 * step(1.3, .7, y)) + .004 * sin(x * 160)), -tail, .006))
}
const helmet = (x, y, z) => {
  let d = ell([0, 1.7, .006], [.106, .122, .128])(x, y, z)
  d = -smin(-d, .004 + max(1.592 - y > 0 ? 0 : y - 1.592, 0), .008)
  d = -smin(-d, -min(1.692 - y, -.022 - z), .012)               // face opening
  d = -smin(-d, crown(.012)(x, y, z), .004)
  return smin(d, ell([0, 1.702 - x * x * 2.2, -.135], [.086, .008, .062])(x, y, z), .01)
}
const pad = both((x, y, z) => {
  const zz = z + .018 - (x - .103) ** 2 * 3.2, u = clamp(y, .13, .60), half = .068 + .012 * step(.45, .56, y)
  const slab = max(hypot(max(abs(x - .103) - half, 0), y - u) - .018, abs(zz + .062) - .019 - .006 * cos((x - .103) * 130) * step(.62, .5, y))
  return min(slab, max(abs(cap(K, A, .07, .06)(x, y, z)) - .003, min(abs(y - .2), abs(y - .36), abs(y - .47)) - .013))
})
/** Face bars of a batting helmet. */
function grille() {
  const list = []
  for (let i = 0; i < 4; i++) list.push(new THREE.TorusGeometry(.098, .0032, 6, 18, PI * .86).rotateX(PI / 2).rotateY(PI * .07).scale(1, 1, -1.28).translate(0, 1.668 - i * .023, -.012))
  for (const x of [-.03, .03]) list.push(new THREE.CylinderGeometry(.003, .003, .075, 6).translate(x, 1.633, -.133))
  let pos = [], nor = []
  for (const g0 of list) { const g = g0.toNonIndexed(); g.computeVertexNormals(); pos = pos.concat([...g.attributes.position.array]); nor = nor.concat([...g.attributes.normal.array]) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2))
  return g
}

// Bones: pelvis, chest, head, then left and right of upper arm, forearm, hand, thigh, shin, foot.
const BONE = { pelvis: 0, chest: 1, head: 2, upper: 3, fore: 5, hand: 7, thigh: 9, shin: 11, foot: 13 }
const INWARD = [-.819, -.574]   // across the arm, toward the ribs

/** Shares each vertex between bones by how far along the body it lies. `use` lists the bones a part follows. */
function rig(g, use) {
  const p = g.attributes.position, n = p.count, bi = new Float32Array(n * 4), bw = new Float32Array(n * 4), has = k => use.includes(k)
  const wide = has('skirt') ? .09 : .025
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), got = new Map(), right = x > 0 ? 1 : 0
    const add = (name, w, side = right) => { if (w > .001) { const b = BONE[name] + (BONE[name] > 2 ? side : 0); got.set(b, (got.get(b) ?? 0) + w) } }
    let left = 1
    if (has('upper') || has('fore')) {
      const dx = abs(x) - S[0], dy = y - S[1], t = dx * ARM[0] + dy * ARM[1], r = dx * INWARD[0] + dy * INWARD[1]
      const arm = has('chest') ? step(-.05, .075, t) * (1 - step(.072, .125, r)) : 1
      const fore = has('fore') ? step(.245, .335, t) : 0, hand = has('hand') ? step(.53, .572, t) : 0
      add('upper', arm * (1 - fore)); add('fore', arm * fore * (1 - hand)); add('hand', arm * fore * hand); left -= arm
    }
    if (has('head')) { const h = has('chest') ? step(1.46, 1.585, y) : 1; add('head', left * h); left *= 1 - h }
    if (has('chest')) { const c = has('pelvis') ? step(.95, 1.26, y) : 1; add('chest', left * c); left *= 1 - c }
    if (has('pelvis')) { const c = has('thigh') ? step(.775, .96, y) : 1; add('pelvis', left * c); left *= 1 - c }
    if (left > .001) {
      const shin = !has('shin') ? 0 : has('thigh') ? 1 - step(.425, .555, y) : 1, foot = !has('foot') ? 0 : has('shin') ? 1 - step(.07, .125, y) : 1
      const r = step(-wide, wide, x)
      for (const [side, w] of [[0, 1 - r], [1, r]]) { add('thigh', left * w * (1 - shin), side); add('shin', left * w * shin * (1 - foot), side); add('foot', left * w * shin * foot, side) }
    }
    const top = [...got].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, e) => s + e[1], 0)
    top.forEach(([b, w], k) => { bi[i * 4 + k] = b; bw[i * 4 + k] = w / sum })
  }
  g.setAttribute('aBone', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(bw, 4))
  return g
}

const HEADBOX = [[-.13, 1.42, -.2], [.13, 1.86, .19]], WIDE = [[-.66, .76, -.22], [.66, 1.54, .22]]
// name: [shape, low corner, high corner, near detail, middle detail, bones]
const PARTS = {
  face_w: [face(1), [-.1, 1.43, -.14], [.1, 1.81, .125], .0055, .013, ['head', 'chest']],
  head: [face(0), [-.1, 1.43, -.14], [.1, 1.81, .125], .0055, .013, ['head', 'chest']],
  short: [hairShort, ...HEADBOX, .0075, .015, ['head']],
  side: [hairSide, ...HEADBOX, .0075, .015, ['head']],
  long: [hairLong, [-.13, 1.36, -.14], [.13, 1.84, .16], .008, .016, ['head', 'chest']],
  bun: [hairBun, ...HEADBOX, .0075, .015, ['head']],
  cap: [capShell, [-.12, 1.66, -.23], [.12, 1.84, .14], .0065, .013, ['head']],
  helmet: [helmet, [-.13, 1.56, -.22], [.13, 1.85, .16], .0065, .014, ['head']],
  open: [arms(false, true), [-.68, .76, -.11], [.68, 1.4, .09], .0068, .013, ['upper', 'fore', 'hand']],
  fist: [arms(true, true), [-.68, .76, -.11], [.68, 1.4, .09], .0068, .013, ['upper', 'fore', 'hand']],
  forearm: [arms(false, false), [-.6, .9, -.08], [.6, 1.4, .09], .012, .018, ['upper', 'fore', 'hand']],
  batglove: [both(hand(.0095, true)), [-.7, .76, -.12], [.7, 1.05, .12], .008, .014, ['fore', 'hand']],
  keepglove: [both(soft(.03, hand(.016, false), (x, y, z) => cap([W[0] + .03, W[1] - .045, 0], [W[0] + .075, W[1] - .108, -.005], .05)(x, y, z))), [-.74, .7, -.14], [.74, 1.07, .13], .009, .016, ['fore', 'hand']],
  shirt: [shirt(.84, .68, .058), ...WIDE, .0115, .02, ['pelvis', 'chest', 'upper', 'thigh']],
  long_shirt: [shirt(.84, 1.88, .04), ...WIDE, .0115, .02, ['pelvis', 'chest', 'upper', 'fore', 'thigh']],
  tunic: [shirt(.7, .74, .05, .02, trunkW), [-.66, .64, -.24], [.66, 1.54, .24], .0115, .02, ['pelvis', 'chest', 'upper', 'thigh', 'skirt']],
  blouse: [shirt(.99, .5, .054, 0, trunkW, 0), ...WIDE, .0115, .02, ['pelvis', 'chest', 'upper', 'thigh']],
  kurta: [kurta, [-.66, .44, -.26], [.66, 1.54, .26], .0125, .021, ['pelvis', 'chest', 'upper', 'fore', 'thigh', 'skirt']],
  trousers: [trousers, [-.24, .03, -.17], [.24, 1.06, .19], .0115, .02, ['pelvis', 'thigh', 'shin']],
  skirt: [skirt, [-.27, .01, -.24], [.27, 1.08, .25], .0125, .021, ['pelvis', 'thigh', 'shin', 'skirt']],
  drape: [drape, [-.29, .58, -.19], [.27, 1.55, .24], .0095, .018, ['pelvis', 'chest', 'upper', 'thigh']],
  shoes: [shoe, [-.18, -.01, -.22], [.18, .17, .11], .0075, .014, ['shin', 'foot']],
  pads: [pad, [-.21, .08, -.14], [.21, .68, .12], .0085, .016, ['shin']],
}

const made = {}
/** One part at detail 0 (near) to 2 (far), built on first use. With `peek`, only returns what exists. */
export function partMesh(name, level, peek = false) {
  const key = name + level
  if (made[key] || peek) return made[key]
  if (name === 'grille') return made[key] = rig(grille(), ['head'])
  const [f, lo, hi, a, b, use] = PARTS[name]
  return made[key] = rig(net(f, lo, hi, [a, b, b * 1.75][level]), use)
}

/** A seated spectator as one small mesh. `uv.x` says what each vertex is: 0 shirt, 1 skin, 2 hair, 3 legs. */
/** One seated spectator in about two hundred triangles: a full stadium seats two thousand of them. */
export function spectator() {
  const pos = [], nor = [], uv = []
  const add = (g, tag, [x, y, z], [sx, sy, sz], tilt = 0) => {
    g = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt), new THREE.Vector3(sx, sy, sz)))
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array)
    for (let i = 0; i < g.attributes.position.count; i++) uv.push(tag, 0)
  }
  const tube = (top, sides = 6) => new THREE.CylinderGeometry(top, 1, 1, sides, 1, true)
  add(tube(1.2, 8), 0, [0, .28, 0], [.15, .56, .1]); add(new THREE.SphereGeometry(1, 8, 2, 0, 6.2832, 0, 1.5708), 0, [0, .54, 0], [.19, .1, .115])
  add(new THREE.SphereGeometry(1, 7, 5), 1, [0, .79, -.01], [.085, .12, .1]); add(new THREE.SphereGeometry(1, 7, 2, 0, 6.2832, 0, 1.4), 2, [0, .82, .012], [.093, .11, .108])
  for (const s of [-1, 1]) {
    add(tube(.8, 4), 0, [s * .215, .43, -.02], [.05, .28, .055], .15); add(tube(.8, 4), 1, [s * .17, .24, -.16], [.036, .3, .036], 1.2)
    add(tube(1.1, 4), 3, [s * .1, .07, -.2], [.075, .44, .075], 1.57); add(tube(1.1, 4), 3, [s * .11, -.14, -.41], [.055, .4, .055])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}
