// Scene, sky, three-point light, reflections and finishing passes.
import * as THREE from 'three'
import { EffectComposer } from '../vendor/three/jsm/postprocessing/EffectComposer.js'
import { UnrealBloomPass } from '../vendor/three/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from '../vendor/three/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from '../vendor/three/jsm/postprocessing/ShaderPass.js'
import { makeMaterials, shared } from './materials.js'
import { ScenePass, Mirror, Lens, WET } from './passes.js'
import { Particles } from './particles.js'
import { Occlusion } from './occlusion.js'
import { Grass } from './grass.js'
import { makeMeshes } from './meshes.js'
import { buildStatic, Dynamic, near, WORDS } from './instances.js'

// One mood per realm: sky, haze, key light, and how much of the city is lit.
const MOOD = [
  { top: 0x2562a8, mid: 0x7fb0d8, low: 0xd5dcdc, land: 0x9a8a72, sun: 0xffe3bd, dir: [-.6, .62, .4], key: 4.6, sky: 0xa9cdf0, ground: 0x8a745c, fill: 0x7ea3d8, rim: 0xffd9b0, air: .0021, clear: 45, lit: .08, exposure: .8, stars: 0, cloud: .5 },
  { top: 0x2360ac, mid: 0x7aabd6, low: 0xd2dade, land: 0x85837c, sun: 0xffe9cb, dir: [-.5, .7, -.42], key: 4.7, sky: 0xaccff2, ground: 0x77736c, fill: 0x7ea3d8, rim: 0xffdfc0, air: .0016, clear: 70, lit: .07, exposure: .8, stars: 0, cloud: .55 },
  { top: 0x1c63b4, mid: 0x74b4de, low: 0xdbe6e6, land: 0x8d9478, sun: 0xffecd0, dir: [.55, .6, .5], key: 4.8, sky: 0xaed6f5, ground: 0x857a62, fill: 0x7eaad8, rim: 0xffe2c4, air: .0013, clear: 90, lit: .06, exposure: .78, stars: 0, cloud: .45 },
  { top: 0x02030a, mid: 0x050a18, low: 0x0c1430, land: 0x55565e, sun: 0xfff4e4, dir: [.72, .5, .34], key: 5.2, sky: 0x5c6c9c, ground: 0x5a5a66, fill: 0x4f6fe0, rim: 0x9ab8ff, air: .0004, clear: 300, lit: .5, exposure: .92, stars: 1, cloud: 0 },
  { top: 0x160a33, mid: 0x4b2466, low: 0xd4607a, land: 0x3a2850, sun: 0xffc9a8, dir: [-.55, .5, -.5], key: 3.8, sky: 0x8a62c4, ground: 0x3a2a52, fill: 0x38b6c4, rim: 0xff86c0, air: .0022, clear: 80, lit: .4, exposure: .95, stars: .7, cloud: .25 },
]

const SKY = {
  vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
  fragmentShader: /* glsl */`
    varying vec3 d; uniform vec3 top, mid, low, sun, dir, land; uniform float stars, disc, cloud, time;
    float h(vec3 p){ p = fract(p*vec3(443.9,397.3,491.2)); p += dot(p,p.yzx+19.2); return fract((p.x+p.y)*p.z); }
    float h2(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return float(n >> 8) / 16777215.; }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
    float puff(vec2 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=n(p)*a; p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
    void main(){
      vec3 v = normalize(d), l = normalize(dir); float y = max(v.y, 0.);
      vec3 c = mix(low, mid, 1.-exp(-y*7.)); c = mix(c, top, 1.-exp(-y*1.9));
      float s = max(dot(v, l), 0.);
      c += sun * (pow(s, 6.) * .1 + pow(s, 40.) * .22 + pow(s, 400.) * .5) * (1. - stars*.7);
      if (v.y > .01 && cloud > 0.) {
        vec2 q = v.xz/(v.y+.09)*1.05 + time*.004; float k = puff(q), e = smoothstep(1.02-cloud, 1.32-cloud, k + .12);
        // Thickness toward the sun shades the far side of each cloud.
        float shade = clamp((puff(q + l.xz*.16) - k)*3.4 + .42, 0., 1.);
        vec3 lit = mix(mix(low, vec3(1.), .5)*1.12 + sun*pow(s,8.)*.4, mix(mid, vec3(.62,.66,.74), .6), shade);
        c = mix(c, lit, e*.92*smoothstep(.01,.16,v.y));
      }
      c += sun * smoothstep(.99945, .9998, s) * 14. * disc;
      vec3 g = floor(v*150.), o = fract(v*150.)-.5; c += step(.9955, h(g)) * h(g+3.) * smoothstep(.34, .05, length(o)) * stars * smoothstep(-.1,.3,v.y) * 1.6;
      if (v.y < 0.) c = mix(c, land, smoothstep(0., -.06, v.y));
      gl_FragColor = vec4(c, 1.);
    }`,
}

const VIGNETTE = {
  uniforms: { tDiffuse: { value: null }, amount: { value: .13 }, fade: { value: 0 }, dark: { value: new THREE.Color() }, light: { value: new THREE.Color() }, rich: { value: 1.06 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 u; uniform sampler2D tDiffuse; uniform float amount, fade, rich; uniform vec3 dark, light;\n// Colour grade: tinted shadows and highlights, a gentle contrast curve, then saturation.\nvec3 grade(vec3 c){ float l = dot(c, vec3(.2126,.7152,.0722)); c *= mix(dark, light, smoothstep(.05,.8,l)); c = mix(c, c*c*(3.-2.*c), .22); l = dot(c, vec3(.2126,.7152,.0722)); return max(mix(vec3(l), c, rich), 0.); }\nvoid main(){ vec4 c = texture2D(tDiffuse,u); c.rgb = grade(c.rgb); vec2 p = u-.5; c.rgb *= 1. - amount*smoothstep(.25,.85,length(p)*1.25); float g = fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5; c.rgb += g/255.; gl_FragColor = vec4(mix(c.rgb, vec3(.03,.05,.09), fade), 1.); }',
}

const QUALITY = [{ ratio: 1, shadow: 1024, samples: 0, bloom: false, contact: false, grass: false, lens: false }, { ratio: 1.5, shadow: 2048, samples: 4, bloom: true, contact: true, grass: true, lens: false }, { ratio: 2, shadow: 4096, samples: 4, bloom: true, contact: true, grass: true, lens: true }]

// Colour grade by realm: tint of the shadows, tint of the highlights, saturation.
const GRADE = [[[.93, .99, 1.09], [1.04, 1.005, .95], 1.1], [[.93, .985, 1.08], [1.03, 1.005, .965], 1.06], [[.92, 1., 1.08], [1.035, 1.01, .96], 1.12], [[.96, .98, 1.06], [1.02, 1., .97], .98], [[.98, .94, 1.12], [1.05, .99, 1.01], 1.14]]

// Points per metre on the round map; matches `MINI` in game/hud/hud.blood.
const ROUND_SCALE = '0.62'

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    r.toneMapping = THREE.ACESFilmicToneMapping
    this.scene = new THREE.Scene()
    this.cam = new THREE.PerspectiveCamera(55, 1, .25, 2400)
    this.geos = makeMeshes(); this.mats = makeMaterials(r)
    this.dyn = new Dynamic(this.scene, this.geos, this.mats)
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ ...SKY, side: THREE.BackSide, depthWrite: false, toneMapped: true,
      uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, dir: { value: new THREE.Vector3(0, 1, 0) }, stars: { value: 0 }, disc: { value: 1 }, land: { value: new THREE.Color() }, cloud: { value: 0 }, time: { value: 0 } } }))
    this.sky.frustumCulled = false; this.sky.renderOrder = -1
    this.scene.add(this.sky)
    this.key = new THREE.DirectionalLight(); this.fill = new THREE.DirectionalLight(); this.rim = new THREE.DirectionalLight()
    this.hemi = new THREE.HemisphereLight()
    this.key.castShadow = true
    this.key.shadow.bias = -.0004; this.key.shadow.normalBias = .035; this.key.shadow.radius = 3
    // Carries one shadow map over the whole realm for distant scenery. It adds no light itself.
    this.wide = new THREE.DirectionalLight(0xffffff, 0)
    this.wide.castShadow = true; this.wide.shadow.autoUpdate = false
    this.wide.shadow.bias = -.0008; this.wide.shadow.normalBias = .35; this.wide.shadow.radius = 2; this.wide.shadow.mapSize.set(4096, 4096)
    for (const l of [this.key, this.wide, this.fill, this.rim, this.hemi]) l.layers.enable(WET)
    for (const l of [this.key, this.wide, this.fill, this.rim]) this.scene.add(l, l.target)
    this.mirror = new Mirror(); this.parts = new Particles(this.scene)
    this.grass = new Grass(this.scene)
    this.scene.add(this.hemi)
    this.scene.fog = new THREE.Fog(0, 1, 2)   // only its colour is used; materials.js shapes the haze
    this.pmrem = new THREE.PMREMGenerator(r)
    this.level = -1; this.frames = 0; this.slow = 0; this.last = 0
    this.auto = true; this.dialAt = [20, 20, 180, 90]
    this.setQuality(2)
    this.mood(0)
  }
  setQuality(i) {
    i = Math.max(0, Math.min(2, i))
    if (i === this.level) return
    this.level = i; this.scale = 1
    const q = QUALITY[i]
    this.key.shadow.mapSize.set(q.shadow, q.shadow)
    this.key.shadow.map?.dispose(); this.key.shadow.map = null
    this.composer?.dispose()
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
    const c = this.composer = new EffectComposer(this.r, target)
    c.addPass(this.main = new ScenePass(this.scene, this.cam))
    this.contact = this.lens = null
    if (q.contact) c.addPass(this.contact = new Occlusion(this.cam, this.main))
    if (q.lens) c.addPass(this.lens = new Lens(this.cam, this.main))
    if (q.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), .3, .5, 1.25))
    c.addPass(new OutputPass())
    c.addPass(this.vig = new ShaderPass(VIGNETTE))
    this.tone()
    this.w = 0
  }
  /** Sets the realm's colour grade: cool shadows against warm light, stronger in space. */
  tone() {
    const [dark, light, rich] = GRADE[this.realm ?? 0], u = this.vig.uniforms
    u.dark.value.setRGB(...dark); u.light.value.setRGB(...light); u.rich.value = rich
  }
  mood(i) {
    const m = this.m = MOOD[i] ?? MOOD[0], u = this.sky.material.uniforms
    u.cloud.value = m.cloud
    for (const k of ['top', 'mid', 'low', 'sun', 'land']) u[k].value.set(m[k])
    u.dir.value.set(...m.dir); u.stars.value = m.stars
    this.key.color.set(m.sun); this.key.intensity = m.key
    this.fill.color.set(m.fill); this.fill.intensity = m.key * (m.stars ? .2 : .09)
    this.rim.color.set(m.rim); this.rim.intensity = m.key * .12
    this.hemi.color.set(m.sky); this.hemi.groundColor.set(m.ground); this.hemi.intensity = .55
    this.scene.fog.color.set(m.low).lerp(new THREE.Color(m.mid), .1)
    this.scene.fog.color.multiplyScalar(.86)
    shared.uHaze.value.set(m.sun).lerp(this.scene.fog.color, .45); shared.uSun.value.set(...m.dir).normalize()
    shared.uAir.value.set(m.air, m.clear)
    shared.uLit.value = m.lit
    shared.uSunny.value = m.key * .3
    this.r.toneMappingExposure = m.exposure
    this.realm = i; this.tone(); this.parts.mood(i, this.key.color)
    // Reflections come from the same sky, without the sun disc so highlights stay clean.
    const s = new THREE.Scene(); u.disc.value = 0
    s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), this.sky.material))
    this.env?.dispose()
    this.env = this.pmrem.fromScene(s, .02)
    u.disc.value = 1
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = .8
  }
  setStatic(f) {
    if (this.world) { this.scene.remove(this.world); this.world.traverse(o => o.isInstancedMesh && o.dispose()) }
    this.scene.add(this.world = buildStatic(f, this.geos, this.mats))
    this.grass.scan(f); this.mirror.scan(f, WORDS)
    this.fresh = true; this.top = 1
  }
  /** Photographs the whole realm from above, for the round map. */
  survey(half) {
    const r = this.r, c = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900), air = shared.uAir.value.x
    c.layers.enable(WET); c.position.set(0, 600, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0)
    this.photo ??= new THREE.WebGLRenderTarget(2048, 2048, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 })
    shared.uAir.value.x = 0; this.sky.visible = false; this.grass.mesh.visible = false; this.parts.burst.visible = this.parts.motes.visible = false; this.dyn.show(false)
    r.setRenderTarget(this.photo); r.setClearColor(0x2a3a30, 1); r.clear(); r.render(this.scene, c); r.setRenderTarget(null)
    shared.uAir.value.x = air; this.sky.visible = true; this.dyn.show(true)
    this.half = half
  }
  /** The round map under the HUD's rim and pins. `dialAt` is where the HUD put it: left, bottom, size and radius in HUD points. */
  round(x, z, yaw) {
    const r = this.r
    if (!this.dial) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, toneMapped: false, uniforms: { t: { value: null }, me: { value: new THREE.Vector3() }, half: { value: 1 }, rad: { value: 90 } },
        vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 p; uniform sampler2D t; uniform vec3 me; uniform float half1, rad;
          void main(){ float l = length(p); if (l > 1.) discard; vec2 q = p*rad/${ROUND_SCALE}; float c = cos(me.z), s = sin(me.z);
            vec2 w = me.xy + q.x*vec2(c,-s) + q.y*vec2(-s,-c); vec2 u = vec2(w.x, -w.y)/(2.*half1)+.5; vec3 a = texture2D(t, u).rgb*.95; if (max(abs(w.x),abs(w.y)) > half1) a = vec3(.03,.05,.05);
            a = a/(a+.55)*1.25; a = pow(a, vec3(1./2.2)); a = mix(vec3(dot(a,vec3(.3,.6,.1))), a, .8)*mix(1.,.72,smoothstep(.7,1.,l)); gl_FragColor = vec4(a, smoothstep(1.,.975,l)); }` })
      m.uniforms.half1 = m.uniforms.half
      this.dial = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.dial.frustumCulled = false
      this.dialScene = new THREE.Scene(); this.dialScene.add(this.dial)
    }
    const u = this.dial.material.uniforms, [left, low, size, rad] = this.dialAt
    u.rad.value = rad
    u.t.value = this.photo.texture; u.me.value.set(x, z, yaw); u.half.value = this.half
    r.setRenderTarget(null); r.setViewport(left, low, size, size); r.autoClear = false
    r.render(this.dialScene, this.cam)
    r.autoClear = true; r.setViewport(0, 0, this.w, this.h)
  }
  // cam: the row that `Game.present` writes.
  draw(cam, inst, now) {
    const w = innerWidth, h = innerHeight, ratio = Math.max(Math.min(devicePixelRatio, 1), Math.min(devicePixelRatio, QUALITY[this.level].ratio) * this.scale), map = cam[15] === 3
    if (w !== this.w || h !== this.h || ratio !== this.ratio) {
      Object.assign(this, { w, h, ratio })
      this.r.setPixelRatio(ratio); this.r.setSize(w, h, false)
      this.composer.setPixelRatio(ratio); this.composer.setSize(w, h)
    }
    shared.uTime.value = now / 1000; this.sky.material.uniforms.time.value = now / 1000
    const c = this.cam
    c.aspect = w / h; c.fov = cam[6]
    // The town map is this same world seen from very high up, through clear air.
    c.near = map ? 200 : .25; c.far = map ? 9000 : 2400
    shared.uAir.value.x = map ? 0 : this.m.air
    this.vig.uniforms.amount.value = map ? 0 : .13
    if (this.contact) this.contact.enabled = !map
    c.position.set(cam[0], cam[1], cam[2])
    if (map) c.up.set(0, 0, -1); else c.up.set(Math.sin(cam[12]), Math.cos(cam[12]), 0)
    c.lookAt(cam[3], cam[4], cam[5])
    c.updateProjectionMatrix()
    if (this.fresh) this.widen(cam[25])
    this.light(cam[7], cam[8], cam[9], cam[10])
    this.vig.uniforms.fade.value = cam[11]
    this.dyn.update(inst, c.position)
    this.grass.update(cam[7] * .5 + cam[0] * .5, cam[9] * .5 + cam[2] * .5, QUALITY[this.level].grass && !map && cam[1] < 40)
    if (this.fresh) { this.fresh = false; this.r.shadowMap.needsUpdate = true; this.survey(cam[25]) }
    if (this.world) near(this.world, c.position, map ? 1e5 : 25)
    const focus = Math.hypot(cam[0] - cam[3], cam[1] - cam[4], cam[2] - cam[5]), match = cam[15] === 2
    this.parts.update(inst, now / 1000, Math.min(.1, (now - this.last) / 1000), c.position, h * ratio, !map && this.level > 0)
    c.updateMatrixWorld()
    this.main.wet = !map && this.level > 0
    if (this.main.wet) this.mirror.render(this.r, this.scene, c, w * ratio, h * ratio); else shared.uMirrorY.value = -99
    if (this.world) near(this.world, c.position, map ? 1e5 : 110)
    if (this.contact) {
      const k = this.key.shadow, d = this.contact
      d.shadow = k.map?.depthTexture ?? null; d.common.toShadow.value.copy(k.matrix); d.common.dir.value.copy(shared.uSun.value)
      d.air = this.m.stars > .9 && this.realm === 3 ? 0 : .34; d.sun.copy(this.key.color).multiplyScalar(this.key.intensity * .25)
    }
    if (this.lens) {
      this.lens.enabled = !map
      this.lens.focus = Math.max(1.2, focus); this.lens.aperture = match ? .034 : .0075
      // A sixtieth of a second of shutter, whatever the frame rate. Cuts between cameras do not smear.
      const jump = this.eye ? this.eye.distanceTo(c.position) : 0; (this.eye ??= new THREE.Vector3()).copy(c.position)
      this.lens.shake = jump > 3 ? 0 : Math.min(1, 1000 / 90 / Math.max(4, now - this.last)) * (match ? .5 : .8)
    }
    this.composer.render()
    if (cam[15] === 1) this.round(cam[22], cam[24], cam[21])
    this.adapt(now)
  }
  /** Fits the wide shadow map to a realm that reaches `half` metres each way. */
  widen(half) {
    const d = shared.uSun.value, l = this.wide, s = l.shadow.camera, r = half * 1.36
    l.target.position.set(0, 0, 0); l.position.copy(d).multiplyScalar(r + 200)
    s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = r * 2 + 400; s.updateProjectionMatrix()
    // Moving things would leave frozen shadows behind, so they sit this one out.
    this.dyn.show(false); l.shadow.needsUpdate = true
    const target = new THREE.WebGLRenderTarget(4, 4)
    l.updateMatrixWorld(); l.target.updateMatrixWorld()
    this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null)
    target.dispose(); this.dyn.show(true)
  }
  light(x, y, z, radius) {
    const d = new THREE.Vector3(...this.m.dir).normalize(), k = this.key, s = k.shadow.camera
    // Snap the light to whole shadow texels so edges do not crawl as the focus moves.
    const texel = radius * 2 / k.shadow.mapSize.x
    const right = new THREE.Vector3(0, 1, 0).cross(d).normalize(), up = d.clone().cross(right)
    const f = new THREE.Vector3(x, y, z)
    const a = Math.round(f.dot(right) / texel) * texel, b = Math.round(f.dot(up) / texel) * texel
    f.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(d, new THREE.Vector3(x, y, z).dot(d))
    k.target.position.copy(f); k.position.copy(f).addScaledVector(d, 160)
    if (s.right !== radius) { s.left = s.bottom = -radius; s.right = s.top = radius; s.near = 1; s.far = 420; s.updateProjectionMatrix() }
    // Fill from the shaded side; rim from behind whatever the camera looks at.
    this.fill.target.position.copy(f); this.fill.position.set(f.x - d.x * 60, f.y + 30, f.z - d.z * 60)
    const v = this.cam.getWorldDirection(new THREE.Vector3())
    this.rim.target.position.copy(f); this.rim.position.set(f.x + v.x * 60 + d.x * 20, f.y + 34, f.z + v.z * 60 + d.z * 20)
  }
  // Holds 60 fps by drawing fewer pixels, down to 60 percent each way. If that is still under about
  // 40 fps for three seconds, drops one quality step.
  adapt(now) {
    const dt = now - this.last; this.last = now
    if (this.auto && dt > 0 && dt < 250 && document.visibilityState === 'visible') {
      this.ms = (this.ms ?? 16) * .95 + dt * .05
      this.late = this.ms > 18.5 ? Math.max(0, this.late ?? 0) + dt : this.ms < 12 ? Math.min(0, this.late ?? 0) - dt : 0
      if (this.late > 900 && this.scale > .6) {
        // A step up that did not hold is not tried again until the place changes.
        if (this.rose) this.top = this.scale * .9
        this.scale = Math.max(.6, this.scale * .88); this.late = 0; this.ms = 16; this.rose = false
      } else if (this.late < -2500 && this.scale < (this.top ?? 1)) { this.scale = Math.min(this.top ?? 1, this.scale * 1.12); this.late = 0; this.ms = 16; this.rose = true }
      this.slow = this.ms > 25 && this.scale <= .6 ? this.slow + dt : 0
      if (this.slow > 3000 && this.level > 0) { this.setQuality(this.level - 1); this.slow = 0; this.ms = 16 }
    }
  }
}
