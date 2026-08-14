/**
 * Avatar for an activity actor, degrading photo -> initials -> system icon.
 *
 * Google-hosted photos 403 when a referrer is sent, and any host can go stale,
 * so a load failure has to fall back rather than leave a broken image.
 */
import { useEffect, useState } from 'react'
import { Icon } from '@/caliper/ui'
import type { ActivityPerson } from '@/lib/activity-analytics'

export function ActorAvatar({
  person,
  className = '',
}: {
  person: ActivityPerson
  className?: string
}) {
  const [failed, setFailed] = useState(false)

  useEffect(() => setFailed(false), [person.avatarUrl])

  const classes = `activity-avatar${className ? ` ${className}` : ''}`

  if (person.isSystem) {
    return (
      <span className={`${classes} activity-avatar--system`} aria-hidden>
        <Icon name="bot" size={13} />
      </span>
    )
  }

  if (person.avatarUrl && !failed) {
    return (
      <img
        className={`${classes} activity-avatar--photo`}
        src={person.avatarUrl}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <span className={classes} aria-hidden>
      {person.initials}
    </span>
  )
}
