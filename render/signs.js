// Shop names, hoardings and advertising boards, painted into one texture when the page loads.
// `sign()` calls in game/world pick a cell by its number, so keep the order.
import * as THREE from 'three'

export const COLS = 4, ROWS = 16
const S = [
  ['SHARMA TEA STALL', 'चाय • समोसा • पान', '#8c1d18', '#ffe9a8'], ['BOMBAY TAILORS', 'Suits & Sherwani', '#12355b', '#f4f1e8'], ['राजू किराना स्टोर', 'RAJU KIRANA', '#f2b705', '#7a1410'], ['MOBILE POINT', 'Repair • Recharge', '#0b6e4f', '#ffffff'],
  ['GUPTA SWEETS', 'शुद्ध देसी घी', '#b3245a', '#fff2c9'], ['CITY MEDICAL', '24 HOURS', '#ffffff', '#0a7d3b'], ['NEW STAR SALOON', 'Gents Only', '#1c1c24', '#ff5a4a'], ['PATEL HARDWARE', 'Paints & Pipes', '#d9531e', '#ffffff'],
  ['ROYAL BIRYANI', 'Dum Pukht', '#3b0f0a', '#ffc64a'], ['BOOK DEPOT', 'School & Exam Guides', '#e8e2d0', '#1f3a68'], ['SUPER CYCLES', 'Sales & Service', '#164a86', '#ffd447'], ['जय माता दी', 'GENERAL STORE', '#c4160f', '#ffe36b'],
  ['CHAI GALI CC', 'Est. 1983', '#1f5c3a', '#f8efd4'], ['METRO', 'City Line', '#0d4a9c', '#ffffff'], ['GOVT. HIGH SCHOOL', 'राजकीय विद्यालय', '#f0d27a', '#5a2a12'], ['POLICE CHOWKI', 'पुलिस', '#17356e', '#ffffff'],
  ['THUNDER COLA', 'Taste the six!', '#c5121f', '#ffffff'], ['GALLI BATS', 'Real willow', '#f3e6c8', '#8a2d12'], ['SKYLINE CEMENT', 'Strong for 100 years', '#24506e', '#ffffff'], ['ZIP TELECOM', '5G everywhere', '#4a1d8c', '#ffe14a'],
  ['MANGO FIZZ', 'Asli aam', '#f59a0c', '#6b1d05'], ['DESI TYRES', 'Grip on every pitch', '#15171c', '#f2c230'], ['COSMIC BANK', 'Loans beyond borders', '#063b4f', '#7ff0df'], ['GOLD LEAF TEA', 'Wake up champion', '#0f4d2a', '#ffd766'],
  ['HOTEL ASHOKA', 'Rooms • Rooftop', '#742a18', '#ffe2b8'], ['CENTRAL MALL', 'Shop • Eat • Play', '#e9e9ee', '#c2185b'], ['ELECTRONICS WORLD', 'TV • AC • Fridge', '#0a2540', '#38d0ff'], ['FRESH JUICE', 'गन्ने का रस', '#2f8f2f', '#fffbd0'],
  ['LIGHTHOUSE CAFE', 'Fish • Coffee', '#f4f1e6', '#17607a'], ['BEACH RENTALS', 'Boards & Boats', '#0f8a8a', '#fff5d6'], ['GYMKHANA', 'Members welcome', '#234d2c', '#f3ead0'], ['STATE STADIUM', 'Gate 1', '#1c2f55', '#ffffff'],
]

export function signTexture(aniso) {
  const c = document.createElement('canvas'), W = 512, H = 128
  c.width = W * COLS; c.height = H * ROWS
  const g = c.getContext('2d')
  for (let i = 0; i < COLS * ROWS; i++) {
    const [name, line, bg, ink] = S[i % S.length], x = i % COLS * W, y = Math.floor(i / COLS) * H
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, W, H); g.clip()
    g.fillStyle = bg; g.fillRect(0, 0, W, H)
    const shade = g.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, 'rgba(255,255,255,.14)'); shade.addColorStop(1, 'rgba(0,0,0,.2)')
    g.fillStyle = shade; g.fillRect(0, 0, W, H)
    g.strokeStyle = ink; g.globalAlpha = .7; g.lineWidth = 4; g.strokeRect(9, 9, W - 18, H - 18); g.globalAlpha = 1
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'
    let size = 58; const font = () => { g.font = `800 ${size}px "Avenir Next Condensed", "Kohinoor Devanagari", "Arial Narrow", sans-serif` }
    font(); while (g.measureText(name).width > W - 50) { size -= 2; font() }
    g.fillText(name, W / 2, 52)
    g.font = '600 25px "Avenir Next", "Kohinoor Devanagari", sans-serif'; g.fillText(line, W / 2, 97)
    // Dust and scratches keep the paint from looking new.
    for (let k = 0; k < 60; k++) { const a = Math.sin(i * 91 + k * 37.7) * .5 + .5, b = Math.sin(i * 53 + k * 71.3) * .5 + .5; g.fillStyle = k % 3 ? 'rgba(70,52,34,.07)' : 'rgba(255,255,255,.08)'; g.fillRect(a * W, b * H, 3 + a * 26, 1 + b * 2) }
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = false
  return t
}
