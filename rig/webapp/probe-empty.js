// List what sits in the new-chat stage: slotted elements with text, their box and stacking.
(() => {
  const surface = document.querySelector('[data-chat-surface]') || document.body
  const out = []
  for (const e of surface.querySelectorAll('[data-slot], section, [class*="discovery"], [class*="mg-home"]')) {
    const r = e.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    const s = getComputedStyle(e)
    if (s.display === 'none' || s.visibility === 'hidden') continue
    const text = (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 50)
    if (!text) continue
    out.push({ slot: e.dataset.slot || '', cls: (typeof e.className === 'string' ? e.className : '').split(/\s+/).filter(c => /discovery|mg-|portal|intro|empty|check/.test(c)).slice(0, 3).join('.'),
      y: Math.round(r.y), h: Math.round(r.height), x: Math.round(r.x), w: Math.round(r.width), pos: s.position, text })
  }
  return out.filter(o => o.slot || o.cls).slice(0, 60)
})()
