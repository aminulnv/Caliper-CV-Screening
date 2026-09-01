/**
 * Title Case for in-app UI copy.
 *
 * Matches product CTAs like "Sign In with Google" / "Create Job and Add Criteria":
 * capitalize content words; keep short articles/prepositions/conjunctions lowercase
 * unless they are the first or last word of a clause.
 */

const SMALL_WORDS = new Set([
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
  'with',
  'as',
])

const ACRONYMS: Record<string, string> = {
  cv: 'CV',
  cvs: 'CVs',
  csv: 'CSV',
  ai: 'AI',
  usd: 'USD',
  jd: 'JD',
  pdf: 'PDF',
  pdfs: 'PDFs',
  api: 'API',
  kpi: 'KPI',
  kpis: 'KPIs',
  ui: 'UI',
  url: 'URL',
  urls: 'URLs',
  id: 'ID',
  ids: 'IDs',
  eta: 'ETA',
  pm: 'PM',
}

const BRANDS: Record<string, string> = {
  caliper: 'Caliper',
  recruitee: 'Recruitee',
  google: 'Google',
  linkedin: 'LinkedIn',
  github: 'GitHub',
}

/** Split on whitespace while preserving leading/trailing punctuation on tokens. */
function splitWord(token: string): { lead: string; core: string; trail: string } {
  const match = /^([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}'-]*)([^\p{L}\p{N}]*)$/u.exec(token)
  if (!match) return { lead: '', core: token, trail: '' }
  return { lead: match[1], core: match[2], trail: match[3] }
}

function titleWord(core: string, forceCapitalize: boolean): string {
  if (!core) return core
  const lower = core.toLowerCase()

  if (ACRONYMS[lower]) return ACRONYMS[lower]
  if (BRANDS[lower]) return BRANDS[lower]

  // Preserve all-caps acronyms already in the string (e.g. NEXT)
  if (core.length > 1 && core === core.toUpperCase() && /^[A-Z0-9]+$/.test(core)) {
    return core
  }

  if (!forceCapitalize && SMALL_WORDS.has(lower)) {
    return lower
  }

  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

/**
 * Convert a phrase to Title Case. Clauses split on · | — – : ; . ! ? keep
 * independent first/last-word capitalization.
 */
export function toTitleCase(input: string): string {
  if (!input?.trim()) return input

  // Split into clauses so "Foo. Bar of baz." capitalizes each clause's edges.
  const clauseSplit = /([·|—–:;!?]+|\.(?:\s|$))/
  const parts = input.split(clauseSplit)

  return parts
    .map((part) => {
      if (!part || clauseSplit.test(part) || /^\s+$/.test(part)) return part

      const words = part.split(/(\s+)/)
      const wordIndexes: number[] = []
      for (let i = 0; i < words.length; i++) {
        if (words[i].trim() && !/^\s+$/.test(words[i])) wordIndexes.push(i)
      }
      if (wordIndexes.length === 0) return part

      const firstIdx = wordIndexes[0]
      const lastIdx = wordIndexes[wordIndexes.length - 1]

      return words
        .map((token, i) => {
          if (!token.trim() || /^\s+$/.test(token)) return token
          const { lead, core, trail } = splitWord(token)
          const force = i === firstIdx || i === lastIdx
          return lead + titleWord(core, force) + trail
        })
        .join('')
    })
    .join('')
}
