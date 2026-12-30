// Procedural materials. Every surface gets its own roughness, metalness and relief from short GLSL
// functions evaluated in metres, so nothing stretches and no image is loaded.
import * as THREE from 'three'
import { signTexture, COLS, ROWS } from './signs.js'

const NOISE = /* glsl */`
// Hashes whole numbers as integers: float hashes lose their detail a few hundred metres from the origin.
float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return float(n >> 8) / 16777215.; }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return n2(p)*.5 + n2(p*2.03+7.)*.25 + n2(p*4.1+3.)*.125 + n2(p*8.3)*.0625; }
// Distance to the nearest crack in a field of cells.
float crack(vec2 p){ vec2 g = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){ vec2 o = vec2(i,j), c = o + vec2(h21(g+o), h21(g+o+57.)) - f; float d = dot(c,c); if (d<a){ b=a; a=d; } else if (d<b) b=d; }
  return sqrt(b)-sqrt(a); }
// Edge that stays one pixel wide at any distance.
float edge(float e, float x, float w){ return smoothstep(e-w, e+w, x); }
`

// Each body sets: float hgt (relief, metres-ish), rough, metal, vec3 tint (multiplies colour),
// vec3 glow. `uv` is metres on the dominant face, `up` is 1 on top faces, `wp` is world position,
// `id` is a random number fixed per object and `px` is the size of one pixel in metres.
const BODY = {
  paint: 'float dust = smoothstep(.55,.8,fbm(uv*1.3+id*9.))*(.35+.65*smoothstep(.9,.1,wp.y)); rough = .2 + fbm(uv*3.)*.1 + dust*.35; metal = .18; hgt = n2(uv*160.)*.0002; tint *= 1.-dust*.12; tint += dust*.06;',
  asphalt: `float g = n2(uv*42.)+n2(uv*95.), p = fbm(uv*.35), q = fbm(uv*.09+4.); hgt = g*.004; rough = .8 + g*.09; tint *= .74 + p*.4 + (g-1.)*.13;
    float c = crack(uv*.42 + fbm(uv*1.7)*.35); float line = smoothstep(.028,.0,c)*smoothstep(.5,.62,q); tint *= 1.-line*.48; hgt -= line*.012;
    float patchy = smoothstep(.6,.615,n2(uv*.17+31.)); tint *= 1.-patchy*.24; rough += patchy*.05;
    float dust = smoothstep(.42,.7,fbm(uv*.22+17.)); tint = mix(tint, vec3(1.5,1.38,1.18), dust*.24);
    float oil = smoothstep(.72,.8,n2(uv*.8+3.)); tint *= 1.-oil*.25; rough -= oil*.3;`,
  brick: 'if (px < .006) uv = sink(uv, vec2(.23,.08), .014, .5); vec2 b = uv/vec2(.23,.08); float row = floor(b.y); b.x += mod(row,2.)*.5; vec2 f = fract(b); vec2 ib = vec2(floor(b.x),row); float m = smoothstep(0.,.06,f.x)*smoothstep(1.,.94,f.x)*smoothstep(0.,.14,f.y)*smoothstep(1.,.86,f.y); float far = clamp(px*9.,0.,1.); m = mix(m,.8,far); hgt = m*.012 + n2(uv*70.)*.003; rough = .92 - m*.1; tint *= mix(vec3(.74,.72,.68), vec3(.66+h21(ib)*.5), m); tint *= .72+fbm(uv*.6)*.55; tint *= .7+.3*smoothstep(0.,.7,wp.y);',
  grass: 'float s = fbm(uv*.12), t = fbm(uv*.9); float blades = n2(uv*38.) + n2(uv*vec2(90.,75.)); hgt = blades*.008; rough = .92; tint *= .6 + s*.5 + t*.28 + (blades-1.)*.3; tint *= mix(vec3(1.16,1.,.74), vec3(.84,1.02,.88), fbm(uv*.03)); float dry = smoothstep(.62,.8,fbm(uv*.21+40.)); tint = mix(tint, vec3(1.5,1.12,.8), dry*.35);',
  leather: `float g = n2(uv*300.); hgt = g*.0008; rough = .42 + g*.22; tint *= .9 + g*.14;
    if (vScale.x < .4 && abs(vScale.x-vScale.y) < .001) { float s = abs(vPos.y), a1 = atan(vPos.x, vPos.z)*24.; float seam = smoothstep(.075,.06,s), stitch = smoothstep(.55,.25,abs(fract(a1/3.14)-.5)*2.)*smoothstep(.02,.03,s)*smoothstep(.068,.055,s); tint *= 1.-seam*.22; tint = mix(tint, vec3(.9,.86,.78)/max(col,vec3(.05)), stitch*.9); hgt += seam*.001; rough = mix(.3+g*.15, .7, seam); }`,
  wood: 'float r = fbm(vec2(uv.x*26., uv.y*1.6)); float l = sin((uv.x*70. + r*9.)); hgt = l*.0009; rough = .55 + r*.2; tint *= .72 + r*.42 + l*.05;',
  metal: 'float b = n2(vec2(uv.x*5., uv.y*420.)); float rust = smoothstep(.66,.84,fbm(uv*2.3+id*7.)); hgt = b*.0004+rust*.002; rough = mix(.26 + b*.2 + fbm(uv*2.)*.12, .9, rust*.7); metal = .85*(1.-rust*.7); tint *= .88 + b*.14; tint = mix(tint, tint*vec3(1.,.66,.45), rust*.6);',
  glass: 'rough = .05 + fbm(uv*1.5)*.05; metal = .4;',
  alien: 'float c = fbm(uv*18.); hgt = c*.008; rough = .25 + c*.3; metal = .2; tint *= .7 + c*.7; glow = col * smoothstep(.56,.72,c)*.5;',
  cloth: 'float w = sin(uv.x*900.)*sin(uv.y*900.); float fold = fbm(vec2(uv.x*9.,uv.y*3.2)+id*20.), fine = fbm(uv*26.); hgt = fold*.03 + fine*.004 + w*.0002; rough = .88; tint *= .72 + fold*.5 + fine*.1;',
  skin: 'float p = n2(uv*240.); hgt = p*.0004; rough = .46 + p*.12; tint *= .93 + fbm(uv*12.)*.14; tint *= mix(vec3(1.), vec3(1.1,.95,.92), fbm(uv*7.+3.));',
  glow: 'float m = max(col.r, max(col.g, col.b)); glow = pow(col / m, vec3(1.7)) * m; rough = .5;',
  plaster: 'float p = fbm(uv*1.1), g = n2(uv*60.); hgt = g*.003 + p*.006; rough = .84 + g*.1; tint *= .8 + p*.34; float run = smoothstep(.5,.78,fbm(vec2(uv.x*2.6,uv.y*.28)+4.)); tint *= mix(vec3(1.), vec3(.7,.68,.64), run*.55); tint *= mix(vec3(.74,.7,.64), vec3(1.), smoothstep(0.,.8,wp.y+fbm(uv*2.)*.5));',
  dirt: 'float g = n2(uv*30.)+n2(uv*85.); float p = fbm(uv*.3), q = fbm(uv*1.6); hgt = g*.0035 + p*.012 + q*.01; rough = .95; tint *= .66 + p*.44 + q*.2 + (g-1.)*.13; float stone = smoothstep(.8,.84,n2(uv*7.)); tint = mix(tint, vec3(1.16,1.14,1.12), stone*.4); hgt += stone*.003; float weed = smoothstep(.66,.8,fbm(uv*.4+60.)); tint = mix(tint, tint*vec3(.72,.9,.55), weed*.55);',
  water: 'float t = uTime; hgt = fbm(uv*.32+t*.14)*.3 + fbm(uv*1.4-t*.22)*.06 + fbm(uv*5.+t*.5)*.012; rough = .07; metal = .2; tint *= .75+fbm(uv*.02)*.5; float foam = smoothstep(.72,.8,fbm(uv*.5+t*.06)); tint += foam*.12;',
  rock: 'float p = fbm(uv*.5), g = fbm(uv*4.), c = mix(1., crack(uv*.55+fbm(uv*1.3)*.9), smoothstep(.5,.66,fbm(uv*.23+9.))); hgt = p*.1 + g*.04 + smoothstep(.0,.1,c)*.012; rough = .92 - g*.1; tint *= .54 + p*.6 + g*.32; tint *= .86+.14*smoothstep(0.,.06,c);',
  fan: `float part = vUvL.x, k = h21(vec2(floor(id*511.),2.)), f = fbm(uv*9.+id*20.); vec3 skin = mix(vec3(.13,.06,.035), vec3(.42,.23,.14), k);
    vec3 c = part < .5 ? col*(.8+f*.35) : part < 1.5 ? skin : part < 2.5 ? mix(vec3(.012,.01,.009), vec3(.2), step(.88,k)) : mix(vec3(.02,.03,.06), vec3(.12,.1,.08), h21(vec2(floor(id*511.),7.)));
    // Eyes and mouth, just enough to read as a face from the pitch.
    vec3 q = vPos + vec3(0.,.85,0.); if (part > .5 && part < 1.5 && q.z < -.03 && q.y > 1.5) { float eyes = smoothstep(.02,.012,length(vec2(abs(q.x)-.031,(q.y-1.657)*1.6))), lips = smoothstep(.02,.012,length(vec2(q.x,(q.y-1.592)*3.))); c *= 1.-eyes*.75-lips*.35; }
    tint = c/max(col, vec3(.02)); rough = .8; hgt = f*.006;`,
  puddle: 'float t = uTime; hgt = n2(uv*3.+t*.6)*.0012 + n2(uv*7.-t*.8)*.0006; rough = .06; tint *= .5;',
  ghost: 'glow = col*.35; rough = .2;',
  leaf: 'float c = n2(uv*9.)+n2(uv*21.); rough = .62; tint *= .55 + c*.4; tint *= mix(vec3(1.), vec3(1.25,1.08,.6), h21(floor(vUvL*3.)+floor(vLocal.xy*7.))*.5); tint *= .55+.6*smoothstep(-.4,.5,vPos.y);',
  grill: 'rough = .5; metal = .6; tint *= .9;',
  pave: 'if (px < .006) uv = sink(uv, vec2(.6), .010, 0.); vec2 b = uv/.6, f = fract(b), ib = floor(b); float m = smoothstep(0.,.035,f.x)*smoothstep(1.,.965,f.x)*smoothstep(0.,.035,f.y)*smoothstep(1.,.965,f.y); m = mix(m,.93,clamp(px*4.,0.,1.)); float p = fbm(uv*.7), k = h21(ib); hgt = m*.006 + n2(uv*60.)*.002 + k*.004; rough = .86; tint *= (.7+p*.36+k*.1)*mix(.55,1.,m); float stain = smoothstep(.62,.78,fbm(uv*.45+12.)); tint *= 1.-stain*.24;',
  kerb: 'float s = step(.5, fract((uv.x+uv.y*0.)/2.4)); float w = fbm(uv*6.); rough = .8; tint = mix(vec3(.09,.09,.1), vec3(1.), s)*(.72+w*.42); tint = mix(tint, vec3(.5,.45,.38), smoothstep(.52,.7,fbm(uv*2.4))*.6);',
  shop: `float wall = 1.-up, y = wp.y-.14, bay = floor(uv.x/3.6), f = fract(uv.x/3.6), in1 = step(.05,f)*step(f,.95)*wall;
    float open = in1*step(.18,y)*step(y,2.6), r = h21(vec2(bay+40.+floor(id*90.), 3.)), glassy = open*step(.46,r), shut = open - glassy;
    float bar = 1.-step(.012,abs(f-.5)), slat = sin(y*42.), p = fbm(uv*1.3);
    vec3 V = normalize(wp - cameraPosition); bool zx = abs(vFace.x) > abs(vFace.z); vec3 d = vec3(zx ? V.z : V.x, V.y, max(abs(zx ? V.x : V.z), .05));
    vec2 c = vec2((f-.5)*3.6, y); float tx = ((d.x>0.?1.7:-1.7)-c.x)/(abs(d.x)<1e-3?1e-3:d.x), ty = ((d.y>0.?2.9:0.)-c.y)/(abs(d.y)<1e-3?1e-3:d.y), tz = 2.6/d.z, t = min(tx,min(ty,tz));
    vec3 hp = vec3(c+d.xy*t, d.z*t); float shelf = step(.55,fract(hp.y/.55+.3)); vec2 item = floor(vec2((tz<=t?hp.x:hp.z)/.17, hp.y/.55));
    vec3 goods = .5+.5*cos(6.28*(h21(item+bay*7.)+vec3(0.,.33,.66))); vec3 room = (ty<=t) ? (d.y>0.?vec3(.9):vec3(.35,.3,.25)) : mix(goods*.75, vec3(.12), shelf);
    room *= .35+.65*smoothstep(3.4,.4,hp.z);
    hgt = shut*slat*.008 - open*.03 + p*.004; rough = mix(.86,.5,shut); rough = mix(rough,.07,glassy); metal = shut*.5+glassy*.3;
    vec3 body = col*(.75+p*.4); body = mix(body, mix(vec3(.24,.32,.4),vec3(.42,.36,.24),step(.24,r))*(.82+.18*slat)*(.7+p*.5), shut); body = mix(body, vec3(.12), glassy); body = mix(body, vec3(.3), glassy*bar);
    tint = body/max(col, vec3(.02)); glow = glassy*(1.-bar)*room*vec3(1.,.88,.7)*.34;`,
  curtain: `float wall = 1.-up; vec2 g = uv/vec2(1.5,3.6), f = fract(g), ig = floor(g); vec2 w2 = vec2(px)/vec2(1.5,3.6);
    float bar = 1.-edge(.03,f.x,w2.x)*edge(.03,1.-f.x,w2.x)*edge(.02,f.y,w2.y)*edge(.02,1.-f.y,w2.y), band = 1.-edge(.2,f.y,w2.y); float k = h21(ig+floor(id*70.));
    hgt = bar*.02 + (k-.5)*.004*f.x; rough = mix(.05+k*.05,.45,bar); metal = mix(.72,.6,bar)*wall; vec3 pane = col*mix(.55,1.05,k)*.62; pane = mix(pane, col*.3, band*.8);
    tint = mix(pane, vec3(.4,.42,.45), bar)/max(col,vec3(.02)); if (up>.5){ tint = vec3(.5)/max(col,vec3(.02)); rough=.9; } glow = wall*(1.-bar)*(1.-band)*step(1.-uLit*.6,k)*vec3(1.,.74,.42)*.3;`,
  facade: `float wall = 1.-up; bool zx = a.x > a.z; float W = zx ? vScale.z : vScale.x, H = vScale.y, base = vLocal.y + H*.5; float s0 = uv.x + W*.5, y = base-.45;
    float bays = max(1.,floor(W/3.1)), pitch = W/bays, row = floor(y/3.2); vec2 m = vec2((fract(s0/pitch)-.5)*pitch, y-row*3.2), iw = vec2(floor(s0/pitch)+floor(id*97.), row+floor(id*31.)+(zx?40.:0.));
    float r = h21(iw), style = fract(id*7.3), hw = mix(.5,.85,fract(id*3.7)), y0 = .92, y1 = 2.42, ok = wall*step(0.,y)*step((row+1.)*3.2,H-.3);
    float win = ok*edge(-hw,m.x,px)*edge(-hw,-m.x,px)*edge(y0,m.y,px)*edge(-y1,-m.y,px), fr = ok*edge(-hw-.09,m.x,px)*edge(-hw-.09,-m.x,px)*edge(y0-.12,m.y,px)*edge(-y1-.09,-m.y,px)-win;
    float bar = max(1.-edge(.035,abs(m.x),px), 1.-edge(.025,abs(m.y-1.95),px)); if (style > .55) bar = max(bar, (1.-edge(.018,abs(fract(m.y/.17)-.5)*.17,px))*.8);
    float p = fbm(uv*.9+id*30.), g = n2(uv*55.), run = smoothstep(.48,.78,fbm(vec2(uv.x*2.1,uv.y*.2)+id*50.));
    vec3 V = normalize(wp - cameraPosition), d = vec3(zx ? V.z : V.x, V.y, max(abs(zx ? V.x : V.z), .05)); float hx = pitch*.5;
    float tx = ((d.x>0.?hx:-hx)-m.x)/(abs(d.x)<1e-3?1e-3:d.x), ty = ((d.y>0.?2.9:0.)-m.y)/(abs(d.y)<1e-3?1e-3:d.y), tz = 3.4/d.z, t = min(tx,min(ty,tz)); vec3 hp = vec3(m+d.xy*t, d.z*t);
    vec3 paintC = .45+.3*cos(6.28*(r+vec3(0.,.2,.45))); vec3 room = ty<=t ? (d.y>0.?vec3(.8):vec3(.3,.22,.16)) : paintC*(tz<=t ? .9 : .65); room *= smoothstep(4.6,.2,hp.z);
    float cur = step(.45,fract(r*13.)); float drape = cur*step(hw*(.25+.5*fract(r*29.)),abs(m.x+hw*.2)); vec3 dc = .4+.35*cos(6.28*(fract(r*41.)+vec3(0.,.3,.6))); room = mix(room, dc*(.8+.2*sin(m.x*60.)), drape);
    float lit = step(1.-uLit, h21(iw+11.)); float recess = smoothstep(.0,.22,y1-m.y)*smoothstep(0.,.1,hw-abs(m.x));
    vec3 body = col*(.74+p*.42); body *= mix(vec3(1.),vec3(.62,.6,.57),run*.6); float peel = smoothstep(.69,.72,fbm(uv*1.4+id*80.)); body = mix(body, vec3(.52,.47,.42)*(.8+g*.3), peel*.75*step(.35,style));
    float sill = ok*step(abs(m.x),hw+.1)*smoothstep(y0-1.1,y0-.1,m.y)*step(m.y,y0-.1); body *= 1.-sill*.22*fbm(vec2(uv.x*14.,uv.y*.5));
    body *= mix(vec3(.6,.56,.5),vec3(1.),smoothstep(0.,1.4,base+p)); body *= 1.-.3*smoothstep(.9,0.,H-base)*run;
    vec3 frame = mix(vec3(.72,.7,.66), .3+.3*cos(6.28*(id*5.+vec3(0.,.33,.66))), step(.4,style));
    hgt = (p*.008 + g*.002 - peel*.006)*(1.-win) + fr*.03; rough = mix(.88,.06,win); metal = win*.45;
    vec3 out1 = mix(body, frame*(.8+p*.3), fr); vec3 pane = mix(vec3(.3,.34,.38), frame*.8, bar); out1 = mix(out1, pane*mix(.45,1.,recess), win); tint = out1/max(col,vec3(.02)); if (win*bar > .5) { rough = .6; metal = 0.; }
    glow = win*(1.-bar)*room*(lit>0. ? vec3(1.,.74,.42)*.75 : vec3(.12,.13,.15))*mix(.5,1.,recess);`,
}
BODY.sign = `vec3 q = vLocal/vScale; vec2 t = a.z > a.x ? vec2(vFace.z > 0. ? q.x : -q.x, -q.y)+.5 : vec2(vFace.x > 0. ? -q.z : q.z, -q.y)+.5;
  float n = floor(col.r*64.+.5); vec2 cell = vec2(mod(n,${COLS}.), floor(n/${COLS}.)); vec2 st = (cell + clamp(t,.008,.992))/vec2(${COLS}.,${ROWS}.);
  vec3 art = textureGrad(uSign, st, dFdx(t)/vec2(${COLS}.,${ROWS}.), dFdy(t)/vec2(${COLS}.,${ROWS}.)).rgb; if (up > .5) art = vec3(.2);
  rough = .42; tint = art*col.g/max(col,vec3(.001)); if (col.b > .5) glow = art*.55;`

BODY.screen = `vec3 q = vLocal/vScale; vec2 t = a.z > a.x ? vec2(vFace.z > 0. ? q.x : -q.x, -q.y)+.5 : vec2(.01); vec3 art = textureGrad(uScreen, clamp(t,.004,.996), dFdx(t), dFdy(t)).rgb; if (up > .5) art = vec3(.05);
  rough = mix(.8,.25,uScreenLit); tint = art*(1.-uScreenLit*.75)/max(col,vec3(.001)); glow = art*uScreenLit*1.05;`

export const MATERIALS = ['paint', 'asphalt', 'brick', 'grass', 'leather', 'wood', 'metal', 'glass', 'alien',
  'cloth', 'skin', 'glow', 'plaster', 'dirt', 'water', 'rock', 'ghost', 'leaf', 'facade', 'decoy', 'shop',
  'sign', 'grill', 'pave', 'kerb', 'curtain', 'fan', 'puddle', 'screen']
export const SIGN = 21

const V3 = () => new THREE.Vector3()
export const shared = {
  // For surfaces that mirror or bend the finished picture: see passes.js.
  uBack: { value: null }, uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorY: { value: -99 }, uProj: { value: new THREE.Matrix4() }, uView: { value: new THREE.Vector2(1, 1) }, uWet: { value: 0 },
  uSunny: { value: 1 }, uScreen: { value: null }, uScreenLit: { value: 0 }, uTime: { value: 0 }, uLit: { value: .25 }, uSign: { value: null },
  // Haze: colour toward the sun, its direction, and density by distance. Zero density clears the air for maps.
  uHaze: { value: new THREE.Color() }, uSun: { value: V3() }, uAir: { value: new THREE.Vector2(.002, 40) },
}

// The sun has two shadow maps: a sharp one around the player and a wide one over the whole realm.
// Light 0 is the sun. Light 1 only carries the wide map and adds no light of its own.
const SHADOW = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(SHADOW, m => {
  const call = i => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`
  return `#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
    if ( receiveShadow ) {
      vec3 nearC = abs( vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w - .5 );
      float outside = smoothstep( .42, .495, max( nearC.x, max( nearC.y, nearC.z ) ) );
      float s = 1.;
      if ( outside < 1. ) s = ${call(0)};
      if ( outside > 0. ) s = mix( s, ${call(1)}, outside );
      directLight.color *= s;
    }
  #else
    ${m}
  #endif`
})
if (lights === THREE.ShaderChunk.lights_fragment_begin) console.error('three.js changed its shadow code: distant shadows are off')

// People. `vPos` is a point on the body in the modelling pose, so paint sticks to the skin.
// `id` differs per person; `woman` and `player` are 0 or 1.
const PERSON_HEAD = 'vec3 q = vPos; float ax = abs(q.x), woman = mod(vWho.y, 2.), player = step(2., vWho.y); id = fract(vWho.x*.61803);'
const PEOPLE = {
  skin: `${PERSON_HEAD} float p = n2(q.xy*900.+q.z*700.), m = fbm(q.xy*38.+q.z*30.); hgt = p*.00022; rough = .54 + p*.14; tint *= .9 + m*.22;
    float out1 = dot(vec2(ax,q.y), vec2(.574,-.819)); float tipd = smoothstep(-.42,-.36,out1); tint *= mix(vec3(1.), vec3(1.1,.93,.9), tipd*.6);`,
  face: `${PERSON_HEAD} float p = n2(q.xy*1100.+q.z*500.), m = fbm(q.xy*46.+q.z*20.), front = smoothstep(-.03,-.06,q.z); hgt = p*.00018;
    float oily = exp(-pow(length((q.xy-vec2(0.,1.63))/vec2(.018,.05)),2.)) + exp(-pow(length((q.xy-vec2(0.,1.72))/vec2(.04,.02)),2.));
    rough = .5 + p*.12 - oily*.12*front; tint *= .92 + m*.18;
    tint *= mix(vec3(1.), vec3(1.14,.9,.87), front*(exp(-pow(length((vec2(ax,q.y)-vec2(.043,1.622))/vec2(.02,.018)),2.))*.7 + exp(-pow(length((q.xy-vec2(0.,1.622))/vec2(.014,.012)),2.))*.5));
    tint *= 1.-.2*front*exp(-pow(length((vec2(ax,q.y)-vec2(.03,1.642))/vec2(.017,.007)),2.));
    // Lips, with the dark line between them.
    vec2 l = vec2(ax/.0215, (q.y-1.5915)/.0098); float lip = smoothstep(1.1,.75,length(l))*front; tint = mix(tint, tint*vec3(1.02,.66,.64), lip*(.65+woman*.35)); rough = mix(rough,.34,lip);
    tint *= 1.-.72*front*smoothstep(.0017,.0004,abs(q.y-1.5912-ax*ax*4.))*smoothstep(.022,.017,ax);
    tint *= 1.-.75*front*smoothstep(1.,.5,length((vec2(ax,q.y)-vec2(.0068,1.6125))/vec2(.0036,.0022)));
    // Beard: clean, stubble, moustache or full.
    float style = floor(fract(id*7.3+.11)*5.), lower = smoothstep(1.592,1.574,q.y-smoothstep(.026,.066,ax)*.05)*smoothstep(1.545,1.562,q.y)*(1.-lip)*smoothstep(.03,-.0,q.z)*(1.-woman);
    float tash = smoothstep(.0052,.003,abs(q.y-1.6035+ax*.12))*smoothstep(.03,.024,ax)*front*(1.-woman), hairs = .72+.28*n2(vec2(q.x*1500.,q.y*420.));
    float beard = lower*(style > 3.5 ? .9 : style > 1.5 ? .24 : .07); beard = max(beard, style > .5 ? tash*.95 : tash*.12);
    tint = mix(tint, vec3(.045,.034,.03)/max(col,vec3(.05)), clamp(beard*hairs,0.,.95)); rough = mix(rough,.8,beard); hgt += beard*n2(vec2(q.x*900.,q.y*260.))*.0012;
    // Brows.
    float by = 1.6765 + .0045*smoothstep(.012,.036,ax) - .009*smoothstep(.038,.056,ax), thick = mix(.0042,.0026,woman)*smoothstep(.058,.03,ax);
    float brow = smoothstep(thick+.0008,thick-.0012,abs(q.y-by))*smoothstep(.010,.015,ax)*front; tint = mix(tint, vec3(.04,.03,.026)/max(col,vec3(.05)), brow*.9*hairs);
    // Eyes: an almond of white, iris, pupil, a lash line and a crease above.
    vec2 e = vec2((ax-.031)/.0148, (q.y-1.6552-(ax-.031)*.06)/.0066); float open1 = 1.-e.x*e.x, white = smoothstep(.06,-.02,abs(e.y)-open1)*step(abs(e.x),1.)*front;
    float ir = length(vec2(ax-.031, q.y-1.6556)); vec3 ball = vec3(.78,.74,.7)*(1.-.35*smoothstep(.3,1.,abs(e.x))); ball = mix(ball, vec3(.1,.055,.03)+.06*n2(vec2(atan(q.y-1.6556,ax-.031)*9.,1.)), smoothstep(.0062,.0054,ir)); ball = mix(ball, vec3(.008), smoothstep(.0031,.0024,ir)); ball += smoothstep(.0012,.0006,length(vec2(q.x-sign(q.x)*.031+.0018,q.y-1.6576)))*.9; ball *= mix(.45,1.,smoothstep(.9,.35,e.y));
    float lash = smoothstep(.34,.04,abs(e.y-max(open1,0.))) * step(abs(e.x),1.08)*front*(.7+woman*.3); tint = mix(tint, ball/max(col,vec3(.05)), white); rough = mix(rough,.08,white); tint = mix(tint, vec3(.03)/max(col,vec3(.05)), lash*(1.-white*.6));
    tint *= 1.-.3*front*smoothstep(.0014,.0004,abs(q.y-1.6652+(ax-.031)*(ax-.031)*16.))*smoothstep(.018,.014,abs(ax-.031));
    if (woman > .5 && id > .4) tint = mix(tint, vec3(.5,.02,.03)/max(col,vec3(.05)), smoothstep(.0042,.0034,length(q.xy-vec2(0.,1.685)))*front);`,
  hair: `${PERSON_HEAD} float an = atan(q.x, q.z+.02), s = n2(vec2(an*70., q.y*9.)), t = n2(vec2(an*190., q.y*22.)); hgt = (s*.6+t*.4)*.004; rough = .46 + t*.22; tint *= .55 + s*.6 + t*.35; metal = .0;`,
  shirt: `${PERSON_HEAD} float f = fbm(vec2(q.x*15.+q.z*7., q.y*9.)+id*17.), g = fbm(vec2(q.x*16.+q.z*9., q.y*22.)+id*5.), weave = n2(vec2(q.x+q.z,q.y)*1400.);
    hgt = f*.011 + g*.0045 + weave*.0002; rough = mix(.88,.7,player); tint *= .8 + f*.24 + g*.14;
    float front = step(q.z, 0.); vec3 other = vec3(1.);
    if (player < .5 && woman < .5) {
      if (id < .22) { vec2 c = abs(fract(vec2(q.x+q.z*.6,q.y)/.052)-.5); other = mix(vec3(1.), vec3(.58), step(.33,c.x))*mix(vec3(1.), vec3(.64), step(.33,c.y)); }
      else if (id < .42) other = mix(vec3(1.), vec3(1.7,1.65,1.55), step(.6,fract(q.y/.075)));
      else if (id < .56) other = mix(vec3(1.), vec3(.66), step(.72,fract((q.x+q.z*.4)/.028)));
    }
    tint *= other;
    // Team kit: side panels, sleeve bands and a chest stripe.
    float side = smoothstep(.006,-.006, abs(q.z-.004)-.036)*step(q.y,1.36)*step(.11,ax)*step(ax,.2); float along1 = dot(vec2(ax-.175,q.y-1.43),vec2(.574,-.819));
    float band = step(.14,along1)*step(along1,.165)*step(.2,ax), yoke = step(abs(q.y-1.385-ax*.12),.007)*step(ax,.17); tint = mix(tint, vec3(2.1,2.05,1.95), player*max(band,yoke)*.8); tint *= 1.-player*side*.45;
    // Collar, button line and seams.
    float col1 = smoothstep(1.462,1.468,q.y); tint *= 1.-col1*.22; float place = smoothstep(.0145,.013,ax)*front*step(1.27,q.y)*(1.-woman); tint *= 1.-.16*place*smoothstep(.010,.0135,ax);
    float but = length(vec2(q.x, mod(q.y-1.30,.062)-.031)); tint = mix(tint, vec3(2.), place*smoothstep(.0052,.0042,but)*.6);
    float hem = smoothstep(.0014,.0004,abs(along1-.184))*step(.2,ax) + smoothstep(.0014,.0004,abs(q.y-.862)); tint *= 1.-hem*.35;`,
  trouser: `${PERSON_HEAD} float f = fbm(vec2(q.x*13.+q.z*8., q.y*10.)+id*11.), g = fbm(vec2(q.x*30., q.y*34.)+q.z*20.), twill = n2(vec2(q.x*1.2+q.y+q.z,q.x-q.y*.4)*900.);
    hgt = f*.011 + g*.004 + twill*.0003; rough = .86; float denim = step(.45,id)*(1.-player); tint *= .78 + f*.28 + g*.12; tint *= mix(1., .8+twill*.4, denim);
    float worn = exp(-pow(length(vec2((ax-.1)/.05,(q.y-.52)/.12)),2.))*step(q.z,0.) + exp(-pow((q.y-.74)/.1,2.))*step(q.z,-.02)*.6; tint *= 1.+denim*worn*.55;
    float seam = smoothstep(.0022,.0006,abs(q.z-.002))*step(.1,ax); tint *= 1.-seam*.4; tint = mix(tint, vec3(1.7), player*smoothstep(.013,.011,abs(q.z-.002))*step(.12,ax)*.75);
    float pocket = smoothstep(.0018,.0005,abs((q.y-.955)+(ax-.07)*.8))*step(.07,ax)*step(q.z,0.)*step(.86,q.y); tint *= 1.-pocket*.5; tint *= 1.-.3*smoothstep(.0016,.0005,abs(q.y-.078));`,
  silk: `${PERSON_HEAD} float an = atan(q.x,-q.z), f = fbm(vec2(q.x*22.+q.z*13., q.y*3.)+id*9.), g = fbm(vec2(q.x*30.+q.z*17., q.y*14.)); hgt = f*.012 + g*.004; rough = .42 + f*.2; metal = .06; tint *= .72 + f*.42 + g*.14;
    float edge1 = smoothstep(.012,.0,abs(q.y-.075)-.028)*step(q.y,.2); float across = abs((q.x+.115)*.846+(q.y-1.44)*.533+.012); edge1 = max(edge1, step(.9,q.y)*smoothstep(.055,.062,across)*step(across,.1));
    vec3 gold = vec3(.82,.55,.16)*(.75+.5*step(.5,fract((q.x+q.y*.7)*60.))); tint = mix(tint, gold/max(col,vec3(.06)), edge1*.85); metal += edge1*.5; rough -= edge1*.1;
    vec2 c = fract(vec2(an*6., q.y*11.))-.5; tint = mix(tint, gold/max(col,vec3(.06)), smoothstep(.1,.07,length(c))*step(q.y,.98)*.6);`,
  canvas: `${PERSON_HEAD} float f = fbm(q.xy*22.+q.z*14.), w = n2((q.xy+q.z)*900.); hgt = f*.002 + w*.0004; rough = .74; tint *= .86 + f*.24; tint *= 1.-.28*smoothstep(.0014,.0005,abs(fract(ax/.052)-.5)*.052)*step(1.7,q.y);
    float shell = step(q.y,.7); tint *= 1.-shell*.3*smoothstep(.35,.5,abs(fract((ax-.103)/.024)-.5)); hgt += shell*cos((ax-.103)*262.)*.002;`,
  shoe: `${PERSON_HEAD} float f = fbm(q.xz*40.), sole = step(q.y,.032); hgt = f*.001; rough = mix(.42+f*.2,.85,sole); tint *= .85 + f*.25; tint = mix(tint, vec3(.8,.78,.74)/max(col,vec3(.06)), sole*.7);
    float lace = step(.5,fract(q.z*70.))*smoothstep(.02,.017,abs(ax-.108))*step(q.z,-.03)*step(-.09,q.z)*step(.06,q.y); tint = mix(tint, vec3(.9)/max(col,vec3(.06)), lace*.75);`,
  gloss: 'float f = fbm(vPos.xy*30.); rough = .2 + f*.12; metal = .1; hgt = 0.;',
  steel: 'rough = .3; metal = .9;',
  alien: 'vec3 q = vPos; float c = fbm(q.xy*30.+q.z*22.), d = crack(q.xy*24.+q.z*9.); hgt = c*.004 - smoothstep(.1,0.,d)*.003; rough = .28 + c*.3; metal = .1; tint *= .62 + c*.75; tint *= .7+.3*smoothstep(0.,.12,d); glow = col*smoothstep(.6,.74,c)*.5;',
  ghost: BODY.ghost,
}
// Light that enters skin comes out redder, just past the edge of the shade and through thin parts.
const SCATTER = `{ vec3 L = normalize((viewMatrix*vec4(uSun,0.)).xyz), V = normalize(vViewPosition); float w = dot(normal, L);
  float rim1 = smoothstep(-.45,.1,w)*(1.-smoothstep(.02,.5,w)), thin = pow(clamp(dot(-V, L),0.,1.),3.)*pow(1.-abs(dot(normal,V)),2.);
  totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.28,.14)*(rim1*.34 + thin*1.1)*uSunny; }`

const LEAFCUT = /* glsl */`
  if (vUvL.x >= 0.) { vec2 c = vUvL*2.6, f = fract(c)-.5; vec2 ic = floor(c); float r = fract(sin(dot(ic+floor(vPos.xy*9.),vec2(12.9,78.2)))*437.5); float s = sin(r*6.28), k = cos(r*6.28); f = mat2(k,s,-s,k)*f; if (abs(f.x)*2.1 + f.y*f.y*2.4 > .5) discard; }`

const WET_BODY = {
  // Water bends the view of its bed, soaks up red with depth, and mirrors more at a slant.
  water: `vec2 at = gl_FragCoord.xy/uView, off = (viewMatrix*vec4(gWave, 0.)).xy; vec4 bed = texture2D(uBack, at); float deep = max(bed.a - vViewPosition.z, 0.);
    vec2 b2 = clamp(at + off*.10*min(deep, 1.5)/max(vViewPosition.z*.25, 1.), vec2(.002), vec2(.998)); vec4 bent1 = texture2D(uBack, b2); if (bent1.a > vViewPosition.z) { bed = bent1; deep = bed.a - vViewPosition.z; }
    float path = min(deep, 60.); vec3 clear1 = exp(-path*vec3(.62,.2,.15)); vec3 body1 = diffuseColor.rgb*(uSunny*.42+.06);
    vec3 refl = getIBLRadiance(geometryViewDir, geometryNormal, .06); vec4 hit = vec4(0.);
    if (abs(vWorldP.y - uMirrorY) < .35) { vec4 m = uMirrorM*vec4(vWorldP.x, uMirrorY, vWorldP.z, 1.); vec2 mu = m.xy/m.w + gWave.xz*vec2(.09,.14); hit = vec4(texture2D(uMirror, clamp(mu, vec2(.003), vec2(.997))).rgb, 1.); }
    else hit = trace(-vViewPosition, reflect(-geometryViewDir, geometryNormal));
    refl = mix(refl, min(hit.rgb, vec3(8.)), hit.a); float f = .025 + .975*pow(1.-clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 5.);
    float lap = smoothstep(.35, .0, deep)*smoothstep(.35,.7,fbm(vWorldP.xz*1.6+uTime*.12)); vec3 under = mix(body1, bed.rgb, clear1); under = mix(under, vec3(uSunny*.6), lap*.55);
    outgoingLight = mix(under, refl, f*.92) + reflectedLight.directSpecular;`,
  glass: `vec2 at = gl_FragCoord.xy/uView; vec4 bent1 = texture2D(uBack, clamp(at - normal.xy*.012, vec2(.002), vec2(.998))); vec4 hit = trace(-vViewPosition, reflect(-geometryViewDir, normal));
    vec3 refl = mix(getIBLRadiance(geometryViewDir, normal, .05), min(hit.rgb, vec3(8.)), hit.a*.85); float f = .05 + .95*pow(1.-clamp(abs(dot(normal, geometryViewDir)), 0., 1.), 5.);
    outgoingLight = mix(bent1.rgb*mix(vec3(.62), diffuseColor.rgb*1.6, .5), refl, f) + reflectedLight.directSpecular;`,
  // A puddle is the ground itself, darker, with a mirror on top; the edge is where noise says it dries.
  puddle: `vec4 bed = texture2D(uBack, gl_FragCoord.xy/uView); float r1 = length(vPos.xz)*2.; float m = smoothstep(.0,.16, fbm(vWorldP.xz*.9)-.2 - r1*r1*.42); vec4 hit = trace(-vViewPosition, reflect(-geometryViewDir, geometryNormal));
    vec3 refl = mix(getIBLRadiance(geometryViewDir, geometryNormal, .05), min(hit.rgb, vec3(8.)), hit.a); float f = .03 + .97*pow(1.-clamp(dot(geometryNormal, geometryViewDir), 0., 1.), 5.);
    outgoingLight = mix(bed.rgb*mix(1., .52, m), refl, f*smoothstep(.35,.9,m)) + reflectedLight.directSpecular*m;`,
}
// Screen-space reflection: walks the reflected ray through the depth of the finished picture.
const SSR = /* glsl */`
  uniform sampler2D uBack, uMirror; uniform mat4 uProj, uMirrorM; uniform vec2 uView; uniform float uWet, uMirrorY; vec3 gWave;
  vec4 trace(vec3 p, vec3 d) {
    float st = .12 + -p.z*.012, far1 = 0.; vec3 q = p + d*st*fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00584))));
    for (int i = 0; i < 34; i++) {
      vec3 was1 = q; q += d*st; if (q.z > -.2) break;
      vec4 c = uProj*vec4(q, 1.); vec2 u = c.xy/c.w*.5+.5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) break;
      float gap = -q.z - texture2D(uBack, u).a;
      if (gap > 0. && gap < st*2.2 + .25) {
        vec3 a = was1, b = q; for (int k = 0; k < 5; k++) { vec3 m = (a+b)*.5; c = uProj*vec4(m, 1.); u = c.xy/c.w*.5+.5; if (-m.z > texture2D(uBack, u).a) b = m; else a = m; }
        vec2 e = smoothstep(vec2(0.), vec2(.09), u)*smoothstep(vec2(0.), vec2(.09), 1.-u); return vec4(texture2D(uBack, u).rgb, e.x*e.y*smoothstep(1., .75, float(i)/34.));
      }
      st *= 1.16;
    }
    return vec4(0.); }`

function patch(name, s, body = BODY[name], extra = '') {
  Object.assign(s.uniforms, shared)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aBox; uniform float uTime;
      varying vec3 vLocal; varying vec3 vFace; varying vec3 vWorldP; varying vec3 vPos; varying vec2 vUvL; flat varying vec3 vScale; flat varying float vId;`)
    .replace('#include <beginnormal_vertex>', `
      vec3 sc = vec3(1.); vId = 0.;
      #ifdef USE_INSTANCING
        sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vId = fract(sin(dot(floor(instanceMatrix[3].xz*4.), vec2(12.9898,78.233)))*43758.5453);
      #endif
      vScale = sc;
      #include <beginnormal_vertex>
      vFace = normal;
      // Undo the scale on box normals: their bevel is rebuilt below at a fixed size.
      if (aBox > .5) objectNormal *= sc;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (aBox > .5) {
        vec3 bevel = min(vec3(.018), sc*.12)/sc, inner = max(vec3(.5)-abs(position), 0.);
        vec3 k = min(inner/.025, 1.); transformed = sign(position)*mix(.5-inner, .5-k*bevel, step(inner, vec3(.0251)));
      }
      // Displaced by a slow swell on open sea; ponds stay flat. The lift keeps troughs above the seabed.
      ${name === 'water' ? 'if (sc.x > 200.) { vec3 at = (instanceMatrix*vec4(transformed,1.)).xyz; float calm = smoothstep(0., 30., (position.x+.5)*sc.x); transformed.y += calm*(.24 + sin(at.x*.21-uTime*.9+at.z*.05)*.16 + sin(at.x*.11+at.z*.17-uTime*.7)*.14 + sin(at.z*.31+at.x*.37-uTime*1.5)*.05); }' : ''}
      ${name === 'leaf' ? 'transformed += normal*sin(uTime*1.7 + position.x*9. + vId*40.)*.012*step(0., uv.x);' : ''}
      vPos = position; vUvL = uv; vLocal = transformed*sc; vWorldP = transformed;
      #ifdef USE_INSTANCING
        vWorldP = (instanceMatrix * vec4(transformed, 1.)).xyz;
      #endif`)
  const flat = ['grass', 'dirt', 'asphalt', 'water', 'rock', 'pave', 'puddle'].includes(name), wet = WET_BODY[name]
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vLocal; varying vec3 vFace; varying vec3 vWorldP; varying vec3 vPos; varying vec2 vUvL; flat varying vec3 vScale; flat varying float vId;
      uniform float uTime, uLit, uSunny, uScreenLit; uniform sampler2D uSign, uScreen; uniform vec3 uHaze, uSun; uniform vec2 uAir;
      ${NOISE}
      #define RELIEF .6
      float gRough, gMetal, gHgt; vec3 gGlow;
      // Parallax displacement: walks the view ray down into the joints between one block size, so
      // that mortar really sits behind the face and is hidden at a slant.
      float raised(vec2 uv, vec2 size, float shift){ vec2 b = uv/size; b.x += mod(floor(b.y),2.)*shift; vec2 f = abs(fract(b)-.5)*size, e = size*.5-f; return smoothstep(.002,.013,min(e.x,e.y)); }
      vec2 sink(vec2 uv, vec2 size, float deep, float shift){
        vec3 N = normalize(cross(dFdx(vWorldP), dFdy(vWorldP))), V = normalize(vWorldP-cameraPosition), p1 = dFdx(vWorldP), p2 = dFdy(vWorldP); vec2 u1 = dFdx(uv), u2 = dFdy(uv);
        vec3 a = cross(p2,N), b = cross(N,p1); float det = dot(p1,a); if (abs(det) < 1e-12) return uv;
        vec2 go = vec2(dot(a*u1.x+b*u2.x,V), dot(a*u1.y+b*u2.y,V))/det * deep/max(abs(dot(V,N)),.22);
        for (int i = 0; i < 8; i++) { float k = float(i)/8.; if (1.-raised(uv+go*k,size,shift) <= k) return uv+go*k; } return uv+go; }
      ${wet ? SSR : ''}
      vec3 surface(vec3 col) {
        vec3 a = abs(vFace); float up = step(max(a.x, a.z), a.y);
        vec2 uv = up > .5 ? vLocal.xz : (a.x > a.z ? vLocal.zy : vLocal.xy);
        ${flat ? 'if (up > .5) uv = vWorldP.xz;' : ''}
        ${name === 'kerb' ? 'uv = vec2(vScale.x > vScale.z ? vWorldP.x : vWorldP.z, vWorldP.y);' : ''}
        vec3 wp = vWorldP; float id = vId, px = max(length(fwidth(uv))*.5, 1e-4);
        float hgt = 0., rough = .7, metal = 0.; vec3 tint = vec3(1.), glow = vec3(0.);
        ${body}
        gRough = rough; gMetal = metal; gHgt = hgt; gGlow = glow;
        return col * max(tint, 0.);
      }`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      ${name === 'leaf' ? LEAFCUT : ''}
      ${name === 'grill' ? 'vec2 gq = abs(vFace.x) > abs(vFace.z) ? vLocal.zy : vLocal.xy; vec2 gs = abs(vFace.x) > abs(vFace.z) ? vScale.zy : vScale.xy; if (abs(vFace.y) < .7 && gs.x > .2 && abs(fract(gq.x/.13)-.5) > .13 && gs.y*.5-abs(gq.y) > .045) discard;' : ''}`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = surface(diffuseColor.rgb);')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .04, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        float fade = clamp(1.6 - length(vViewPosition) * .022, 0., 1.);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        vec3 g = sign(det) * (dFdx(gHgt) * r1 + dFdy(gHgt) * r2) * fade * RELIEF;
        normal = normalize(abs(det) * normal - g);
        ${wet ? 'gWave = ((vec4(normal, 0.)*viewMatrix).xyz - vec3(0.,1.,0.));' : ''}
        ${name === 'leaf' || name === 'blade' ? 'if (!gl_FrontFacing) normal = -normal;' : ''}
      }`)
    .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += gGlow;
      ${extra}
      ${name === 'glow' ? 'diffuseColor.rgb *= .05;' : ''}
      ${name === 'leaf' ? 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.9,1.,.35) * pow(max(dot(normalize(vWorldP-cameraPosition), uSun), 0.), 4.) * .5;' : ''}`)
    .replace('#include <lights_fragment_begin>', lights)
    .replace('#include <opaque_fragment>', wet ? `if (uWet > .5) { ${wet} }\n#include <opaque_fragment>` : '#include <opaque_fragment>')
    .replace('#include <fog_fragment>', `
      { vec3 ray = vWorldP - cameraPosition; float d = length(ray); ray /= d;
        // Thicker near the ground, and brighter toward the sun.
        float low = exp(-max(min(cameraPosition.y, vWorldP.y), 0.) * .012);
        float f = 1. - exp(-max(d - uAir.y, 0.) * uAir.x * mix(.45, 1., low));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, uHaze, pow(max(dot(ray, uSun), 0.), 5.) * .65), f); }`)
}

export function makeMaterials(renderer) {
  shared.uSign.value = signTexture(renderer.capabilities.getMaxAnisotropy())
  return MATERIALS.map(name => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff })
    if (name === 'ghost') { m.transparent = true; m.opacity = .24; m.depthWrite = false }
    if (name === 'puddle') { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -6 }
    if (name === 'asphalt') { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2 }
    if (name === 'leaf' || name === 'grill') m.side = THREE.DoubleSide
    // A decoy ball looks like leather but casts no shadow: that is how to spot it.
    if (name === 'decoy') name = 'leather'
    m.name = name
    m.customProgramCacheKey = () => name
    m.onBeforeCompile = s => patch(name, s)
    return m
  })
}

const SKIN_IN = /* glsl */`
  attribute vec4 aBone, aWeight; attribute vec3 aWho; uniform highp sampler2D uPose; varying vec2 vWho;
  mat4 bone(float b){ int x = int(b+.5)*3, y = int(aWho.x+.5); return transpose(mat4(texelFetch(uPose, ivec2(x,y), 0), texelFetch(uPose, ivec2(x+1,y), 0), texelFetch(uPose, ivec2(x+2,y), 0), vec4(0.,0.,0.,1.))); }
  // Bones carry world positions, so even a tiny weight left out would move a vertex by centimetres.
  mat4 bent(){ return bone(aBone.x)*aWeight.x + bone(aBone.y)*aWeight.y + bone(aBone.z)*aWeight.z + bone(aBone.w)*aWeight.w; }`
const people = {}
/** The material for one layer of a person. `pose` holds the bone texture. */
export function personMaterial(name, pose) {
  if (people[name]) return people[name]
  const m = people[name] = new THREE.MeshStandardMaterial({ color: 0xffffff })
  if (name === 'ghost') { m.transparent = true; m.opacity = .3; m.depthWrite = false }
  if (['silk', 'steel'].includes(name)) m.side = THREE.DoubleSide
  m.customProgramCacheKey = () => 'person-' + name
  m.onBeforeCompile = s => {
    patch('person', s, PEOPLE[name], name === 'skin' || name === 'face' ? SCATTER : '')
    s.uniforms.uPose = pose
    s.vertexShader = s.vertexShader.replace('attribute float aBox;', SKIN_IN + '\nattribute float aBox;')
      .replace('vScale = sc;', 'vScale = sc; vWho = aWho.yz; mat4 pose4 = bent();')
      .replace('vFace = normal;', 'vFace = normal; objectNormal = normalize(mat3(pose4)*objectNormal);')
      .replace('vPos = position; vUvL = uv; vLocal = transformed*sc;', 'transformed = (pose4*vec4(position, 1.)).xyz; vPos = position; vUvL = uv; vLocal = position;')
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vLocal;', 'varying vec2 vWho; varying vec3 vLocal;')
  }
  return m
}
let bentDepth = null
export function personDepth(pose) {
  if (bentDepth) return bentDepth
  const m = bentDepth = new THREE.MeshDepthMaterial()
  m.onBeforeCompile = s => {
    s.uniforms.uPose = pose
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN_IN).replace('#include <begin_vertex>', 'vec3 transformed = (bent()*vec4(position, 1.)).xyz; vWho = aWho.yz;')
  }
  return m
}

/** Cuts leaf shapes out of tree shadows too. */
export function leafDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvL; varying vec3 vPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvL = uv; vPos = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvL; varying vec3 vPos;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + LEAFCUT)
  }
  return m
}

export const AREAS = 6, HOLES = 8
BODY.blade = 'rough = .75; tint = vec3(.62+.95*vPos.y)*mix(vec3(1.),vec3(1.25,1.08,.7),h21(floor(wp.xz*3.))*.6); glow = col*vPos.y*pow(max(dot(normalize(wp-cameraPosition),uSun),0.),3.)*.5;'
export function bladeMaterial(side, size) {
  const vecs = n => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) })
  const u = { uFocus: { value: new THREE.Vector2() }, uArea: vecs(AREAS), uTone: vecs(AREAS), uHole: vecs(HOLES) }
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  m.userData.u = u
  m.customProgramCacheKey = () => 'blade'
  m.onBeforeCompile = s => {
    patch('blade', s)
    Object.assign(s.uniforms, u)
    s.vertexShader = s.vertexShader
      .replace('attribute float aBox;', `attribute float aBox; uniform vec2 uFocus; uniform vec4 uArea[${AREAS}], uTone[${AREAS}], uHole[${HOLES}]; varying vec3 vTone;
        float r1(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }`)
      .replace('vPos = position;', `vPos = position;
        { float n = ${side}., size = ${size}., sp = size/n; vec2 cell = vec2(mod(float(gl_InstanceID), n), floor(float(gl_InstanceID)/n));
          vec2 lo = uFocus - size*.5, w = lo + mod(cell*sp - lo, size); vec2 g = floor(w/sp+.5); g = mod(g, n); float r = r1(g), q = r1(g+3.7);
          w += (vec2(q, r1(g+9.1))-.5)*sp*1.6; float tall = 0., base = -1.; vTone = vec3(0.);
          for (int i = 0; i < ${AREAS}; i++) { vec4 a = uArea[i]; if (a.z < 0.) continue; vec2 e = abs(w-a.xy); if (e.x < a.z-.1 && e.y < a.w-.1 && uTone[i].w > base) { base = uTone[i].w; tall = .13; vTone = uTone[i].rgb; } }
          for (int i = 0; i < ${HOLES}; i++) { vec4 a = uHole[i]; vec2 e = abs(w-a.xy); if (e.x < a.z+.04 && e.y < a.w+.04) tall = 0.; }
          tall *= (.55+.75*r)*smoothstep(size*.5, size*.36, length(w-uFocus)); float c = cos(q*6.28), s = sin(q*6.28);
          float wide = tall > 0. ? 1.+tall*3. : 0.; vec3 b = position; b.xz = mat2(c,-s,s,c)*b.xz*wide; b.y *= tall; float sway = sin(uTime*1.6 + w.x*.35 + w.y*.5)*position.y*position.y*tall*.22; b.x += sway;
          transformed = vec3(w.x, max(base, 0.), w.y) + b; }`)
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vLocal;', 'varying vec3 vTone; varying vec3 vLocal;')
      .replace('diffuseColor.rgb = surface(diffuseColor.rgb);', 'diffuseColor.rgb = surface(vTone);')
  }
  return m
}
