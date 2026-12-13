#!/usr/bin/env node
// Maskable app icon from one SVG source (design lint T3, conv-411): the OpenQuantum mark
// (teal disc with a white "Q", as in favicon.svg / icon-192.png) at ~58% centred on pure
// #0a0a0b, inside the 80% safe-zone circle launchers crop a maskable icon to. Full-bleed,
// no transparency: launchers paint a transparent surround light.
//
//   node scripts/make-icons.mjs            # writes icon-maskable-512.png
//   CHROME=/path/to/chrome node scripts/make-icons.mjs
//
// icon-192.png (purpose "any") already passes T3 (artwork 71% centred on black) and is
// left as it is. Renders with headless Chrome (already needed by the design lint), so no
// image deps. Same method as openbible scripts/make-icons.mjs.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const BG = '#0a0a0b'
const INK = 'rgb(45, 180, 200)'

// The mark in a 100-unit box, disc diameter = scale * 100 (the artwork's width).
export function iconSvg(scale) {
  const r = 50 * scale
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%">`
    + `<rect width="100" height="100" fill="${BG}"/>`
    + `<circle cx="50" cy="50" r="${r.toFixed(3)}" fill="${INK}"/>`
    + `<text x="50" y="${(50 + r * 0.38).toFixed(3)}" font-size="${(r * 1.05).toFixed(3)}" font-family="Helvetica,Arial,sans-serif" font-weight="700" fill="#fff" text-anchor="middle">Q</text></svg>`
}

export const OUT = [['icon-maskable-512.png', 512, 0.58]]

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-icons-'))
  try {
    for (const [name, px, scale] of OUT) {
      const html = path.join(tmp, name + '.html')
      fs.writeFileSync(html, `<!doctype html><style>html,body{margin:0;width:${px}px;height:${px}px;background:${BG};overflow:hidden}svg{display:block}</style>${iconSvg(scale)}`)
      execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
        `--window-size=${px},${px}`, `--screenshot=${path.join(ROOT, name)}`, 'file://' + html], { stdio: 'ignore' })
      console.log('wrote', name, `${px}px`, `art ${Math.round(scale * 100)}%`)
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}
