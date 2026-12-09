// Which Monograph features are present and visible on the page as loaded.
// Each entry: [name, selector]; reports count and whether any match is visible.
(() => {
  const features = [
    ['surfaces button (titlebar tool)', '[data-tour="mg-surfaces"]'],
    ['approval chip (composer leading)', '.mg-chip'],
    ['model logos in sidebar rows', '[data-slot="sidebar"] .mg-logo, [data-slot="session-row-leading"] .mg-logo'],
    ['service logos on tool rows', '[data-mg-service]'],
    ['home', '.mg-home'],
    ['agent panel pane', '[data-pane-id*="monograph"], [data-mg-agent-panel], .mg-agent'],
    ['corner row (12-corner.css)', '[data-mg-corner], .mg-corner'],
    ['Hermes status bar', '[data-slot="portal-status-bar"], [data-portal-status-bar] footer, .portal-status-bar'],
    ['Hermes global nav', '[data-slot="global-nav"]'],
    ['Hermes sessions sidebar', '[data-slot="sidebar"]'],
    ['Hermes chat bar tools', '[data-slot="portal-chat-bar-tools"]'],
    ['Hermes side panel toggle', '[data-slot="portal-side-panel-toggle"]'],
    ['Hermes tab strip', '[data-slot="pane-tab"]'],
    ['Hermes usage offer', '[data-slot="usage-stats-offer"]']
  ]
  const vis = e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' }
  const out = {}
  for (const [name, sel] of features) {
    const all = [...document.querySelectorAll(sel)]
    const shown = all.filter(vis)
    const r = shown[0]?.getBoundingClientRect()
    out[name] = { count: all.length, visible: shown.length, at: r ? `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}` : '' }
  }
  // Root state the plugin writes
  out.rootMg = Object.fromEntries([...document.documentElement.attributes].filter(a => a.name.startsWith('data-mg')).map(a => [a.name, a.value.slice(0, 40)]))
  // Rules from Monograph's stylesheet that match nothing on this page (stale on this shell)
  const style = [...document.querySelectorAll('style')].find(s => s.textContent.includes('--mg-canvas'))
  let total = 0, dead = 0; const deadSamples = []
  if (style?.sheet) {
    const walk = rules => { for (const r of rules) {
      if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue }
      if (!r.selectorText) continue
      total++
      let sel = r.selectorText.replace(/::?(before|after|placeholder|marker|selection|-webkit-[a-z-]+)/g, '').replace(/:(hover|focus|focus-visible|focus-within|active|disabled|checked)/g, '')
      try { if (!document.querySelector(sel || '*')) { dead++; if (deadSamples.length < 400) deadSamples.push(r.selectorText.slice(0, 140)) } } catch { }
    } }
    walk(style.sheet.cssRules)
  }
  out.css = { rules: total, matchingNothing: dead }
  out.deadSamples = deadSamples
  return out
})()
