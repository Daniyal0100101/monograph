// Run one command-palette entry by its label and report what changed.
// Usage: node palette.mjs <label> "<entry text>"   e.g. node palette.mjs agent "Toggle agent panel"
// Env: SHELL_FORCE=classic, SKIN (as shot.mjs). Writes $SB/shots/<label>-palette.{png,json}.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'

const SB = process.env.MG_WEBAPP_SANDBOX || `${process.env.HOME}/.hermes/cache/scratch/mg-portal`
const require = createRequire(`${SB}/tools/package.json`)
const { chromium } = require('playwright-core')
const [label = 'palette', entry = 'Toggle agent panel'] = process.argv.slice(2)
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
const logs = []
page.on('pageerror', e => logs.push(`pageerror: ${String(e).slice(0, 200)}`))
page.on('console', m => { if (m.type() === 'error' || /monograph/i.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 200)}`) })
await page.goto(url, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000)
await page.evaluate(s => { localStorage.setItem('hermes-desktop-theme-v2', s); localStorage.setItem('hermes-desktop-mode-v1', 'dark') }, process.env.SKIN || 'monograph')
const u = new URL(page.url()); if (process.env.SHELL_FORCE) u.searchParams.set('shell', process.env.SHELL_FORCE)
await page.goto(u.toString(), { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(9000)

const state = () => page.evaluate(() => ({
  agentOpen: document.documentElement.hasAttribute('data-mg-agent-open'),
  agentPane: [...document.querySelectorAll('*')].some(e => e.children.length === 0 && /^(Working|Worked) for|^No turn|^Agent$/.test(e.textContent?.trim() ?? '') && e.getBoundingClientRect().width > 0 && e.closest('[data-pane-id], [data-tree-group], [data-zone-pane]'))
}))
const before = await state()
await page.keyboard.press('Control+K'); await page.waitForTimeout(1000)
await page.keyboard.type(entry); await page.waitForTimeout(800)
const listed = await page.getByText(entry, { exact: true }).count()
await page.keyboard.press('Enter'); await page.waitForTimeout(2500)
const after = await state()
await page.screenshot({ path: `${SB}/shots/${label}-palette.png` })
const result = { entry, listed, before, after, logs }
writeFileSync(`${SB}/shots/${label}-palette.json`, JSON.stringify(result, null, 2))
console.log(JSON.stringify(result))
await browser.close()
