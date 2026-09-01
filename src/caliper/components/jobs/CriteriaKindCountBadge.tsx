// @ts-nocheck
import React from 'react'

const CRITERIA_KIND_BADGE_BG = {
  must: 'var(--ok-soft)',
  nice: 'var(--warn-soft)',
  flag: 'var(--bad-soft)',
}

const CRITERIA_KIND_BADGE_INK = {
  must: 'var(--ok-ink)',
  nice: 'var(--warn-ink)',
  flag: 'var(--bad-ink)',
}

const CRITERIA_KIND_BADGE_LABEL = {
  must: 'Must-Have',
  nice: 'Nice-to-Have',
  flag: 'Red Flag',
}

export function CriteriaKindCountBadge({ count, kind }) {
  if (count <= 0) return null
  const bg = CRITERIA_KIND_BADGE_BG[kind] || 'var(--line)'
  const ink = CRITERIA_KIND_BADGE_INK[kind] || 'var(--muted)'
  const kindLabel = CRITERIA_KIND_BADGE_LABEL[kind] || 'Criteria'
  const label = `${count} ${kindLabel}${count === 1 ? '' : 's'}`
  return (
    <span
      className="mono criteria-kind-count-badge"
      role="img"
      aria-label={label}
      title={label}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 9999,
        background: bg,
        color: ink,
        fontWeight: 700,
        lineHeight: 1,
        boxSizing: 'border-box',
      }}
    >
      {count}
    </span>
  )
}
