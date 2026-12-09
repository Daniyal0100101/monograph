// Where the surfaces tool sits in the DOM and why it is not on screen.
(() => {
  const el = document.querySelector('[data-tour="mg-surfaces"]')
  if (!el) return ['no surfaces tool']
  const lines = []
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const s = getComputedStyle(e); const r = e.getBoundingClientRect()
    const cls = (typeof e.className === 'string' ? e.className : '').split(/\s+/).slice(0, 3).join('.')
    lines.push(`${e.tagName.toLowerCase()} slot=${e.dataset.slot || ''} ${cls} disp=${s.display} vis=${s.visibility} op=${s.opacity} ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`)
  }
  // Portal's chat-bar cluster contents
  const bar = document.querySelector('[data-slot="portal-chat-bar-tools"]')
  lines.push('--- chat bar tools: ' + (bar ? [...bar.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 30)).join(' | ') : 'none'))
  return lines.slice(0, 30)
})()
