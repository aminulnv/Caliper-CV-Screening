import { useCallback, useEffect, useMemo, useState } from 'react'
import { Command } from 'cmdk'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  BarChart3,
  Briefcase,
  List,
  Search,
  Settings,
  User,
  Users,
  Play,
  SlidersHorizontal,
} from 'lucide-react'
import { JOB_TABS, NAV } from '@/config/copy'
import { api, type SearchResponse } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { readJobsCache } from '@/lib/jobs-cache'
import { prefetchRecruiteeApplicants } from '@/lib/applicants-cache'

const EMPTY: SearchResponse = { jobs: [], runs: [], candidates: [] }

type CommandPaletteProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable
}

type PaletteNavItem = {
  path: string
  label: string
  icon: typeof Briefcase
  keywords: string
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAdmin, canEdit, user } = useAuth()
  const jobIdFromRoute = useMemo(() => {
    const match = location.pathname.match(/^\/jobs\/([^/]+)\/?$/)
    return match ? decodeURIComponent(match[1]) : null
  }, [location.pathname])

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResponse>(EMPTY)
  const [loading, setLoading] = useState(false)
  const [searchError, setSearchError] = useState('')

  const close = useCallback(() => {
    onOpenChange(false)
    setQuery('')
    setResults(EMPTY)
    setSearchError('')
    setLoading(false)
  }, [onOpenChange])

  const go = useCallback(
    (path: string) => {
      close()
      navigate(path)
    },
    [close, navigate],
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange(!open)
        return
      }
      if (
        event.key === '/' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault()
        onOpenChange(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults(EMPTY)
      setLoading(false)
      setSearchError('')
      return
    }
    setLoading(true)
    setSearchError('')
    const timer = window.setTimeout(() => {
      api
        .search(trimmed)
        .then((data) => setResults(data))
        .catch(() => {
          setResults(EMPTY)
          setSearchError('Search Failed. Try Again.')
        })
        .finally(() => setLoading(false))
    }, 280)
    return () => window.clearTimeout(timer)
  }, [query, open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, close])

  const navItems = useMemo(() => {
    const items: PaletteNavItem[] = [
      { path: '/jobs', label: NAV.jobs, icon: Briefcase, keywords: 'jobs profiles' },
      { path: '/runs', label: NAV.processedCvs, icon: List, keywords: 'runs screening' },
      { path: '/activity', label: NAV.activity, icon: Activity, keywords: 'audit log' },
      { path: '/profile', label: NAV.profile, icon: User, keywords: 'account appearance' },
    ]
    if (canEdit) {
      items.splice(3, 0, {
        path: '/usage',
        label: NAV.usage,
        icon: BarChart3,
        keywords: 'credits budget',
      })
    }
    if (isAdmin) {
      items.push({
        path: '/settings',
        label: NAV.settings,
        icon: Settings,
        keywords: 'admin team',
      })
    }
    return items
  }, [canEdit, isAdmin])

  const jobActions = useMemo(() => {
    if (!jobIdFromRoute) return []
    const base = `/jobs/${encodeURIComponent(jobIdFromRoute)}`
    return [
      { path: `${base}?tab=candidates`, label: `Open ${JOB_TABS.applicants}`, icon: Users },
      { path: `${base}?tab=criteria`, label: `Open ${JOB_TABS.criteria}`, icon: SlidersHorizontal },
      { path: `${base}?tab=runs`, label: `Open ${JOB_TABS.screenings}`, icon: Play },
    ]
  }, [jobIdFromRoute])

  if (!open) return null

  const trimmed = query.trim()
  const showSearchState = trimmed.length >= 2

  return (
    <div className="cmdk-root" role="presentation">
      <button
        type="button"
        className="cmdk-backdrop"
        aria-label="Close Command Palette"
        onClick={close}
      />
      <Command
        className="cmdk-dialog"
        label="Command Palette"
        shouldFilter={!showSearchState}
        loop
      >
        <div className="cmdk-input-wrap">
          <Search size={16} className="cmdk-input-icon" aria-hidden />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder="Search or Jump to…"
            className="cmdk-input"
            autoFocus
          />
          <kbd className="cmdk-kbd">esc</kbd>
        </div>

        <Command.List className="cmdk-list">
          <Command.Empty className="cmdk-empty">
            {loading
              ? 'Searching…'
              : searchError
                ? searchError
                : showSearchState
                  ? `No Results for “${trimmed}”`
                  : 'Type at Least 2 Characters to Search'}
          </Command.Empty>

          <Command.Group heading="Navigate" className="cmdk-group">
            {navItems.map((item) => (
              <Command.Item
                key={item.path}
                value={`${item.label} ${item.keywords}`}
                className="cmdk-item"
                onSelect={() => go(item.path)}
              >
                <item.icon size={15} aria-hidden />
                <span>{item.label}</span>
              </Command.Item>
            ))}
          </Command.Group>

          {jobActions.length > 0 && (
            <Command.Group heading="This Job" className="cmdk-group">
              {jobActions.map((item) => (
                <Command.Item
                  key={item.path}
                  value={`job action ${item.label}`}
                  className="cmdk-item"
                  onSelect={() => go(item.path)}
                >
                  <item.icon size={15} aria-hidden />
                  <span>{item.label}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {showSearchState && !loading && !searchError && results.jobs.length > 0 && (
            <Command.Group heading="Jobs" className="cmdk-group">
              {results.jobs.map((job) => (
                <Command.Item
                  key={job.id}
                  value={`job ${job.name} ${job.dept ?? ''}`}
                  className="cmdk-item"
                  onSelect={() => {
                    const cached = readJobsCache(user?.sub)?.jobs as
                      | Array<{ id?: string; sourceRef?: string; source_ref?: string }>
                      | undefined
                    const hit = cached?.find((j) => j.id === job.id)
                    const sourceRef = hit?.sourceRef ?? hit?.source_ref
                    if (sourceRef) prefetchRecruiteeApplicants(sourceRef)
                    go(`/jobs/${encodeURIComponent(job.id)}`)
                  }}
                >
                  <Briefcase size={15} aria-hidden />
                  <span className="cmdk-item__main">
                    <span>{job.name}</span>
                    {job.dept && <span className="cmdk-item__meta">{job.dept}</span>}
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {showSearchState && !loading && !searchError && results.runs.length > 0 && (
            <Command.Group heading="Screenings" className="cmdk-group">
              {results.runs.map((run) => (
                <Command.Item
                  key={run.id}
                  value={`run ${run.job_name ?? ''} ${run.id}`}
                  className="cmdk-item"
                  onSelect={() => go(`/runs/${encodeURIComponent(run.id)}`)}
                >
                  <Play size={15} aria-hidden />
                  <span className="cmdk-item__main">
                    <span>{run.job_name ?? 'Screening'}</span>
                  </span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          {showSearchState && !loading && !searchError && results.candidates.length > 0 && (
            <Command.Group heading="Candidates" className="cmdk-group">
              {results.candidates.map((candidate) => {
                const path = candidate.run_id
                  ? `/runs/${candidate.run_id}${
                      candidate.id ? `?candidate=${encodeURIComponent(candidate.id)}` : ''
                    }`
                  : '/runs'
                return (
                  <Command.Item
                    key={candidate.id}
                    value={`candidate ${candidate.name ?? ''} ${candidate.job_name ?? ''}`}
                    className="cmdk-item"
                    onSelect={() => go(path)}
                  >
                    <Users size={15} aria-hidden />
                    <span className="cmdk-item__main">
                      <span>{candidate.name ?? 'Unnamed'}</span>
                      <span className="cmdk-item__meta">
                        {[
                          candidate.job_name,
                          candidate.score != null ? String(candidate.score) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </Command.Item>
                )
              })}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </div>
  )
}
