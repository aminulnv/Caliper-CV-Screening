import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { anthropicUsage, openaiChatUsage } from '../lib/token-usage.js';
import type { TokenUsage } from './ai-usage.js';
import type { WorkspaceKeys } from './model-router.js';
import type { ProfileEducation, ProfileExperience } from './linkedin-discovery.js';
import type { SeniorityBand } from './seniority-match.js';

export type CriterionKind = 'must' | 'nice' | 'flag';

export type JobCriterionInput = {
  kind: CriterionKind;
  name: string;
};

export type AlignmentEvidence = {
  matched_must: string[];
  missing_must: string[];
  matched_nice: string[];
  matched_flags: string[];
  summary_bullets: string[];
};

export type ProfileFitInput = {
  jobTitle: string;
  jobDescription: string;
  seniorityBand?: SeniorityBand;
  criteria?: JobCriterionInput[];
  profile: {
    name: string;
    title?: string | null;
    company?: string | null;
    location?: string | null;
    headline?: string | null;
    profileSummary: string;
    workExperience?: ProfileExperience[];
    education?: ProfileEducation[];
  };
  modelId: string;
};

export type ProfileFitResult = {
  stars: 1 | 2 | 3 | 4 | 5;
  rationale: string;
  evidence: AlignmentEvidence;
};

const SYSTEM_PROMPT = `You evaluate how well a professional profile fits a job.
Use the job description AND any listed criteria (must-have, nice-to-have, red flags).
Profile text may be thin — use whatever evidence exists.

Seniority: cap 4–5 stars if clearly over/under-qualified vs the role band.

Return ONLY valid JSON:
{
  "stars": 1 | 2 | 3 | 4 | 5,
  "rationale": "2-3 concise sentences",
  "evidence": {
    "matched_must": ["criterion names clearly supported"],
    "missing_must": ["must criteria with no support in profile"],
    "matched_nice": ["nice criteria supported"],
    "matched_flags": ["red flags triggered, if any"],
    "summary_bullets": ["1-3 short evidence bullets for the recruiter"]
  }
}

Rating: 1=poor, 2=weak, 3=partial, 4=strong, 5=excellent. Be evidence-based.`;

function buildUserMessage(input: ProfileFitInput): string {
  return JSON.stringify({
    job_title: input.jobTitle,
    job_description: input.jobDescription.slice(0, 12_000),
    target_seniority: input.seniorityBand?.level ?? null,
    criteria: input.criteria ?? [],
    candidate: {
      name: input.profile.name,
      title: input.profile.title ?? null,
      company: input.profile.company ?? null,
      location: input.profile.location ?? null,
      headline: input.profile.headline ?? null,
      work_experience: input.profile.workExperience ?? [],
      education: input.profile.education ?? [],
      profile_summary: input.profile.profileSummary.slice(0, 8_000),
    },
  });
}

function clampStars(value: unknown): 1 | 2 | 3 | 4 | 5 {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 2;
  return Math.max(1, Math.min(5, Math.round(n))) as 1 | 2 | 3 | 4 | 5;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function parseFitOutput(raw: string): ProfileFitResult {
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON');
    const parsed = JSON.parse(jsonMatch[0]) as {
      stars?: unknown;
      rationale?: unknown;
      evidence?: Partial<AlignmentEvidence>;
    };
    const ev = parsed.evidence ?? {};
    return {
      stars: clampStars(parsed.stars),
      rationale:
        typeof parsed.rationale === 'string' && parsed.rationale.trim()
          ? parsed.rationale.trim()
          : 'No rationale returned.',
      evidence: {
        matched_must: asStringArray(ev.matched_must),
        missing_must: asStringArray(ev.missing_must),
        matched_nice: asStringArray(ev.matched_nice),
        matched_flags: asStringArray(ev.matched_flags),
        summary_bullets: asStringArray(ev.summary_bullets),
      },
    };
  } catch {
    return {
      stars: 2,
      rationale: 'Could not parse AI alignment response.',
      evidence: {
        matched_must: [],
        missing_must: [],
        matched_nice: [],
        matched_flags: [],
        summary_bullets: [],
      },
    };
  }
}

export interface ProfileFitResponse {
  result: ProfileFitResult;
  usage: TokenUsage;
}

async function scoreClaude(input: ProfileFitInput, apiKey: string): Promise<ProfileFitResponse> {
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model: input.modelId,
    max_tokens: 768,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserMessage(input) }],
  });
  const raw = response.content[0].type === 'text' ? response.content[0].text : '';
  return {
    result: parseFitOutput(raw),
    usage: anthropicUsage(input.modelId, response),
  };
}

async function scoreOpenAI(input: ProfileFitInput, apiKey: string): Promise<ProfileFitResponse> {
  const client = new OpenAI({ apiKey });
  const response = await client.chat.completions.create({
    model: input.modelId,
    max_tokens: 768,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserMessage(input) },
    ],
  });
  const raw = response.choices[0]?.message?.content ?? '';
  return {
    result: parseFitOutput(raw),
    usage: openaiChatUsage(input.modelId, response),
  };
}

export async function scoreProfileFit(
  input: ProfileFitInput,
  keys: WorkspaceKeys,
): Promise<ProfileFitResponse> {
  if (input.modelId.startsWith('claude-')) {
    if (!keys.anthropic) throw new Error('Anthropic API Key Not Configured');
    return scoreClaude(input, keys.anthropic);
  }
  if (input.modelId.startsWith('gpt-') || input.modelId.startsWith('o1') || input.modelId.startsWith('o3')) {
    if (!keys.openai) throw new Error('OpenAI API Key Not Configured');
    return scoreOpenAI(input, keys.openai);
  }
  throw new Error(`Unsupported Model: ${input.modelId}`);
}

export function evidenceSnippet(evidence: AlignmentEvidence | null | undefined): string | null {
  if (!evidence) return null;
  const bullet = evidence.summary_bullets?.[0];
  if (bullet) return bullet;
  if (evidence.matched_must.length) return `Must: ${evidence.matched_must.slice(0, 2).join(', ')}`;
  if (evidence.missing_must.length) return `Missing: ${evidence.missing_must[0]}`;
  return null;
}

export { isProfileComplete } from './linkedin-profile-parse.js';
