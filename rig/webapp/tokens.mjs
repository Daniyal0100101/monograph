// Resolve every custom property Hermes and Monograph declare, on the live page, and list the ones
// that still come out as a hue. Finds stray colour in states the tour never reaches.
// Usage: node tokens.mjs [portal|classic]   (deploy.sh first)
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const SB = process.env.MG_WEBAPP_SANDBOX || `${process.env.HOME}/.hermes/cache/scratch/mg-portal`
const { chromium } = createRequire(`${SB}/tools/package.json`)('playwright-core')
const shell = process.argv[2] || 'portal'
const env = {
  PATH: `${process.env.HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin`,
  HOME: `${SB}/user`, HERMES_HOME: `${SB}/home`,
  XDG_CONFIG_HOME: `${SB}/user/.config`, XDG_STATE_HOME: `${SB}/user/.local/state`,
  XDG_CACHE_HOME: `${SB}/user/.cache`, XDG_RUNTIME_DIR: `${SB}/run`, TMPDIR: `${SB}/run`, LANG: 'C.UTF-8'
}
const out = execFileSync(process.env.MG_WEBAPP_HERMES || `${process.env.HOME}/.local/bin/hermes`, ['webapp', '--no-open', '--skip-build'], { env, encoding: 'utf8' })
const url = (out.match(/http:\/\/127\.0\.0\.1:9231\/\S+/) || [])[0]
const browser = await chromium.launch({ executablePath: process.env.MG_WEBAPP_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux/chrome` })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })).newPage()
await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
await page.evaluate(s => { localStorage.setItem('hermes-desktop-theme-v2', s); localStorage.setItem('hermes-desktop-mode-v1', 'dark') }, process.env.SKIN || 'monograph')
const u = new URL(page.url()); u.searchParams.set('shell', shell === 'classic' ? 'classic' : 'redesign')
await page.goto(String(u), { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(8000)
const found = await page.evaluate(() => {
  const names = new Map()
  const walk = rules => { for (const r of rules) {
    if (r.style) for (const p of r.style) if (p.startsWith('--')) { if (!names.has(p)) names.set(p, new Set()); names.get(p).add(r.selectorText || '') }
    if (r.cssRules) walk(r.cssRules)
  } }
  for (const s of document.styleSheets) { try { walk(s.cssRules) } catch { /* cross-origin */ } }
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const cx = cv.getContext('2d', { willReadFrequently: true })
  const probe = document.createElement('i'); document.documentElement.append(probe)
  const rows = []
  for (const [n, sel] of names) {
    if (!getComputedStyle(document.documentElement).getPropertyValue(n).trim()) { rows.push({ n, scoped: [...sel].slice(0, 2).join(' | ').slice(0, 120) }); continue }
    probe.style.color = 'rgb(1, 2, 3)'; probe.style.color = `var(${n})`
    const parent = document.documentElement.style.color; document.documentElement.style.color = 'rgb(1, 2, 3)'
    const c = getComputedStyle(probe).color; document.documentElement.style.color = parent
    if (c === 'rgb(1, 2, 3)') continue
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data
    if (a > 5 && Math.max(r, g, b) - Math.min(r, g, b) > 14) rows.push({ n, c, v: getComputedStyle(document.documentElement).getPropertyValue(n).trim().slice(0, 60) })
  }
  probe.remove(); return { shell: document.documentElement.dataset.shell, total: names.size, rows }
})
const hues = found.rows.filter(r => r.c && !r.n.startsWith('--mg-'))
console.log(`shell ${found.shell}: ${found.total} properties, ${hues.length} coloured on :root`)
for (const r of hues) console.log(`${r.n}\t${r.c}`)
if (process.env.SCOPED) for (const r of found.rows.filter(r => r.scoped !== undefined)) console.log(`scoped ${r.n}\t${r.scoped}`)
await browser.close()
