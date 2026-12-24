// Text under 4.5:1 on the ground it is drawn on (WCAG AA, body size). Runs in the page.
// Skipped: disabled and hidden parts, faded parents, thumbnails, and text over an image.
(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const x = cv.getContext('2d', { willReadFrequently: true })
  const rgba = c => { x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  const over = (t, u) => [0, 1, 2].map(i => t[i] * t[3] + u[i] * (1 - t[3]))
  const out = new Map()
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) continue
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || s.visibility !== 'visible' || !parseFloat(s.fontSize)) continue
    if (e.closest('[disabled],[aria-disabled="true"],[aria-hidden="true"],[class*="thumb"],.sr-only')) continue
    const stack = []; let skip = false
    for (let p = e; p; p = p.parentElement) {
      const q = getComputedStyle(p)
      if (+q.opacity < 0.99 || (/url\(/.test(q.backgroundImage) && p !== document.body)) { skip = true; break }
      const c = rgba(q.backgroundColor); if (c[3]) stack.push(c); if (c[3] > 0.99) break
    }
    const ink = rgba(s.color)
    if (skip || ink[3] < 0.02) continue
    let g = [20, 20, 21]; for (const c of stack.reverse()) g = over(c, g)
    const a = lum(over(ink, g)) + 0.05, b = lum(g) + 0.05, k = Math.max(a, b) / Math.min(a, b)
    if (k < 4.5) { const w = `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(/\s+/).slice(0, 4).join('.')}`; const y = `${k.toFixed(2)}|${w}`; if (!out.has(y)) out.set(y, { ratio: +k.toFixed(2), text: e.textContent.trim().slice(0, 30), at: w, color: s.color, ground: g.map(Math.round).join(',') }) }
  }
  return [...out.values()].sort((m, n) => m.ratio - n.ratio)
})()
