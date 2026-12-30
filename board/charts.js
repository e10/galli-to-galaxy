// Match charts as SVG text. Colours come from the theme's CSS variables: --a and --b are the two
// sides, --hot marks wickets and --ink, --dim and --rule are for text and axes.
const W = 300, H = 168, L = 26, B = 22, T = 14
const svg = (body, h = H, label = '') => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${label}">${body}</svg>`
const nice = m => { for (const s of [10, 20, 30, 40, 60, 80, 100, 120, 160, 200, 300]) if (m <= s) return s; return Math.ceil(m / 100) * 100 }
const text = (x, y, s, cls = 'dim', at = 'start') => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${at}">${s}</text>`

function axes(max, overs, R = 14) {
  const y = v => H - B - v / max * (H - B - T), x = o => L + o / overs * (W - L - R)
  let s = ''
  for (const v of [0, max / 2, max]) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="rule"/>` + text(L - 5, y(v) + 4, v, 'dim', 'end')
  const step = overs > 6 ? 2 : 1
  for (let o = step; o <= overs; o += step) s += text(x(o), H - 7, o, 'dim', 'middle')
  return { s, x, y }
}

/** Runs against overs for both innings, with a dot at each wicket. */
export function worm(b, log) {
  const lines = [0, 1].map(i => {
    let run = 0, ball = 0; const p = [[0, 0, 0]]
    for (const q of log) if (q.innings === i) { run += q.total; if (q.legal) ball++; p.push([ball / 6, run, q.out]) }
    return p
  })
  const { s, x, y } = axes(nice(Math.max(10, b.target, ...lines.flat().map(p => p[1])) * 1.06), b.overs, 66)
  // Names sit in the margin, pushed apart when both sides finish close together.
  const at = lines.map(p => y(p[p.length - 1][1]) + 5), near = 16 - Math.abs(at[0] - at[1])
  if (lines[1].length > 1 && near > 0) { const up = at[0] <= at[1] ? 0 : 1; at[up] -= near / 2; at[1 - up] += near / 2 }
  let out = s
  lines.forEach((p, i) => {
    if (p.length < 2) return
    const c = side(b, i) ? 'b' : 'a', end = p[p.length - 1]
    out += `<path d="M${p.map(q => `${x(q[0]).toFixed(1)} ${y(q[1]).toFixed(1)}`).join('L')}" class="line ${c}"/>`
    for (const q of p) if (q[2]) out += `<circle cx="${x(q[0])}" cy="${y(q[1])}" r="4.5" class="wicket ${c}"/>`
    out += `<circle cx="${W - 58}" cy="${at[i] - 4.5}" r="4" class="bar ${c}"/>` + text(W - 50, at[i], `${b.abbr[side(b, i)]} ${end[1]}`, 'ink')
  })
  return svg(out, H, 'Runs by over for both innings')
}

/** Runs in each over as bars, with a dot for each wicket. */
export function manhattan(b, log) {
  const bars = [0, 1].map(i => {
    const o = []; let ball = 0
    for (const q of log) if (q.innings === i) { const k = Math.min(b.overs - 1, Math.floor(ball / 6)); o[k] ??= { r: 0, w: 0 }; o[k].r += q.total; if (q.out) o[k].w++; if (q.legal) ball++ }
    return o
  })
  const { s, x, y } = axes(nice(Math.max(10, ...bars.flat().map(q => q?.r ?? 0))), b.overs)
  const both = bars[1].length > 0, slot = x(1) - x(0), w = Math.min(22, slot * (both ? .36 : .6))
  let out = s
  bars.forEach((o, i) => o.forEach((q, k) => {
    const mid = x(k + .5) + (both ? (i ? 1 : -1) * (w / 2 + 1) : 0), top = y(q.r), base = y(0), r = Math.min(4, base - top)
    if (q.r) out += `<path d="M${mid - w / 2} ${base}V${top + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${base}Z" class="bar ${side(b, i) ? 'b' : 'a'}"/>`
    for (let n = 0; n < q.w; n++) out += `<circle cx="${mid}" cy="${top - 7 - n * 10}" r="4" class="wicket ${side(b, i) ? 'b' : 'a'}"/>`
  }))
  return svg(out, H, 'Runs in each over')
}

/** Where a batter's scoring shots went, seen from above with the bowler at the top. */
export function wagon(b, balls) {
  const c = 90, r = 82, k = r / b.radius, hits = balls.filter(q => q.hit && q.bat > 0)
  let out = `<circle cx="${c}" cy="${c}" r="${r}" class="field"/><circle cx="${c}" cy="${c}" r="${r * .5}" class="ring"/><rect x="${c - 2.4}" y="${c - 10 * k}" width="4.8" height="${20 * k}" class="strip"/>`
  for (const q of [...hits].sort((m, n) => m.bat - n.bat)) {
    const d = Math.hypot(q.x, q.z), s = d * k > r ? r / (d * k) : 1
    out += `<line x1="${c}" y1="${c + 8.8 * k}" x2="${(c + q.x * k * s).toFixed(1)}" y2="${(c + q.z * k * s).toFixed(1)}" class="shot ${q.bat >= 6 ? 'six' : q.bat >= 4 ? 'four' : ''}"/>`
  }
  const n = f => balls.filter(f).length, rows = [['Sixes', n(q => q.bat === 6), 'six'], ['Fours', n(q => q.bat === 4), 'four'], ['1s, 2s, 3s', n(q => q.bat > 0 && q.bat < 4), ''], ['Dots', n(q => q.total === 0), null]]
  rows.forEach(([name, v, cls], i) => { const y = 42 + i * 31; out += (cls === null ? '' : `<line x1="196" x2="214" y1="${y - 5}" y2="${y - 5}" class="shot ${cls}"/>`) + text(222, y, name, 'dim') + text(296, y, v, 'ink', 'end') })
  return svg(out, 180, 'Where the scoring shots went')
}

/** Where a bowler has pitched the ball, seen from behind the bowler's arm. */
export function pitchMap(balls) {
  const x0 = 95, at = (len, line) => { const t = Math.min(1, Math.max(0, len / 11)), w = 34 + t * 34; return [x0 + line / 1.4 * w, 22 + t * 142, w] }
  const [a, b] = [at(0, 0), at(11, 0)]
  let out = `<path d="M${x0 - a[2]} ${a[1]}H${x0 + a[2]}L${x0 + b[2]} ${b[1]}H${x0 - b[2]}Z" class="strip"/>`
  for (const [from, to, name] of [[0, 3, 'Full'], [3, 7, 'Good'], [7, 11, 'Short']]) {
    const p = at(from, 0), q = at(to, 0)
    if (name === 'Good') out += `<path d="M${x0 - p[2]} ${p[1]}H${x0 + p[2]}L${x0 + q[2]} ${q[1]}H${x0 - q[2]}Z" class="zone"/>`
    out += text(178, (p[1] + q[1]) / 2 + 4, name, 'dim')
  }
  for (const s of [-7, 0, 7]) out += `<line x1="${x0 + s}" x2="${x0 + s}" y1="4" y2="22" class="stump"/>`
  for (const q of balls) { const p = at(q.length, q.line); out += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="5" class="ball ${q.out ? 'w' : q.total === 0 ? 'dot' : ''}"/>` }
  ;[['Wicket', 'w', q => q.out], ['Dot ball', 'dot', q => !q.out && q.total === 0], ['Scored off', '', q => !q.out && q.total > 0]].forEach(([name, cls, f], i) => { const y = 52 + i * 31; out += `<circle cx="222" cy="${y - 4}" r="5" class="ball ${cls}"/>` + text(232, y, name, 'dim') + text(296, y, balls.filter(f).length, 'ink', 'end') })
  return svg(out, 170, 'Where the ball pitched')
}

/** Which side bats in innings `i`. */
export const side = (b, i) => i === b.innings ? b.bat : 1 - b.bat
