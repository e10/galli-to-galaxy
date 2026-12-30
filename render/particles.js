// Dust, chips, pollen, leaves and spores. A burst is written once and then flies on the graphics
// card; drifting motes are placed around the camera by the shader alone.
import * as THREE from 'three'
import { shared } from './materials.js'

const MAX = 1200, MOTES = 420
// Per realm: ground dust colour, what drifts in the air (0 nothing, 1 pollen, 2 pollen and leaves, 3 glowing spores) and gravity.
const AIR = [{ dust: 0xc9ab7c, drift: 2, pull: 9.8 }, { dust: 0xb9ae98, drift: 1, pull: 9.8 }, { dust: 0xd8c79a, drift: 1, pull: 9.8 }, { dust: 0x9b9ca4, drift: 0, pull: 1.6 }, { dust: 0x9d7fc0, drift: 3, pull: 5 }]
const FS = /* glsl */`varying vec4 vC; varying vec2 vR; varying float vK;
  void main(){ vec2 p = gl_PointCoord-.5; p = mat2(vR.x,-vR.y,vR.y,vR.x)*p; float a;
    if (vK > .5) { p.y *= 2.3; a = smoothstep(.5,.42,length(p)+abs(p.x)*.2); } else a = pow(max(0., 1.-length(p)*2.), 1.4);
    if (a*vC.a < .01) discard; gl_FragColor = vec4(vC.rgb, vC.a*a); }`

export class Particles {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); const b = new THREE.BufferAttribute(a.array, k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b }
    this.pos = at('position', 3); this.vel = at('aVel', 4); this.look = at('aLook', 4); this.col = at('aCol', 4)
    this.pos.array.fill(0); this.next = 0; this.dirty = false
    const u = this.u = { uNow: { value: 0 }, uPull: { value: 9.8 }, uPx: { value: 1000 }, uSunCol: { value: new THREE.Color(1, 1, 1) } }
    const mat = (vs, extra = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: FS, uniforms: { ...u, ...extra }, transparent: true, depthWrite: false, toneMapped: false })
    // aVel: velocity, birth. aLook: life, size, growth, kind (0 puff, 1 leaf or chip). aCol: colour, opacity.
    this.burst = new THREE.Points(g, mat(/* glsl */`attribute vec4 aVel, aLook, aCol; uniform float uNow, uPull, uPx; uniform vec3 uSunCol; varying vec4 vC; varying vec2 vR; varying float vK;
      void main(){ float t = uNow-aVel.w, k = t/max(aLook.x,.001); vK = aLook.w; if (k < 0. || k > 1.) { gl_Position = vec4(2.,2.,2.,1.); gl_PointSize = 0.; return; }
        float drag = mix(3.2, .7, vK), run = (1.-exp(-drag*t))/drag; vec3 p = position + aVel.xyz*run; p.y += vK > .5 ? -uPull*t*t*.5 : t*.12; p.y = max(p.y, min(position.y, .03));
        vec4 m = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; gl_PointSize = min(uPx*projectionMatrix[1][1]*(aLook.y+aLook.z*sqrt(k))/-m.z, 260.);
        float r = aVel.w*40. + t*9.*vK; vR = vec2(cos(r),sin(r)); vC = vec4(aCol.rgb*uSunCol, aCol.a*(1.-k)*smoothstep(0.,.06,k)*smoothstep(.3,1.2,-m.z)); }`))
    const mg = new THREE.BufferGeometry(), r = new Float32Array(MOTES * 3); for (let i = 0; i < r.length; i++) r[i] = Math.random()
    mg.setAttribute('position', new THREE.BufferAttribute(r, 3))
    this.kind = { value: 1 }
    this.motes = new THREE.Points(mg, mat(/* glsl */`uniform float uNow, uPx, uKind; uniform vec3 uSunCol; varying vec4 vC; varying vec2 vR; varying float vK;
      void main(){ vec3 s = position; float t = uNow, leaf = uKind > 1.5 && uKind < 2.5 ? step(s.x, .07) : 0.; vK = leaf; float box = mix(16., 44., leaf);
        vec3 p = s*box + vec3(t*.35+sin(t*.5+s.y*30.)*.5, sin(t*.4+s.x*40.)*.35 - t*leaf*.7, t*.18+cos(t*.45+s.z*25.)*.5); vec3 lo = cameraPosition - box*.5; p = lo + mod(p-lo, box);
        vec4 m = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*m; float size = leaf > .5 ? .11 : uKind > 2.5 ? .05+.05*s.z : .012+.01*s.z; gl_PointSize = clamp(uPx*projectionMatrix[1][1]*size/-m.z, 0., 60.);
        vec3 v = normalize(p-cameraPosition); float glint = pow(max(dot(v, normalize(uSun)),0.),6.); float r = t*(1.+s.y*2.)+s.x*50.; vR = vec2(cos(r),sin(r));
        vec3 c = leaf > .5 ? mix(vec3(.2,.22,.05), vec3(.42,.24,.06), s.y) : uKind > 2.5 ? mix(vec3(.4,1.6,1.3), vec3(1.7,.5,1.4), s.y)*(.7+.5*sin(t*2.+s.x*60.)) : vec3(1.,.94,.8)*(.35+glint*2.4);
        float a = leaf > .5 ? .95 : uKind > 2.5 ? .7 : .12+glint*.5; float d = length(m.xyz); vC = vec4(c*(uKind > 2.5 ? vec3(1.) : uSunCol), a*smoothstep(.5,1.6,d)*smoothstep(box*.5,box*.34,d)*step(.05,p.y)); }`.replace('uniform vec3 uSunCol;', 'uniform vec3 uSunCol, uSun;'), { uKind: this.kind, uSun: shared.uSun }))
    for (const o of [this.burst, this.motes]) { o.frustumCulled = false; scene.add(o) }
    this.feet = []; this.ball = null; this.c = new THREE.Color()
  }
  mood(i, sun) { this.air = AIR[i] ?? AIR[0]; this.u.uPull.value = this.air.pull; this.kind.value = this.air.drift; this.u.uSunCol.value.copy(sun).multiplyScalar(i === 4 ? .7 : 1); this.ball = null; this.feet = [] }
  add(x, y, z, vx, vy, vz, life, size, grow, kind, color, alpha) {
    const i = this.next; this.next = (i + 1) % MAX; this.c.set(color)
    this.pos.setXYZ(i, x, y, z); this.vel.setXYZW(i, vx, vy, vz, this.u.uNow.value); this.look.setXYZW(i, life, size, grow, kind); this.col.setXYZW(i, this.c.r, this.c.g, this.c.b, alpha); this.dirty = true
  }
  puff(x, y, z, n, push, size, alpha = .3, up = .5) {
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, s = push * (.3 + Math.random() * .7); this.add(x, y, z, Math.cos(a) * s, up * Math.random() * push, Math.sin(a) * s, .5 + Math.random() * .7, size * .5, size * (1 + Math.random()), 0, this.air.dust, alpha) }
  }
  chips(x, y, z, n, push, color, size = .03) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28; this.add(x, y, z, Math.cos(a) * push * Math.random(), push * (.4 + Math.random() * .8), Math.sin(a) * push * Math.random(), .5 + Math.random() * .5, size, 0, 1, color, .9) } }
  /** Watches the moving things and throws up dust where feet, wheels and the ball strike. */
  update(f, now, dt, eye, height, on) {
    this.burst.visible = on; this.motes.visible = on && this.air.drift > 0
    this.u.uNow.value = now; this.u.uPx.value = height / 2
    if (!on || dt <= 0) return
    let man = 0, wheel = 0, ball = null
    for (let o = 0; o < f.length; o += 16) {
      if (f[o] === 26) {
        const g = i => f[o + Math.floor(i / 15) * 16 + i % 15 + 1], x = g(0), y = g(1), z = g(2), was = this.feet[man] ?? [9, 9], i = man++
        if (Math.hypot(x - eye.x, z - eye.z) < 26) {
          const c = Math.cos(g(3)), s = Math.sin(g(3)), l = g(54), r = g(57)
          // A foot that was up and is now down, on a body leaning into a run.
          for (const [h, w, j] of [[l, was[0], 53], [r, was[1], 56]]) if (h < .12 && w >= .12 && w < 5 && Math.abs(g(j + 2)) > .28) this.puff(x + g(j) * c + g(j + 2) * s, y + .03, z - g(j) * s + g(j + 2) * c, 4, .5, .16, .2)
          this.feet[i] = [l, r]
        } else this.feet[i] = [9, 9]
        o += 48
      } else if (f[o] === 5 && wheel < 60) {
        const w = (this.wheels ??= [])[wheel], x = f[o + 2], z = f[o + 4]
        if (w && Math.hypot(x - eye.x, z - eye.z) < 34) { const v = Math.hypot(x - w[0], z - w[1]) / dt; if (v > 5 && v < 80 && f[o + 3] < .6 && Math.random() < dt * 9) this.puff(x, .08, z, 1, .6, .32, .1) }
        this.wheels[wheel++] = [x, z]
      } else if (f[o] === 2 && f[o + 1] === 4 && f[o + 9] === f[o + 10] && f[o + 9] < .5 && !ball) ball = [f[o + 2], f[o + 3], f[o + 4]]
    }
    const b = this.ball
    if (ball && b) {
      const v = ball.map((q, i) => (q - b.p[i]) / dt), fast = Math.hypot(...v)
      if (fast < 90 && b.v) {
        if (b.v[1] < -1 && v[1] > -.2 && ball[1] < .7) this.puff(ball[0], .14, ball[2], Math.min(16, 5 + Math.floor(-b.v[1] * 1.4)), .5 + -b.v[1] * .14, .2, .34, .9)
        else if (Math.hypot(v[0] - b.v[0], v[2] - b.v[2]) > 11) this.chips(...ball, 9, 2.4, 0xe9cf9a)
        this.ball = { p: ball, v }
      } else this.ball = { p: ball, v: fast < 90 ? v : null }
    } else this.ball = ball && { p: ball, v: null }
    if (this.dirty) { this.dirty = false; for (const a of [this.pos, this.vel, this.look, this.col]) a.needsUpdate = true }
  }
}
