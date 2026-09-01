import { getIdToken } from '../lib/auth';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export class NeedsCountryError extends Error {
  readonly needsCountry = true;

  constructor(message: string) {
    super(message);
    this.name = 'NeedsCountryError';
  }
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const token = await getIdToken();
  if (!token) throw new Error('Not Authenticated');
  return { Authorization: `Bearer ${token}` };
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(await getAuthHeader()),
  };
  const hasBody = body != null;
  if (hasBody) headers['Content-Type'] = 'application/json';

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: hasBody ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/failed to fetch|fetch failed|networkerror|load failed|connection/i.test(msg)) {
      throw new Error(
        `Cannot Reach the API at ${BASE_URL}. Check That the Backend Is Running and VITE_API_URL Is Correct.`,
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { error?: string; message?: string };
    const generic =
      err.error?.toLowerCase() === 'internal server error' && err.message
        ? err.message
        : null;
    throw new Error(
      generic ?? err.error ?? err.message ?? res.statusText ?? `Request Failed: ${res.status}`,
    );
  }

  return res.json() as Promise<T>;
}

async function relatedProfilesNeedsCountry(
  res: Response,
  payload: { error?: string; needs_country?: boolean },
): Promise<void> {
  if (res.status === 422 && payload.needs_country) {
    throw new NeedsCountryError(payload.error ?? 'Select a Country or Global to Continue.');
  }
}

async function discoverRelatedProfilesRequest(
  jobId: string,
  body?: {
    linkedin_urls?: string[];
    limit?: number;
    search_country?: string;
    model_id?: string;
    search_query?: string;
    rescore_existing?: boolean;
  },
): Promise<StartDiscoveryResponse> {
  const headers: Record<string, string> = {
    ...(await getAuthHeader()),
    'Content-Type': 'application/json',
  };

  const res = await fetch(`${BASE_URL}/api/v1/jobs/${jobId}/related-profiles/discover`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body ?? {}),
  }).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (/failed to fetch|fetch failed|networkerror|load failed|connection/i.test(msg)) {
      throw new Error(
        `Cannot Reach the API at ${BASE_URL}. Check That the Backend Is Running and VITE_API_URL Is Correct.`,
      );
    }
    throw err instanceof Error ? err : new Error(msg);
  });

  const payload = await res.json().catch(() => ({})) as {
    error?: string;
    message?: string;
    needs_country?: boolean;
  };

  await relatedProfilesNeedsCountry(res, payload);

  if (!res.ok) {
    const generic =
      payload.error?.toLowerCase() === 'internal server error' && payload.message
        ? payload.message
        : null;
    throw new Error(
      generic ?? payload.error ?? payload.message ?? res.statusText ?? `Request Failed: ${res.status}`,
    );
  }

  return payload as StartDiscoveryResponse;
}

async function pollDiscoveryUntilDone(
  jobId: string,
  discoveryId: string,
  onTick?: (discovery: RelatedProfileDiscoveryRow) => void,
  intervalMs = 2000,
  maxAttempts = 120,
): Promise<RelatedProfileDiscoveryRow> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const discovery = await request<RelatedProfileDiscoveryRow>(
      'GET',
      `/api/v1/jobs/${jobId}/related-profiles/discoveries/${discoveryId}`,
    );
    onTick?.(discovery);
    if (discovery.status === 'completed' || discovery.status === 'failed') {
      if (discovery.needs_country) {
        throw new NeedsCountryError(
          discovery.error_message ?? 'Select a Country or Global to Continue.',
        );
      }
      if (discovery.status === 'failed') {
        throw new Error(discovery.error_message ?? 'Discovery Failed');
      }
      return discovery;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('Discovery Timed Out. Refresh the Page to See Partial Results.');
}

// ── Runs ───────────────────────────────────────────────────────────────────────
export const api = {
  runs: {
    list: () => request<RunListItem[]>('GET', '/api/v1/runs'),
    get: (id: string) => request<RunDetail>('GET', `/api/v1/runs/${id}`),
    create: (body: CreateRunBody) =>
      request<{
        run_id: string;
        status: string;
        model_used?: string;
        model_substituted?: boolean;
        model_notice?: string;
      }>('POST', '/api/v1/runs', body),
    setShares: (runId: string, userIds: string[]) =>
      request<{ success: boolean; shared_user_ids: string[] }>(
        'PUT',
        `/api/v1/runs/${runId}/shares`,
        { user_ids: userIds },
      ),
    compare: (runId: string, candidateIds: string[]) =>
      request<CompareRunResponse>(
        'GET',
        `/api/v1/runs/${runId}/compare?ids=${candidateIds.map(encodeURIComponent).join(',')}`,
      ),
    setDisposition: (runId: string, candidateId: string, body: SetDispositionBody) =>
      request<DispositionResponse>(
        'POST',
        `/api/v1/runs/${runId}/candidates/${candidateId}/disposition`,
        body,
      ),
    bulkDisposition: (runId: string, body: BulkDispositionBody) =>
      request<BulkDispositionResponse>(
        'POST',
        `/api/v1/runs/${runId}/candidates/bulk-disposition`,
        body,
      ),
    pushRecruitee: (runId: string, candidateId: string) =>
      request<DispositionResponse>(
        'POST',
        `/api/v1/runs/${runId}/candidates/${candidateId}/push-recruitee`,
        {},
      ),
  },

  candidates: {
    getEvaluation: (candidateId: string) =>
      request<CandidateEvaluationResponse>('GET', `/api/v1/candidates/${candidateId}/evaluation`),
    fetchCvBlobUrl: async (candidateId: string): Promise<string> => {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/v1/candidates/${candidateId}/cv`, { headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? 'Could Not Load CV');
      }
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
    override: (evalId: string, met: boolean, note: string) =>
      request<OverrideEvaluationResponse>(
        'PATCH',
        `/api/v1/evaluations/${evalId}/override`,
        { met, override_note: note },
      ),
    agree: (evalId: string) =>
      request<{ success: boolean }>('POST', `/api/v1/evaluations/${evalId}/agree`),
    getHistory: (candidateId: string) =>
      request<CandidateHistoryResponse>('GET', `/api/v1/candidates/${candidateId}/history`),
  },

  search: (q: string) =>
    request<SearchResponse>('GET', `/api/v1/search?q=${encodeURIComponent(q)}`),

  cvSearch: {
    query: (q: string, limit = 20) =>
      request<CvSearchResponse>(
        'GET',
        `/api/v1/cv-search?q=${encodeURIComponent(q)}&limit=${limit}`,
      ),
    logOpen: (body: { candidate_id: string; run_id: string; query: string }) =>
      request<{ ok: boolean }>('POST', '/api/v1/cv-search/open', body),
  },

  cv: {
    upload: async (file: File): Promise<{ path: string; filename: string }> => {
      const headers = await getAuthHeader();
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${BASE_URL}/api/v1/cv/upload`, {
        method: 'POST',
        headers,
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error((err as { error?: string }).error ?? 'Upload Failed');
      }
      return res.json();
    },
  },

  jobs: {
    list: () => request<JobProfile[]>('GET', '/api/v1/jobs'),
    get: (id: string) => request<JobProfileDetail>('GET', `/api/v1/jobs/${id}`),
    scoredCandidates: (id: string) =>
      request<JobScoredCandidatesResponse>('GET', `/api/v1/jobs/${id}/scored-candidates`),
    priorScreenings: (id: string) =>
      request<JobPriorScreeningsResponse>('GET', `/api/v1/jobs/${id}/prior-screenings`),
    refreshFromRecruitee: (id: string) =>
      request<JobProfileDetail>('POST', `/api/v1/jobs/${id}/refresh-recruitee`, {}),
    upsert: (id: string, body: UpsertJobBody) => request<{ success: boolean }>('PUT', `/api/v1/jobs/${id}`, body),
    generateCriteria: (id: string, body?: GenerateCriteriaBody) =>
      request<GenerateCriteriaResponse>('POST', `/api/v1/jobs/${id}/generate-criteria`, body ?? {}),
    audit: (id: string) => request<JobAuditEntry[]>('GET', `/api/v1/jobs/${id}/audit`),
    calibration: (id: string) => request<JobCalibrationResponse>('GET', `/api/v1/jobs/${id}/calibration`),
    pipelineStages: (id: string) =>
      request<JobPipelineStagesResponse>('GET', `/api/v1/jobs/${id}/pipeline-stages`),
    relatedProfiles: (
      id: string,
      params?: { pipeline?: PipelineStatus; min_stars?: number; complete_only?: boolean },
    ) => {
      const qs = new URLSearchParams();
      if (params?.pipeline) qs.set('pipeline', params.pipeline);
      if (params?.min_stars != null) qs.set('min_stars', String(params.min_stars));
      if (params?.complete_only) qs.set('complete_only', 'true');
      const query = qs.toString();
      return request<RelatedProfileRow[]>(
        'GET',
        `/api/v1/jobs/${id}/related-profiles${query ? `?${query}` : ''}`,
      );
    },
    relatedProfileDiscoveries: (id: string) =>
      request<RelatedProfileDiscoveryRow[]>(
        'GET',
        `/api/v1/jobs/${id}/related-profiles/discoveries`,
      ),
    getRelatedProfileDiscovery: (jobId: string, discoveryId: string) =>
      request<RelatedProfileDiscoveryRow>(
        'GET',
        `/api/v1/jobs/${jobId}/related-profiles/discoveries/${discoveryId}`,
      ),
    suggestRelatedProfileSearch: async (
      id: string,
      body?: { search_country?: string; model_id?: string },
    ): Promise<SuggestRelatedProfileSearchResponse> => {
      const headers: Record<string, string> = {
        ...(await getAuthHeader()),
        'Content-Type': 'application/json',
      };
      const res = await fetch(`${BASE_URL}/api/v1/jobs/${id}/related-profiles/suggest-search`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body ?? {}),
      });
      const payload = await res.json().catch(() => ({})) as {
        error?: string;
        needs_country?: boolean;
      };
      await relatedProfilesNeedsCountry(res, payload);
      if (!res.ok) {
        throw new Error(payload.error ?? res.statusText ?? 'Could Not Suggest Search Terms');
      }
      return payload as SuggestRelatedProfileSearchResponse;
    },
    discoverRelatedProfiles: async (
      id: string,
      body?: {
        linkedin_urls?: string[];
        limit?: number;
        search_country?: string;
        model_id?: string;
        search_query?: string;
        rescore_existing?: boolean;
      },
      options?: { onProgress?: (discovery: RelatedProfileDiscoveryRow) => void },
    ): Promise<DiscoverRelatedProfilesResponse> => {
      const started = await discoverRelatedProfilesRequest(id, body);
      const discovery = await pollDiscoveryUntilDone(
        id,
        started.discovery_id,
        options?.onProgress,
      );
      const profiles = await request<RelatedProfileRow[]>(
        'GET',
        `/api/v1/jobs/${id}/related-profiles`,
      );
      return {
        discovery_id: discovery.id,
        profiles_found: discovery.profiles_found ?? 0,
        search_query: discovery.search_query ?? '',
        urls_found: discovery.urls_found ?? 0,
        search_provider: discovery.search_provider ?? '',
        model_id: started.model_id,
        model_substituted: started.model_substituted,
        profiles,
      };
    },
    rescoreRelatedProfile: (
      jobId: string,
      profileId: string,
      body?: { model_id?: string },
    ) =>
      request<RelatedProfileRow>(
        'POST',
        `/api/v1/jobs/${jobId}/related-profiles/${profileId}/rescore`,
        body ?? {},
      ),
    updateRelatedProfile: (
      jobId: string,
      profileId: string,
      body: { pipeline_status?: PipelineStatus; recruiter_note?: string | null },
    ) =>
      request<RelatedProfileRow>(
        'PATCH',
        `/api/v1/jobs/${jobId}/related-profiles/${profileId}`,
        body,
      ),
    relatedProfileOutreachDraft: (
      jobId: string,
      profileId: string,
      body?: { model_id?: string },
    ) =>
      request<{ draft: string }>(
        'POST',
        `/api/v1/jobs/${jobId}/related-profiles/${profileId}/outreach-draft`,
        body ?? {},
      ),
    relatedProfileScreenedMatch: (jobId: string, profileId: string) =>
      request<RelatedProfileScreenedMatchResponse>(
        'GET',
        `/api/v1/jobs/${jobId}/related-profiles/${profileId}/screened-match`,
      ),
    deleteRelatedProfile: (jobId: string, profileId: string) =>
      request<{ success: boolean }>(
        'DELETE',
        `/api/v1/jobs/${jobId}/related-profiles/${profileId}`,
      ),
  },

  recruitee: {
    syncJobs: () =>
      request<{ created: number; updated: number; closed: number; total: number }>(
        'POST',
        '/api/v1/recruitee/sync-jobs',
        {},
      ),
    jobs: () => request<RecruiteeJob[]>('GET', '/api/v1/recruitee/jobs'),
    applicants: (jobId: string) =>
      request<RecruiteeApplicantsResponse>('GET', `/api/v1/recruitee/jobs/${jobId}/applicants`),
    fetchCv: async (candidateId: string): Promise<Blob> => {
      const headers = await getAuthHeader();
      const res = await fetch(
        `${BASE_URL}/api/v1/recruitee/candidates/${encodeURIComponent(candidateId)}/cv`,
        { headers },
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `Failed to Load CV (${res.status})`);
      }
      return res.blob();
    },
  },

  settings: {
    get: () => request<WorkspaceSettings>('GET', '/api/v1/settings'),
    update: (body: UpdateSettingsBody) => request<{ success: boolean }>('PUT', '/api/v1/settings', body),
    testRecruitee: () =>
      request<{ success: boolean; jobs_found: number }>(
        'POST',
        '/api/v1/settings/test-recruitee',
        {},
      ),
  },

  me: {
    get: async (): Promise<MeResponse> => {
      const headers = await getAuthHeader();
      const res = await fetch(`${BASE_URL}/api/v1/me`, { headers });
      if (res.status === 401) {
        throw new Error('Unauthorized');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string; message?: string };
        throw new Error(err.error ?? err.message ?? `Request Failed: ${res.status}`);
      }
      return res.json() as Promise<MeResponse>;
    },
    getProfile: () => request<ProfileResponse>('GET', '/api/v1/me/profile'),
  },

  workspace: {
    listMembers: () => request<WorkspaceMembersResponse>('GET', '/api/v1/workspace/members'),
    invite: (body: InviteMemberBody) =>
      request<{ success: boolean; updated?: boolean }>('POST', '/api/v1/workspace/invites', body),
    updateMemberRole: (memberId: string, role: UserRole) =>
      request<{ success: boolean }>('PATCH', `/api/v1/workspace/members/${memberId}`, { role }),
    updateMemberBudget: (memberId: string, aiBudgetUsd: number | null) =>
      request<CreditsUpdateResponse>(
        'PUT',
        `/api/v1/workspace/members/${memberId}/budget`,
        { ai_budget_usd: aiBudgetUsd },
      ),
    topUpMemberCredits: (memberId: string, amountUsd: number) =>
      request<CreditsUpdateResponse & { amount_usd?: number }>(
        'POST',
        `/api/v1/workspace/members/${memberId}/credits/top-up`,
        { amount_usd: amountUsd },
      ),
    setMemberCreditsUnlimited: (memberId: string) =>
      request<CreditsUpdateResponse>(
        'POST',
        `/api/v1/workspace/members/${memberId}/credits/unlimited`,
        {},
      ),
    removeMember: (memberId: string) =>
      request<{ success: boolean }>('DELETE', `/api/v1/workspace/members/${memberId}`),
    revokeInvite: (inviteId: string) =>
      request<{ success: boolean }>('DELETE', `/api/v1/workspace/invites/${inviteId}`),
  },

  usage: {
    get: () => request<UsageResponse>('GET', '/api/v1/usage'),
    events: (params?: { month?: string; limit?: number }) => {
      const qs = new URLSearchParams();
      if (params?.month) qs.set('month', params.month);
      if (params?.limit != null) qs.set('limit', String(params.limit));
      const query = qs.toString();
      return request<UsageEventsResponse>(
        'GET',
        `/api/v1/usage/events${query ? `?${query}` : ''}`,
      );
    },
    estimate: (params: { cv_count: number; criteria_count: number; model: string }) => {
      const qs = new URLSearchParams({
        cv_count: String(params.cv_count),
        criteria_count: String(params.criteria_count),
        model: params.model,
      });
      return request<UsageEstimateResponse>('GET', `/api/v1/usage/estimate?${qs}`);
    },
  },

  activity: {
    list: (limit?: number) => {
      const qs = limit != null ? `?limit=${limit}` : '';
      return request<{ entries: JobAuditEntry[] }>('GET', `/api/v1/activity${qs}`);
    },
  },

  notifications: {
    list: () => request<AppNotification[]>('GET', '/api/v1/notifications'),
    markRead: (id: string) =>
      request<{ success: boolean }>('PATCH', `/api/v1/notifications/${id}/read`, {}),
    markAllRead: () =>
      request<{ success: boolean; count: number }>('POST', '/api/v1/notifications/read-all', {}),
  },
};

// ── Types (mirror backend) ─────────────────────────────────────────────────────
export type UserRole = 'admin' | 'recruiter' | 'viewer';

export type MeResponse =
  | {
      access: 'none';
      user: { email: string; name: string };
    }
  | {
      access: 'active';
      user: { sub: string; email: string; name: string; picture?: string | null };
      workspace: { id: string; name: string };
      role: UserRole;
    };

export interface TalentRecentQuery {
  query: string;
  result_count: number;
  at: string;
}

export interface TalentInsights {
  searches_30d: number;
  avg_results: number | null;
  zero_result_rate: number | null;
  recent_queries: TalentRecentQuery[];
  internet_discoveries_30d: number;
  internet_profiles_30d: number;
  pipeline: {
    watching: number;
    interested: number;
    reach_out: number;
  };
  cv_search_enabled: boolean;
}

export interface ProfileResponse {
  joined_at: string;
  last_seen_at: string;
  workspace: { id: string; name: string };
  stats: {
    screenings: number;
    cvs_processed: number;
    jobs_screened: number;
    activity_30d: number;
    talent_searches_30d: number;
    internet_profiles_30d: number;
  };
  talent?: TalentInsights;
  usage?: MemberUsageSummary;
  recent_activity: JobAuditEntry[];
}

export type BudgetStatus = 'ok' | 'warn' | 'blocked' | 'unlimited';

export interface CreditsUpdateResponse {
  success: boolean;
  ai_budget_usd: number | null;
  ai_spent_usd: number;
  ai_remaining_usd?: number | null;
  ai_status: BudgetStatus;
}

export interface WorkspaceMember {
  id: string;
  user_id: string;
  email: string;
  name: string | null;
  avatar_url?: string | null;
  role: UserRole;
  joined_at: string;
  is_current_user: boolean;
  ai_budget_usd?: number | null;
  ai_spent_usd?: number;
  ai_remaining_usd?: number | null;
  ai_status?: BudgetStatus;
}

export interface WorkspaceInvite {
  id: string;
  email: string;
  role: UserRole;
  invited_at: string;
  status: 'pending';
}

export interface WorkspaceMembersResponse {
  members: WorkspaceMember[];
  pending_invites: WorkspaceInvite[];
  Seats: { used: number; max: number };
}

export interface InviteMemberBody {
  email: string;
  role: UserRole;
}

export interface MemberUsageSummary {
  user_id: string;
  email: string;
  name: string | null;
  role: UserRole;
  avatar_url?: string | null;
  budget_usd: number | null;
  spent_usd: number;
  remaining_usd: number | null;
  pct_used: number | null;
  status: BudgetStatus;
}

export interface UsageEvent {
  id: string;
  feature: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  run_id: string | null;
  job_id: string | null;
  created_at: string;
}

export interface UsageMonthlyBucket {
  month: string;
  spent_usd: number;
  event_count: number;
  cv_count: number;
  by_feature: Record<string, number>;
  by_model: Record<string, number>;
}

export interface UsageTeamMonthlyMember {
  user_id: string;
  email: string;
  name: string | null;
  role: UserRole;
  avatar_url?: string | null;
  by_month: Record<string, number>;
  total_usd: number;
}

export interface UsageTeamMonthly {
  months: string[];
  team_by_month: Record<string, number>;
  members: UsageTeamMonthlyMember[];
}

export interface UsageResponse {
  self: MemberUsageSummary;
  recent_events: UsageEvent[];
  monthly: UsageMonthlyBucket[];
  members?: MemberUsageSummary[];
  totals?: { budget_usd: number; spent_usd: number };
  team_monthly?: UsageTeamMonthly;
}

export interface UsageEventsResponse {
  events: UsageEvent[];
}

export interface UsageEstimateResponse {
  estimated_cost_usd: number;
  spent_usd: number;
  budget_usd: number | null;
  remaining_usd?: number | null;
  pct_used: number | null;
  status: BudgetStatus;
}

export interface RunSharedUser {
  user_id: string;
  name: string | null;
  email: string;
  avatar_url: string | null;
}

export interface RunListItem {
  id: string;
  job_id: string;
  model_used: string | null;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  owner_id: string;
  cv_count: number;
  score_range: number[] | null;
  error_message: string | null;
  run_note: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  is_owner: boolean;
  /** owner = you created the run; shared = someone shared it with you */
  access?: 'owner' | 'shared';
  owner_name: string | null;
  owner_email: string | null;
  owner_avatar_url: string | null;
  shared_user_ids: string[];
  shared_users: RunSharedUser[];
  job_profiles: { name: string; dept: string | null } | null;
}

export interface RunDetail extends RunListItem {
  candidates: CandidateRow[];
}

export type CandidateDisposition = 'shortlist' | 'hold' | 'reject' | 'advanced';

export interface CandidateRow {
  id: string;
  name: string | null;
  title: string | null;
  location: string | null;
  score: number | null;
  confidence: 'high' | 'medium' | 'low' | null;
  status: 'strong' | 'promising' | 'review' | 'flagged' | null;
  summary: string | null;
  parse_warning: string | null;
  must_met: number;
  nice_met: number;
  flag_triggered: number;
  score_base?: number | null;
  penalty_flag?: number | null;
  cv_quality_score?: number | null;
  quality_adjustment?: number | null;
  must_total?: number | null;
  nice_total?: number | null;
  flag_total?: number | null;
  criteria_met_pct?: number | null;
  must_met_pct?: number | null;
  nice_met_pct?: number | null;
  has_cv?: boolean;
  applicant_email?: string | null;
  recruitee_applicant_id?: string | null;
  recruitee_placement_id?: string | null;
  disposition?: CandidateDisposition | null;
  target_stage_id?: string | null;
  target_stage_name?: string | null;
  disposition_note?: string | null;
  disposition_by?: string | null;
  disposition_at?: string | null;
  recruitee_sync_status?: 'pending' | 'synced' | 'failed' | 'skipped' | null;
  recruitee_synced_at?: string | null;
  recruitee_sync_error?: string | null;
}

export interface SetDispositionBody {
  disposition: CandidateDisposition;
  target_stage_id?: string;
  target_stage_name?: string;
  note?: string;
  push_to_recruitee?: boolean;
  requalify?: boolean;
}

export interface BulkDispositionBody extends SetDispositionBody {
  candidate_ids: string[];
}

export interface DispositionResponse {
  success: boolean;
  candidate: CandidateRow;
  sync_status: string | null;
  sync_error: string | null;
}

export interface BulkDispositionResponse {
  success: boolean;
  updated_count: number;
  candidates: CandidateRow[];
  errors: Array<{ candidate_id: string; error: string }>;
}

export interface JobPipelineStagesResponse {
  stages: RecruiteePipelineStage[];
  platform_actor: string;
  recruitee_linked?: boolean;
  error?: string;
}

export interface CandidateHistoryItem {
  candidate_id: string;
  run_id: string;
  job_id: string;
  job_name: string;
  score: number | null;
  status: 'strong' | 'promising' | 'review' | 'flagged' | null;
  screened_at: string;
}

export interface CandidateHistoryResponse {
  matched_by: 'email' | 'recruitee_id' | null;
  history: CandidateHistoryItem[];
}

export interface CandidateEvaluationResponse {
  candidate: CandidateRow;
  evaluations: EvaluationItem[];
}

export interface EvaluationItem {
  id: string;
  criterion_id: string;
  met: boolean | null;
  confidence: 'high' | 'medium' | 'low' | null;
  quote: string | null;
  inferred: boolean;
  notes: string | null;
  overridden_by: string | null;
  override_note: string | null;
  agreed_by: string | null;
  agreed_at: string | null;
  created_at: string;
  job_criteria: {
    kind: 'must' | 'nice' | 'flag';
    name: string;
    weight: number;
    biased: boolean;
  } | null;
}

export interface JobProfile {
  id: string;
  name: string;
  dept: string | null;
  status: string;
  source: string;
  source_ref: string | null;
  description: string | null;
  posted_on: string | null;
  applicants_count: number | null;
  updated_at: string;
  job_criteria: CriterionItem[];
}

export interface JobProfileDetail extends JobProfile {
  screening_runs: { id: string; status: string; cv_count: number; created_at: string; score_range: number[] | null }[];
}

export interface JobScoredCandidate {
  id: string;
  name: string | null;
  title: string | null;
  location: string | null;
  score: number | null;
  confidence: string | null;
  status: string | null;
  run_id: string | null;
  run_created_at: string;
  recruitee_applicant_id?: string | null;
  disposition?: CandidateDisposition | null;
  target_stage_name?: string | null;
  recruitee_sync_status?: string | null;
}

export interface JobScoredCandidatesResponse {
  candidates: JobScoredCandidate[];
}

export interface JobPriorScreening {
  recruitee_applicant_id: string | null;
  applicant_email: string | null;
  name: string | null;
  run_id: string | null;
  run_status: string;
  run_created_at: string;
  score: number | null;
}

export interface JobPriorScreeningsResponse {
  screenings: JobPriorScreening[];
}

export interface CriterionItem {
  id: string;
  kind: 'must' | 'nice' | 'flag';
  name: string;
  weight: number;
  biased: boolean;
}

export interface JobCalibrationCriterion {
  criterion_id: string;
  criterion_name: string;
  kind: 'must' | 'nice' | 'flag';
  archived: boolean;
  total_evaluations: number;
  override_count: number;
  override_rate: number;
  disagreement_count: number;
  disagreement_rate: number | null;
  recent_notes: string[];
  message: string;
}

export interface JobCalibrationResponse {
  job_id: string;
  thresholds: {
    min_sample: number;
    min_overrides: number;
    min_override_rate: number;
  };
  flagged: JobCalibrationCriterion[];
}

export type ActivityTone =
  | 'brand'
  | 'info'
  | 'ok'
  | 'warn'
  | 'bad'
  | 'neutral'
  | 'violet';

export interface JobAuditEntry {
  id: string;
  action: string;
  actionLabel: string;
  tone: ActivityTone;
  /** Localised display string. Use tsIso for grouping or sorting. */
  ts: string;
  tsIso: string | null;
  /** Viewer-relative label: "You", "System", a name, or an email. */
  who: string;
  /** Stable actor identity, null for system entries. Group on this, not `who`. */
  actorId: string | null;
  avatarUrl: string | null;
  msg: string;
  reason: string;
  warned: boolean;
  kind: 'job' | 'criteria' | 'run' | 'override' | 'candidate' | 'sync' | 'other';
  runId: string | null;
  jobId?: string | null;
  jobName?: string | null;
}

export type PipelineStatus = 'new' | 'watching' | 'interested' | 'reach_out' | 'rejected';

export interface AlignmentEvidence {
  matched_must: string[];
  missing_must: string[];
  matched_nice: string[];
  matched_flags: string[];
  summary_bullets: string[];
}

export interface RelatedProfileRow {
  id: string;
  job_id: string;
  name: string;
  title: string | null;
  company: string | null;
  location: string | null;
  linkedin_url: string | null;
  headline: string | null;
  profile_summary: string | null;
  alignment_stars: 1 | 2 | 3 | 4 | 5 | null;
  alignment_rationale: string | null;
  alignment_evidence: AlignmentEvidence | null;
  pipeline_status: PipelineStatus;
  recruiter_note: string | null;
  profile_complete: boolean;
  photo_url: string | null;
  source: string;
  discovered_at: string;
  created_at: string;
}

export interface RelatedProfileDiscoveryRow {
  id: string;
  job_id: string;
  status: 'queued' | 'in_progress' | 'completed' | 'failed';
  profiles_found: number;
  error_message: string | null;
  needs_country: boolean;
  search_query: string | null;
  search_country: string | null;
  model_id: string | null;
  urls_found: number | null;
  search_provider: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface StartDiscoveryResponse {
  discovery_id: string;
  status: 'in_progress';
  limit: number;
  model_id?: string;
  model_substituted?: boolean;
}

export interface RelatedProfileScreenedMatchResponse {
  match: {
    candidate_id: string;
    run_id: string;
    name: string;
  } | null;
}

export interface SuggestRelatedProfileSearchResponse {
  search_query: string;
  search_provider: string;
  location_query?: string | null;
  location_scope?: string | null;
  seniority_level?: string | null;
}

export interface DiscoverRelatedProfilesResponse {
  discovery_id: string;
  profiles_found: number;
  search_query: string;
  urls_found: number;
  search_provider: string;
  location_query?: string | null;
  location_scope?: string | null;
  seniority_level?: string | null;
  model_id?: string;
  model_substituted?: boolean;
  exa_profiles?: number;
  nubela_profiles?: number;
  auto_scored?: boolean;
  profiles: RelatedProfileRow[];
}

export interface UpsertJobBody {
  name: string;
  dept?: string;
  status?: string;
  source?: string;
  source_ref?: string;
  description?: string;
  posted_on?: string;
  screening_model?: string | null;
  shortlist_stage_id?: string | null;
  shortlist_stage_name?: string | null;
  criteria?: CriterionItem[];
}

export interface GenerateCriteriaBody {
  model_id?: string;
  description?: string;
}

export interface GeneratedCriterionItem {
  name: string;
  weight: number;
}

export interface GenerateCriteriaResponse {
  must_have: GeneratedCriterionItem[];
  nice_to_have: GeneratedCriterionItem[];
  red_flags: GeneratedCriterionItem[];
  skipped_count: number;
  model_used: string;
  model_substituted?: boolean;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string | null;
  link_path: string | null;
  read: boolean;
  created_at: string;
}

export interface CreateRunBody {
  job_id: string;
  model_id?: string;
  run_note?: string;
  cv_sources: Array<
    | { type: 'storage'; path: string; name: string }
    | {
        type: 'recruitee';
        applicant_id: string;
        cv_url: string;
        name: string;
        email?: string;
        placement_id?: string;
      }
  >;
}

export interface RecruiteeJob {
  id: string;
  title: string;
  department: string | null;
  applicants_count: number;
}

export interface RecruiteePipelineStage {
  id: string;
  name: string;
  category: string | null;
  position: number;
}

export interface RecruiteeApplicantsResponse {
  pipeline: { stages: RecruiteePipelineStage[] };
  qualified_count: number;
  disqualified_count: number;
  applicants: RecruiteeApplicant[];
}

export interface RecruiteeApplicant {
  id: string;
  placement_id?: string | null;
  name: string;
  email: string | null;
  location: string | null;
  cv_url: string | null;
  stage_id: string | null;
  stage_name: string | null;
  status: string | null;
  disqualified: boolean;
  disqualify_reason: string | null;
  photo_url: string | null;
  created_at: string | null;
  evaluation_score: number | null;
}

export interface WorkspaceSettings {
  workspace_id: string;
  default_model: string;
  allowed_models: string[];
  recruitee_base_url: string | null;
  confidence_threshold: number;
  cv_retention_days: number;
  /** null = keep evaluation results indefinitely */
  evaluation_retention_days: number | null;
  has_anthropic_key: boolean;
  has_openai_key: boolean;
  has_recruitee_key: boolean;
  recruitee_managed_by_platform?: boolean;
  recruitee_platform_actor_label?: string | null;
  supported_models: string[];
}

export interface UpdateSettingsBody {
  default_model?: string;
  allowed_models?: string[];
  anthropic_key?: string;
  openai_key?: string;
  recruitee_base_url?: string;
  recruitee_key?: string;
  confidence_threshold?: number;
  cv_retention_days?: number;
  evaluation_retention_days?: number | null;
}

export interface OverrideEvaluationResponse {
  success: boolean;
  candidate: CandidateRow | null;
  score_range: number[] | null;
}

export interface SearchResponse {
  jobs: SearchJobResult[];
  runs: SearchRunResult[];
  candidates: SearchCandidateResult[];
}

export interface SearchJobResult {
  id: string;
  name: string;
  dept: string | null;
  status: string;
}

export interface SearchRunResult {
  id: string;
  status: string;
  run_note: string | null;
  job_name: string | null;
  job_dept: string | null;
  created_at: string;
}

export interface SearchCandidateResult {
  id: string;
  name: string | null;
  title: string | null;
  score: number | null;
  status: string | null;
  run_id: string;
  job_name: string | null;
}

export interface CvSearchResult {
  candidate_id: string;
  name: string | null;
  title: string | null;
  score: number | null;
  status: 'strong' | 'promising' | 'review' | 'flagged' | null;
  run_id: string;
  job_id: string | null;
  job_name: string | null;
  similarity: number;
}

export interface CvSearchResponse {
  query: string;
  model: string;
  results: CvSearchResult[];
}

export interface CompareEvalCell {
  met: boolean | null;
  confidence: 'high' | 'medium' | 'low' | null;
  quote: string | null;
  inferred: boolean;
  overridden_by: string | null;
  agreed_by: string | null;
}

export interface CompareCriterionRow {
  id: string;
  kind: 'must' | 'nice' | 'flag';
  name: string;
  weight: number;
}

export interface CompareRunResponse {
  run_id: string;
  candidates: CandidateRow[];
  criteria: CompareCriterionRow[];
  evaluations: Record<string, Record<string, CompareEvalCell>>;
}
