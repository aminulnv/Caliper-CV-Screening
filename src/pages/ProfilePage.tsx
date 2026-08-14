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
  History,
  LockKeyhole,
  LogOut,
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
import { api, type BudgetStatus, type ProfileResponse } from '@/services/api'

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '—'
  return n.toLocaleString()
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatRelativeActive(dateStr: string): string {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return '—'
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return 'Last active today'
  if (diffDays === 1) return 'Last active yesterday'
  if (diffDays < 7) return `Last active ${diffDays} days ago`
  return `Last active ${formatDate(dateStr)}`
}

function formatUsd(amount: number): string {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  if (n === 0) return '$0.00'
  if (n < 0.01) return `$${n.toFixed(4)}`
  if (n < 1) return `$${n.toFixed(3)}`
  return `$${n.toFixed(2)}`
}

function formatPct(pct: number | null): string {
  if (pct == null) return '—'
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
  { key: 'cvs_processed', label: 'CVs processed', icon: FileText },
  { key: 'jobs_screened', label: 'Jobs screened', icon: BriefcaseBusiness },
  { key: 'activity_30d', label: 'Activity (30d)', icon: BarChart3 },
] as const

function ProfileStatCards({ stats }: { stats: ProfileResponse['stats'] | undefined }) {
  return (
    <div className="profile-stat-grid" aria-label="Profile statistics">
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
  const bullets = ['View jobs, runs, and results']
  if (canEdit) bullets.push('Run screenings and manage candidates')
  if (isAdmin) bullets.push('Manage workspace settings and team')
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
        title="AI credits"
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
              aria-label={`${pct ?? 0}% of credits used`}
            >
              <span className="profile-usage__ring-inner">
                <strong>{formatPct(pct)}</strong>
                <span>used</span>
              </span>
            </div>
          )}
          <div className="profile-usage__amounts">
            <span className="profile-usage__label">Spent this cycle</span>
            <strong>
              {formatUsd(usage.spent_usd)}
              {hasCap && <small> / {formatUsd(usage.budget_usd as number)}</small>}
            </strong>
            {hasCap && remaining != null ? (
              <span className="profile-usage__remaining">{formatUsd(remaining)} remaining</span>
            ) : (
              <span className="profile-usage__uncapped">Pay as you go · no internal cap</span>
            )}
          </div>
        </div>
        {usage.status === 'blocked' && (
          <p className="usage-budget__note usage-budget__note--bad">
            Credits exhausted. New screenings are blocked until an admin adds credits in Settings.
          </p>
        )}
        {usage.status === 'warn' && (
          <p className="usage-budget__note usage-budget__note--warn">
            You&apos;ve used {formatPct(usage.pct_used)} of your allocated credits — pace upcoming runs accordingly.
          </p>
        )}
        <Link to="/usage" className="profile-primary-link">
          <BarChart3 size={16} aria-hidden />
          View usage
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
          View-only access. You can browse jobs, screening runs, and results but cannot start new screenings.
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
        setError(e instanceof Error ? e.message : 'Failed to load profile')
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
        <PageLoading title="Profile" message="Loading your profile…" />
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
        subtitle="Manage your identity, access and workspace usage."
        actions={(
          <div className="profile-quick-links">
            <Link to="/activity" className="profile-quick-links__item">
              <History size={16} aria-hidden />
              Activity log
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
                <dd>{profile?.workspace.name ?? '—'}</dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{profile?.joined_at ? formatDate(profile.joined_at) : '—'}</dd>
              </div>
              <div>
                <dt>Last active</dt>
                <dd className="profile-meta-grid__active">
                  <span aria-hidden />
                  {profile?.last_seen_at ? formatRelativeActive(profile.last_seen_at).replace('Last active ', '') : '—'}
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

        <section className="card profile-panel profile-permissions">
          <ProfileCardHeading
            icon={UserRoundCheck}
            title="Permissions & access"
            subtitle={`Granted by your ${roleLabel} role`}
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
                      ? 'Browse screening data available to your workspace role.'
                      : item.startsWith('Run')
                        ? 'Start runs and manage candidates through the screening workflow.'
                        : 'Invite members, assign roles, and control workspace configuration.'}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="card profile-panel profile-activity">
          <ProfileCardHeading
            icon={Clock3}
            title="Recent activity"
            trailing={(
              <Link to="/activity" className="profile-text-link">
                View all <ChevronRight size={14} aria-hidden />
              </Link>
            )}
          />
          <div className="profile-panel__body profile-activity__body">
            <ActivityLogList
              entries={profile?.recent_activity ?? []}
              compact
              emptyMessage={canEdit
                ? 'Your screening runs, criteria changes, candidate decisions, and Recruitee syncs are recorded here automatically.'
                : 'Activity from shared runs and workspace events appears here when available.'}
            />
          </div>
        </section>
      </div>

      <aside className="profile-main__side" aria-label="Profile settings and usage">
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
                <span><strong>Settings</strong><small>Preferences and integrations</small></span>
                <ChevronRight size={17} aria-hidden />
              </Link>
            )}
            <Link to="/activity" className="profile-account-action">
              <span className="profile-account-action__icon"><History size={17} aria-hidden /></span>
              <span><strong>Activity log</strong><small>Full history of your actions</small></span>
              <ChevronRight size={17} aria-hidden />
            </Link>
            {canEdit && (
              <Link to="/usage" className="profile-account-action">
                <span className="profile-account-action__icon"><BarChart3 size={17} aria-hidden /></span>
                <span><strong>Usage</strong><small>Credits, runs and limits</small></span>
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
            <span><strong>Sign out</strong><small>End this session</small></span>
          </button>
          <p className="profile-account-actions__note">Profile details are managed by your Google account.</p>
        </section>

        <section className="card profile-panel profile-security">
          <ProfileCardHeading icon={LockKeyhole} title="Security" />
          <div className="profile-security__list">
            <div className="profile-security__item">
              <span className="profile-security__icon profile-security__icon--ok">
                <CheckCircle2 size={16} aria-hidden />
              </span>
              <span><strong>Sign-in security</strong><small>Managed by your Google account</small></span>
              <span className="profile-security__status">Protected</span>
            </div>
            <div className="profile-security__item">
              <span className="profile-security__icon">
                <Clock3 size={16} aria-hidden />
              </span>
              <span><strong>Current session</strong><small>This browser</small></span>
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
        title="Sign out?"
        message="Are you sure you want to sign out?"
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  )
}
