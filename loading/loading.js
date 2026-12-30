// Drives the loading screen. A plain script, so that it runs before the game's modules arrive and
// can still speak up when they never do.
{
  const root = document.getElementById('loading'), $ = s => root.querySelector(s)
  const path = $('.ahead'), trail = $('.trail'), held = $('.trail > div'), ball = $('.ball'), text = $('p'), again = $('button')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  // Unpacked size of every file the game fetches. Only the flight's pace depends on it.
  const WHOLE = 4.0e6
  // Downloading takes the ball this far; starting the game takes it the rest of the way.
  const FETCHED = .7
  const length = path.getTotalLength()
  // Where the ball is, and how far the trail behind it is uncovered. The trail is a window that slides
  // right while the picture inside it slides back, so both can move without the main thread.
  let at = 0, open = true, got = 0, last = performance.now()

  const point = k => path.getPointAtLength(length * k)
  const moves = [
    [ball, p => `translate(${p.x / 12}%, ${p.y / 7}%)`],
    [trail, p => `translateX(${p.x / 12 - 100}%)`],
    [held, p => `translateX(${100 - p.x / 12}%)`],
  ]
  for (const [node, place] of moves) node.style.transform = place(point(0))
  function fly(to) {
    if (to <= at) return
    // The browser plays this on its own thread, so the ball keeps moving while the game builds.
    const points = Array.from({ length: 13 }, (_, i) => point(at + (to - at) * i / 12))
    for (const [node, place] of moves) node.animate(points.map(p => ({ transform: place(p) })), { duration: calm ? 0 : 500, easing: 'ease-out', fill: 'forwards' })
    at = to
    root.setAttribute('aria-valuenow', Math.round(to * 100))
  }
  const watch = new PerformanceObserver(list => {
    for (const e of list.getEntries()) got += e.decodedBodySize || 0
    last = performance.now()
    fly(Math.min(1, got / WHOLE) * FETCHED)
  })
  watch.observe({ type: 'resource', buffered: true })
  const slow = setInterval(() => {
    // Browsers pause a page in a hidden tab, so that time does not count.
    if (document.hidden) last = performance.now()
    const quiet = performance.now() - last
    if (quiet > 90000) fail('no progress for 90 seconds')
    else if (quiet > 6000 && at < FETCHED) say('Still loading. The first visit takes longest.')
  }, 1000)
  function say(words) { text.textContent = words; root.setAttribute('aria-valuetext', words) }

  function stop() { open = false; watch.disconnect(); clearInterval(slow) }
  function fail(why) {
    if (!open) return
    stop(); root.classList.add('failed'); root.setAttribute('role', 'alert'); again.hidden = false
    text.textContent = /webgl/i.test(why) ? 'This browser could not start 3D graphics. Turn on hardware acceleration in its settings, or use another browser, then try again.'
      : 'The game could not start. Check your connection, then try again.'
    console.error('Loading stopped:', why)
  }
  again.onclick = () => location.reload()
  // A file that never arrives, a module that throws, and the message box of Blood's own host.
  addEventListener('error', e => { if (e.target?.tagName === 'SCRIPT' || e.message) fail(e.message || `could not load ${e.target.src}`) }, true)
  addEventListener('unhandledrejection', e => fail(String(e.reason?.message ?? e.reason)))
  const box = document.getElementById('error')
  new MutationObserver(() => { if (open && !box.hidden) { fail(box.textContent); box.hidden = true } }).observe(box, { attributes: true, childList: true })

  window.loading = {
    /** Names the step now under way and moves the ball to `k`, from 0 to 1, if it is not there yet. */
    step(words, k = 0) { if (open) { last = performance.now(); say(words); fly(k) } },
    /** The first picture is ready: finish the flight and clear the screen. */
    done() {
      if (!open) return
      stop(); fly(1)
      setTimeout(() => { root.classList.add('done'); setTimeout(() => root.remove(), 800) }, calm ? 0 : 450)
    },
  }
}
