// In-page audit for Monograph's design rules on whatever shell is showing.
// Returns: root attributes, every visible element painting a saturated colour
// (fill, text, border, gradient), every shadow, blur, and a sample of radii.
// Logos/identity marks are allowed colour: [data-mg-service], [data-mg-logo],
// img/svg inside model or service marks, agent orbs are reported separately.
// Colour in Monograph's soft palette (00-tokens.css: --mg-green, --mg-red,
// --mg-amber, --mg-blue, --mg-violet and their tints, matched by RGB) is meaning,
// not a leak: it is listed under `palette`, so `colour` stays the count of stray hues.
(() => {
  const hex = v => { const m = (v || '').trim().match(/^#([0-9a-f]{6})$/i); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255) : null }
  const rootStyle = getComputedStyle(document.documentElement)
  const palette = ['--mg-green', '--mg-red', '--mg-amber', '--mg-blue', '--mg-violet'].map(n => hex(rootStyle.getPropertyValue(n))).filter(Boolean)
  const parse = c => {
    if (!c) return null
    let m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/)
    if (m) return [+m[1] / 255, +m[2] / 255, +m[3] / 255, m[4] === undefined ? 1 : +m[4]]
    m = c.match(/color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)/)
    if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
    return null
  }
  const sat = c => {
    const p = parse(c); if (!p || p[3] < 0.05) return 0
    const mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2])
    return mx - mn // chroma, 0..1
  }
  const desc = e => {
    const slot = e.closest('[data-slot]')?.dataset.slot
    const cls = (e.className && typeof e.className === 'string') ? e.className.split(/\s+/).slice(0, 3).join('.') : ''
    return `${e.tagName.toLowerCase()}${e.dataset.slot ? `[slot=${e.dataset.slot}]` : ''}${cls ? '.' + cls : ''} in ${slot || '-'}`.slice(0, 140)
  }
  const allowed = e => !!e.closest('[data-mg-service],[data-mg-logo],[data-mg-model],[data-model-icon],.mg-logo,[data-bloub],.discovery-theme-swatch')
  // Hermes' brand chip: the glyph is a logo and keeps its colour; the tile behind it may not.
  const chip = e => e.closest('span.inline-grid.place-items-center[style*="background-color: color-mix"]')
  const inPalette = c => { const p = parse(c); return !!p && palette.some(q => Math.abs(q[0] - p[0]) < 0.013 && Math.abs(q[1] - p[1]) < 0.013 && Math.abs(q[2] - p[2]) < 0.013) }
  const issues = { colour: [], palette: [], gradient: [], shadow: [], blur: [], orb: [] }
  const seen = new Set()
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect()
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue
    const s = getComputedStyle(e)
    if (s.visibility === 'hidden' || s.opacity === '0') continue
    if (e.closest('[data-slot="agent-orb"]')) { if (e.dataset.slot === 'agent-orb') issues.orb.push(desc(e)); continue }
    if (allowed(e)) continue
    const checks = [['bg', s.backgroundColor], ['border', s.borderTopColor, s.borderTopWidth], ['text', s.color], ['outline', s.outlineColor, s.outlineWidth], ['fill', s.fill], ['stroke', s.stroke]]
    for (const [kind, c, w] of checks) {
      if (w !== undefined && parseFloat(w) === 0) continue
      if (kind === 'text' && !e.childNodes.length) continue
      if ((kind === 'fill' || kind === 'stroke') && !(e instanceof SVGElement)) continue
      if (kind !== 'bg' && chip(e)) continue
      const v = sat(c)
      if (v > 0.12) { const k = `${kind}|${c}|${desc(e)}`; if (!seen.has(k)) { seen.add(k); issues[inPalette(c) ? 'palette' : 'colour'].push({ kind, c, v: +v.toFixed(2), at: desc(e), x: Math.round(r.x), y: Math.round(r.y) }) } }
    }
    if (s.backgroundImage && s.backgroundImage !== 'none') {
      const g = s.backgroundImage
      const cols = g.match(/(rgba?\([^)]+\)|color\(srgb[^)]+\))/g) || []
      if (/url\(/.test(g) || cols.some(c => sat(c) > 0.12)) issues.gradient.push({ g: g.slice(0, 120), at: desc(e), x: Math.round(r.x), y: Math.round(r.y) })
    }
    if (s.boxShadow && s.boxShadow !== 'none' && !/^(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px,?\s*)+$/.test(s.boxShadow)) {
      const blurry = s.boxShadow.split(/,(?![^(]*\))/).some(p => { const n = p.match(/(-?[\d.]+)px/g) || []; return n.length >= 3 && parseFloat(n[2]) > 0 && !/rgba\([^)]*, 0\)/.test(p) })
      if (blurry) issues.shadow.push({ sh: s.boxShadow.slice(0, 90), at: desc(e) })
    }
    if ((s.backdropFilter && s.backdropFilter !== 'none') || (s.filter && /blur/.test(s.filter))) issues.blur.push({ f: s.backdropFilter + ' ' + s.filter, at: desc(e) })
  }
  const h = document.documentElement
  return {
    attrs: Object.fromEntries([...h.attributes].map(a => [a.name, a.value.slice(0, 60)])),
    counts: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, v.length])),
    ...issues
  }
})()
