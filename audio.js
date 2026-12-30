// Every sound is synthesised. The context starts on the first key or click, as browsers require.
export class Sound {
  constructor() {
    const go = () => { this.start(); removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true) }
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true)
    addEventListener('keydown', e => {
      if (e.code !== 'KeyV' || e.repeat || e.metaKey || e.ctrlKey) return
      this.muted = !this.muted
      if (this.c) this.out.gain.value = this.muted ? 0 : .5
    })
  }
  start() {
    const c = this.c = new AudioContext(), out = this.out = c.createGain()
    out.gain.value = this.muted ? 0 : .5; out.connect(c.destination)
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.crowd = this.loop(500, .7); this.engine = this.tone('sawtooth', 60, 260); this.siren = this.tone('square', 700, 1400)
  }
  loop(freq, q) {
    const s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), g = this.c.createGain()
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0
    s.connect(f).connect(g).connect(this.out); s.start()
    return { g, f }
  }
  tone(type, freq, cut) {
    const o = this.c.createOscillator(), f = this.c.createBiquadFilter(), g = this.c.createGain()
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = 0
    o.connect(f).connect(g).connect(this.out); o.start()
    return { o, g, f }
  }
  update(engine, stars, crowd) {
    if (!this.c) return
    const t = this.c.currentTime, set = (p, v, k = .08) => p.setTargetAtTime(v, t, k)
    set(this.engine.g.gain, engine >= 0 ? .05 + Math.min(engine, 1) * .05 : 0)
    if (engine >= 0) { set(this.engine.o.frequency, 48 + engine * 130); set(this.engine.f.frequency, 220 + engine * 700) }
    set(this.siren.g.gain, stars > 0 ? .012 : 0, .3)
    this.siren.o.frequency.value = Math.sin(t * 5) > 0 ? 760 : 570
    set(this.crowd.g.gain, crowd * .06, .5)
  }
  hit(dur, freq, vol, type = 'bandpass') {
    const t = this.c.currentTime, s = this.c.createBufferSource(), f = this.c.createBiquadFilter(), g = this.c.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur)
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur)
  }
  beep(freq, at, dur, vol, type = 'sine', to = freq) {
    const t = this.c.currentTime + at, o = this.c.createOscillator(), g = this.c.createGain()
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur)
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur)
  }
  // Numbers match the E_* constants in game/cricket/live.blood.
  cue(n) {
    if (!this.c) return
    switch (n) {
      case 1: this.hit(.07, 1700, 1.2); this.beep(420, 0, .08, .5, 'triangle', 190); break
      case 2: this.hit(1.9, 900, .5); break
      case 3: this.hit(.12, 2600, .9); this.beep(300, 0, .25, .3, 'triangle', 110); this.hit(1.3, 700, .4); break
      case 4: this.beep(660, 0, .05, .1); break
      case 5: for (const a of [0, .16, .5, .66]) this.beep(1040, a, .12, .16, 'square', 1180); break
      case 6: this.beep(440, 0, .22, .1, 'square'); this.beep(554, 0, .22, .1, 'square'); break
      case 7: this.hit(.2, 320, .9, 'lowpass'); break
      case 8: this.beep(880, 0, .1, .2); this.beep(1320, .09, .22, .2); break
      case 9: this.hit(.06, 600, .8, 'lowpass'); break
      case 10: this.beep(180, 0, .9, .25, 'sine', 1300); break
      case 11: this.beep(420, 0, .5, .2, 'sawtooth', 150); break
    }
  }
}
