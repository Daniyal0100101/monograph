// The live states Monograph's attention ramp and palette are about, judged in the real app.
// Needs the sandbox and mock from setup.sh (mock_llm.py's "edit a file", "ask me" and
// "slow tools"). Seeds three chats in the Portal shell, then checks what the design says and
// shoots it:
//   diff     (Portal, right after the edit) a file edit's diff is not grayed: no filter above
//            it, added and removed rows carry the palette's green and red tints, the gutter
//            marks their inks, the removed edge stays dashed. The diff's markup and rules are
//            the same in both shells, so it is judged once.
//   sidebar  a row that needs you is the loud one: still (no working motion), a "Needs you" /
//            "Needs input" tag, a raised fill; in Portal a working row's label is quieter
//   live     in a running turn the running tool row reads brighter than a finished one
//   audit    no stray colour (audit.js: colour outside logos and the palette)
// Usage: node rig/webapp/states.mjs <label> [shells]   shells: portal,classic (default both)
// Writes $SB/shots/states-<label>-<shell>-{diff,sidebar,live}.png and states-<label>.json.
// Exit 0 every check passed, 1 a check failed or could not be judged, 2 the harness could not run.
// Known limit: a turn opened mid-run is folded by Monograph's turn marks (data-mg-live is set
// only when a turn starts in view); the check opens that fold before judging.
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'

const SB = process.env.MG_WEBAPP_SANDBOX || `${process.env.HOME}/.hermes/cache/scratch/mg-portal`
const require = createRequire(`${SB}/tools/package.json`)
const { chromium } = require('playwright-core')
const label = process.argv[2] || 'states'
const shells = (process.argv[3] || 'portal,classic').split(',')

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
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })).newPage()
const results = []
const check = (shell, id, ok, detail) => results.push({ shell, id, ok: !!ok, detail })

// The launch link signs the browser in once; later loads reuse the page's own URL.
let launched = false
async function open (shell) {
  if (!launched) {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(2000)
    await page.evaluate(() => {
      localStorage.setItem('hermes-desktop-theme-v2', 'monograph')
      localStorage.setItem('hermes-desktop-mode-v1', 'dark')
    })
    launched = true
  }
  const v = new URL(page.url())
  v.searchParams.set('shell', shell === 'classic' ? 'classic' : 'redesign')
  await page.goto(v.toString(), { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(Number(process.env.WAIT_MS || 9000))
  for (let i = 0; i < 3 && await page.$('[data-slot*="splash"], [class*="splash"]'); i++) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(600)
  }
}
// Portal's "New chat" (classic's new-session row is hidden by Monograph: seeding runs in Portal).
async function send (text) {
  const b = page.locator('button').filter({ hasText: /^\s*New chat/ }).first()
  await b.waitFor({ timeout: 20000 })
  await b.click(); await page.waitForTimeout(2500)
  const box = await page.$('[data-slot="composer-rich-input"] [contenteditable], [data-slot="composer-rich-input"], textarea')
  if (!box) throw new Error('composer not found')
  await box.click(); await page.keyboard.type(text); await page.keyboard.press('Enter')
}
// A chat by its title; with live, the one whose turn is still running (older runs of the same
// prompt have finished). The list fills in after the shell: wait for the row.
async function openChat (pattern, live = false) {
  const rows = page.locator('.portal-session-row, [data-slot="sidebar"] .row-hover').filter({ hasText: pattern })
  const pick = live ? rows.filter({ has: page.locator('.portal-row-mark[data-state="working"]') }).or(rows.and(page.locator('[data-working="true"]'))).first() : rows.first()
  if (!(await pick.waitFor({ timeout: 20000 }).then(() => true, () => false))) return false
  await pick.click(); await page.waitForTimeout(3500)
  return true
}
// Open what is folded (Monograph's "Worked for" line, Hermes' "N tool calls" groups, tool rows)
// until `ready` finds what the check needs. Only closed things are pressed, so nothing toggles shut.
async function unfold (ready) {
  for (let attempt = 0; attempt < 6; attempt++) {
    if (await page.evaluate(ready)) return true
    // The fold's line takes no pointer; the press lands on the reply row under it (shot.mjs EXPAND).
    if (!(await page.locator('.mg-line[data-mg-open]').count())) {
      const line = page.locator('.mg-line[data-mg-steps]').or(page.getByText(/^Worked for /))
      if (await line.count()) { await line.last().click({ force: true }).catch(() => {}); await page.waitForTimeout(1200) }
    }
    for (const b of await page.locator('button[aria-expanded="false"]').filter({ hasText: /^\s*\d+ tool calls?\b|mg-diff-demo|^\s*(Ran|Used|Edited|Running)\b/ }).all()) {
      await b.click({ force: true }).catch(() => {}); await page.waitForTimeout(400)
    }
    for (const b of await page.locator('[data-tool-row] button[aria-expanded="false"]').all()) { await b.click({ force: true }).catch(() => {}); await page.waitForTimeout(400) }
    await page.waitForTimeout(800)
  }
  return page.evaluate(ready)
}
const shoot = async (shell, part, locator) => {
  const path = `${SB}/shots/states-${label}-${shell}-${part}.png`
  const box = locator && await locator.boundingBox().catch(() => null)
  await page.screenshot(box ? { path, clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: Math.min(1440, box.width + 16), height: Math.min(900, box.height + 16) } } : { path })
}

// ── diff (Portal, while the edit chat is the open one: its rows are mounted) ──
await open('portal')
await send(`Please edit a file (run ${Date.now()}) and show me code.`); await page.waitForTimeout(12000)
const diffReady = () => [...document.querySelectorAll('[data-slot="file-diff-panel"]')].some(p => p.getBoundingClientRect().height > 0 && p.querySelector('span[class*="ui-diff-remove-background"]'))
await unfold(diffReady)
// The patch's panel (it has a removed row); the write before it is all additions.
const panel = page.locator('[data-slot="file-diff-panel"]').filter({ has: page.locator('span[class*="ui-diff-remove-background"]') }).first()
if (await panel.count()) { await panel.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.mouse.move(5, 880); await page.waitForTimeout(3000) }
const diff = await page.evaluate(() => {
  const root = getComputedStyle(document.documentElement)
  const hex = n => { const m = root.getPropertyValue(n).trim().match(/^#(..)(..)(..)$/); return m ? m.slice(1).map(h => parseInt(h, 16)) : null }
  const rgb = c => { const m = c.match(/srgb ([\d.]+) ([\d.]+) ([\d.]+)/); if (m) return m.slice(1).map(v => Math.round(+v * 255)); const n = c.match(/[\d.]+/g); return n ? n.slice(0, 3).map(Number) : null }
  const near = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) <= 3)
  const p = [...document.querySelectorAll('[data-slot="file-diff-panel"]')].find(e => e.querySelector('span[class*="ui-diff-remove-background"]'))
  if (!p) return null
  const filters = []
  for (let e = p; e && e !== document.body; e = e.parentElement) { const f = getComputedStyle(e).filter; if (f !== 'none') filters.push(f) }
  const add = p.querySelector('span[class*="ui-diff-add-background"]')
  const rem = p.querySelector('span[class*="ui-diff-remove-background"]')
  const green = hex('--mg-green'), red = hex('--mg-red')
  return {
    filters,
    addTint: add && near(rgb(getComputedStyle(add).backgroundColor), green), remTint: near(rgb(getComputedStyle(rem).backgroundColor), red),
    addMark: add && near(rgb(getComputedStyle(add, '::before').color), green), remMark: near(rgb(getComputedStyle(rem, '::before').color), red),
    remEdge: getComputedStyle(rem).borderLeftStyle
  }
})
check('portal', 'diff.panel', diff, diff ? 'the patch\'s file-diff-panel is open' : 'no diff panel with a removed row (did the edit chat run?)')
if (diff) {
  check('portal', 'diff.not-grayed', diff.filters.length === 0, diff.filters.join(' | ') || 'no filter above the panel')
  check('portal', 'diff.tints', diff.addTint && diff.remTint, `added ${diff.addTint}, removed ${diff.remTint}`)
  check('portal', 'diff.marks', diff.addMark && diff.remMark && diff.remEdge === 'dashed', `marks ${diff.addMark}/${diff.remMark}, removed edge ${diff.remEdge}`)
}
await shoot('portal', 'diff', panel)

// ── seed the live states; the slow-tools chat is left open ──
await send('Ask me which shell to check.'); await page.waitForTimeout(6000)
await send('Run the slow tools please.'); await page.waitForTimeout(9000)

for (const shell of shells) {
  if (shell !== 'portal') {
    await open(shell)
    await openChat(/slow tools/i, true)
  }
  // Visible, not just present: a turn opened mid-run can sit folded (rows at height 0).
  await unfold(() => [...document.querySelectorAll('[data-tool-row]')].some(t => t.getBoundingClientRect().height > 0 && t.querySelector('[data-slot="tool-glyph"] > [role="status"]')))
  await page.mouse.move(5, 880); await page.waitForTimeout(1500)

  // ── sidebar ──
  const side = await page.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g); return m ? (+m[0] * 0.2126 + +m[1] * 0.7152 + +m[2] * 0.0722) : 0 }
    const rows = [...document.querySelectorAll('.portal-session-row, [data-slot="sidebar"] .row-hover')].filter(r => r.getBoundingClientRect().height > 0)
    const isNeeds = r => !!r.querySelector('.portal-row-mark[data-state="needs-input"], [aria-label="Needs your input"]')
    const needs = rows.find(isNeeds)
    const working = rows.find(r => !isNeeds(r) && (r.querySelector('.portal-row-mark[data-state="working"]') || r.matches('[data-working="true"]')))
    const facts = r => {
      if (!r) return null
      const title = r.querySelector('[data-slot="session-title"], .hover-marquee-inner')
      const seg = r.querySelector('.portal-type-seg')
      const time = r.querySelector('time')
      const after = time && getComputedStyle(time, '::after')
      const before = getComputedStyle(r, '::before')
      return {
        title: (title?.textContent || '').trim().slice(0, 40), selected: r.getAttribute('aria-current') === 'page' || /ui-row-active-background/.test(r.className),
        titleAnim: title ? getComputedStyle(title).animationName : null,
        label: seg ? seg.textContent.trim() : after ? after.content : null,
        labelLum: seg ? lum(getComputedStyle(seg).color) : after ? lum(after.color) : null,
        labelWeight: seg ? getComputedStyle(seg).fontWeight : after?.fontWeight,
        labelBorder: seg ? getComputedStyle(seg).borderTopWidth : after?.borderTopWidth,
        fill: seg ? `${before.backgroundColor} op=${before.opacity}` : getComputedStyle(r).backgroundColor,
        timeAnim: after ? after.animationName : null
      }
    }
    return { needs: facts(needs), working: facts(working) }
  })
  const n = side.needs
  check(shell, 'sidebar.needs-row', n, n ? n.title : 'no needs-input row in the sidebar (a clarify waits a few minutes, then times out)')
  if (n) {
    check(shell, 'sidebar.needs-still', n.titleAnim === 'none' && (n.timeAnim === null || n.timeAnim === 'none'), `title ${n.titleAnim}, mark ${n.timeAnim}`)
    check(shell, 'sidebar.needs-tag', /Needs (you|input)/.test(n.label || '') && parseFloat(n.labelBorder) > 0 && +n.labelWeight >= 600, `${n.label} weight ${n.labelWeight} border ${n.labelBorder}`)
    check(shell, 'sidebar.needs-fill', n.selected || !/rgba\(0, 0, 0, 0\)|op=0$/.test(n.fill), n.selected ? 'selected (keeps its own fill)' : n.fill)
  }
  if (n && side.working && shell === 'portal') {
    check(shell, 'sidebar.working-quieter', side.working.labelLum < n.labelLum, `working "${side.working.label}" lum ${side.working.labelLum?.toFixed(0)} vs needs lum ${n.labelLum?.toFixed(0)}`)
  }
  await shoot(shell, 'sidebar', page.locator('[data-slot="sidebar"]').first())

  // ── live turn ──
  const live = await page.evaluate(() => {
    const lum = c => { const m = c.match(/[\d.]+/g); return m ? (+m[0] * 0.2126 + +m[1] * 0.7152 + +m[2] * 0.0722) : 0 }
    const ink = t => { const el = t.querySelector('[data-slot="tool-title"]'); const leaf = el && ([...el.querySelectorAll('*')].reverse().find(e => !e.children.length && e.textContent.trim()) || el); return leaf ? lum(getComputedStyle(leaf).color) : null }
    const rows = [...document.querySelectorAll('[data-tool-row]')].filter(t => t.getBoundingClientRect().height > 0)
    const running = rows.find(t => t.querySelector('[data-slot="tool-glyph"] > [role="status"]'))
    const done = rows.find(t => !t.querySelector('[data-slot="tool-glyph"] > [role="status"], .text-destructive, .text-ds-warning'))
    return { running: running && ink(running), done: done && ink(done), n: rows.length }
  })
  check(shell, 'live.running-brighter', live.running && live.done && live.running > live.done + 30, `running ${live.running?.toFixed(0)} vs finished ${live.done?.toFixed(0)} (${live.n} rows)`)
  await shoot(shell, 'live', page.locator('[data-tool-row]').first().locator('xpath=ancestor::*[@data-slot="aui_turn-pair"][1]'))

  // ── audit ──
  const audit = await page.evaluate(readFileSync(`${import.meta.dirname}/audit.js`, 'utf8'))
  check(shell, 'audit.no-stray-colour', audit.counts.colour === 0, `colour ${audit.counts.colour}, palette ${audit.counts.palette}${audit.colour[0] ? `; first stray: ${JSON.stringify(audit.colour[0])}` : ''}`)
}

await browser.close()
writeFileSync(`${SB}/shots/states-${label}.json`, JSON.stringify(results, null, 2))
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.shell.padEnd(7)} ${r.id.padEnd(26)} ${r.detail}`)
const failed = results.filter(r => !r.ok).length
console.log(`${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
