import React from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Globe,
  Activity,
  LockKeyhole,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react'
import { Badge, PageError, PageHeader, PageLoading } from '@/caliper/ui'
import { ActivityLogList } from '@/caliper/components/ActivityLogList'
import { AppearanceCard } from '@/components/AppearanceCard'
import { ConfirmModal } from '@/components/ConfirmModal'
import { useAuth } from '@/contexts/AuthContext'
import { creditsStatusLabel } from '@/lib/credits-display'
import { labelForRole } from '@/lib/roles'
import { api, type BudgetStatus, type ProfileResponse, type TalentInsights } from '@/services/api'
import {
  formatAvgResults,
  formatZeroResultRate,
  talentInsightsState,
  talentSearchHref,
} from '@/lib/talent-insights-display'

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '-'
  return n.toLocaleString()
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatRelativeActive(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '-'
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return 'Last Active Today'
  if (diffDays === 1) return 'Last Active Yesterday'
  if (diffDays < 7) return `Last Active ${diffDays} Days Ago`
  return `Last Active ${formatDate(dateStr)}`
}

function formatUsd(amount: number): string {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '-'
  if (n === 0) return '$0.00'
  if (n < 0.01) return `$${n.toFixed(4)}`
  if (n < 1) return `$${n.toFixed(3)}`
  return `$${n.toFixed(2)}`
}

function formatPct(pct: number | null): string {
  if (pct == null) return '-'
  return `${pct}%`
}

function initialsFor(name: string, email?: string): string {
  return (name || email || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?'
}

function ProfileAvatar({
  name,
  email,
  avatarUrl,
}: {
  name: string
  email?: string
  avatarUrl: string | null
}) {
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => setFailed(false), [avatarUrl])

  return (
    <div className="profile-avatar">
      {avatarUrl && !failed ? (
        <img
          src={avatarUrl}
          alt=""
          className="profile-avatar__image"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="profile-avatar__fallback" aria-hidden>
          {initialsFor(name, email)}
        </span>
      )}
      <span className="profile-avatar__status" aria-label="Active" />
    </div>
  )
}

const PROFILE_STATS = [
  { key: 'screenings', label: 'Screenings', icon: Sparkles },
  { key: 'cvs_processed', label: 'CVs Processed', icon: FileText },
  { key: 'jobs_screened', label: 'Jobs Screened', icon: BriefcaseBusiness },
  { key: 'activity_30d', label: 'Activity (30d)', icon: BarChart3 },
  { key: 'talent_searches_30d', label: 'Talent Searches', icon: Search },
  { key: 'internet_profiles_30d', label: 'Internet Profiles', icon: Globe },
] as const

function ProfileStatCards({ stats }: { stats: ProfileResponse['stats'] | undefined }) {
  return (
    <div className="profile-stat-grid" aria-label="Profile Statistics">
      {PROFILE_STATS.map(({ key, label, icon: StatIcon }) => (
        <div className="profile-stat-card" key={key}>
          <span className="profile-stat-card__icon" aria-hidden>
            <StatIcon size={17} strokeWidth={1.8} />
          </span>
          <strong className="profile-stat-card__value">{formatCount(stats?.[key] ?? 0)}</strong>
          <span className="profile-stat-card__label">{label}</span>
        </div>
      ))}
    </div>
  )
}

function TalentInsightsCard({
  talent,
  canEdit,
}: {
  talent: TalentInsights | undefined
  canEdit: boolean
}) {
  const state = talentInsightsState(talent)
  const pipeline = talent?.pipeline
  const showSearchMetrics = !state.searchDisabled
  const canOpenSearch = canEdit && talent?.cv_search_enabled

  return (
    <section className="card profile-panel profile-talent">
      <ProfileCardHeading
        icon={Search}
        title="Talent Insights"
        subtitle="Last 30 Days from Talent Search and Internet Discovery"
        trailing={canOpenSearch ? (
          <Link to="/talent-search" className="profile-text-link">
            Search CVs <ChevronRight size={14} aria-hidden />
          </Link>
        ) : undefined}
      />
      <div className="profile-panel__body profile-talent__body">
        {showSearchMetrics ? (
          <div className="profile-talent__metrics" aria-label="Talent Search Metrics">
            <div className="profile-talent__metric">
              <span>Searches</span>
              <strong>{formatCount(talent?.searches_30d ?? 0)}</strong>
            </div>
            <div className="profile-talent__metric">
              <span>Avg Matches</span>
              <strong>{formatAvgResults(talent?.avg_results ?? null)}</strong>
            </div>
            <div className="profile-talent__metric">
              <span>Zero-Result Rate</span>
              <strong>{formatZeroResultRate(talent?.zero_result_rate ?? null)}</strong>
            </div>
          </div>
        ) : (
          <p className="profile-talent__note">{state.searchMessage}</p>
        )}

        {showSearchMetrics && !state.searchEmpty && talent?.recent_queries.length ? (
          <div className="profile-talent__queries">
            <div className="profile-talent__section-label">Recent Queries</div>
            <ul className="profile-talent__query-list">
              {talent.recent_queries.map((row) => (
                <li key={`${row.at}-${row.query}`}>
                  {canOpenSearch ? (
                    <Link to={talentSearchHref(row.query)} className="profile-talent__query">
                      <span className="profile-talent__query-text">{row.query}</span>
                      <span className="profile-talent__query-count">
                        {row.result_count} match{row.result_count === 1 ? '' : 'es'}
                      </span>
                    </Link>
                  ) : (
                    <span className="profile-talent__query profile-talent__query--static">
                      <span className="profile-talent__query-text">{row.query}</span>
                      <span className="profile-talent__query-count">
                        {row.result_count} match{row.result_count === 1 ? '' : 'es'}
                      </span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ) : showSearchMetrics && state.searchEmpty ? (
          <p className="profile-talent__note">{state.searchMessage}</p>
        ) : null}

        <div className="profile-talent__internet">
          <div className="profile-talent__section-label">Internet Talent</div>
          {state.internetEmpty ? (
            <p className="profile-talent__note">{state.internetMessage}</p>
          ) : (
            <>
              <p className="profile-talent__internet-summary">
                {formatCount(talent?.internet_discoveries_30d ?? 0)} Discover
                {(talent?.internet_discoveries_30d ?? 0) === 1 ? 'y' : 'ies'}
                {' · '}
                {formatCount(talent?.internet_profiles_30d ?? 0)} Profiles Found
              </p>
              <div className="profile-talent__pipeline" aria-label="Internet Talent Pipeline">
                <span className="profile-talent__chip">
                  Watch <strong>{pipeline?.watching ?? 0}</strong>
                </span>
                <span className="profile-talent__chip">
                  Interested <strong>{pipeline?.interested ?? 0}</strong>
                </span>
                <span className="profile-talent__chip">
                  Reach Out <strong>{pipeline?.reach_out ?? 0}</strong>
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function ProfileCardHeading({
  icon: HeadingIcon,
  title,
  subtitle,
  trailing,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
  trailing?: React.ReactNode
}) {
  return (
    <div className="profile-card-heading">
      <span className="profile-card-heading__icon" aria-hidden>
        <HeadingIcon size={18} strokeWidth={1.8} />
      </span>
      <span className="profile-card-heading__copy">
        <strong>{title}</strong>
        {subtitle && <span>{subtitle}</span>}
      </span>
      {trailing && <span className="profile-card-heading__trailing">{trailing}</span>}
    </div>
  )
}

function statusTone(status: BudgetStatus): string {
  if (status === 'blocked') return 'bad'
  if (status === 'warn') return 'warn'
  if (status === 'unlimited') return 'ghost'
  return 'ok'
}

function statusLabel(status: BudgetStatus): string {
  return creditsStatusLabel(status)
}

function usagePct(spent: number, budget: number | null): number | null {
  if (budget == null || budget <= 0) return null
  return Math.min(100, Math.round((spent / budget) * 1000) / 10)
}

function budgetRemaining(spent: number, budget: number | null): number | null {
  if (budget == null || budget <= 0) return null
  return Math.max(0, budget - spent)
}

function permissionBullets(role: string | null, isAdmin: boolean, canEdit: boolean): string[] {
  const bullets = ['View Jobs, Runs, and Results']
  if (canEdit) bullets.push('Run Screenings and Manage Candidates')
  if (isAdmin) bullets.push('Manage Workspace Settings and Team')
  if (!role) return bullets
  return bullets
}

function ProfileUsageCard({ usage }: { usage: ProfileResponse['usage'] }) {
  if (!usage) return null

  const remaining = usage.remaining_usd ?? budgetRemaining(usage.spent_usd, usage.budget_usd)
  const hasCap = usage.budget_usd != null && usage.budget_usd > 0
  const pct = usagePct(usage.spent_usd, usage.budget_usd)
  const ringColor =
    usage.status === 'blocked'
      ? 'var(--bad)'
      : usage.status === 'warn'
        ? 'var(--warn-ink)'
        : 'var(--brand-primary)'

  return (
    <section className={`card profile-panel profile-usage${usage.status === 'blocked' ? ' usage-budget--blocked' : ''}`}>
      <ProfileCardHeading
        icon={Sparkles}
        title="AI Credits"
        trailing={<Badge tone={statusTone(usage.status)} dot={false}>{statusLabel(usage.status)}</Badge>}
      />
      <div className="profile-panel__body">
        <div className={`profile-usage__summary${hasCap ? '' : ' profile-usage__summary--uncapped'}`}>
          {hasCap && (
            <div
              className="profile-usage__ring"
              style={{
                background: `conic-gradient(${ringColor} 0 ${pct ?? 0}%, var(--bg-sunk) ${pct ?? 0}% 100%)`,
              }}
              role="img"
              aria-label={`${pct ?? 0}% of Credits Used`}
            >
              <span className="profile-usage__ring-inner">
                <strong>{formatPct(pct)}</strong>
                <span>Used</span>
              </span>
            </div>
          )}
          <div className="profile-usage__amounts">
            <span className="profile-usage__label">Spent This Cycle</span>
            <strong>
              {formatUsd(usage.spent_usd)}
              {hasCap && <small> / {formatUsd(usage.budget_usd as number)}</small>}
            </strong>
            {hasCap && remaining != null ? (
              <span className="profile-usage__remaining">{formatUsd(remaining)} Remaining</span>
            ) : (
              <span className="profile-usage__uncapped">Pay as You Go · No Internal Cap</span>
            )}
          </div>
        </div>
        {usage.status === 'blocked' && (
          <p className="usage-budget__note usage-budget__note--bad">
            Credits Exhausted. New Screenings Are Blocked Until an Admin Adds Credits in Settings.
          </p>
        )}
        {usage.status === 'warn' && (
          <p className="usage-budget__note usage-budget__note--warn">
            You&apos;ve Used {formatPct(usage.pct_used)} of Your Allocated Credits. Pace Upcoming Runs Accordingly.
          </p>
        )}
        <Link to="/usage" className="profile-primary-link">
          <BarChart3 size={16} aria-hidden />
          View Usage
        </Link>
      </div>
    </section>
  )
}

function ViewerAccessCard() {
  return (
    <section className="card profile-panel profile-perms-card">
      <ProfileCardHeading icon={UserRoundCheck} title="Access" />
      <div className="profile-panel__body">
        <p className="profile-perms-card__lead muted">
          View-Only Access. You Can Browse Jobs, Screening Runs, and Results but Cannot Start New Screenings.
        </p>
      </div>
    </section>
  )
}

export default function ProfilePage() {
  const { user, displayName, avatarUrl, role, canEdit, isAdmin, signOut } = useAuth()
  const [profile, setProfile] = React.useState<ProfileResponse | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const [showSignOutConfirm, setShowSignOutConfirm] = React.useState(false)

  const load = React.useCallback(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    api.me
      .getProfile()
      .then((data) => {
        if (cancelled) return
        setProfile(data)
      })
      .catch((e) => {
        if (cancelled) return
        setError(e instanceof Error ? e.message : 'Failed to Load Profile')
        setProfile(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  React.useEffect(() => load(), [load])

  if (loading) {
    return (
      <div className="page profile-page">
        <PageLoading title="Profile" message="Loading Your Profile…" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="page profile-page">
        <PageError message={error} onRetry={load} />
      </div>
    )
  }

  const stats = profile?.stats
  const bullets = permissionBullets(role, isAdmin, canEdit)
  const roleLabel = role ? labelForRole(role) : 'Member'

  return (
    <div className="page profile-page">
      <PageHeader
        eyebrow="Account"
        title="Profile"
        subtitle="Manage Your Identity, Access and Workspace Usage."
        actions={(
          <div className="profile-quick-links">
            <Link to="/activity" className="profile-quick-links__item">
              <Activity size={16} aria-hidden />
              Activity Log
            </Link>
            {canEdit && (
              <Link to="/usage" className="profile-quick-links__item">
                <BarChart3 size={16} aria-hidden />
                Usage
              </Link>
            )}
            {isAdmin && (
              <Link to="/settings" className="profile-quick-links__item profile-quick-links__item--primary">
                <Settings size={16} aria-hidden />
                Settings
              </Link>
            )}
          </div>
        )}
      />

      <div className="profile-main">
      <div className="profile-main__primary">
        <section className="card profile-identity">
          <div className="profile-identity__glow" aria-hidden />
          <div className="profile-identity__body">
            <div className="profile-identity__header">
              <ProfileAvatar name={displayName} email={user?.email} avatarUrl={avatarUrl} />
              <div className="profile-identity__copy">
                <div className="profile-identity__name-row">
                  <h2 className="profile-identity__name">{displayName || user?.email || 'User'}</h2>
                  <span className="profile-role-badge">
                    <ShieldCheck size={13} aria-hidden />
                    {roleLabel}
                  </span>
                </div>
                <p className="profile-identity__email">{user?.email}</p>
              </div>
            </div>

            <dl className="profile-meta-grid">
              <div>
                <dt>Workspace</dt>
                <dd>{profile?.workspace.name ?? '-'}</dd>
              </div>
              <div>
                <dt>Member Since</dt>
                <dd>{profile?.joined_at ? formatDate(profile.joined_at) : '-'}</dd>
              </div>
              <div>
                <dt>Last Active</dt>
                <dd className="profile-meta-grid__active">
                  <span aria-hidden />
                  {profile?.last_seen_at ? formatRelativeActive(profile.last_seen_at).replace('Last Active ', '') : '-'}
                </dd>
              </div>
              <div>
                <dt>Sign-in</dt>
                <dd className="profile-meta-grid__signin">
                  <span className="profile-google-mark" aria-hidden>G</span>
                  Google
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <ProfileStatCards stats={stats} />

        <TalentInsightsCard talent={profile?.talent} canEdit={canEdit} />

        <section className="card profile-panel profile-permissions">
          <ProfileCardHeading
            icon={UserRoundCheck}
            title="Permissions & Access"
            subtitle={`Granted by Your ${roleLabel} Role`}
            trailing={<span className="profile-role-badge">{roleLabel}</span>}
          />
          <div className="profile-permissions__list">
            {bullets.map((item) => (
              <div className="profile-permission" key={item}>
                <span className="profile-permission__check" aria-hidden>
                  <Check size={13} strokeWidth={2.6} />
                </span>
                <span>
                  <strong>{item}</strong>
                  <small>
                    {item.startsWith('View')
                      ? 'Browse Screening Data Available to Your Workspace Role.'
                      : item.startsWith('Run')
                        ? 'Start Runs and Manage Candidates Through the Screening Workflow.'
                        : 'Invite Members, Assign Roles, and Control Workspace Configuration.'}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="card profile-panel profile-activity">
          <ProfileCardHeading
            icon={Clock3}
            title="Recent Activity"
            trailing={(
              <Link to="/activity" className="profile-text-link">
                View All <ChevronRight size={14} aria-hidden />
              </Link>
            )}
          />
          <div className="profile-panel__body profile-activity__body">
            <ActivityLogList
              entries={profile?.recent_activity ?? []}
              compact
              emptyMessage={canEdit
                ? 'Your Screening Runs, Talent Searches, Candidate Decisions, and Recruitee Syncs Are Recorded Here Automatically.'
                : 'Activity from Shared Runs and Workspace Events Appears Here When Available.'}
            />
          </div>
        </section>
      </div>

      <aside className="profile-main__side" aria-label="Profile Settings and Usage">
        {canEdit && profile?.usage ? (
          <ProfileUsageCard usage={profile.usage} />
        ) : (
          <ViewerAccessCard />
        )}

        <AppearanceCard />

        <section className="card profile-panel profile-account-actions">
          <div className="profile-account-actions__label">Account</div>
          <div className="profile-account-actions__list">
            {isAdmin && (
              <Link to="/settings" className="profile-account-action">
                <span className="profile-account-action__icon"><Settings size={17} aria-hidden /></span>
                <span><strong>Settings</strong><small>Preferences and Integrations</small></span>
                <ChevronRight size={17} aria-hidden />
              </Link>
            )}
            <Link to="/activity" className="profile-account-action">
              <span className="profile-account-action__icon"><Activity size={17} aria-hidden /></span>
              <span><strong>Activity Log</strong><small>Full History of Your Actions</small></span>
              <ChevronRight size={17} aria-hidden />
            </Link>
            {canEdit && (
              <Link to="/usage" className="profile-account-action">
                <span className="profile-account-action__icon"><BarChart3 size={17} aria-hidden /></span>
                <span><strong>Usage</strong><small>Credits, Runs and Limits</small></span>
                <ChevronRight size={17} aria-hidden />
              </Link>
            )}
          </div>
          <div className="profile-account-actions__divider" />
          <button
            type="button"
            className="profile-account-action profile-account-action--danger"
            onClick={() => setShowSignOutConfirm(true)}
          >
            <span className="profile-account-action__icon"><LogOut size={17} aria-hidden /></span>
            <span><strong>Sign Out</strong><small>End This Session</small></span>
          </button>
          <p className="profile-account-actions__note">Profile Details Are Managed by Your Google Account.</p>
        </section>

        <section className="card profile-panel profile-security">
          <ProfileCardHeading icon={LockKeyhole} title="Security" />
          <div className="profile-security__list">
            <div className="profile-security__item">
              <span className="profile-security__icon profile-security__icon--ok">
                <CheckCircle2 size={16} aria-hidden />
              </span>
              <span><strong>Sign-In Security</strong><small>Managed by Your Google Account</small></span>
              <span className="profile-security__status">Protected</span>
            </div>
            <div className="profile-security__item">
              <span className="profile-security__icon">
                <Clock3 size={16} aria-hidden />
              </span>
              <span><strong>Current Session</strong><small>This Browser</small></span>
            </div>
          </div>
        </section>
      </aside>
      </div>

      <ConfirmModal
        open={showSignOutConfirm}
        onClose={() => setShowSignOutConfirm(false)}
        onConfirm={() => {
          setShowSignOutConfirm(false)
          void signOut()
        }}
        title="Sign Out?"
        message="Are You Sure You Want to Sign Out?"
        confirmLabel="Sign Out"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  )
}
