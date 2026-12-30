// The picture is made in steps: the world, then wet and glassy things that look back at it
// (screen-space reflection and refraction), then a lens (depth of field and motion blur).
import * as THREE from 'three'
import { Pass, FullScreenQuad } from '../vendor/three/jsm/postprocessing/Pass.js'
import { shared } from './materials.js'

/** Layer for surfaces that reflect or bend what is behind them. They are drawn after everything else. */
export const WET = 1
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }'
const quadMaterial = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false })

export class ScenePass extends Pass {
  constructor(scene, cam) {
    super()
    Object.assign(this, { scene, cam, needsSwap: false, wet: true })
    this.back = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    this.copy = quadMaterial(`varying vec2 u; uniform sampler2D t, tDepth; uniform vec2 nf;
      void main(){ float d = texture2D(tDepth, u).x; gl_FragColor = vec4(min(texture2D(t, u).rgb, vec3(30.)), d > .99999 ? 6e4 : nf.x*nf.y/(nf.y - d*(nf.y-nf.x))); }`, { t: { value: null }, tDepth: { value: null }, nf: { value: new THREE.Vector2() } })
    this.quad = new FullScreenQuad(this.copy)
  }
  setSize(w, h) { this.back.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); shared.uView.value.set(w, h) }
  dispose() { this.back.dispose(); this.copy.dispose(); this.quad.dispose() }
  render(r, write, read) {
    const { scene, cam } = this, c = this.copy.uniforms, clear = r.autoClear
    // Later passes need the depth of this buffer, whichever one the composer handed over.
    this.depth = read.depthTexture
    r.setRenderTarget(read); r.autoClear = true
    cam.layers.set(0); r.render(scene, cam)
    c.t.value = read.texture; c.tDepth.value = read.depthTexture; c.nf.value.set(cam.near, cam.far)
    r.setRenderTarget(this.back); this.quad.render(r)
    shared.uBack.value = this.back.texture; shared.uProj.value.copy(cam.projectionMatrix); shared.uWet.value = this.wet ? 1 : 0
    r.setRenderTarget(read); r.autoClear = false
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; scene.matrixWorldAutoUpdate = false
    cam.layers.set(WET); r.render(scene, cam)
    r.shadowMap.autoUpdate = auto; scene.matrixWorldAutoUpdate = true; r.autoClear = clear
    cam.layers.set(0); cam.layers.enable(WET); shared.uWet.value = 0
  }
}

/** Mirrors the world in a flat sheet of water: a second, smaller view from below the surface. */
export class Mirror {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(0)
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
    this.sheets = []
  }
  /** Lists the water in a realm from its instance rows. */
  scan(f, words) {
    this.sheets = []
    for (let o = 0; o < f.length; o += words) if (f[o + 1] === 14) this.sheets.push([f[o + 2], f[o + 3], f[o + 4], f[o + 9] / 2, f[o + 11] / 2])
  }
  render(r, scene, eye, w, h) {
    shared.uMirrorY.value = -99
    let best = null, near = 60
    const frustum = this.frustum ??= new THREE.Frustum(), box = this.box ??= new THREE.Box3()
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))
    for (const s of this.sheets) {
      const d = Math.hypot(Math.max(Math.abs(eye.position.x - s[0]) - s[3], 0), Math.max(Math.abs(eye.position.z - s[2]) - s[4], 0))
      if (d >= near || eye.position.y < s[1] + .1) continue
      box.min.set(s[0] - s[3], s[1] - .3, s[2] - s[4]); box.max.set(s[0] + s[3], s[1] + .3, s[2] + s[4])
      if (frustum.intersectsBox(box)) { best = s; near = d }
    }
    if (!best) return
    const y = best[1], c = this.cam, p = eye.position, look = eye.getWorldDirection(new THREE.Vector3())
    this.target.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    c.position.set(p.x, 2 * y - p.y, p.z); c.up.set(-eye.up.x, eye.up.y, -eye.up.z)
    c.lookAt(p.x + look.x, 2 * y - p.y - look.y, p.z + look.z)
    c.near = eye.near; c.far = eye.far; scene.matrixWorldAutoUpdate = false; c.updateMatrixWorld(); c.projectionMatrix.copy(eye.projectionMatrix)
    shared.uMirrorM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    // Tilt the near plane onto the water, so nothing below the surface shows up in it.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .02).applyMatrix4(c.matrixWorldInverse), e = c.projectionMatrix.elements
    const k = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const q = new THREE.Vector4((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    k.multiplyScalar(2 / k.dot(q)); e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false
    r.setRenderTarget(this.target); r.clear(); r.render(scene, c); r.setRenderTarget(null)
    r.shadowMap.autoUpdate = auto; scene.matrixWorldAutoUpdate = true
    shared.uMirror.value = this.target.texture; shared.uMirrorY.value = y
  }
}

/** Depth of field from the thin-lens rule, and blur along the camera's own movement. */
export class Lens extends Pass {
  constructor(cam, scene) {
    super()
    Object.assign(this, { cam, from: scene, focus: 6, aperture: 0, shake: 0, was: new THREE.Matrix4(), had: false })
    this.m = quadMaterial(/* glsl */`varying vec2 u; uniform sampler2D t, tDepth; uniform vec2 nf, px; uniform float focus, aperture, shake; uniform mat4 back, was;
      float zAt(vec2 p){ float d = texture2D(tDepth, p).x; return nf.x*nf.y/(nf.y - d*(nf.y-nf.x)); }
      float coc(float z){ return min(aperture*abs(1./focus - 1./z), .007); }
      void main(){
        float d = texture2D(tDepth, u).x, z = nf.x*nf.y/(nf.y - d*(nf.y-nf.x)), c = coc(z);
        vec4 w = back*vec4(vec3(u, d)*2.-1., 1.); w = was*vec4(w.xyz/w.w, 1.);
        // Whatever the camera follows stays sharp; the world streams past it.
        vec2 v = (u - (w.xy/w.w*.5+.5))*shake*smoothstep(focus+1., focus+7., z); v *= min(1., .035/max(length(v), 1e-5));
        vec4 here = texture2D(t, u);
        if (c < px.y*.6 && length(v) < px.y) { gl_FragColor = here; return; }
        float spin = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2831; vec4 sum = vec4(here.rgb, 1.);
        for (int i = 0; i < 18; i++) {
          float k = (float(i)+.5)/18., a = spin + float(i)*2.39996; vec2 o = vec2(cos(a)*px.x/px.y, sin(a))*sqrt(k)*c + v*(fract(k*7.+spin)-.5);
          vec2 p = clamp(u+o, vec2(.001), vec2(.999)); float sz = zAt(p);
          // A sharp thing in front must not smear over the blur behind it.
          float ok = sz > z - .4 ? 1. : smoothstep(0., 1., coc(sz)/max(length(o), 1e-5)); sum += vec4(min(texture2D(t, p).rgb, vec3(12.)), 1.)*max(ok, .02);
        }
        gl_FragColor = vec4(sum.rgb/sum.a, here.a);
      }`, { t: { value: null }, tDepth: { value: null }, nf: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, focus: { value: 6 }, aperture: { value: 0 }, shake: { value: 0 }, back: { value: new THREE.Matrix4() }, was: { value: new THREE.Matrix4() } })
    this.quad = new FullScreenQuad(this.m)
  }
  setSize(w, h) { this.m.uniforms.px.value.set(1 / w, 1 / h) }
  dispose() { this.m.dispose(); this.quad.dispose() }
  render(r, write, read) {
    const u = this.m.uniforms, c = this.cam, now = (this.now ??= new THREE.Matrix4()).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    if (!this.had) this.was.copy(now)
    u.t.value = read.texture; u.tDepth.value = this.from.depth; u.nf.value.set(c.near, c.far)
    u.focus.value = this.focus; u.aperture.value = this.aperture; u.shake.value = this.shake
    u.back.value.copy(now).invert(); u.was.value.copy(this.was)
    this.was.copy(now); this.had = true
    r.setRenderTarget(this.renderToScreen ? null : write); this.quad.render(r)
  }
}
