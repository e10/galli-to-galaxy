// What makes the page an app: offline play with safe updates, a full screen, and sharing.

/** Keeps a copy of the game for playing offline. Called once the game is on screen, so that it never slows the first start. */
export async function keep() {
  // While developing, a kept copy would hide the latest build. Add ?offline to try it on this computer.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('offline')
  if (local || !('serviceWorker' in navigator)) return
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    // This page already holds all its files, so a new build can take over now and show from the next start.
    const use = w => {
      if (!w) return
      const go = () => { if (w.state === 'installed') w.postMessage('use') }
      go(); w.addEventListener('statechange', go)
    }
    use(reg.waiting); use(reg.installing)
    reg.addEventListener('updatefound', () => use(reg.installing))
  } catch (err) { console.warn('Offline play is not available here.', err) }
}

/** On iPhone, an installed game that is turned while it loads keeps an empty strip where the clock was.
    Asking for the whole screen and then giving it back makes the phone measure again. */
export function settle() {
  if (!navigator.standalone) return
  const meta = document.querySelector('meta[name=viewport]'), usual = meta.content
  meta.content = usual + ',viewport-fit=cover'
  setTimeout(() => { meta.content = usual }, 100)
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`
/** What to say about a finished match, from the scoreboard's own data. */
export function story(b) {
  if (!b?.done) return 'Cricket from a back lane to deep space. Play it in your browser.'
  const me = b.sides[0].squad[b.me], did = []
  if (me.batted) did.push(`made ${count(me.runs, 'run', 'runs')} off ${count(me.balls, 'ball', 'balls')}`)
  if (me.bowled) did.push(`took ${count(me.wickets, 'wicket', 'wickets')} for ${me.conceded}`)
  return `${did.length ? `I ${did.join(' and ')} at ${b.ground}. ` : ''}${b.result}.`
}

const note = document.getElementById('note')
let hide
function say(words) {
  note.textContent = words; note.hidden = false
  clearTimeout(hide); hide = setTimeout(() => { note.hidden = true }, 4000)
}
/** Opens the device's share sheet, or copies the link where there is none. */
export async function share(b) {
  const url = document.querySelector('link[rel=canonical]').href, text = story(b)
  if (navigator.share) {
    try { return await navigator.share({ title: 'Galli to Galaxy', text, url }) }
    catch (err) { if (err.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); say('Link copied. Paste it anywhere to share.') }
  catch { say(`Share this link: ${url}`) }
}
