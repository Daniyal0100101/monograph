// Tool rows in the transcript and what Monograph's services module wrote on them.
(() => {
  const rows = [...document.querySelectorAll('[data-slot="tool-block"]')]
  const mgAttrs = e => [...e.attributes].filter(a => a.name.startsWith('data-mg') || a.name === 'data-tool-row').map(a => `${a.name}=${a.value.slice(0, 20)}`).join(' ')
  return {
    toolBlocks: rows.length,
    rows: rows.slice(0, 5).map(r => {
      const b = r.getBoundingClientRect()
      return { at: `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`, attrs: mgAttrs(r),
        marked: [...r.querySelectorAll('*')].filter(e => [...e.attributes].some(a => a.name.startsWith('data-mg'))).slice(0, 4).map(e => `${e.tagName.toLowerCase()} ${mgAttrs(e)}`),
        text: (r.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60) }
    }),
    anyToolish: [...new Set([...document.querySelectorAll('[data-slot*="tool"]')].map(e => e.dataset.slot))].slice(0, 20),
    svcMarks: document.querySelectorAll('[data-mg-svc-row], [data-mg-svc-head], [data-mg-tool-family]').length,
    // Every visible "Worked for" line, and whose it is (Monograph marks its own with data-mg-*).
    workedFor: [...document.querySelectorAll('body *')].filter(e => {
      if (![...e.childNodes].some(n => n.nodeType === 3 && /Worked for/.test(n.textContent))) return false
      const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0
    }).map(e => { const r = e.getBoundingClientRect(); const owner = e.closest('[data-slot]'); return `${e.tagName.toLowerCase()}.${(typeof e.className === 'string' ? e.className : '').split(/\s+/).slice(0, 2).join('.')} in ${owner?.dataset.slot || '-'} at ${Math.round(r.x)},${Math.round(r.y)} "${e.textContent.trim().slice(0, 30)}"` })
  }
})()
