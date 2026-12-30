// Held keys and mouse, packed into the bits that game/keys.blood names. ui.web sends key presses
// but no releases, so driving and running need this second listener.
const BITS = {
  KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8, Space: 16,
  ShiftLeft: 32, ShiftRight: 32, KeyE: 64, Tab: 256, Digit1: 1024, Digit2: 2048, Digit3: 4096, Digit4: 8192,
  Enter: 16384, Escape: 32768, KeyN: 65536, KeyM: 131072, Equal: 262144, NumpadAdd: 262144, Minus: 524288, NumpadSubtract: 524288,
}
const CLICK = 128, RCLICK = 512

export class Input {
  constructor(surface) {
    Object.assign(this, { surface, held: 0, tapped: 0, dx: 0, dy: 0, mx: 0, my: 0, now: 0, drag: false, wheel: 0 })
    addEventListener('keydown', e => {
      const b = BITS[e.code]
      if (!b || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      this.held |= b; if (!e.repeat) this.tapped |= b
    }, true)
    addEventListener('keyup', e => { this.held &= ~(BITS[e.code] ?? 0) }, true)
    addEventListener('blur', () => { this.held = 0; this.drag = false })
    const aim = e => { this.mx = e.clientX / innerWidth * 2 - 1; this.my = 1 - e.clientY / innerHeight * 2 }
    addEventListener('pointermove', e => {
      aim(e)
      if (document.pointerLockElement || this.drag) { this.dx += e.movementX; this.dy += e.movementY }
    }, true)
    addEventListener('pointerdown', e => {
      // A tap, or a first click, can arrive without any move before it.
      if (!document.pointerLockElement) aim(e)
      if (this.onControl(e)) return
      this.drag = true
      const b = e.button === 2 ? RCLICK : CLICK
      this.held |= b; this.tapped |= b
      if (this.now === 1 && e.pointerType === 'mouse') surface.requestPointerLock?.()?.catch?.(() => {})
    }, true)
    addEventListener('pointerup', () => { this.held &= ~(CLICK | RCLICK); this.drag = false }, true)
    addEventListener('wheel', e => { this.wheel += e.deltaY }, { passive: true })
    addEventListener('contextmenu', e => e.preventDefault())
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
    const zoom = Math.abs(this.wheel) > 24 ? (this.wheel < 0 ? 262144 : 524288) : 0
    if (zoom) this.wheel = 0
    const r = { keys: this.held | this.tapped | zoom, dx: this.dx, dy: this.dy, mx: this.mx, my: this.my }
    this.tapped = 0; this.dx = 0; this.dy = 0
    return r
  }
}
