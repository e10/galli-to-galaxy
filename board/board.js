// Scoreboard and TV graphics for a match. Blood sends the scorecard as JSON; this file decides
// what to show and when. The style climbs with the career: chalk in the galli, painted tin at the
// club, LED at district, then TV coverage that gains analysis up to World level and beyond.
import { worm, manhattan, wagon, pitchMap, side } from './charts.js'
import { Screen } from './screen.js'

const WORDS = 13
export const THEMES = ['chalk', 'tin', 'led', 'state', 'national', 'world', 'orbital', 'cosmic']
// What the coverage can afford at each level.
const CAN = { speed: 3, worm: 3, wagon: 3, manhattan: 4, pitch: 4, chance: 5, pair: 5 }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const overs = n => `${Math.floor(n / 6)}.${n % 6}`
const rate = (r, n) => n ? (r / n * 6).toFixed(2) : '0.00'
const last = n => { const p = n.split(' '); return /^\d+$/.test(p.at(-1)) ? n : p.at(-1) }
const abbr = n => { const w = n.replace(/[^\p{L}\d ]/gu, '').split(' ').filter(q => q !== 'The'); return (w.length > 2 ? w.map(q => q[0]).join('') : w[0].slice(0, 3)).toUpperCase() }
const ballText = c => c === 87 ? 'W' : c === 43 ? '+' : c === 48 ? '•' : String.fromCharCode(c)
const ballClass = c => c === 87 ? 'w' : c === 52 ? 'four' : c === 54 ? 'six' : c === 43 ? 'extra' : ''
const RUNES = 'ⴰⴱⴳⴷⴻⴼⴽⵀⵃⵄⵅⵇⵉⵊⵍⵎⵏⵓⵔⵕⵖⵙⵚⵛⵜⵟ'
const runes = s => [...s.toLowerCase()].map(c => c >= 'a' && c <= 'z' ? RUNES[c.charCodeAt(0) - 97] : ' ').join('')

/** Lightens a kit colour until it reads on a dark strap. */
function bright(rgb) {
  let c = [rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255]
  while (c[0] * .3 + c[1] * .59 + c[2] * .11 < 132) c = c.map(v => v + (255 - v) * .12)
  return `rgb(${c.map(Math.round).join(' ')})`
}

export class Board {
  constructor(root) {
    this.root = root; this.screen = new Screen(); this.next = 0; this.log = []; this.b = null; this.html = {}
    root.innerHTML = ['foe', 'score', 'event', 'note', 'card', 'lower', 'caption', 'result'].map(k => `<div data-k="${k}"></div>`).join('')
    this.at = Object.fromEntries([...root.children].map(e => [e.dataset.k, e]))
  }
  /** Writes a part only when it changed, so that entry animations run once. */
  put(k, html, cls = '') {
    if (this.html[k] === cls + html) return
    this.html[k] = cls + html; this.at[k].className = cls; this.at[k].innerHTML = html
  }
  clear() {
    if (!this.b) return
    this.b = null; this.log = []; this.queue = []; this.now = null; this.root.className = ''
    for (const k in this.at) this.put(k, '')
    this.screen.idle()
  }
  /** `read(since)` returns the board as text, or '' when there is no match. */
  update(now, read) {
    if (now < this.next) return
    this.next = now + 90
    const s = read(this.log.length)
    if (!s) return this.clear()
    const b = JSON.parse(s), was = this.b
    if (was && (b.ground !== was.ground || b.ball_no < was.ball_no || was.done && !b.done)) { this.clear(); return void (this.next = 0) }
    const fresh = []
    for (let i = 0; i < b.log.length; i += WORDS) {
      const q = b.log.slice(i, i + WORDS)
      fresh.push({ innings: q[0], legal: q[1], total: q[2], bat: q[3], out: q[4], line: q[5] / 100, length: q[6] / 100, kph: q[7], x: q[8] / 10, z: q[9] / 10, striker: q[10], bowler: q[11], hit: q[12] })
    }
    this.log.push(...fresh)
    b.abbr = b.sides.map(q => abbr(q.name)); this.b = b
    if (!was) this.open(b)
    this.direct(b, was, fresh, now)
    this.paint(b, now)
    this.screen.show(b, this.log, now)
  }
  open(b) {
    this.queue = []; this.now = null; this.theme = THEMES[b.level]
    this.root.className = `on ${this.theme} ${b.level >= 3 ? 'tv' : 'board'}`
    const [p, q] = b.sides.map(s => s.color)
    // The two human kits are fixed pairs, checked for colour-blind separation. Aliens bring their own.
    this.root.style.setProperty('--a', p === 0x1fa39a ? '#1fb5a6' : bright(p)); this.root.style.setProperty('--b', b.sides[1].alien ? bright(q) : '#b377e0')
    this.say('title', 4800)
  }
  has(k) { return this.b.level >= CAN[k] }
  say(type, ms, data = {}, first = false) { this.queue[first ? 'unshift' : 'push']({ type, ms, data }) }

  /** Turns what just happened into graphics. */
  direct(b, was, fresh, now) {
    if (was && b.innings !== was.innings) { this.queue = []; this.say('break', 6500) }
    // After a skip only the outcome matters, not the balls in between.
    if (was && fresh.length && fresh.length < 7) {
      const q = fresh.at(-1), bat = b.sides[side(b, q.innings)], man = bat.squad[q.striker], tv = b.level >= 3
      if (q.out) { this.queue = []; this.now = null; this.say('wicket', 5200, { q, man, bowler: b.sides[1 - side(b, q.innings)].squad[q.bowler] }) }
      else if (q.bat >= 4 && this.has('wagon')) this.say('wagon', 4200, { i: q.striker, t: side(b, q.innings) }, true)
      const legal = this.log.filter(r => r.innings === q.innings && r.legal).length
      if (q.legal && legal % 6 === 0 && !b.done && b.innings === q.innings) {
        const n = legal / 6
        this.say('over', 4200, { n, i: q.innings, bowler: q.bowler })
        const menu = ['worm', 'manhattan', 'pitch', 'chance', 'pair'].filter(k => this.has(k))
        if (menu.length) this.say(menu[(n - 1) % menu.length], 5600, { bowler: q.bowler, i: q.innings })
        if (menu.length > 3) this.say(menu[(n + 1) % menu.length], 5600, { bowler: q.bowler, i: q.innings })
      }
      if (tv && !q.out && b.striker !== was.striker && b.sides[b.bat].squad[b.striker].balls === 0) this.say('batter', 3600, { i: b.striker })
    }
    if (this.now && now > this.now.until) this.now = null
    if (!this.now && this.queue.length) { this.now = this.queue.shift(); this.now.until = now + this.now.ms }
  }

  paint(b, now) {
    const S = b.sides[b.bat], F = b.sides[1 - b.bat], tv = b.level >= 3, mine = b.view === 0
    this.root.classList.toggle('busy', b.part !== 0 && b.phase > 0 && b.phase < 4 || b.catching)
    this.root.classList.toggle('moment', !!b.banner)
    this.root.classList.toggle('bat', b.part === 1)
    this.root.classList.toggle('bowling', b.part === 2)
    this.root.classList.toggle('panel', b.view === 2)
    if (b.view === 1) {
      for (const k in this.at) if (k !== 'result') this.put(k, '')
      return this.put('result', this.result(b))
    }
    this.put('result', '')
    this.put('score', tv ? this.strap(b, S, F) : this.physical(b, S, F))
    this.put('caption', `<p>${esc(b.commentary || 'The umpire calls play.')}</p><p class="do">${esc(b.controls)}</p>`)
    this.put('event', b.banner ? this.event(b) : '')
    this.put('note', b.note && mine ? `<b>${esc(b.note)}</b>${this.has('speed') && b.phase === 2 ? `<i>${b.kph} km/h</i>` : ''}` : '')
    this.put('foe', b.sides[1].alien ? `<h4>${esc(b.sides[1].alien)}</h4>${b.level === 7 ? `<i>${runes(b.sides[1].alien)}</i>` : ''}<p>${esc(b.tell)}</p><p class="dim">${esc(b.counter)}</p>` : '')
    const c = this.now
    const low = c && ['title', 'wicket', 'batter', 'break'].includes(c.type)
    this.put('lower', low ? this[c.type](b, c.data) : '', low ? 'g-' + c.type : '')
    this.put('card', c && !low ? this[c.type](b, c.data) : '', c && !low ? 'g-' + c.type : '')
  }
  context(b, S) {
    if (b.done) return ['', b.result]
    if (b.innings === 0) return [`Run rate ${rate(S.runs, S.legal)}`, S.legal ? `Heading for ${Math.round(S.runs / S.legal * b.overs * 6)}` : `${b.overs} overs a side`]
    const need = b.target - S.runs, left = b.overs * 6 - S.legal
    return [`${need} needed from ${left} ${left === 1 ? 'ball' : 'balls'}`, `Required ${rate(need, left)}`]
  }
  balls(b) { return b.over.map(c => `<span class="${ballClass(c)}">${ballText(c)}</span>`).join('') + '<span class="to"></span>'.repeat(Math.max(0, 6 - b.over.filter(c => c !== 43).length)) }

  /** Galli, club and district: a board that hangs in the corner. */
  physical(b, S, F) {
    const p = S.squad[b.striker], o = S.squad[b.other], w = F.squad[b.bowler], [x, y] = this.context(b, S)
    const digits = (n, k) => [...String(n).padStart(k, ' ')].map((d, i) => `<u data-d="${d}" style="--i:${i}">${d === ' ' ? '&nbsp;' : d}</u>`).join('')
    const run = (q, on) => `<tr class="${on ? 'on' : ''}"><td>${esc(q.name)}</td><td>${q.runs}</td><td>${q.balls}</td></tr>`
    return `<div class="frame"><h3>${esc(S.name)}</h3><div class="big"><span>${digits(S.runs, 3)}</span><em>for</em><span>${digits(S.wickets, 1)}</span><em>overs</em><span>${overs(S.legal)}</span></div>
      <table>${run(p, 1)}${run(o, 0)}<tr class="bowl"><td>${esc(w.name)}</td><td>${w.wickets}-${w.conceded}</td><td>${overs(w.bowled)}</td></tr></table>
      <div class="over">${this.balls(b)}</div><p>${b.free_hit ? 'Free hit. ' : ''}${esc(b.innings ? x : `Against ${F.name}`)}</p>${b.innings ? '' : `<p class="dim">${esc(y)}</p>`}</div>`
  }
  /** State level and up: the strap along the bottom of the picture. */
  strap(b, S, F) {
    const p = S.squad[b.striker], o = S.squad[b.other], w = F.squad[b.bowler], [x, y] = this.context(b, S), t = b.bat ? 'b' : 'a', f = b.bat ? 'a' : 'b'
    const man = (q, on) => `<div class="man ${on ? 'on' : ''}"><span>${esc(last(q.name))}</span><b>${q.runs}</b><small>${q.balls}</small></div>`
    const ring = b.level === 6 ? `<svg class="orbit" viewBox="0 0 92 92"><circle cx="46" cy="46" r="39"/>${b.over.filter(c => c !== 43).map((c, i) => { const a = i / 6 * 6.283 - 1.571; return `<circle cx="${46 + Math.cos(a) * 39}" cy="${46 + Math.sin(a) * 39}" r="6" class="sat ${ballClass(c)}"/>` }).join('')}</svg>` : ''
    const win = this.has('chance') && !b.done ? `<div class="win" title="Win chance"><span class="a" style="width:${b.bat ? 100 - b.chance : b.chance}%"></span><span class="b"></span></div>` : ''
    return `${win}<div class="strap"><div class="team ${t}"><b>${b.abbr[b.bat]}</b>${b.level === 7 ? `<i>${runes(b.abbr[b.bat])}</i>` : `<i>v ${b.abbr[1 - b.bat]}</i>`}</div>
      <div class="total">${ring}<b>${S.runs}<s>-</s>${S.wickets}</b><small>${overs(S.legal)}<s>/${b.overs}</s></small></div>
      <div class="men">${man(p, 1)}${man(o, 0)}</div>
      <div class="bowl ${f}"><div class="man"><span>${esc(last(w.name))}</span><b>${w.wickets}-${w.conceded}</b><small>${overs(w.bowled)}</small></div><div class="over">${this.balls(b)}</div></div>
      <div class="need ${b.free_hit ? 'free' : ''}"><b>${b.free_hit ? 'Free hit' : esc(x)}</b><span>${esc(y)}</span></div></div>`
  }
  event(b) {
    const s = b.banner, big = { SIX: '6', FOUR: '4' }[s], cls = s === 'OUT' ? 'out' : big ? 'hit' : 'minor'
    const word = { SIX: 'Six', FOUR: 'Four', OUT: 'Out', WIDE: 'Wide', DROPPED: 'Dropped', REWIND: 'Rewind', 'NO BALL': 'No ball' }[s] ?? s
    return `<div class="${cls}">${big ? `<u>${big}</u>` : ''}<b>${esc(word)}</b></div>`
  }
  title(b) {
    const [p, q] = b.sides
    return `<div class="plate"><small>${esc(b.grade)} cricket, ${b.overs} overs a side</small><div class="versus"><b class="a">${esc(p.name)}</b><em>v</em><b class="b">${esc(q.name)}</b></div><span>${esc(b.sides[b.innings ? 1 - b.bat : b.bat].name)} bat first${p.name === b.ground ? '' : ` at ${esc(b.ground)}`}</span></div>`
  }
  batter(b, { i }) {
    const q = b.sides[b.bat].squad[i], t = b.bat ? 'b' : 'a'
    return `<div class="plate ${t}"><small>New batter, number ${i + 1}</small><b>${esc(q.name)}</b><span>${b.sides[b.bat].runs}-${b.sides[b.bat].wickets} when they walked in</span></div>`
  }
  wicket(b, { q, man, bowler }) {
    const t = side(b, q.innings) ? 'b' : 'a', how = man.out === 'run out' ? 'run out' : `${man.out}, bowler ${bowler.name}`
    return `<div class="plate ${t}"><small>${esc(how)}</small><b>${esc(man.name)}<u>${man.runs}</u></b><span>${man.balls} balls, ${man.fours} fours, ${man.sixes} sixes, strike rate ${man.balls ? Math.round(man.runs / man.balls * 100) : 0}</span></div>`
  }
  break(b) {
    const S = b.sides[1 - b.bat]
    return `<div class="plate"><small>End of the innings</small><b>${esc(S.name)}<u>${S.runs}-${S.wickets}</u></b><span>${esc(b.sides[b.bat].name)} need ${b.target} to win at ${rate(b.target, b.overs * 6)} an over</span></div>`
  }
  over(b, { n, i, bowler }) {
    let k = 0; const own = this.log.filter(r => { if (r.innings !== i) return false; const at = Math.floor(k / 6); if (r.legal) k++; return at === n - 1 })
    const runs = own.reduce((s, r) => s + r.total, 0), w = b.sides[1 - side(b, i)].squad[bowler], S = b.sides[side(b, i)]
    const tally = b.level === 0 ? `<div class="tally">${'<i></i>'.repeat(Math.min(runs, 30))}</div>` : ''
    return `<h4>End of over ${n}</h4><div class="sum"><b>${runs}</b><span>${runs === 1 ? 'run' : 'runs'} from it</span></div>${tally}<dl><dt>${esc(S.name)}</dt><dd>${S.runs}-${S.wickets}</dd><dt>${esc(w.name)}</dt><dd>${w.wickets}-${w.conceded}</dd></dl>`
  }
  chart(title, note, body) { return `<h4>${title}</h4>${note ? `<p>${note}</p>` : ''}${body}` }
  worm(b) { return this.chart('How the runs came', b.innings ? `Target ${b.target}` : '', worm(b, this.log)) }
  manhattan(b) { return this.chart('Runs in each over', '', `<div class="key"><span class="a">${b.abbr[0]}</span><span class="b">${b.abbr[1]}</span><span class="hot">Wicket</span></div>` + manhattan(b, this.log)) }
  wagon(b, { i, t }) {
    const q = b.sides[t].squad[i]
    return this.chart(esc(q.name), `${q.runs} from ${q.balls} balls`, wagon(b, this.log.filter(r => side(b, r.innings) === t && r.striker === i)))
  }
  pitch(b, { bowler, i }) {
    const w = b.sides[1 - side(b, i)].squad[bowler], own = this.log.filter(r => r.innings === i && r.bowler === bowler)
    return this.chart(esc(w.name), `${w.wickets}-${w.conceded} in ${overs(w.bowled)} overs, top speed ${Math.max(...own.map(r => r.kph))} km/h`, pitchMap(own))
  }
  chance(b) {
    const a = b.bat ? 100 - b.chance : b.chance
    return this.chart('Who wins from here', 'Estimate from runs, balls and wickets left', `<div class="odds"><div class="a" style="flex:${Math.max(a, 14)}"><b>${a}%</b>${b.abbr[0]}</div><div class="b" style="flex:${Math.max(100 - a, 14)}"><b>${100 - a}%</b>${b.abbr[1]}</div></div>`)
  }
  pair(b) {
    const S = b.sides[b.bat], p = [S.squad[b.striker], S.squad[b.other]]; let runs = 0, balls = 0
    for (let i = this.log.length - 1; i >= 0 && this.log[i].innings === b.innings && !this.log[i].out; i--) { runs += this.log[i].total; balls += this.log[i].legal }
    const top = Math.max(1, ...p.map(q => q.runs))
    return this.chart('Partnership', `${runs} from ${balls} balls`, p.map(q => `<div class="half"><span>${esc(q.name)}</span><i class="${b.bat ? 'b' : 'a'}" style="width:${q.runs / top * 56}%"></i><b>${q.runs}</b></div>`).join(''))
  }

  result(b) {
    const order = b.bat ? [0, 1] : [1, 0], mine = (t, i) => t === 0 && i === b.me ? 'me' : ''
    const col = t => {
      const S = b.sides[t], F = b.sides[1 - t], bats = S.squad.map((q, i) => ({ ...q, i })).filter(q => q.batted).sort((p, q) => q.runs - p.runs).slice(0, 4)
      const bowls = F.squad.map((q, i) => ({ ...q, i })).filter(q => q.bowled).sort((p, q) => q.wickets - p.wickets || p.conceded - q.conceded).slice(0, 3)
      return `<section class="${t ? 'b' : 'a'}"><header><b>${esc(S.name)}</b><strong>${S.runs}-${S.wickets}</strong><small>${overs(S.legal)} overs</small></header>
        <table>${bats.map(q => `<tr class="${mine(t, q.i)}"><td>${esc(q.name)}</td><td class="dim">${q.out || 'not out'}</td><td><b>${q.runs}</b></td><td>${q.balls}</td></tr>`).join('')}</table>
        <table class="bowls">${bowls.map(q => `<tr class="${mine(1 - t, q.i)}"><td>${esc(q.name)}</td><td class="dim">${overs(q.bowled)} overs</td><td colspan="2"><b>${q.wickets}-${q.conceded}</b></td></tr>`).join('')}</table></section>`
    }
    const prizes = ['Player of the match', 'Best bowler', 'Best fielder'].map((name, i) => {
      const p = b.prizes[i], q = p && p.team < 2 ? b.sides[p.team].squad[p.slot] : null
      return `<li class="${p?.mine ? 'me' : ''}"><small>${name}</small><b>${q ? esc(q.name) : 'Nobody'}</b><span>${q ? `${p.points} points` : ''}${p?.mine ? `, +${p.pay} tokens` : ''}</span></li>`
    }).join('')
    const graph = b.level >= 3 ? `<div class="graph"><div><h4>How the runs came</h4>${worm(b, this.log)}</div><div><h4>${b.level >= 4 ? 'Runs in each over' : 'Your shots'}</h4>${b.level >= 4 ? manhattan(b, this.log) : wagon(b, this.log.filter(r => side(b, r.innings) === 0 && r.striker === b.me))}</div></div>` : ''
    return `<div class="sheet"><small>${esc(b.grade)} cricket at ${esc(b.ground)}</small><h2>${esc(b.result)}</h2><div class="cols">${order.map(col).join('')}</div>${graph}<ul>${prizes}</ul><p class="pay">You earned ${b.tokens} ${b.tokens === 1 ? 'token' : 'tokens'} and ${b.rep} reputation</p></div>`
  }
}
