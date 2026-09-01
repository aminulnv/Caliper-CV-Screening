// @ts-nocheck
import React from 'react'
import { Icon } from '@/caliper/ui'

import { JOB_TABS } from '@/config/copy'

const TABS = [
  { id: 'overview', label: JOB_TABS.overview, icon: 'doc' },
  { id: 'criteria', label: JOB_TABS.criteria, icon: 'sliders' },
  { id: 'runs', label: JOB_TABS.screenings, icon: 'history' },
  { id: 'candidates', label: JOB_TABS.applicants, icon: 'users' },
  { id: 'related', label: JOB_TABS.suggestedTalent, icon: 'search' },
  { id: 'audit', label: JOB_TABS.activity, icon: 'list' },
]

export function JobTabNav({ activeTab, onTabChange, counts = {}, hiddenTabs = [], actions = null }) {
  const hidden = new Set(hiddenTabs)
  const visibleTabs = TABS.filter((tab) => !hidden.has(tab.id))

  return (
    <nav className="job-tab-nav" aria-label="Job Sections">
      <div className="job-tab-nav__scroll" role="tablist">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className="job-tab-btn"
            onClick={() => onTabChange(tab.id)}
          >
            <Icon name={tab.icon} size={14} aria-hidden />
            {tab.label}
            {counts[tab.id] != null && (
              <span className="job-tab-btn__count">{counts[tab.id]}</span>
            )}
          </button>
        ))}
      </div>
      {actions && <div className="job-tab-nav__actions">{actions}</div>}
    </nav>
  )
}
