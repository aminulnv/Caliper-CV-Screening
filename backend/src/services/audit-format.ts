type AuditPayload = Record<string, unknown> | null;

type AuditRow = {
  action: string;
  payload: AuditPayload | string;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  userAvatarUrl?: string | null;
  jobId?: string | null;
  jobName?: string | null;
  createdAt?: Date;
  created_at?: Date;
};

export type AuditEntryKind = 'job' | 'criteria' | 'run' | 'override' | 'candidate' | 'sync' | 'other';

/** Visual tone for activity feed color-coding (maps to Caliper CSS tokens). */
export type ActivityTone =
  | 'brand'
  | 'info'
  | 'ok'
  | 'warn'
  | 'bad'
  | 'neutral'
  | 'violet';

export type FormattedAuditEntry = {
  id: string;
  action: string;
  actionLabel: string;
  tone: ActivityTone;
  ts: string;
  /** Machine-readable instant, for grouping and sorting on the client. `ts` is
   *  already localised for display and cannot be parsed reliably. */
  tsIso: string | null;
  who: string;
  /** `users.sub` of the actor, or null for system entries. Unlike `who`, which
   *  is viewer-relative, this is stable and safe to group identities on. */
  actorId: string | null;
  avatarUrl: string | null;
  msg: string;
  reason: string;
  warned: boolean;
  kind: AuditEntryKind;
  runId: string | null;
  jobId: string | null;
  jobName: string | null;
};

const TITLE_CASE_SMALL = new Set([
  'a',
  'an',
  'the',
  'and',
  'but',
  'or',
  'for',
  'nor',
  'on',
  'at',
  'to',
  'from',
  'by',
  'of',
  'in',
  'with',
  'as',
]);

const TITLE_CASE_SPECIAL: Record<string, string> = {
  cv: 'CV',
  cvs: 'CVs',
  ai: 'AI',
  api: 'API',
  recruitee: 'Recruitee',
  caliper: 'Caliper',
};

/**
 * Title-case Activity feed copy. Capitalizes content words; keeps small words
 * lowercase unless first/last. Used for unknown-action fallbacks.
 */
function toTitleCase(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return text;
  return words
    .map((word, i) => {
      const force = i === 0 || i === words.length - 1;
      const lower = word.toLowerCase();
      if (TITLE_CASE_SPECIAL[lower]) return TITLE_CASE_SPECIAL[lower];
      if (!force && TITLE_CASE_SMALL.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function parsePayload(payload: AuditPayload | string): AuditPayload {
  if (payload == null) return null;
  if (typeof payload === 'string') {
    try {
      return JSON.parse(payload) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return payload;
}

function formatTimestamp(value: Date | undefined): string {
  if (!value) return '-';
  return value
    .toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace(',', '  ');
}

function displayName(row: AuditRow, viewerUserId: string): string {
  if (!row.userId) return 'System';
  if (row.userId === viewerUserId) return 'You';
  return (row.userName || row.userEmail || 'Someone') as string;
}

function criteriaSummary(p: AuditPayload): string {
  const parts: string[] = [];
  const total = p?.criteria_count;
  if (typeof total === 'number') {
    parts.push(`${total} Criteri${total === 1 ? 'on' : 'a'}`);
  }
  const must = p?.must_count;
  const nice = p?.nice_count;
  const flags = p?.flag_count;
  if (typeof must === 'number' || typeof nice === 'number' || typeof flags === 'number') {
    const breakdown: string[] = [];
    if (must) breakdown.push(`${must} Must`);
    if (nice) breakdown.push(`${nice} Nice`);
    if (flags) breakdown.push(`${flags} Flag`);
    if (breakdown.length) parts.push(breakdown.join(', '));
  }
  return parts.join(' · ');
}

function modelLabel(modelId: unknown): string {
  if (typeof modelId !== 'string' || !modelId) return 'Default Model';
  const labels: Record<string, string> = {
    'claude-sonnet-4-6': 'Claude Sonnet 4.6',
    'claude-opus-4-7': 'Claude Opus 4.7',
    'claude-haiku-4-5-20251001': 'Claude Haiku 4.5',
    'gpt-4o': 'GPT-4o',
    'gpt-4o-mini': 'GPT-4o Mini',
    'o3-mini': 'o3-mini',
  };
  return labels[modelId] ?? modelId;
}

function dispositionVerb(disposition: unknown, candidate: string): string {
  switch (disposition) {
    case 'shortlist':
      return `Shortlisted ${candidate}`;
    case 'hold':
      return `Put ${candidate} on Hold`;
    case 'reject':
      return `Rejected ${candidate}`;
    case 'advanced':
      return `Advanced ${candidate}`;
    default:
      return `Updated Disposition for ${candidate}`;
  }
}

function actionDisplay(
  action: string,
  payload: AuditPayload,
): { actionLabel: string; tone: ActivityTone } {
  const p = payload ?? {};
  switch (action) {
    case 'job.imported':
      return { actionLabel: 'Imported', tone: 'info' };
    case 'job.refreshed_recruitee':
      return { actionLabel: 'Refreshed', tone: 'info' };
    case 'job.upserted':
      return p.criteria_count != null
        ? { actionLabel: 'Criteria Saved', tone: 'violet' }
        : { actionLabel: 'Job Updated', tone: 'neutral' };
    case 'job.criteria_generated':
      return { actionLabel: 'AI Generated', tone: 'violet' };
    case 'related_profiles.discover':
      return { actionLabel: 'Discovered', tone: 'violet' };
    case 'cv_search.query':
      return { actionLabel: 'Talent Search', tone: 'brand' };
    case 'cv_search.open':
      return { actionLabel: 'Opened', tone: 'info' };
    case 'run.created':
      return { actionLabel: 'Started', tone: 'brand' };
    case 'run.completed':
      return { actionLabel: 'Completed', tone: 'ok' };
    case 'run.failed':
      return { actionLabel: 'Failed', tone: 'bad' };
    case 'run.shared':
      return { actionLabel: 'Shared', tone: 'brand' };
    case 'evaluation.override':
      return { actionLabel: 'Override', tone: 'warn' };
    case 'evaluation.agree':
      return { actionLabel: 'Agreed', tone: 'ok' };
    case 'candidate.disposition_set':
      switch (p.disposition) {
        case 'shortlist':
          return { actionLabel: 'Shortlisted', tone: 'ok' };
        case 'reject':
          return { actionLabel: 'Rejected', tone: 'bad' };
        case 'hold':
          return { actionLabel: 'On Hold', tone: 'warn' };
        case 'advanced':
          return { actionLabel: 'Advanced', tone: 'info' };
        default:
          return { actionLabel: 'Disposition', tone: 'neutral' };
      }
    case 'candidate.recruitee_synced':
      return { actionLabel: 'Synced', tone: 'ok' };
    case 'candidate.recruitee_sync_failed':
      return { actionLabel: 'Sync Failed', tone: 'bad' };
    case 'settings.updated':
      return { actionLabel: 'Settings', tone: 'neutral' };
    default:
      return { actionLabel: toTitleCase(action.replace(/\./g, ' ')), tone: 'neutral' };
  }
}

function formatUsdAudit(amount: number): string {
  if (amount === 0) return '$0.00';
  if (amount < 0.01) return `$${amount.toFixed(4)}`;
  if (amount < 1) return `$${amount.toFixed(3)}`;
  return `$${amount.toFixed(2)}`;
}

function messageForAction(
  action: string,
  payload: AuditPayload,
): { msg: string; reason: string; warned: boolean; kind: AuditEntryKind; runId: string | null } {
  const p = payload ?? {};
  const runId = typeof p.run_id === 'string' ? p.run_id : null;

  switch (action) {
    case 'job.imported':
      return {
        kind: 'sync',
        runId: null,
        msg: `Job Imported from Recruitee · “${p.name ?? 'Untitled'}”`,
        reason: '-',
        warned: false,
      };
    case 'job.refreshed_recruitee':
      return {
        kind: 'sync',
        runId: null,
        msg: `Refreshed Job Details from Recruitee${typeof p.applicants_count === 'number' ? ` · ${p.applicants_count} Applicants` : ''}`,
        reason: '-',
        warned: false,
      };
    case 'job.upserted': {
      const biased = typeof p.biased_count === 'number' ? p.biased_count : 0;
      const criteriaPart = criteriaSummary(p);
      const modelPart = p.screening_model ? `Screening Model ${modelLabel(p.screening_model)}` : null;
      const pieces = ['Updated Job Setup'];
      if (criteriaPart) pieces.push(criteriaPart);
      if (modelPart) pieces.push(modelPart);
      return {
        kind: p.criteria_count != null ? 'criteria' : 'job',
        runId: null,
        msg: pieces.join(' · '),
        reason: '-',
        warned: biased > 0,
      };
    }
    case 'job.criteria_generated': {
      const breakdown: string[] = [];
      if (typeof p.must_count === 'number') breakdown.push(`${p.must_count} Must`);
      if (typeof p.nice_count === 'number') breakdown.push(`${p.nice_count} Nice`);
      if (typeof p.flag_count === 'number') breakdown.push(`${p.flag_count} Flag`);
      return {
        kind: 'criteria',
        runId: null,
        msg: `Generated Criteria with AI${breakdown.length ? ` · ${breakdown.join(', ')}` : ''}`,
        reason: '-',
        warned: false,
      };
    }
    case 'related_profiles.discover':
      return {
        kind: 'other',
        runId: null,
        msg: `Discovered ${p.profiles_found ?? 0} Similar Profile${p.profiles_found === 1 ? '' : 's'}`,
        reason: '-',
        warned: false,
      };
    case 'cv_search.query': {
      const q = typeof p.query === 'string' && p.query.trim() ? p.query.trim() : 'CVs';
      const count = typeof p.result_count === 'number' ? p.result_count : null;
      const matchText =
        count == null
          ? ''
          : ` · ${count} Match${count === 1 ? '' : 'es'}`;
      return {
        kind: 'other',
        runId: null,
        msg: `Searched CVs · “${q}”${matchText}`,
        reason: '-',
        warned: false,
      };
    }
    case 'cv_search.open': {
      const candidate = typeof p.candidate_name === 'string' && p.candidate_name.trim()
        ? p.candidate_name.trim()
        : 'a candidate';
      const q = typeof p.query === 'string' && p.query.trim() ? p.query.trim() : null;
      return {
        kind: 'other',
        runId: typeof p.run_id === 'string' ? p.run_id : null,
        msg: q
          ? `Opened ${candidate} from Search · “${q}”`
          : `Opened ${candidate} from Talent Search`,
        reason: '-',
        warned: false,
      };
    }
    case 'run.created':
      return {
        kind: 'run',
        runId: typeof p.run_id === 'string' ? p.run_id : null,
        msg: `Started Screening · ${p.cv_count ?? '?'} CV${p.cv_count === 1 ? '' : 's'} · ${modelLabel(p.model_id)}`,
        reason: '-',
        warned: false,
      };
    case 'run.completed': {
      const range = Array.isArray(p.score_range) ? p.score_range : null;
      const rangeText =
        range && range.length === 2
          ? ` · Scores ${range[0]}–${range[1]}`
          : '';
      return {
        kind: 'run',
        runId,
        msg: `Completed Screening · ${p.cv_count ?? '?'} CV${p.cv_count === 1 ? '' : 's'} Scored${rangeText}`,
        reason: '-',
        warned: false,
      };
    }
    case 'run.failed':
      return {
        kind: 'run',
        runId,
        msg: 'Screening Run Failed',
        reason: typeof p.error === 'string' && p.error.trim() ? p.error.trim().slice(0, 200) : '-',
        warned: false,
      };
    case 'run.shared': {
      const count = Array.isArray(p.shared_with) ? p.shared_with.length : 0;
      return {
        kind: 'run',
        runId,
        msg: `Shared Screening Results${count ? ` with ${count} Member${count === 1 ? '' : 's'}` : ''}`,
        reason: '-',
        warned: false,
      };
    }
    case 'evaluation.override': {
      const candidate = typeof p.candidate_name === 'string' ? p.candidate_name : 'a candidate';
      const criterion = typeof p.criterion_name === 'string' ? p.criterion_name : 'a criterion';
      const verdict =
        p.met === true ? 'Marked as Met' : p.met === false ? 'Marked as Not Met' : 'Updated';
      return {
        kind: 'override',
        runId,
        msg: `Overrode “${criterion}” for ${candidate} (${verdict})`,
        reason:
          typeof p.override_note === 'string' && p.override_note.trim()
            ? p.override_note.trim()
            : '-',
        warned: false,
      };
    }
    case 'evaluation.agree': {
      const candidate = typeof p.candidate_name === 'string' ? p.candidate_name : 'a candidate';
      const criterion = typeof p.criterion_name === 'string' ? p.criterion_name : 'a criterion';
      return {
        kind: 'override',
        runId,
        msg: `Agreed with AI on “${criterion}” for ${candidate}`,
        reason: '-',
        warned: false,
      };
    }
    case 'candidate.disposition_set': {
      const candidate = typeof p.candidate_name === 'string' ? p.candidate_name : 'a candidate';
      const bulk = p.bulk === true ? ' (Bulk)' : '';
      return {
        kind: 'candidate',
        runId,
        msg: `${dispositionVerb(p.disposition, candidate)}${bulk}`,
        reason: '-',
        warned: false,
      };
    }
    case 'candidate.recruitee_synced': {
      const candidate = typeof p.candidate_name === 'string' ? p.candidate_name : 'a candidate';
      return {
        kind: 'sync',
        runId,
        msg: `Synced ${candidate} to Recruitee`,
        reason: '-',
        warned: false,
      };
    }
    case 'candidate.recruitee_sync_failed': {
      const candidate = typeof p.candidate_name === 'string' ? p.candidate_name : 'a candidate';
      return {
        kind: 'sync',
        runId,
        msg: `Failed to Sync ${candidate} to Recruitee`,
        reason:
          typeof p.sync_error === 'string' && p.sync_error.trim()
            ? p.sync_error.trim().slice(0, 200)
            : '-',
        warned: false,
      };
    }
    case 'settings.updated':
      return {
        kind: 'other',
        runId: null,
        msg: 'Updated Workspace Settings',
        reason: '-',
        warned: false,
      };
    case 'member.credits_topup': {
      const email = typeof p.member_email === 'string' ? p.member_email : 'a member';
      const amount = typeof p.amount_usd === 'number' ? p.amount_usd : null;
      const newBal = typeof p.new_budget_usd === 'number' ? p.new_budget_usd : null;
      const amountText = amount != null ? formatUsdAudit(amount) : 'Credits';
      const balText = newBal != null ? ` (Pool Now ${formatUsdAudit(newBal)})` : '';
      return {
        kind: 'other',
        runId: null,
        msg: `Added ${amountText} AI Credits for ${email}${balText}`,
        reason: '-',
        warned: false,
      };
    }
    case 'member.credits_unlimited': {
      const email = typeof p.member_email === 'string' ? p.member_email : 'a member';
      return {
        kind: 'other',
        runId: null,
        msg: `Set ${email} to Unlimited AI Credits (Pay as You Go)`,
        reason: '-',
        warned: false,
      };
    }
    default:
      return {
        kind: 'other',
        runId,
        msg: toTitleCase(action.replace(/\./g, ' ')),
        reason: '-',
        warned: false,
      };
  }
}

export function formatAuditEntry(
  row: AuditRow & { id: string },
  viewerUserId: string,
): FormattedAuditEntry {
  const payload = parsePayload(row.payload);
  const action = row.action;
  const { msg, reason, warned, kind, runId } = messageForAction(action, payload);
  const { actionLabel, tone } = actionDisplay(action, payload);
  const created = row.createdAt ?? row.created_at;
  const createdAt = created instanceof Date ? created : created ? new Date(created) : undefined;
  const payloadJobId =
    payload && typeof payload.job_id === 'string' ? payload.job_id : null;

  return {
    id: row.id,
    action,
    actionLabel,
    tone,
    ts: formatTimestamp(createdAt),
    tsIso: createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.toISOString() : null,
    who: displayName(row, viewerUserId),
    actorId: row.userId ?? null,
    avatarUrl: row.userAvatarUrl ?? null,
    msg,
    reason,
    warned,
    kind,
    runId,
    jobId: row.jobId ?? payloadJobId,
    jobName: row.jobName ?? null,
  };
}
