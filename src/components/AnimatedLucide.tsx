import type { LucideIcon, LucideProps } from 'lucide-react'

type AnimatedLucideProps = LucideProps & {
  icon: LucideIcon
  /** Maps to signature motion class, e.g. bell, search, briefcase */
  motionKey?: string
  animated?: boolean
}

/**
 * Wrap a raw Lucide component with Icons8-style accent + hover motion
 * (same system as Caliper `Icon` from ui.tsx).
 */
export function AnimatedLucide({
  icon: LucideIcon,
  motionKey = 'generic',
  animated = true,
  size = 16,
  strokeWidth = 1.5,
  className = '',
  style,
  ...rest
}: AnimatedLucideProps) {
  const px = typeof size === 'number' ? size : 16
  const live = animated !== false

  return (
    <span
      className={['ui-icon', live && 'ui-icon--live', `ui-icon--${motionKey}`, className]
        .filter(Boolean)
        .join(' ')}
      style={{ width: px, height: px, ...style }}
      data-icon={motionKey}
      aria-hidden
    >
      <LucideIcon
        size={size}
        strokeWidth={strokeWidth}
        absoluteStrokeWidth={px <= 18}
        aria-hidden
        {...rest}
      />
    </span>
  )
}
