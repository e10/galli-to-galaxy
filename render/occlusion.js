// Contact shadows: darkens creases and the ground under things, from the depth buffer alone.
// The same pass finds light shafts: it walks each view ray through the sun's shadow map.
// Runs at half size, then an edge-aware blur, then multiplies the picture.
import * as THREE from 'three'
import { Pass, FullScreenQuad } from '../vendor/three/jsm/postprocessing/Pass.js'

const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 1., 1.); }'
const DEPTH = /* glsl */`
  uniform sampler2D tDepth; uniform vec2 nf, tanf; varying vec2 u;
  // Read whole depth pixels. Half-size pixel centres fall exactly between two of them, so nudge
  // the point first; otherwise rounding picks a different side from row to row and draws stripes.
  vec2 whole(vec2 p){ vec2 s = vec2(textureSize(tDepth, 0)); return (floor(p*s+.25)+.5)/s; }
  float viewZ(vec2 p){ float d = texture2D(tDepth, p).x; return nf.x*nf.y / (nf.y - d*(nf.y - nf.x)); }
  vec3 spot(vec2 p){ p = whole(p); float z = viewZ(p); return vec3((p*2.-1.)*tanf*z, z); }`

const shader = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false })

export class Occlusion extends Pass {
  constructor(cam, scene) {
    super()
    this.cam = cam; this.from = scene; this.air = 0; this.sun = new THREE.Color()
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false })
    this.a = rt(); this.b = rt()
    this.common = { tDepth: { value: null }, nf: { value: new THREE.Vector2() }, tanf: { value: new THREE.Vector2() },
      tShadow: { value: null }, toShadow: { value: new THREE.Matrix4() }, view: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, air: { value: 0 } }
    this.find = shader(`${DEPTH}
      uniform highp sampler2DShadow tShadow; uniform mat4 toShadow, view; uniform vec3 dir; uniform float air;
      // Share of the ray that crosses sunlit air, weighted to what glows toward the eye.
      float shaft(vec3 p){
        if (air <= 0.) return 0.;
        vec3 at = (view*vec4(p.xy, -p.z, 1.)).xyz, eye = view[3].xyz, ray = at-eye; float len = length(ray), far = min(len, 46.); ray /= len;
        float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))), sum = 0.;
        for (int i = 0; i < 18; i++) { float t = far*(float(i)+j)/18.; vec4 s = toShadow*vec4(eye+ray*t, 1.); vec3 c = s.xyz/s.w; vec2 e = abs(c.xy-.5); float lit = max(e.x,e.y) > .495 ? .0 : texture(tShadow, vec3(c.xy, c.z-.0006)); sum += lit*exp(-t*.02); }
        float m = dot(ray, dir), g = .72; return sum/18.*far/46.*(1.-g*g)/pow(1.+g*g-2.*g*m, 1.5)*.25;
      }
      void main(){
        vec3 p = spot(u); float beam = shaft(p); if (p.z > 220.) { gl_FragColor = vec4(1., p.z, beam, 1.); return; }
        vec2 e = 1./vec2(textureSize(tDepth, 0));
        // Of the two neighbours on each axis, use the one on the same surface.
        vec3 l = p-spot(u-vec2(e.x,0.)), r1 = spot(u+vec2(e.x,0.))-p, d = p-spot(u-vec2(0.,e.y)), t1 = spot(u+vec2(0.,e.y))-p;
        vec3 n = normalize(cross(abs(l.z) < abs(r1.z) ? l : r1, abs(d.z) < abs(t1.z) ? d : t1)); if (n.z > 0.) n = -n;
        float spin = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2831, sum = 0.;
        float world = mix(.6, 1.8, smoothstep(8., 90., p.z)), r = min(world / (p.z*tanf.y*2.), .14); vec2 fix = vec2(tanf.y/tanf.x, 1.);
        for (int i = 0; i < 14; i++) {
          float k = (float(i)+.5)/14., a = spin + float(i)*2.39996; vec2 q = u + vec2(cos(a), sin(a))*fix*r*sqrt(k)*(.25+.75*k);
          if (q != clamp(q, 0., 1.)) continue; // nothing is known past the edge of the picture
          vec3 v = spot(q) - p; float d2 = dot(v, v);
          sum += max(dot(v, n) - .012*p.z*.12 - .012, 0.) / (d2 + .02) * max(0., 1. - d2/(world*world*1.6)) * world;
        }
        gl_FragColor = vec4(clamp(1. - sum*.2, 0., 1.), p.z, beam, 1.);
      }`, this.common)
    this.blur = shader(`uniform sampler2D t; uniform vec2 dir; varying vec2 u;
      void main(){ vec3 c = texture2D(t, u).xyz; float s = c.x, w = 1., b = c.z;
        for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec3 q = texture2D(t, u + dir*float(i)).xyz; b += q.z; float k = exp(-abs(q.y-c.y)/(c.y*.02+.05)*1.5); s += q.x*k; w += k; }
        gl_FragColor = vec4(s/w, c.y, b/7., 1.); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } })
    this.mix = shader(`uniform sampler2D t, tAo; varying vec2 u; uniform float amount, air; uniform vec3 sun;
      void main(){ vec4 c = texture2D(t, u); vec3 o = texture2D(tAo, u).xyz; float ao = pow(o.x, 1.2); float glow = smoothstep(1.4, 3., max(c.r, max(c.g, c.b)));
        ao = mix(1., ao, amount*(1.-glow)*(1.-smoothstep(120., 210., o.y)));
        gl_FragColor = vec4(c.rgb*mix(vec3(ao), vec3(1.), .12*vec3(.6,.7,1.)*(1.-ao)) + sun*o.z*air, c.a); }`, { t: { value: null }, tAo: { value: null }, amount: { value: 1 }, air: this.common.air, sun: { value: this.sun } })
    this.quad = new FullScreenQuad()
  }
  setSize(w, h) { for (const t of [this.a, this.b]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)) }
  dispose() { this.a.dispose(); this.b.dispose(); this.quad.dispose() }
  render(r, write, read) {
    const c = this.cam, k = Math.tan(c.fov * Math.PI / 360), draw = (m, to) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r) }
    this.common.tDepth.value = this.from.depth; this.common.tShadow.value = this.shadow; this.common.air.value = this.shadow ? this.air : 0; this.common.view.value.copy(c.matrixWorld); this.common.nf.value.set(c.near, c.far); this.common.tanf.value.set(k * c.aspect, k)
    draw(this.find, this.a)
    const b = this.blur.uniforms
    b.t.value = this.a.texture; b.dir.value.set(1 / this.a.width, 0); draw(this.blur, this.b)
    b.t.value = this.b.texture; b.dir.value.set(0, 1 / this.a.height); draw(this.blur, this.a)
    this.mix.uniforms.t.value = read.texture; this.mix.uniforms.tAo.value = this.a.texture
    draw(this.mix, this.renderToScreen ? null : write)
  }
}
