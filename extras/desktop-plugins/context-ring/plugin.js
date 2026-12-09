/**
 * context-ring — a tiny ring next to the send button that fills as the
 * context window fills. Hover shows exact usage, e.g. "400k / 1M · 40%".
 *
 * Three levels. Below 75% the ring is the text colour and says nothing more.
 * From 75% it is the palette's amber (Monograph's --mg-amber) at full strength
 * and the tooltip says the window is filling up; from 90% it is red, its
 * stroke is heavier and a dot sits in its middle, and the tooltip says to
 * compact or start a new chat. Each level reads without the hue (stroke, dot,
 * words); outside Monograph the fallbacks are a plain amber and red.
 */
import { host, Tip, useValue } from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'context-ring'
const WARN_AT = 75
const CRITICAL_AT = 90

function fmt(n) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1e6) return `${+(n / 1e6).toFixed(n % 1e6 === 0 ? 0 : 2)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(Math.round(n))
}

function contextLevel(pct) {
  if (pct >= CRITICAL_AT) return 'critical'
  if (pct >= WARN_AT) return 'warn'
  return 'ok'
}

const LEVEL = {
  ok: { color: 'currentColor', opacity: 0.85, arc: 0.9, track: 0.18, stroke: 1.6, note: '' },
  warn: { color: 'var(--mg-amber, #e8bb6c)', opacity: 1, arc: 1, track: 0.28, stroke: 1.6, note: ' · filling up' },
  critical: { color: 'var(--mg-red, #ec8b8f)', opacity: 1, arc: 1, track: 0.32, stroke: 2.2, note: ' · nearly full: compact or start a new chat' }
}

function ContextRing() {
  const usage = useValue(host.state.focusedUsage)
  const used = Number(usage?.context_used) || 0
  const max = Number(usage?.context_max) || 0
  const pct = max > 0 ? Math.min(100, (used / max) * 100) : Number(usage?.context_percent) || 0
  const level = contextLevel(pct)
  const look = LEVEL[level]

  const size = 13
  const r = (size - look.stroke) / 2
  const c = 2 * Math.PI * r
  const label = max > 0
    ? `${fmt(used)} / ${fmt(max)} · ${Math.round(pct)}%${usage?.context_estimated ? ' (est.)' : ''}${look.note}`
    : 'Context: no data yet'

  const rings = [
    jsx('circle', {
      cx: size / 2, cy: size / 2, r,
      fill: 'none',
      stroke: look.color,
      strokeOpacity: look.track,
      strokeWidth: look.stroke
    }, 'track'),
    jsx('circle', {
      cx: size / 2, cy: size / 2, r,
      fill: 'none',
      stroke: look.color,
      strokeOpacity: look.arc,
      strokeWidth: look.stroke,
      strokeLinecap: 'round',
      strokeDasharray: c,
      strokeDashoffset: c * (1 - pct / 100),
      style: { transition: 'stroke-dashoffset .4s ease, stroke .2s ease' }
    }, 'arc')
  ]

  if (level === 'critical') {
    rings.push(jsx('circle', { cx: size / 2, cy: size / 2, r: 1.6, fill: look.color }, 'dot'))
  }

  return jsx(Tip, {
    label,
    side: 'top',
    children: jsx('span', {
      'aria-label': `Context window ${label}`,
      role: 'img',
      'data-slot': 'context-ring',
      'data-level': level,
      style: {
        display: 'inline-grid',
        placeItems: 'center',
        width: '13px',
        height: 'var(--composer-control-size, 28px)',
        margin: '0 8px 0 2px',
        flexShrink: 0,
        cursor: 'default',
        opacity: look.opacity
      },
      children: jsxs('svg', {
        width: size,
        height: size,
        viewBox: `0 0 ${size} ${size}`,
        style: { transform: 'rotate(-90deg)' },
        children: rings
      })
    })
  })
}

export default {
  id: ID,
  name: 'Context Ring',
  register(ctx) {
    ctx.register({ id: 'ring', area: 'composer.actions', order: 1000, render: () => jsx(ContextRing, {}) })
  }
}
