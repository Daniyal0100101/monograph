// Headless look at the sandbox Hermes Webapp (Portal shell), with whatever is in
// the sandbox desktop-plugins folder.
// Usage: node shot.mjs <label> [width] [height]
// Env: WAIT_MS (boot wait), SEND=1 (send one chat message and wait for the reply),
//      MENU=1 (open Monograph's surfaces menu), SHELL=classic|redesign (force a shell for this load).
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'

const SB = process.env.MG_WEBAPP_SANDBOX || `${process.env.HOME}/.hermes/cache/scratch/mg-portal`
const require = createRequire(`${SB}/tools/package.json`)
const { chromium } = require('playwright-core')

const label = process.argv[2] || 'shot'
const width = Number(process.argv[3] || 1440)
const height = Number(process.argv[4] || 900)

const env = {
  PATH: `${process.env.HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin`,
  HOME: `${SB}/user`, HERMES_HOME: `${SB}/home`,
  XDG_CONFIG_HOME: `${SB}/user/.config`, XDG_STATE_HOME: `${SB}/user/.local/state`,
  XDG_CACHE_HOME: `${SB}/user/.cache`, XDG_RUNTIME_DIR: `${SB}/run`, TMPDIR: `${SB}/run`, LANG: 'C.UTF-8'
}
const out = execFileSync(process.env.MG_WEBAPP_HERMES || `${process.env.HOME}/.local/bin/hermes`, ['webapp', '--no-open', '--skip-build'], { env, encoding: 'utf8' })
const url = (out.match(/http:\/\/127\.0\.0\.1:9231\/\S+/) || [])[0]
if (!url) { console.error('no launch link in output'); process.exit(2) }

const browser = await chromium.launch({ executablePath: process.env.MG_WEBAPP_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux/chrome` })
const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: 'dark' })
const page = await ctx.newPage()
const logs = []
page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text().slice(0, 300)}`) })
page.on('pageerror', e => logs.push(`pageerror: ${String(e).slice(0, 300)}`))
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(3000)
// The desktop picks its skin client-side (localStorage); SKIN=none keeps the shell's default.
const skin = process.env.SKIN ?? 'monograph'
await page.evaluate(([s]) => {
  if (s === 'none') localStorage.removeItem('hermes-desktop-theme-v2')
  else localStorage.setItem('hermes-desktop-theme-v2', s)
  localStorage.setItem('hermes-desktop-mode-v1', 'dark')
}, [skin])
const u = new URL(page.url())
if (process.env.SHELL_FORCE) u.searchParams.set('shell', process.env.SHELL_FORCE)
await page.goto(u.toString(), { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(Number(process.env.WAIT_MS || 9000))

// First-run splash: close it so the real shell shows.
for (let i = 0; i < 3; i++) {
  const splash = await page.$('[data-slot*="splash"], [class*="splash"]')
  if (!splash) break
  await page.keyboard.press('Escape'); await page.waitForTimeout(600)
}

if (process.env.NEWCHAT) {
  const b = page.locator('button').filter({ hasText: /^\s*New chat/ }).first()
  if (await b.count()) { await b.click(); await page.waitForTimeout(3000) } else logs.push('note: no New chat button')
}
if (process.env.SEND) {
  const box = await page.$('[data-slot="composer-rich-input"] [contenteditable], [data-slot="composer-rich-input"], textarea')
  if (box) {
    await box.click(); await page.keyboard.type(process.env.MESSAGE || 'Show me the common markdown blocks.')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(Number(process.env.REPLY_MS || 9000))
  } else logs.push('note: composer not found')
}
if (process.env.EXPAND) {
  // Open the turn's "Worked for …" fold, where the tool rows are.
  // Monograph's line is drawn over the reply root, so the press goes through force.
  // EXPAND=native presses Hermes' own fold (the first line), anything else the last line.
  const lines = page.getByText(/^Worked for /)
  const fold = process.env.EXPAND === 'native' ? lines.first() : lines.last()
  if (await fold.count()) { await fold.click({ force: true }); await page.waitForTimeout(1500) } else logs.push('note: no Worked-for fold')
}
if (process.env.MENU) {
  const b = await page.$('[data-tour="mg-surfaces"]')
  if (b) { await b.click(); await page.waitForTimeout(800) } else logs.push('note: surfaces button not found')
}

const facts = await page.evaluate(() => {
  const h = document.documentElement
  const cs = getComputedStyle(h)
  const box = sel => {
    const e = document.querySelector(sel); if (!e) return null
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e)
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      vis: s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0,
      bg: s.backgroundColor, radius: s.borderRadius, shadow: s.boxShadow === 'none' ? '' : s.boxShadow.slice(0, 60) }
  }
  return {
    shell: h.getAttribute('data-shell'),
    mgReady: h.hasAttribute('data-mg-ready'),
    mgCanvas: cs.getPropertyValue('--mg-canvas').trim(),
    splashOpen: !!document.querySelector('[data-slot*="splash"], [class*="splash"]'),
    bodyBg: getComputedStyle(document.body).backgroundColor,
    boxes: Object.fromEntries([
      ['surfacesBtn', '[data-tour="mg-surfaces"]'], ['surfacesMenu', '.mg-surfaces-menu'],
      ['railCore', '[data-slot="rail-core"]'], ['sidebar', '[data-slot="sidebar"]'],
      ['paneTab', '[data-slot="pane-tab"]'], ['chatBarTools', '[data-slot="portal-chat-bar-tools"]'],
      ['thread', '[data-slot="thread"]'], ['composerSurface', '[data-slot="composer-surface"]'],
      ['composerDock', '[data-slot="composer-dock"]'], ['statusDrawer', '[data-slot="status-drawer-toggle"]']
    ].map(([k, s]) => [k, box(s)]))
  }
})
const audit = await page.evaluate(readFileSync(`${import.meta.dirname}/audit.js`, 'utf8'))
if (process.env.PROBE) facts.probe = await page.evaluate(readFileSync(`${import.meta.dirname}/${process.env.PROBE}.js`, 'utf8'))
await page.screenshot({ path: `${SB}/shots/${label}.png` })
writeFileSync(`${SB}/shots/${label}.json`, JSON.stringify({ facts, logs, audit }, null, 2))
console.log(JSON.stringify({ facts: { ...facts, boxes: undefined }, counts: audit.counts, attrs: audit.attrs, logs: logs.slice(0, 15) }, null, 2))
await browser.close()
