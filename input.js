// Held keys and mouse, packed into the bits that game/keys.blood names. ui.web sends key presses
// but no releases, so driving and running need this second listener. Fingers are followed here too;
// the on-screen stick and buttons are in touch/touch.js.
const BITS = {
  KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8, Space: 16,
  ShiftLeft: 32, ShiftRight: 32, KeyE: 64, Tab: 256, Digit1: 1024, Digit2: 2048, Digit3: 4096, Digit4: 8192,
  Enter: 16384, Escape: 32768, KeyN: 65536, KeyM: 131072, Equal: 262144, NumpadAdd: 262144, Minus: 524288, NumpadSubtract: 524288, KeyV: 2097152,
}
export const CLICK = 128
const RCLICK = 512, TOUCH = 1048576, ZOOM_IN = 262144, ZOOM_OUT = 524288
/** What the game is asking for; `Game.pad` in game/game.blood has the same list. */
export const PAD = { none: 0, walk: 1, drive: 2, fly: 3, bat: 4, run: 5, aim: 6, release: 7, catch: 8, watch: 9, map: 10 }
// Width of the list beside the map, as MAP_PANEL in game/map.blood.
const MAP_LIST = 340
const clamp = v => Math.max(-1, Math.min(1, v))

export class Input {
  constructor(surface) {
    Object.assign(this, { surface, held: 0, tapped: 0, dx: 0, dy: 0, mx: 0, my: 0, now: 0, drag: false, wheel: 0,
      touch: matchMedia('(pointer: coarse)').matches, pad: 0, zoom: 1, stick: { x: 0, y: 0 }, buttons: 0, stroke: 0, fingers: new Map(), pinch: 0 })
    addEventListener('keydown', e => {
      const b = BITS[e.code]
      if (!b || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      this.touch = false
      this.held |= b; if (!e.repeat) this.tapped |= b
    }, true)
    addEventListener('keyup', e => { this.held &= ~(BITS[e.code] ?? 0) }, true)
    addEventListener('blur', () => { this.held = 0; this.drag = false; this.fingers.clear() })
    const aim = e => { this.mx = e.clientX / innerWidth * 2 - 1; this.my = 1 - e.clientY / innerHeight * 2 }
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return this.fingerMove(e)
      aim(e)
      if (document.pointerLockElement || this.drag) { this.dx += e.movementX; this.dy += e.movementY }
    }, true)
    addEventListener('pointerdown', e => {
      this.touch = e.pointerType !== 'mouse'
      if (this.touch) return this.fingerDown(e)
      // A tap, or a first click, can arrive without any move before it.
      if (!document.pointerLockElement) aim(e)
      if (this.onControl(e)) return
      this.drag = true
      const b = e.button === 2 ? RCLICK : CLICK
      this.held |= b; this.tapped |= b
      if (this.now === 1) surface.requestPointerLock?.()?.catch?.(() => {})
    }, true)
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, e => { if (e.pointerType !== 'mouse') this.fingerUp(e) })
    addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') return; this.held &= ~(CLICK | RCLICK); this.drag = false }, true)
    addEventListener('wheel', e => { this.wheel += e.deltaY }, { passive: true })
    addEventListener('contextmenu', e => e.preventDefault())
  }
  aim(x, y) { this.mx = x / innerWidth * 2 - 1; this.my = 1 - y / innerHeight * 2 }
  fingerDown(e) {
    if (e.target.closest?.('#touch, .sheet')) return
    const f = { x: e.clientX, y: e.clientY, far: 0, ui: this.onControl(e) }
    f.list = this.pad === PAD.none || this.pad === PAD.map && e.clientX < MAP_LIST * this.zoom
    this.fingers.set(e.pointerId, f)
    // Two fingers on the map are a pinch, even when one of them landed on a label.
    if (this.pad === PAD.map && !f.list && this.onMap().length > 1) for (const [id, q] of this.fingers) this.callOff(id, q)
    if (f.ui || f.list) return
    if (this.pad !== PAD.aim) this.aim(e.clientX, e.clientY)
    if (this.pad === PAD.map) this.held |= CLICK
    // Touching the screen is the shot, the release or the catch, at that moment and place.
    else if (this.pad === PAD.bat) this.tapped |= CLICK | this.stroke
    else if (this.pad === PAD.release || this.pad === PAD.catch) this.tapped |= CLICK
  }
  fingerMove(e) {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x, dy = e.clientY - f.y
    f.x = e.clientX; f.y = e.clientY; f.far += Math.hypot(dx, dy)
    if (f.list) return void (f.far > 10 && this.scroll(e, f, dy))
    if (f.ui && this.pad === PAD.map && f.far > 10) this.callOff(e.pointerId, f)
    if (f.ui) return
    if (this.pad === PAD.map) {
      const free = this.onMap()
      this.dx += dx / this.zoom / free.length; this.dy += dy / this.zoom / free.length
      if (free.length !== 2) return void this.aim(f.x, f.y)
      const [a, b] = free, span = Math.hypot(a.x - b.x, a.y - b.y)
      this.aim((a.x + b.x) / 2, (a.y + b.y) / 2)
      if (!this.pinch) this.pinch = span
      // The game zooms by a seventh at a time.
      if (span > this.pinch * 1.14) { this.tapped |= ZOOM_IN; this.pinch = span } else if (span < this.pinch / 1.14) { this.tapped |= ZOOM_OUT; this.pinch = span }
    } else if (this.pad === PAD.aim) {
      // Dragging moves the mark from where it is, so the finger never hides it.
      this.mx = clamp(this.mx + dx / innerWidth * 2.4); this.my = clamp(this.my - dy / innerHeight * 2.4)
    } else { this.dx += dx * 2; this.dy += dy * 2 }
  }
  fingerUp(e) {
    this.fingers.delete(e.pointerId); this.pinch = 0
    if (![...this.fingers.values()].some(f => !f.list && !f.ui)) this.held &= ~CLICK
  }
  onMap() { return [...this.fingers.values()].filter(f => !f.list) }
  /** Takes a press back from the button it began on, because the finger turned out to be dragging. */
  callOff(id, f) {
    if (!f.ui) return
    f.ui = false
    this.surface.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id, pointerType: 'touch', isPrimary: true }))
    if (this.pad === PAD.map && !f.list) this.held |= CLICK
  }
  // Blood's lists scroll with a wheel, so a finger drags them through one. The press that began the
  // drag is called off first, or letting go would press whatever is under the finger.
  scroll(e, f, dy) {
    if (!f.off) { f.off = f.ui = true; this.callOff(e.pointerId, f) }
    this.surface.dispatchEvent(new WheelEvent('wheel', { clientX: e.clientX, clientY: e.clientY, deltaY: -dy / this.zoom, cancelable: true }))
  }
  // The host mirrors every HUD control as an invisible button; a press on one is not a shot.
  onControl(e) {
    return [...document.querySelectorAll('#access button, #access-overlay button')].some(b => {
      const r = b.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    })
  }
  // 0 menus, 1 roaming, 2 match, 3 map. Only roaming keeps the pointer locked.
  mode(m) {
    if (m === this.now) return
    this.now = m
    if (m !== 1 && document.pointerLockElement) document.exitPointerLock()
    this.surface.style.cursor = m === 2 ? 'crosshair' : m === 3 ? 'grab' : 'default'
  }
  // Taps shorter than a frame still count once.
  take() {
    // Each notch of the wheel is one zoom step.
    const zoom = Math.abs(this.wheel) > 24 ? (this.wheel < 0 ? ZOOM_IN : ZOOM_OUT) : 0
    if (zoom) this.wheel = 0
    const r = { keys: this.held | this.tapped | this.buttons | zoom | (this.touch ? TOUCH : 0), ax: this.stick.x, ay: this.stick.y, dx: this.dx, dy: this.dy, mx: this.mx, my: this.my }
    this.tapped = 0; this.dx = 0; this.dy = 0
    return r
  }
}
