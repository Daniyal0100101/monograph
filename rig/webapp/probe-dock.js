// Tree of the composer dock (depth 4): tag/slot/class, display, position, box.
(() => {
  const dock = document.querySelector('[data-slot="composer-dock"]')
  if (!dock) return ['no dock']
  const lines = []
  const walk = (e, d) => {
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e)
    const cls = (typeof e.className === 'string' ? e.className : '').split(/\s+/).filter(c => /mg-|portal|composer|dock|discovery/.test(c)).slice(0, 2).join('.')
    const attrs = [...e.attributes].filter(a => /^data-mg|^data-(slot|popped)/.test(a.name)).map(a => `${a.name}=${a.value.slice(0, 12)}`).join(' ')
    lines.push(`${'  '.repeat(d)}${e.tagName.toLowerCase()} ${cls} [${attrs}] disp=${s.display} pos=${s.position} y=${Math.round(r.y)} h=${Math.round(r.height)} top=${s.top} bottom=${s.bottom} transform=${s.transform === 'none' ? '-' : s.transform.slice(0, 30)}`)
    if (d < 4) for (const c of e.children) walk(c, d + 1)
  }
  walk(dock, 0)
  return lines.slice(0, 70)
})()
