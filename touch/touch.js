// On-screen controls for phones and tablets: a thumb stick, and the few buttons that suit the moment.
// Everything else on screen is already a button that Blood draws, and a tap works on it directly.
import { PAD, CLICK } from '../input.js'

const FWD = 1, BACK = 2, SPACE = 16, SHIFT = 32, STYLES = [1024, 2048, 4096, 8192]
// Label, key it stands for, the moments it belongs to, and its place counted from the lower right corner.
const BUTTONS = [
  ['Jump', SPACE, [PAD.walk], 'a'],
  ['Gas', FWD, [PAD.drive, PAD.fly], 'a'], ['Brake', BACK, [PAD.drive, PAD.fly], 'b'],
  ['Up', SPACE, [PAD.fly], 'c'], ['Down', SHIFT, [PAD.fly], 'd'],
  ['Run', SPACE, [PAD.run], 'a main'], ['Bowl', CLICK, [PAD.aim], 'a main'], ['Release', CLICK, [PAD.release], 'a main'],
]
const STICK = 52

export class Touch {
  constructor(root, input) {
    Object.assign(this, { root, input, pad: -1, zoom: 0, turned: false })
    root.innerHTML = `<div class="zone"><div class="base"><div class="knob"></div></div></div>
      ${BUTTONS.map(([name, , , at]) => `<button type="button" class="round ${at}">${name}</button>`).join('')}
      <div class="pick strokes" role="group" aria-label="Shot">${['Defend', 'Drive', 'Loft'].map(n => `<button type="button">${n}</button>`).join('')}</div>
      <div class="pick styles" role="group" aria-label="Delivery">${['Pace', 'In', 'Out', 'Slower'].map(n => `<button type="button">${n}</button>`).join('')}</div>
      <div class="turn"><svg viewBox="0 0 120 120" aria-hidden="true"><rect x="12" y="38" width="96" height="50" rx="8"/><path d="M60 26a30 30 0 0 1 28-16M88 10l-9-5M88 10l-7 8"/></svg><p>Turn your phone sideways to play</p></div>`
    this.zone = root.querySelector('.zone'); this.base = root.querySelector('.base'); this.knob = root.querySelector('.knob')
    this.round = [...root.querySelectorAll('.round')]
    this.strokes = [...root.querySelectorAll('.strokes button')]; this.styles = [...root.querySelectorAll('.styles button')]
    this.down = new Map()
    this.round.forEach((el, i) => el.addEventListener('pointerdown', e => {
      e.preventDefault(); this.down.set(e.pointerId, el); el.classList.add('on'); input.buttons |= BUTTONS[i][1]
    }))
    const pick = (list, i) => list.forEach((el, k) => el.setAttribute('aria-pressed', k === i))
    this.strokes.forEach((el, i) => el.addEventListener('pointerdown', () => { input.stroke = [SHIFT, 0, FWD][i]; pick(this.strokes, i) }))
    this.styles.forEach((el, i) => el.addEventListener('pointerdown', () => { input.tapped |= STYLES[i] }))
    pick(this.strokes, 1); this.pick = pick
    this.zone.addEventListener('pointerdown', e => {
      if (this.thumb !== undefined) return
      const r = this.zone.getBoundingClientRect()
      this.thumb = e.pointerId; this.x = e.clientX; this.y = e.clientY
      // The stick comes to the thumb.
      this.base.style.translate = `${e.clientX - r.left - r.width / 2}px ${e.clientY - r.top - r.height / 2}px`
    })
    addEventListener('pointermove', e => {
      if (e.pointerId !== this.thumb) return
      let x = (e.clientX - this.x) / STICK, y = (this.y - e.clientY) / STICK
      const l = Math.hypot(x, y)
      if (l > 1) { x /= l; y /= l }
      // A small dead spot, then smooth from nothing.
      const k = l < .14 ? 0 : 1
      input.stick.x = x * k; input.stick.y = y * k
      this.knob.style.translate = `${x * STICK}px ${-y * STICK}px`
    })
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, e => {
      if (e.pointerId === this.thumb) this.letGo()
      if (this.down.delete(e.pointerId)) this.sync()
    })
    addEventListener('blur', () => { this.letGo(); this.down.clear(); this.sync() })
    // Pinching and dragging belong to the game, not to the page. Only the result sheet scrolls itself.
    addEventListener('gesturestart', e => e.preventDefault())
    addEventListener('touchmove', e => { if (!e.target.closest?.('.sheet')) e.preventDefault() }, { passive: false })
    // Going full screen uses up the tap, so it waits for one that no menu needs, such as Share on the title.
    const full = e => { if (e.pointerType === 'touch' && (this.turned || this.pad > PAD.none)) { removeEventListener('pointerup', full); this.fullscreen() } }
    addEventListener('pointerup', full)
  }
  /** Phones that allow it play without the browser's bars, held sideways. iPhones do not allow it. */
  async fullscreen() {
    if (Math.min(screen.width, screen.height) >= 600) return
    try {
      // An installed game already has the whole screen.
      if (!document.fullscreenElement && !matchMedia('(display-mode: fullscreen)').matches) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
      await screen.orientation.lock('landscape')
    } catch { /* The game plays in the page as it is. */ }
  }
  letGo() {
    this.thumb = undefined; this.input.stick.x = this.input.stick.y = 0
    this.knob.style.translate = this.base.style.translate = ''
  }
  sync() {
    const on = new Set(this.down.values())
    this.input.buttons = 0
    this.round.forEach((el, i) => { el.classList.toggle('on', on.has(el)); if (on.has(el)) this.input.buttons |= BUTTONS[i][1] })
  }
  /** Fits the menus and the scoreboard to a small screen. Returns their scale. */
  fit() {
    const on = this.input.touch, w = innerWidth, h = innerHeight
    if (on === this.on && w === this.w && h === this.h) return this.zoom
    Object.assign(this, { on, w, h })
    this.turned = on && w < h && w < 600
    this.zoom = this.input.zoom = on ? Math.max(.62, Math.min(1, h / 480, w / 820)) : 1
    const c = document.documentElement
    c.classList.toggle('touch', on); c.classList.toggle('small', on && h < 560); c.classList.toggle('turned', this.turned)
    c.style.setProperty('--zoom', this.zoom); c.style.setProperty('--w', `${w / this.zoom}px`); c.style.setProperty('--h', `${h / this.zoom}px`)
    return this.zoom
  }
  /** Shows the controls for this moment. `style` is the delivery chosen in the game. */
  show(pad, style) {
    if (pad === this.pad && style === this.style) return
    if (pad !== this.pad) {
      this.pad = this.input.pad = pad
      this.root.dataset.pad = pad
      this.round.forEach((el, i) => { el.hidden = !BUTTONS[i][2].includes(pad) })
      const stick = pad >= PAD.walk && pad <= PAD.fly
      this.zone.hidden = !stick
      if (!stick) this.letGo()
      // A button that has gone cannot be let go of, so it must not stay pressed.
      for (const [id, el] of this.down) if (el.hidden) this.down.delete(id)
      this.sync()
      this.strokes[0].parentNode.hidden = pad !== PAD.bat; this.styles[0].parentNode.hidden = pad !== PAD.aim
    }
    this.style = style; this.pick(this.styles, style)
  }
}
