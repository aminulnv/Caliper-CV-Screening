/**
 * Left rail for the Activity page: always-visible type and people filters.
 *
 * These live in the rail rather than as a row of chips above the feed so the
 * counts stay readable and the feed itself carries no filter chrome.
 */
import { Btn, Icon } from '@/caliper/ui'
import {
  ACTIVITY_TYPE_FILTERS,
  type ActivityGroup,
  type ActivitySummary,
} from '@/lib/activity-analytics'
import { ActorAvatar } from '@/caliper/components/activity/ActorAvatar'

export function ActivityRail({
  summary,
  typeFilter,
  onTypeFilter,
  personFilter,
  onPersonFilter,
  showPeople,
  onRefresh,
}: {
  summary: ActivitySummary
  typeFilter: ActivityGroup | 'all'
  onTypeFilter: (value: ActivityGroup | 'all') => void
  /** Selected `ActivityPerson.id`, not a display name. */
  personFilter: string | null
  onPersonFilter: (value: string | null) => void
  showPeople: boolean
  onRefresh: () => void
}) {
  return (
    <aside className="activity-rail" aria-label="Activity Filters">
      <div className="activity-rail__head">
        <h1 className="activity-rail__title">Activity</h1>
        <p className="activity-rail__sub">
          {summary.total} event{summary.total === 1 ? '' : 's'}
          {summary.jobCount > 0 && ` · ${summary.jobCount} job${summary.jobCount === 1 ? '' : 's'}`}
        </p>
      </div>

      <nav className="activity-rail__group" aria-label="Filter by Type">
        <div className="activity-rail__label">Type</div>
        <ul className="activity-rail__list">
          {ACTIVITY_TYPE_FILTERS.map((filter) => {
            const count = summary.typeCounts[filter.value] ?? 0
            const active = typeFilter === filter.value
            const disabled = count === 0 && filter.value !== 'all'
            return (
              <li key={filter.value}>
                <button
                  type="button"
                  className={`activity-rail__item u-tone--${filter.tone}${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => onTypeFilter(filter.value)}
                >
                  {filter.value === 'all' ? (
                    <Icon name="list" size={12} aria-hidden />
                  ) : (
                    <span className="activity-rail__swatch" aria-hidden />
                  )}
                  <span className="activity-rail__item-label">{filter.label}</span>
                  <span className="activity-rail__count mono">{count}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {showPeople && summary.people.length > 0 && (
        <nav className="activity-rail__group" aria-label="Filter by Person">
          <div className="activity-rail__label">
            People active · {summary.people.length}
          </div>
          <ul className="activity-rail__list">
            {summary.people.map((person) => {
              const active = personFilter === person.id
              return (
                <li key={person.id}>
                  <button
                    type="button"
                    className={`activity-rail__item activity-rail__item--person${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onPersonFilter(active ? null : person.id)}
                  >
                    <ActorAvatar person={person} />
                    <span className="activity-rail__item-label">{person.name}</span>
                    <span className="activity-rail__count mono">{person.count}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
      )}

      <div className="activity-rail__foot">
        <Btn variant="ghost" size="sm" icon="history" onClick={onRefresh}>Refresh</Btn>
      </div>
    </aside>
  )
}
