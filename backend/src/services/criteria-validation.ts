/** Shared rubric validation for API boundaries. */

export const BIAS_WARNING_PATTERNS =
  /tenure|employment gap|career gap|\bgap\b|short[- ]?term|non[- ]linear|career break|\byoung\b|\bold\b|years?\s+old|over\s+\d+\s+years?\s+old|under\s+\d+/i;

export const PROTECTED_ATTRIBUTE_PATTERNS =
  /\b(age|aged|gender|male|female|non[- ]?binary|pregnant|pregnancy|race|racial|religion|religious|nationality|citizenship|ethnic|ethnicity|disabilit|marital|married|single|children|childcare|sexual orientation|lgbtq?)\b/i;

export type CriterionInput = {
  name: string;
  kind: 'must' | 'nice' | 'flag';
  weight: number;
  biased?: boolean;
};

export function getBiasWarning(name: string): boolean {
  return BIAS_WARNING_PATTERNS.test(name.trim());
}

export function getProtectedAttributeError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Criterion Text Cannot Be Empty';
  if (PROTECTED_ATTRIBUTE_PATTERNS.test(trimmed)) {
    return 'This Criterion May Relate to a Protected Characteristic and Cannot Be Used. Rephrase to Focus on Job-Relevant Skills or Experience.';
  }
  return null;
}

export function validateCriteriaPayload(
  criteria: CriterionInput[],
): { ok: true } | { ok: false; error: string } {
  if (criteria.length === 0) {
    return { ok: false, error: 'At Least One Criterion Is Required Before Saving a Rubric' };
  }
  for (const c of criteria) {
    const protectedErr = getProtectedAttributeError(c.name);
    if (protectedErr) {
      return { ok: false, error: protectedErr };
    }
    if (!c.name.trim()) {
      return { ok: false, error: 'Criterion Text Cannot Be Empty' };
    }
    if (c.weight < 1 || c.weight > 5) {
      return { ok: false, error: 'Criterion Weight Must Be Between 1 and 5' };
    }
  }
  return { ok: true };
}
