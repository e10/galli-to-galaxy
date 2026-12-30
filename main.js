// Joins three layers that share one Blood module: the game (WebAssembly), the ui.web HUD, and the
// Three.js view. All rules live in Blood; this file only carries input, frames, sound and saves.
import { View } from './render/view.js'
import { Input } from './input.js'
import { Touch } from './touch/touch.js'
import { Sound } from './audio.js'
import { WORDS } from './render/instances.js'
import { Board } from './board/board.js'
import { keep, settle, share } from './app/app.js'

const SAVE = 'galli-to-galaxy'
// E_SHARE in game/cricket/live.blood.
const SHARE = 12
const link = { e: null, handle: 0n }

// Blood's browser host opens the module itself. Watch that call so the view can use the same
// instance and surface handle, without changing the vendored host files.
const instantiate = WebAssembly.instantiate
WebAssembly.instantiate = async (...args) => {
  const r = await instantiate.apply(WebAssembly, args)
  const e = r.instance.exports
  const open_surface = (...a) => { link.e = e; link.handle = e.open_surface(...a); restore(); return link.handle }
  return { module: r.module, instance: { exports: { ...e, open_surface } } }
}

/** A growing scratch buffer inside WebAssembly memory. */
class Scratch {
  cap = 0; ptr = 0
  read(fn, Type, want = 4096) {
    const { e, handle } = link, size = Type.BYTES_PER_ELEMENT
    for (;;) {
      if (this.cap < want) {
        if (this.ptr) e.blood_free(this.ptr, this.cap * size)
        this.cap = Math.ceil(want * 1.25); this.ptr = e.blood_alloc(this.cap * size, 16) >>> 0
      }
      const n = fn(handle, this.ptr, this.cap) >>> 0
      if (n <= this.cap) return new Type(e.memory.buffer, this.ptr, n)
      want = n
    }
  }
}
const buf = { frame: new Scratch(), inst: new Scratch(), stat: new Scratch(), cues: new Scratch(), save: new Scratch(), board: new Scratch() }

const career = () => new TextDecoder().decode(buf.save.read(link.e.game_save, Uint8Array).slice())
function restore() {
  const kept = localStorage.getItem(SAVE)
  if (!kept) return
  try {
    // A save from an older version lacks newer fields, so fill the gaps from a fresh career.
    const { e, handle } = link, bytes = new TextEncoder().encode(JSON.stringify({ ...JSON.parse(career()), ...JSON.parse(kept) }))
    const p = e.blood_alloc(bytes.length, 16) >>> 0
    new Uint8Array(e.memory.buffer, p, bytes.length).set(bytes)
    const ok = e.game_load(handle, p, bytes.length)
    e.blood_free(p, bytes.length)
    if (!ok) throw new Error('not a career')
  } catch (err) {
    // Keep the unreadable save aside instead of overwriting it.
    localStorage.setItem(SAVE + '-unreadable', kept)
    console.warn('The saved career could not be read. A copy is kept under', SAVE + '-unreadable', err)
  }
}
function save() { localStorage.setItem(SAVE, career()) }

// Lets the loading screen show each step before the next one keeps the browser busy.
const seen = () => new Promise(go => requestAnimationFrame(() => setTimeout(go)))
loading.step('Setting up the pitch')
await seen()
const view = new View(document.getElementById('world'))
const input = new Input(document.getElementById('surface'))
const touch = new Touch(document.getElementById('touch'), input)
const sound = new Sound()
const board = new Board(document.getElementById('board'))
const sheet = since => new TextDecoder().decode(buf.board.read((h, p, n) => link.e.game_board(h, since, p, n), Uint8Array, 8192).slice())
await import('./vendor/blood-ui/host.js')
while (!link.handle) await seen()
loading.step('Building the streets', .82)
await seen()

let last = performance.now(), rev = -1, realm = -1, saves = -1, gfx = -1, drawn = 0
function frame(now) {
  requestAnimationFrame(frame)
  const { e, handle } = link
  const zoom = touch.fit(), i = input.take()
  // The game waits while a phone is held upright.
  const dt = touch.turned ? 0 : Math.min(.05, Math.max(0, (now - last) / 1000)); last = now
  e.game_tick(handle, dt, i.keys, i.dx, i.dy, i.mx, i.my, i.ax, i.ay, innerWidth / zoom, innerHeight / zoom)
  const f = buf.frame.read(e.game_frame, Float32Array, 40).slice()
  if (f.length < 26) return
  if (f[20] !== gfx) { gfx = f[20]; view.auto = gfx === 0; view.setQuality(gfx === 0 ? (input.touch ? 1 : 2) : gfx - 1) }
  if (f[13] !== realm) { realm = f[13]; view.mood(realm) }
  if (f[14] !== rev) { rev = f[14]; view.setStatic(buf.stat.read(e.game_static, Float32Array, WORDS * 12000).slice()) }
  view.draw(f, buf.inst.read(e.game_instances, Float32Array, WORDS * 2000), now)
  // The first picture prepares every material, so wait for a few more before showing the game.
  if (drawn < 4 && ++drawn === 1) loading.step('Turning on the lights', .94); else if (drawn === 4) { drawn = 5; loading.done(); settle(); keep() }
  board.update(now, sheet)
  input.mode(f[15])
  touch.show(f[26], f[27])
  view.dialAt = input.touch ? [20 * zoom, innerHeight - 152 * zoom, 132 * zoom, 66] : [20, 20, 180, 90]
  sound.mute(f[28] > 0)
  sound.update(f[16], f[17], f[18], realm)
  for (const c of buf.cues.read(e.game_cues, Uint32Array, 32).slice()) if (c === SHARE) share(JSON.parse(sheet(0) || 'null')); else sound.cue(c)
  if (f[19] !== saves) { if (saves >= 0) save(); saves = f[19] }
}
requestAnimationFrame(frame)
// Leaving mid-play must not lose the last few seconds.
addEventListener('pagehide', () => { if (link.handle && saves > 0) save() })
Object.assign(window, { game: { link, view, buf, board, input, touch } })
