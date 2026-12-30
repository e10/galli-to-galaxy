// Keeps one whole build of the game on the device, so that it starts fast and plays offline.
// `tools/stamp.sh` fills in the next line with every file of the build and its checksum. The browser
// refuses a file that does not match, so an update is either complete or not used at all.
const FILES = { "app/app.css": "sha256-Yo/Vpwn81qoqfAay2rC5ZOuypm8BnVTqYrcT9VqSU8Q=", "app/app.js": "sha256-7R8T/yo0vRmdp/KlRswK78v0HvnnX3McAqxTeGM9Evw=", "app/icon-180.png": "sha256-Juo9QWedW/SefWe4cVhcEXazR65VOcgSa2X+X+68Cg8=", "app/icon-192.png": "sha256-43baIoIjKA2Pe8zz5wGsV3PVpZJXs5g0Dtm+cY0jR70=", "app/icon-512.png": "sha256-cJyhnSNU+GAtBqtOfnMI08NusFbqqQV31hrrfxC6OF0=", "app/icon.svg": "sha256-Q7vhSHq8Hhcf+G+lGblx0WBm20LeOMQ9Pvzo0+PvDGY=", "app/manifest.webmanifest": "sha256-SSxQJUFu5wFLcR3ONhxvfpIFu76ZafrHj+nZVxWjSY8=", "audio.js": "sha256-FXq/0F7uRFz1qG/GtFfVstELfxK9xIeg7VoW9JHP6tM=", "board/board.css": "sha256-qaoIQHMHFy6DXzcB3J6yqLT/HKAL/ClvDL0fO/dSg0w=", "board/board.js": "sha256-0aXEKt64WyZVlRXtinF8q9rTQ11zDs63Ifo7IdIniT0=", "board/charts.js": "sha256-JLVps0EXJmWqkQtCLpc2sa6XTag5TbHwg7ZZP/KvDqM=", "board/screen.js": "sha256-Pj95Z+3zKOETlNOHExQgUAt5KMJ9tOt3Bytyb0kzGI8=", "index.html": "sha256-VVT1iQFeFVjDXD7zJdM786okKjefgnQP0l3/mNDbWsA=", "input.js": "sha256-vKsJedi1qbHMydh8trjbYMQLi7zJSUtezaZNZQHwyhY=", "loading/loading.css": "sha256-PLxhu5cgm844Wc0P75KLY1ft4htY431/82z0eGF528U=", "loading/loading.js": "sha256-o39kH+nEsi66kG6xui5S+N1c8q/045wIZ0cbfehnqd0=", "main.js": "sha256-W8T+Juxnp9dJyvkEvZH2fdZmP1xLwy7WPu3dpuJvtW4=", "render/grass.js": "sha256-g6QU8Di8BMnVLkFrn2Am+Cbg4+HeVZsmMKx6dK01/is=", "render/instances.js": "sha256-otnpv/GVvTn9L1mm41HZS6HRVnThLXtAs6Ei6qZEXT4=", "render/materials.js": "sha256-tgIJEwl5NUOC5aPuD0qifKmHBCfAJ4f12ci7v9wsd5M=", "render/meshes.js": "sha256-NZj8sKvqr1rvljxKcef5//R0/0S3zieJb1zjqHUG4H4=", "render/occlusion.js": "sha256-6FhEbmZeqXH1Og4lrPUTaKfpBt25aNGRfBGIWWbEPao=", "render/particles.js": "sha256-AfCOK060dVS4ncptQh2Wd/Vcut66+MdK0Ok2W/DBNyw=", "render/passes.js": "sha256-HZC86AbBmlZgiBgCODHAZ/pbVGFrrMWdZTc6KE8BHIY=", "render/people.js": "sha256-2+W7eltG8ysBf7oDOs4BSjPGjgY2vOqzNZasJM2rAo8=", "render/sculpt.js": "sha256-SC63EZx7rNMvJ1j7sfN45UwVVnlv62fAHrbZ4guv6Io=", "render/signs.js": "sha256-ANT5VO8WQC0HII7oDw/sGGnEGlDkrOMsF/37YBUE41o=", "render/view.js": "sha256-p8rRCc6ygaelvtS/VFY/RigchwnUDyseKusd7pebNaM=", "surface.wasm": "sha256-5OBjtqFx8+Bo8hpGEXnM6x8kHF68PpGYrLTAqn0KW4I=", "touch/touch.css": "sha256-8VPfEC6fpELmbtcGMhWnbHInGBiGscAc23RAkJHPQ74=", "touch/touch.js": "sha256-o+OMuGtMr1tyMyT0e/Nt4/WLaDXbSIzw7Pdh/8PS/dA=", "vendor/blood-ui/abi.js": "sha256-/gnbpNCOniLjA/Jco68+5sYmqmQIYHbh+JvwxHONX4M=", "vendor/blood-ui/editor.js": "sha256-TZGqtlHqR65VwoiMshFU0F21NXhebqJWZ0k3wrxLDNM=", "vendor/blood-ui/host.js": "sha256-hg8H21iXs1LK9HuOHqVndu/95ohhXLkk8M9S4x6svkk=", "vendor/blood-ui/render.js": "sha256-Wi22K/iqSzea4kNjYNxXWeyIDx84oWBVt4it8K72mcE=", "vendor/blood-ui/trap.js": "sha256-sVuGFTUKwjOrRoPX3Bz/4J4Zu5OLm9LbrHJu7XdN4mA=", "vendor/blood-ui/ui.wgsl": "sha256-eDbxUCrZTktBfop2wBY6QkmOMnK0hEOPOrqkxaWyu7U=", "vendor/blood-ui/window.js": "sha256-2M6rJqp4T/zkT6LffNuIEfdijvSM2gcyBKPPtDOh9h4=", "vendor/three/jsm/geometries/RoundedBoxGeometry.js": "sha256-xf6rlhI4WO2II8iJsjjchzStq352Djz9Iefz8vPjSOM=", "vendor/three/jsm/postprocessing/EffectComposer.js": "sha256-Q9sHmxStBIU4lbXN4VG1Owtf+j4lnDN6pmuIV7TrpTo=", "vendor/three/jsm/postprocessing/MaskPass.js": "sha256-fNCO7p1db1V4vq3b3L6cOE9oc4EK8n8iq32zzusSeqM=", "vendor/three/jsm/postprocessing/OutputPass.js": "sha256-AuSiYa803nEzgYXp6H8Mvly6kRVgjZhDY+EmnewdInI=", "vendor/three/jsm/postprocessing/Pass.js": "sha256-REtAnCNerZhok8Ry5yDaG3eaVphcfRCyeceUS1K9YcU=", "vendor/three/jsm/postprocessing/RenderPass.js": "sha256-gX9sPNzQ/UFRXREjWeoFMlaO77WqvTszkDlX68obimo=", "vendor/three/jsm/postprocessing/ShaderPass.js": "sha256-4lAKWROya79RSM6q5kTG7c/wahiwFJTuN7+FY1PSq50=", "vendor/three/jsm/postprocessing/UnrealBloomPass.js": "sha256-T6vGVAvNqQxH0rC42X9QwID7lF/6FcMbDQxZTCg89Pg=", "vendor/three/jsm/shaders/CopyShader.js": "sha256-ozBX1ayRxDMEwYasDogW5iuy7UcdOgD/MBjf1cA4lxg=", "vendor/three/jsm/shaders/LuminosityHighPassShader.js": "sha256-zSVAijj/W9O0apnsfCS4CJ5EjWa2qg4WFBPPZoJZ9l0=", "vendor/three/jsm/shaders/OutputShader.js": "sha256-NTR593qNfiYp1JzKyfwvXb/dpUQuCt+GewA3ei/LDLI=", "vendor/three/three.core.js": "sha256-0bOZCIQjhncbp06jJK8eDpd4+cNmepX7LkvvBwOFGac=", "vendor/three/three.module.js": "sha256-OShdOdNcwiANb3AqTs3XIonukF/cR+/ugjs7JUIh4l0=" }
const NAME = 'galli-to-galaxy '
const KEY = JSON.stringify(FILES)

const name = async () => {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(KEY)))
  return NAME + [...sum.slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('')
}

addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(await name())
  await Promise.all(Object.entries(FILES).map(async ([path, integrity]) => {
    const r = await fetch(path, { integrity, cache: 'no-cache' })
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
    await cache.put(path, r)
  }))
})()))

addEventListener('activate', e => e.waitUntil((async () => {
  // Other sites under the same address keep their own caches.
  const mine = await name()
  for (const k of await caches.keys()) if (k.startsWith(NAME) && k !== mine) await caches.delete(k)
})()))

addEventListener('message', e => { if (e.data === 'use') skipWaiting() })

addEventListener('fetch', e => {
  const url = new URL(e.request.url), home = new URL(registration.scope)
  if (e.request.method !== 'GET' || url.origin !== home.origin || !url.pathname.startsWith(home.pathname)) return
  const path = url.pathname.slice(home.pathname.length) || 'index.html'
  if (!Object.hasOwn(FILES, path)) return
  e.respondWith((async () => await (await caches.open(await name())).match(path) ?? fetch(e.request))())
})
