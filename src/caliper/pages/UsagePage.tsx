// @ts-nocheck
import React from 'react'
import { Link } from 'react-router-dom'
import { Badge, Btn, Icon, PageLoading, PageError } from '@/caliper/ui'
import { api } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { labelForRole } from '@/lib/roles'
import { creditsStatusLabel } from '@/lib/credits-display'
import { formatMonthLabel, formatMonthShort, formatUsd } from '@/lib/usage-format'
import {
  burnForecast,
  calendarMonth,
  hasAnyUsage,
  latestActiveMonth,
  monthOverMonth,
  peakMonth,
  rollupSplit,
  runningBalance,
  sortMonthlyAscending,
} from '@/lib/usage-analytics'
import {
  UsageDeck,
  UsageGuide,
  UsageMasthead,
  UsageMomentum,
  UsageStatRail,
  UsageTeamHeat,
  buildFeatureToneMap,
  featureSegments,
} from '@/caliper/components/usage/UsageOverview'
import {
  UsageActivityRow,
  UsageForecastRow,
} from '@/caliper/components/usage/UsageForecastPanels'
import { UsageStatement } from '@/caliper/components/usage/UsageStatementPanels'

function statusTone(status) {
  if (status === 'blocked') return 'bad';
  if (status === 'warn') return 'warn';
  if (status === 'unlimited') return 'ghost';
  return 'ok';
}

function memberRemaining(entry) {
  if (entry.remaining_usd != null) return entry.remaining_usd;
  if (entry.budget_usd == null || entry.budget_usd <= 0) return null;
  return Math.max(0, entry.budget_usd - entry.spent_usd);
}

function memberFraction(entry) {
  if (entry.budget_usd == null || entry.budget_usd <= 0) return null;
  return Math.min(1, Math.max(0, entry.spent_usd / entry.budget_usd));
}

function ringTone(fraction, status) {
  if (status === 'blocked') return 'bad';
  if (status === 'warn') return 'warn';
  if (fraction == null) return 'neutral';
  if (fraction > 0.85) return 'bad';
  if (fraction > 0.6) return 'warn';
  if (fraction === 0) return 'neutral';
  return 'brand';
}

function shortName(entry) {
  const source = entry.name || entry.email || 'Member';
  const [first, ...rest] = source.split(/\s+/);
  if (rest.length === 0) return first;
  return `${first} ${rest[rest.length - 1].charAt(0).toUpperCase()}.`;
}

/* ─── Admin team credits table (allocation detail the rings can't carry) ── */

function TeamCreditsSection({ members, totals }) {
  if (!members?.length) return null;

  return (
    <section className="usage-panel" aria-labelledby="usage-team-heading">
      <div className="usage-panel__head">
        <div>
          <h2 id="usage-team-heading" className="usage-panel__title">Team credits</h2>
          <p className="usage-panel__sub muted">Allocated credits and spend per member</p>
        </div>
        <Link to="/settings">
          <Btn size="sm" variant="ghost" icon="sliders">Manage credits</Btn>
        </Link>
      </div>
      <div className="usage-panel__body usage-panel__body--flush">
        <table className="tbl usage-team-tbl">
          <thead>
            <tr>
              <th>Member</th>
              <th style={{ width: 88 }}>Role</th>
              <th style={{ width: 96 }} className="col-right">Allocated</th>
              <th style={{ width: 96 }} className="col-right">Spent</th>
              <th style={{ width: 96 }} className="col-right">Remaining</th>
              <th style={{ width: 108 }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const hasCap = m.budget_usd != null && m.budget_usd > 0;
              return (
                <tr key={m.user_id}>
                  <td>
                    <div className="usage-member">
                      <span className="usage-member__name">{m.name || m.email}</span>
                      {m.name && <span className="usage-member__email">{m.email}</span>}
                    </div>
                  </td>
                  <td><Badge tone="ghost">{labelForRole(m.role)}</Badge></td>
                  <td className="col-right mono">{hasCap ? formatUsd(m.budget_usd) : 'Unlimited'}</td>
                  <td className="col-right mono">{formatUsd(m.spent_usd)}</td>
                  <td className="col-right mono">{hasCap ? formatUsd(memberRemaining(m)) : '—'}</td>
                  <td>
                    {m.status === 'ok' || m.status === 'unlimited' ? (
                      <span className="usage-status-text usage-status-text--ok">{creditsStatusLabel(m.status)}</span>
                    ) : (
                      <Badge tone={statusTone(m.status)}>{creditsStatusLabel(m.status)}</Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {totals && (
          <div className="usage-team-foot">
            <span><span className="muted">Allocated</span> <span className="mono">{formatUsd(totals.budget_usd)}</span></span>
            <span><span className="muted">Team spent</span> <span className="mono">{formatUsd(totals.spent_usd)}</span></span>
          </div>
        )}
      </div>
    </section>
  );
}

function BlockedCreditsNotice({ self }) {
  if (self?.status !== 'blocked' && self?.status !== 'warn') return null;
  const isBlocked = self.status === 'blocked';
  return (
    <div className={`usage-alert usage-alert--${isBlocked ? 'bad' : 'warn'}`} role="status">
      <Icon name={isBlocked ? 'alert' : 'info'} size={15} aria-hidden />
      <p>
        {isBlocked
          ? 'New screenings are blocked until an admin adds credits in Settings.'
          : `You've used ${self.pct_used}% of your allocated credits — ask an admin to add more if needed.`}
      </p>
    </div>
  );
}

function UsagePage() {
  const { isAdmin, canEdit } = useAuth();
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [selectedMonth, setSelectedMonth] = React.useState('all');
  const [monthEvents, setMonthEvents] = React.useState(null);
  const [eventsLoading, setEventsLoading] = React.useState(false);
  const didInitMonth = React.useRef(false);

  React.useEffect(() => {
    if (!canEdit) return;
    setLoading(true);
    setError(null);
    api.usage.get()
      .then(setData)
      .catch((e) => setError(e?.message ?? 'Failed to load usage.'))
      .finally(() => setLoading(false));
  }, [canEdit]);

  // Default to the newest month that actually has activity.
  React.useEffect(() => {
    if (!data?.monthly || didInitMonth.current) return;
    const latest = latestActiveMonth(data.monthly);
    if (latest && (latest.spent_usd > 0 || latest.event_count > 0)) {
      setSelectedMonth(latest.month);
      didInitMonth.current = true;
    }
  }, [data?.monthly]);

  // The API has no per-day endpoint, so the calendar and ledger are built from
  // the selected month's event list.
  React.useEffect(() => {
    if (selectedMonth === 'all') {
      setMonthEvents(null);
      return undefined;
    }
    let cancelled = false;
    setEventsLoading(true);
    api.usage.events({ month: selectedMonth, limit: 200 })
      .then(({ events }) => { if (!cancelled) setMonthEvents(events ?? []); })
      .catch(() => { if (!cancelled) setMonthEvents([]); })
      .finally(() => { if (!cancelled) setEventsLoading(false); });
    return () => { cancelled = true; };
  }, [selectedMonth]);

  if (!canEdit) {
    return (
      <div className="page usage-page">
        <div className="usage-empty usage-empty--compact">
          <div className="usage-empty__icon" aria-hidden><Icon name="sparkle" size={22} /></div>
          <p className="usage-empty__title">Usage tracking unavailable</p>
          <p className="usage-empty__sub muted">Your role cannot view AI spend for this workspace.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page usage-page">
        <PageLoading title="Loading usage" message="Fetching AI spend and credit data…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page usage-page">
        <PageError message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  const self = data?.self ?? {};
  const monthly = sortMonthlyAscending(data?.monthly);
  const months = monthly.map((bucket) => bucket.month);
  const recentEvents = data?.recent_events ?? [];
  const events = selectedMonth === 'all' ? recentEvents : (monthEvents ?? []);
  const periodLabel = formatMonthLabel(selectedMonth);

  const budgetUsd = self.budget_usd != null && self.budget_usd > 0 ? self.budget_usd : null;
  const remainingUsd = memberRemaining(self);
  const forecast = burnForecast({
    spentUsd: self.spent_usd ?? 0,
    budgetUsd,
    remainingUsd,
    monthly,
  });

  const scopedBucket = selectedMonth === 'all'
    ? null
    : monthly.find((bucket) => bucket.month === selectedMonth) ?? null;
  const featureRollup = rollupSplit(monthly, 'by_feature', selectedMonth);
  const modelRollup = rollupSplit(monthly, 'by_model', selectedMonth);
  const toneByFeature = buildFeatureToneMap(rollupSplit(monthly, 'by_feature', 'all'));
  const segments = featureSegments(featureRollup, toneByFeature);

  const mom = monthOverMonth(monthly);
  const peakBucket = peakMonth(monthly);
  const calendar = selectedMonth === 'all' ? null : calendarMonth(events, selectedMonth);
  const balancePoints = runningBalance(events, budgetUsd);

  const scopedSpend = scopedBucket ? scopedBucket.spent_usd : (self.spent_usd ?? 0);
  const scopedEventCount = scopedBucket ? scopedBucket.event_count : recentEvents.length;
  const scopedCvCount = scopedBucket ? scopedBucket.cv_count : monthly.reduce((sum, b) => sum + b.cv_count, 0);

  const statItems = [
    {
      key: 'spend',
      label: selectedMonth === 'all' ? 'Your spend' : `Spend · ${formatMonthShort(selectedMonth)}`,
      value: formatUsd(scopedSpend),
      sub: (self.spent_usd ?? 0) === 0 ? 'No screenings logged yet' : `${formatUsd(self.spent_usd)} all time`,
      tone: 'brand',
      spark: monthly.map((bucket) => bucket.spent_usd),
    },
    {
      key: 'remaining',
      label: 'Remaining',
      value: budgetUsd ? formatUsd(remainingUsd) : 'Unlimited',
      sub: budgetUsd ? `of ${formatUsd(budgetUsd)} allocated` : 'Pay as you go',
      tone: budgetUsd && forecast.usedFraction != null && forecast.usedFraction > 0.85 ? 'bad' : 'ok',
    },
    {
      key: 'cvs',
      label: 'CVs screened',
      value: String(scopedCvCount),
      sub: selectedMonth === 'all' ? 'across all months' : periodLabel,
      tone: 'violet',
      spark: monthly.map((bucket) => bucket.cv_count),
    },
    isAdmin
      ? {
        key: 'team',
        label: 'Team spent',
        value: formatUsd(data?.totals?.spent_usd ?? 0),
        sub: data?.members?.length
          ? `${data.members.length} member${data.members.length === 1 ? '' : 's'}`
          : undefined,
        tone: 'warn',
      }
      : {
        key: 'events',
        label: 'AI calls',
        value: String(scopedEventCount),
        sub: periodLabel,
        tone: 'warn',
        spark: monthly.map((bucket) => bucket.event_count),
      },
  ];

  const heatRows = (data?.team_monthly?.members ?? []).map((member) => ({
    id: member.user_id,
    label: shortName(member),
    values: member.by_month ?? {},
    total: member.total_usd,
  }));

  const memberRings = (data?.members ?? [])
    .filter((member) => member.spent_usd > 0 || (member.budget_usd ?? 0) > 0)
    .slice(0, 8)
    .map((member) => {
      const fraction = memberFraction(member);
      return {
        id: member.user_id,
        name: shortName(member),
        fraction,
        centerText: fraction != null ? `${Math.round(fraction * 100)}%` : '∞',
        tone: ringTone(fraction, member.status),
      };
    });

  return (
    <div className="page usage-page">
      <UsageMasthead
        periodLabel={periodLabel}
        months={months}
        selectedMonth={selectedMonth}
        onSelectMonth={setSelectedMonth}
        eventCount={recentEvents.length}
      />

      <BlockedCreditsNotice self={self} />

      {!hasAnyUsage(monthly) && recentEvents.length === 0 ? (
        <div className="usage-empty">
          <div className="usage-empty__icon" aria-hidden><Icon name="sparkle" size={24} /></div>
          <p className="usage-empty__title">No usage recorded yet</p>
          <p className="usage-empty__sub muted">
            Run a screening from Jobs to start tracking spend per CV. Charts and forecasts appear once
            the first AI call is logged.
          </p>
          <Link to="/jobs">
            <Btn variant="primary" size="sm" icon="briefcase">Open Jobs</Btn>
          </Link>
        </div>
      ) : (
        <>
          <UsageStatRail items={statItems} />

          <UsageMomentum
            spend={mom.spend}
            cvs={mom.cvs}
            events={mom.events}
            previousMonth={mom.previousMonth}
          />

          <UsageDeck
            spentUsd={self.spent_usd ?? 0}
            budgetUsd={budgetUsd}
            usedFraction={forecast.usedFraction}
            monthly={monthly}
            featureRollup={featureRollup}
            peakBucket={peakBucket}
            toneByFeature={toneByFeature}
          />

          <UsageForecastRow
            forecast={forecast}
            spentUsd={self.spent_usd ?? 0}
            budgetUsd={budgetUsd}
            remainingUsd={remainingUsd}
          />

          <UsageActivityRow
            rings={memberRings}
            calendar={calendar}
            showRings={isAdmin && memberRings.length > 0}
          />

          {isAdmin && (
            <UsageTeamHeat
              months={months}
              rows={heatRows}
              events={events}
              selectedMonth={selectedMonth}
              onSelectMonth={setSelectedMonth}
              toneByFeature={toneByFeature}
            />
          )}

          <UsageStatement
            periodLabel={periodLabel}
            selectedMonth={selectedMonth}
            balancePoints={balancePoints}
            budgetUsd={budgetUsd}
            spentUsd={self.spent_usd ?? 0}
            remainingUsd={remainingUsd}
            modelRollup={modelRollup}
            segments={segments}
            events={events}
            loading={eventsLoading}
            toneByFeature={toneByFeature}
          />

          {isAdmin && data?.members?.length > 0 && (
            <TeamCreditsSection members={data.members} totals={data.totals} />
          )}
        </>
      )}

      <UsageGuide />
    </div>
  );
}

export default UsagePage;
