/**
 * Enrich GitHub user profiles with public repos and README excerpts
 * so Talent reviewers can see open-source evidence.
 */

export const OPEN_SOURCE_SECTION_MARKER = '--- Open source ---';

export interface GithubRepoEvidence {
  name: string;
  url: string;
  description?: string;
  language?: string;
  stars: number;
  readmeExcerpt?: string;
}

export interface GithubEnrichment {
  login: string;
  profileUrl: string;
  bio?: string;
  company?: string;
  location?: string;
  publicRepos: number;
  repos: GithubRepoEvidence[];
  sectionMarkdown: string;
}

function githubToken(): string | undefined {
  return process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'caliper-cv-screening',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = githubToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function githubLoginFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host !== 'github.com' && !host.endsWith('.github.com')) return null;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length !== 1) return null;
    const login = segments[0];
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login)) return null;
    return login;
  } catch {
    return null;
  }
}

async function githubJson<T>(path: string): Promise<T | null> {
  const res = await fetch(`https://api.github.com${path}`, { headers: githubHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) {
    console.warn(`[github] ${path} failed (${res.status})`);
    return null;
  }
  return (await res.json()) as T;
}

async function fetchReadmeExcerpt(login: string, repo: string): Promise<string | undefined> {
  const res = await fetch(`https://api.github.com/repos/${login}/${repo}/readme`, {
    headers: { ...githubHeaders(), Accept: 'application/vnd.github.raw' },
  });
  if (!res.ok) return undefined;
  const text = await res.text();
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[[^\]]*\]\([^)]+\)/g, '$1')
    .replace(/[#>*_`|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, 220);
}

function oneLineWhy(repo: GithubRepoEvidence): string {
  if (repo.description?.trim()) return repo.description.trim().slice(0, 160);
  if (repo.readmeExcerpt?.trim()) return repo.readmeExcerpt.trim().slice(0, 160);
  if (repo.language) return `${repo.language} project`;
  return 'Public repository';
}

function buildSectionMarkdown(
  login: string,
  publicRepos: number,
  repos: GithubRepoEvidence[],
  bio?: string,
): string {
  const lines: string[] = [OPEN_SOURCE_SECTION_MARKER, `@${login} · ${publicRepos} public repos`];
  if (bio?.trim()) lines.push(bio.trim().slice(0, 240));
  for (const repo of repos) {
    const meta = [repo.language, repo.stars > 0 ? `${repo.stars}★` : null].filter(Boolean).join(', ');
    lines.push(`• ${repo.name}${meta ? ` (${meta})` : ''}: ${oneLineWhy(repo)}`);
  }
  return lines.join('\n');
}

export function appendOpenSourceSection(summary: string, sectionMarkdown: string): string {
  const base = summary.replace(/\n*--- Open source ---[\s\S]*$/i, '').trim();
  if (!sectionMarkdown.trim()) return base;
  if (!base) return sectionMarkdown.trim();
  return `${base}\n\n${sectionMarkdown.trim()}`;
}

export function stripOpenSourceSection(summary: string): string {
  return summary.replace(/\n*--- Open source ---[\s\S]*$/i, '').trim();
}

export function extractOpenSourceSection(summary: string | null | undefined): {
  background: string;
  openSource: string | null;
} {
  if (!summary?.trim()) return { background: '', openSource: null };
  const marker = summary.indexOf(OPEN_SOURCE_SECTION_MARKER);
  if (marker < 0) return { background: summary.trim(), openSource: null };
  const background = summary.slice(0, marker).trim();
  const openSource = summary.slice(marker + OPEN_SOURCE_SECTION_MARKER.length).trim();
  return { background, openSource: openSource || null };
}

export async function enrichGithubProfile(profileUrl: string): Promise<GithubEnrichment | null> {
  const login = githubLoginFromUrl(profileUrl);
  if (!login) return null;

  const user = await githubJson<{
    login: string;
    bio?: string | null;
    company?: string | null;
    location?: string | null;
    public_repos?: number;
    html_url?: string;
  }>(`/users/${encodeURIComponent(login)}`);
  if (!user) return null;

  const reposRaw =
    (await githubJson<
      Array<{
        name: string;
        html_url: string;
        description?: string | null;
        language?: string | null;
        stargazers_count?: number;
        fork?: boolean;
        archived?: boolean;
      }>
    >(`/users/${encodeURIComponent(login)}/repos?sort=updated&per_page=30`)) ?? [];

  const ranked = reposRaw
    .filter((r) => !r.fork && !r.archived)
    .sort((a, b) => (b.stargazers_count ?? 0) - (a.stargazers_count ?? 0) || a.name.localeCompare(b.name))
    .slice(0, 8);

  const topForReadme = ranked.slice(0, 5);
  const readmes = await Promise.all(
    topForReadme.map(async (repo) => ({
      name: repo.name,
      excerpt: await fetchReadmeExcerpt(login, repo.name),
    })),
  );
  const readmeByName = new Map(readmes.map((r) => [r.name, r.excerpt]));

  const repos: GithubRepoEvidence[] = ranked.map((repo) => ({
    name: repo.name,
    url: repo.html_url,
    description: repo.description?.trim() || undefined,
    language: repo.language ?? undefined,
    stars: repo.stargazers_count ?? 0,
    readmeExcerpt: readmeByName.get(repo.name),
  }));

  const publicRepos = typeof user.public_repos === 'number' ? user.public_repos : repos.length;
  const sectionMarkdown = buildSectionMarkdown(login, publicRepos, repos, user.bio ?? undefined);

  return {
    login: user.login || login,
    profileUrl: user.html_url || `https://github.com/${login}`,
    bio: user.bio?.trim() || undefined,
    company: user.company?.trim() || undefined,
    location: user.location?.trim() || undefined,
    publicRepos,
    repos,
    sectionMarkdown,
  };
}
