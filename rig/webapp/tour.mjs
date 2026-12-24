// Visit every Portal destination (global rail) plus floating surfaces and audit each.
// Usage: node tour.mjs <prefix>   → shots/<prefix>-<n>-<name>.png + shots/<prefix>-tour.json
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'

const SB = process.env.MG_WEBAPP_SANDBOX || `${process.env.HOME}/.hermes/cache/scratch/mg-portal`
const require = createRequire(`${SB}/tools/package.json`)
const { chromium } = require('playwright-core')
const prefix = process.argv[2] || 'tour'
const env = {
  PATH: `${process.env.HOME}/.local/bin:/usr/local/bin:/usr/bin:/bin`,
  HOME: `${SB}/user`, HERMES_HOME: `${SB}/home`,
  XDG_CONFIG_HOME: `${SB}/user/.config`, XDG_STATE_HOME: `${SB}/user/.local/state`,
  XDG_CACHE_HOME: `${SB}/user/.cache`, XDG_RUNTIME_DIR: `${SB}/run`, TMPDIR: `${SB}/run`, LANG: 'C.UTF-8'
}
const out = execFileSync(process.env.MG_WEBAPP_HERMES || `${process.env.HOME}/.local/bin/hermes`, ['webapp', '--no-open', '--skip-build'], { env, encoding: 'utf8' })
const url = (out.match(/http:\/\/127\.0\.0\.1:9231\/\S+/) || [])[0]
const audit = readFileSync(`${import.meta.dirname}/audit.js`, 'utf8')
const contrast = readFileSync(`${import.meta.dirname}/contrast.js`, 'utf8')

const browser = await chromium.launch({ executablePath: process.env.MG_WEBAPP_CHROME || `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux/chrome` })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })).newPage()
const logs = []
page.on('pageerror', e => logs.push(`pageerror: ${String(e).slice(0, 200)}`))
await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
await page.evaluate(s => { localStorage.setItem('hermes-desktop-theme-v2', s); localStorage.setItem('hermes-desktop-mode-v1', 'dark') }, process.env.SKIN || 'monograph')
await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(9000)

const results = []
let n = 0
const snap = async name => {
  const a = await page.evaluate(audit), low = await page.evaluate(contrast)
  const file = `${prefix}-${String(++n).padStart(2, '0')}-${name}`
  await page.screenshot({ path: `${SB}/shots/${file}.png` })
  results.push({ name, file, counts: a.counts, colour: a.colour, shadow: a.shadow, gradient: a.gradient, blur: a.blur, contrast: low })
  console.log(`${file}\t${JSON.stringify(a.counts)}`)
  for (const c of low) console.log(`  contrast ${c.ratio} "${c.text}" ${c.color} on ${c.ground} ${c.at}`)
}
const railClick = async label => {
  const el = page.locator('[data-slot="global-nav"] button, [data-slot="global-nav"] a').filter({ hasText: new RegExp(`^\\s*${label}\\s*$|${label}`) }).first()
  if (await el.count()) { await el.click(); await page.waitForTimeout(2500); return true }
  logs.push(`rail: no ${label}`); return false
}

await snap('chats')
for (const label of ['Agents', 'Connections', 'Hermes Market', 'Library', 'Routines', 'Notifications', 'Settings']) {
  if (await railClick(label)) await snap(label.toLowerCase().replace(/\s+/g, '-'))
}
// Every Settings page. A page may replace the list, so Settings is opened afresh for each.
for (const label of ['Account & Plan', 'Usage', 'Chats & History', 'Backup & Transfer', 'Models & fallbacks', 'Providers & Keys', 'Appearance', 'Notifications', 'Keyboard Shortcuts', 'Machines', 'System', 'About & Updates', 'Plugins', 'Advanced']) {
  await page.keyboard.press('Escape'); await railClick('Chats'); await railClick('Settings')
  const row = page.locator('button, a, [role="tab"]').filter({ hasText: label }).filter({ visible: true }).last()
  try { await row.click({ timeout: 3000 }) } catch { logs.push(`settings: no ${label}`); continue }
  await page.waitForTimeout(1500); await snap(`settings-${label.toLowerCase().replace(/\W+/g, '-')}`)
}
await page.keyboard.press('Escape')
// Back to chats, then floating surfaces: the composer's model picker and a sidebar row menu.
await railClick('Chats')
const picker = page.locator('[data-slot="portal-composer-model-slot"] button, [data-tour="model-pill"], [data-slot="composer-surface"] button[aria-label^="Model"]').first()
if (await picker.count()) { await picker.click(); await page.waitForTimeout(1200); await snap('model-picker'); await page.keyboard.press('Escape') } else logs.push('no model picker')
await page.keyboard.press('Control+K'); await page.waitForTimeout(1200); await snap('palette'); await page.keyboard.press('Escape')

writeFileSync(`${SB}/shots/${prefix}-tour.json`, JSON.stringify({ results, logs }, null, 2))
console.log(JSON.stringify(logs))
await browser.close()
