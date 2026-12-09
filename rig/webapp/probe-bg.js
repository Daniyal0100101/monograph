(() => {
  const d = document.querySelector('[data-slot="composer-dock"]'); const a = getComputedStyle(d, '::after'); const b = getComputedStyle(d, '::before')
  const stage = d.closest('[data-chat-surface]'); const vp = document.querySelector('[data-slot="aui_thread-viewport"]')
  const bgOf = e => { for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)') return `${c} @${x.dataset.slot || x.tagName}` } return 'none' }
  return { after: { content: a.content, bg: a.backgroundColor, inset: a.inset, display: a.display }, before: { content: b.content.slice(0, 40), bg: b.backgroundColor, display: b.display },
    stageBg: bgOf(stage), viewportBg: bgOf(vp), landing: stage?.dataset.chatLanding, mgSurface: getComputedStyle(document.documentElement).getPropertyValue('--mg-surface') }
})()
