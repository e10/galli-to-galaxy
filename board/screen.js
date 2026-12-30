// The scoreboard standing in the ground: the same score, painted on a canvas that the 3D view
// uses as a texture. Chalk, tin plates and LEDs at the lower levels, a video screen above.
import * as THREE from 'three'
import { shared } from '../render/materials.js'

const W = 1024, H = 544, NARROW = '"DIN Condensed", "Avenir Next Condensed", "Arial Narrow", sans-serif', CHALK = 'Chalkduster, "Segoe Print", "Comic Sans MS", cursive'
const TV = { 3: ['#0b3a30', '#f28a1c'], 4: ['#15164a', '#ff9d2e'], 5: ['#0a1450', '#ff5b2e'], 6: ['#04121f', '#7fe9ff'], 7: ['#1c0838', '#7dffcf'] }
const overs = n => `${Math.floor(n / 6)}.${n % 6}`

export class Screen {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.g = this.c.getContext('2d')
    this.t = new THREE.CanvasTexture(this.c); this.t.flipY = false; this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8
    shared.uScreen.value = this.t; this.key = ''; this.idle()
  }
  write(s, x, y, size, color, { font = NARROW, at = 'left', max = 0, weight = 700 } = {}) {
    const g = this.g; g.textAlign = at; g.textBaseline = 'alphabetic'; g.fillStyle = color
    do g.font = `${weight} ${size}px ${font}`; while (max && g.measureText(s).width > max && --size > 12)
    g.fillText(s, x, y)
  }
  idle() {
    const g = this.g; g.fillStyle = '#12201c'; g.fillRect(0, 0, W, H)
    this.write('Next match', W / 2, 250, 120, '#f1ead6', { at: 'center' }); this.write('Walk in at the gate', W / 2, 340, 60, '#ffb52e', { at: 'center' })
    shared.uScreenLit.value = .25; this.t.needsUpdate = true; this.key = 'idle'
  }
  show(b, log, now) {
    const S = b.sides[b.bat], F = b.sides[1 - b.bat], flash = ['SIX', 'FOUR', 'OUT'].includes(b.banner) ? b.banner : ''
    const beat = flash && b.level > 1 ? Math.floor(now / 260) % 2 : 0
    const key = [b.ball_no, b.innings, b.striker, flash, beat, b.done, b.ground].join()
    if (key === this.key) return
    this.key = key; shared.uScreenLit.value = [0, 0, .75, .5, .52, .55, .6, .65][b.level]
    if (b.level === 0) this.chalk(b, S, F, flash); else if (b.level === 1) this.tin(b, S, F); else if (b.level === 2) this.led(b, S, F, flash, beat); else this.video(b, S, F, flash, beat, log)
    this.t.needsUpdate = true
  }
  chalk(b, S, F, flash) {
    const g = this.g; g.fillStyle = '#25322e'; g.fillRect(0, 0, W, H)
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(230,240,230,${.008 + (i % 5) * .004})`; g.fillRect(Math.sin(i * 91.7) * 500 + 400, Math.cos(i * 37.3) * 260 + 250, 260, 14 + i % 20) }
    const o = { font: CHALK, weight: 400 }
    this.write(S.name, 50, 92, 62, '#f4f1e4', { ...o, max: 920 }); this.write(`${S.runs}/${S.wickets}`, 50, 290, 190, '#fff', o); this.write(`${overs(S.legal)} of ${b.overs}`, 560, 220, 80, '#ffe49a', o)
    this.write(flash ? { SIX: 'SIX!!', FOUR: 'FOUR!', OUT: 'OUT!' }[flash] : b.innings ? `Target ${b.target}` : 'over', 560, 310, 64, flash ? '#ff9a86' : '#cfe8dd', o)
    this.write(`${S.squad[b.striker].name}  ${S.squad[b.striker].runs}`, 50, 400, 52, '#f4f1e4', { ...o, max: 920 }); this.write(`${F.squad[b.bowler].name}  ${F.squad[b.bowler].wickets}-${F.squad[b.bowler].conceded}`, 50, 480, 52, '#cfe8dd', { ...o, max: 920 })
  }
  tin(b, S, F) {
    const g = this.g; g.fillStyle = '#17442f'; g.fillRect(0, 0, W, H); g.strokeStyle = '#efe6c8'; g.lineWidth = 6; g.strokeRect(16, 16, W - 32, H - 32)
    const plate = (s, x, y, h) => { for (const d of String(s)) { g.fillStyle = '#f4eed8'; g.fillRect(x, y, h * .62, h); g.fillStyle = '#0002'; g.fillRect(x, y + h / 2 - 1, h * .62, 3); this.write(d, x + h * .31, y + h * .84, h * .92, '#16181c', { at: 'center' }); x += h * .68 } }
    this.write(S.name.toUpperCase(), W / 2, 92, 66, '#efe6c8', { at: 'center', max: 900 })
    this.write('RUNS', 60, 160, 36, '#efe6c8'); plate(String(S.runs).padStart(3, ' '), 60, 172, 170); this.write('WKTS', 470, 160, 36, '#efe6c8'); plate(S.wickets, 470, 172, 170); this.write('OVERS', 660, 160, 36, '#efe6c8'); plate(overs(S.legal), 660, 172, 170)
    const q = S.squad[b.striker], w = F.squad[b.bowler]
    this.write(q.name, 60, 418, 50, '#fff', { max: 400 }); plate(q.runs, 470, 370, 60); this.write(w.name, 60, 494, 50, '#fff', { max: 400 }); plate(`${w.wickets}-${w.conceded}`, 470, 446, 60)
    this.write(b.innings ? 'TARGET' : 'LAST BALL', 690, 418, 40, '#efe6c8'); plate(b.innings ? b.target : [...b.over].map(c => c === 87 ? 'W' : c === 43 ? '+' : String.fromCharCode(c)).at(-1) ?? '-', 690, 434, 76)
  }
  led(b, S, F, flash, beat) {
    // Draw small, then turn every pixel into a lamp.
    const w = 128, h = 68, s = this.small ??= Object.assign(document.createElement('canvas'), { width: w, height: h }), k = s.getContext('2d', { willReadFrequently: true })
    k.fillStyle = '#000'; k.fillRect(0, 0, w, h); k.textBaseline = 'alphabetic'
    const t = (q, x, y, size, c, at = 'left') => { k.font = `700 ${size}px "Avenir Next Condensed", "Arial Narrow", sans-serif`; k.textAlign = at; k.fillStyle = c; k.fillText(q, x, y) }
    if (flash) { if (beat) { k.fillStyle = flash === 'OUT' ? '#a01510' : '#7a4a00'; k.fillRect(0, 0, w, h) } t(flash, 64, 48, 46, beat ? '#fff' : flash === 'OUT' ? '#ff4030' : '#ffb020', 'center') }
    else { t(S.name.slice(0, 16).toUpperCase(), 2, 13, 14, '#60ff90'); t(`${S.runs}-${S.wickets}`, 2, 43, 34, '#ffb020'); t(overs(S.legal), 126, 43, 24, '#ffb020', 'right'); t(`${S.squad[b.striker].name.split(' ').at(-1).toUpperCase()} ${S.squad[b.striker].runs}`, 2, 65, 14, '#ff6040'); t(b.innings ? `T ${b.target}` : F.squad[b.bowler].wickets + '-' + F.squad[b.bowler].conceded, 126, 65, 14, '#60ff90', 'right') }
    const d = k.getImageData(0, 0, w, h).data, g = this.g; g.fillStyle = '#08090b'; g.fillRect(0, 0, W, H)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, on = d[i] + d[i + 1] + d[i + 2] > 90; g.fillStyle = on ? `rgb(${d[i]} ${d[i + 1]} ${d[i + 2]})` : '#17191d'; g.beginPath(); g.arc(x * 8 + 4, y * 8 + 4, on ? 3.4 : 2.4, 0, 6.3); g.fill() }
  }
  video(b, S, F, flash, beat, log) {
    const g = this.g, [bg, hot] = TV[b.level], p = g.createLinearGradient(0, 0, W, H); p.addColorStop(0, bg); p.addColorStop(1, '#05070f'); g.fillStyle = p; g.fillRect(0, 0, W, H)
    if (flash) {
      g.fillStyle = flash === 'OUT' ? '#c81e2c' : hot; g.beginPath(); g.moveTo(beat ? 60 : 0, 0); g.lineTo(W, 0); g.lineTo(W - (beat ? 60 : 0), H); g.lineTo(0, H); g.fill()
      return this.write(flash, W / 2, 430, 440, flash === 'OUT' ? '#fff' : '#0a0c18', { at: 'center', max: 940 })
    }
    this.write(S.name, 44, 84, 66, '#fff', { max: 560 }); g.fillStyle = hot; g.fillRect(44, 102, 96, 8)
    this.write(`${S.runs}-${S.wickets}`, 40, 318, 250, '#fff'); this.write(`${overs(S.legal)} overs`, 44, 384, 60, hot)
    const q = S.squad[b.striker], w = F.squad[b.bowler]
    this.write(`${q.name}  ${q.runs} (${q.balls})`, 44, 454, 46, '#fff', { max: 520 }); this.write(`${w.name}  ${w.wickets}-${w.conceded}`, 44, 510, 46, '#b9c4dc', { max: 520 })
    // The right half: the shape of the innings so far, over by over.
    const own = []; let n = 0; for (const r of log) if (r.innings === b.innings) { const k = Math.min(b.overs - 1, Math.floor(n / 6)); own[k] = (own[k] ?? 0) + r.total; if (r.legal) n++ }
    this.write(b.innings ? `Target ${b.target}` : 'Runs in each over', 980, 84, 50, '#b9c4dc', { at: 'right' })
    const x0 = 600, step = 380 / b.overs, top = Math.max(12, ...own.map(v => v ?? 0))
    g.fillStyle = '#ffffff30'; g.fillRect(x0, 470, 380, 3)
    own.forEach((v = 0, i) => { const tall = v / top * 300; g.fillStyle = i === own.length - 1 ? hot : '#8fa0c8'; g.fillRect(x0 + i * step + 4, 468 - tall, step - 8, tall); this.write(String(v), x0 + (i + .5) * step, 456 - tall, 34, '#fff', { at: 'center' }) })
  }
}
