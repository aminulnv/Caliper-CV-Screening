// @ts-nocheck
// Page 5 — Settings
import React from 'react'
import { Btn, Icon, PageLoading, RoleBlockedPage, PageHeader } from '@/caliper/ui'
import { api } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { InviteMemberModal } from '@/caliper/components/InviteMemberModal'
import { ConfirmModal } from '@/components/ConfirmModal'
import { SettingsPanel } from '@/caliper/components/settings/SettingsPanel'
import { SettingsFieldRow } from '@/caliper/components/settings/SettingsFieldRow'
import { SettingsNav, useSettingsSectionObserver } from '@/caliper/components/settings/SettingsNav'
import { SaveBanner } from '@/caliper/components/settings/SaveBanner'
import { ApiProviderSection } from '@/caliper/components/settings/ApiProviderSection'
import { TeamAccessPanel } from '@/caliper/components/settings/TeamAccessPanel'
import { SETTINGS_SECTIONS } from '@/caliper/components/settings/settings-utils'
import { readTableDensity, writeTableDensity } from '@/lib/table-density'

const CONFIDENCE_OPTIONS = [
  { value: 50, label: 'Lenient · 50%' },
  { value: 60, label: 'Balanced · 60%' },
  { value: 75, label: 'Strict · 75%' },
  { value: 85, label: 'Very Strict · 85%' },
]

function SettingsPage() {
  const { isAdmin } = useAuth()
  const [settings, setSettings] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [saveMsg, setSaveMsg] = React.useState(null)

  const [team, setTeam] = React.useState(null)
  const [teamLoading, setTeamLoading] = React.useState(true)
  const [teamError, setTeamError] = React.useState(null)
  const [showInvite, setShowInvite] = React.useState(false)
  const [inviting, setInviting] = React.useState(false)
  const [confirmRemove, setConfirmRemove] = React.useState(null)
  const [creditTopUpDrafts, setCreditTopUpDrafts] = React.useState({})
  const [creditSaving, setCreditSaving] = React.useState(null)

  const [anthropicKey, setAnthropicKey] = React.useState('')
  const [openaiKey, setOpenaiKey] = React.useState('')
  const [defaultModel, setDefaultModel] = React.useState('claude-sonnet-4-6')
  const [confidenceThreshold, setConfidenceThreshold] = React.useState(60)
  const [cvRetentionDays, setCvRetentionDays] = React.useState(90)
  const [evaluationRetentionDays, setEvaluationRetentionDays] = React.useState('never')
  const [tableDensity, setTableDensity] = React.useState(() => readTableDensity())

  const sectionIds = React.useMemo(() => {
    const ids = ['ai-provider', 'screening', 'team']
    if (settings?.has_recruitee_key) ids.push('integrations')
    ids.push('retention')
    return ids
  }, [settings?.has_recruitee_key])

  const navSections = React.useMemo(
    () => SETTINGS_SECTIONS.filter((s) => sectionIds.includes(s.id)),
    [sectionIds],
  )

  const activeSection = useSettingsSectionObserver(sectionIds)

  const loadTeam = React.useCallback(() => {
    setTeamLoading(true)
    setTeamError(null)
    api.workspace.listMembers()
      .then(setTeam)
      .catch((e) => setTeamError(e?.message ?? 'Failed to Load Team.'))
      .finally(() => setTeamLoading(false))
  }, [])

  React.useEffect(() => {
    api.settings.get()
      .then((s) => {
        setSettings(s)
        setDefaultModel(s.default_model ?? 'claude-sonnet-4-6')
        setConfidenceThreshold(s.confidence_threshold ?? 60)
        setCvRetentionDays(s.cv_retention_days ?? 90)
        setEvaluationRetentionDays(
          s.evaluation_retention_days == null ? 'never' : s.evaluation_retention_days,
        )
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  React.useEffect(() => {
    if (isAdmin) loadTeam()
  }, [isAdmin, loadTeam])

  const save = async (body) => {
    setSaving(true)
    setSaveMsg(null)
    try {
      await api.settings.update(body)
      setSaveMsg({ ok: true, text: 'Saved.' })
      const s = await api.settings.get()
      setSettings(s)
    } catch (e) {
      setSaveMsg({ ok: false, text: e.message ?? 'Save Failed.' })
    } finally {
      setSaving(false)
      setTimeout(() => setSaveMsg(null), 3000)
    }
  }

  if (!isAdmin) {
    return (
      <RoleBlockedPage
        className="settings-page"
        icon="shield"
        title="Settings Unavailable"
        description="Your Role Cannot Change Workspace Configuration. Contact an Admin If You Need Access."
      />
    )
  }

  if (loading) {
    return (
      <div className="page settings-page page--loading">
        <PageLoading title="Loading Settings" message="Fetching Workspace Configuration…" />
      </div>
    )
  }

  const supportedModels = settings?.supported_models ?? [
    'claude-sonnet-4-6',
    'claude-opus-4-7',
    'claude-haiku-4-5-20251001',
    'gpt-4o',
    'gpt-4o-mini',
  ]

  const handleInvite = async ({ email, role }) => {
    setInviting(true)
    try {
      await api.workspace.invite({ email, role })
      loadTeam()
    } finally {
      setInviting(false)
    }
  }

  const handleRoleChange = async (memberId, role) => {
    try {
      await api.workspace.updateMemberRole(memberId, role)
      loadTeam()
    } catch (e) {
      setTeamError(e?.message ?? 'Could Not Update Role.')
    }
  }

  const handleTopUp = async (member, amountUsd) => {
    const amount = Number(amountUsd)
    if (!Number.isFinite(amount) || amount <= 0) {
      setTeamError('Credit Amount Must Be a Positive Number.')
      return
    }
    setCreditSaving(member.id)
    setTeamError(null)
    try {
      await api.workspace.topUpMemberCredits(member.id, amount)
      loadTeam()
      setCreditTopUpDrafts((prev) => {
        const next = { ...prev }
        delete next[member.id]
        return next
      })
    } catch (e) {
      setTeamError(e?.message ?? 'Could Not Add Credits.')
    } finally {
      setCreditSaving(null)
    }
  }

  const handleSetUnlimited = async (member) => {
    setCreditSaving(member.id)
    setTeamError(null)
    try {
      await api.workspace.setMemberCreditsUnlimited(member.id)
      loadTeam()
    } catch (e) {
      setTeamError(e?.message ?? 'Could Not Set Unlimited Credits.')
    } finally {
      setCreditSaving(null)
    }
  }

  const handleRemove = async () => {
    if (!confirmRemove) return
    try {
      if (confirmRemove.type === 'member') {
        await api.workspace.removeMember(confirmRemove.id)
      } else {
        await api.workspace.revokeInvite(confirmRemove.id)
      }
      setConfirmRemove(null)
      loadTeam()
    } catch (e) {
      setTeamError(e?.message ?? 'Could Not Remove.')
      setConfirmRemove(null)
    }
  }

  const confidenceLabel = CONFIDENCE_OPTIONS.find((o) => o.value === confidenceThreshold)?.label

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Manage API Keys, Screening Defaults, Team Access, and AI Credit Pools for This Workspace."
      />

      <SaveBanner message={saveMsg} />

      <div className="settings-page__layout">
        <SettingsNav sections={navSections} active={activeSection} />

        <main className="settings-page__main">
          <SettingsPanel
            id="ai-provider"
            icon="sparkle"
            title="AI Provider"
            sub="Workspace API Keys Are Encrypted at Rest and Never Exposed to the Browser After Saving."
          >
            <ApiProviderSection
              settings={settings}
              defaultModel={defaultModel}
              onDefaultModelChange={setDefaultModel}
              anthropicKey={anthropicKey}
              onAnthropicKeyChange={setAnthropicKey}
              openaiKey={openaiKey}
              onOpenaiKeyChange={setOpenaiKey}
              supportedModels={supportedModels}
              saving={saving}
              onSaveModel={() => save({ default_model: defaultModel })}
              onSaveAnthropicKey={() => {
                save({ anthropic_key: anthropicKey })
                setAnthropicKey('')
              }}
              onSaveOpenaiKey={() => {
                save({ openai_key: openaiKey })
                setOpenaiKey('')
              }}
            />
          </SettingsPanel>

          <SettingsPanel
            id="screening"
            icon="sliders"
            title="Screening Defaults"
            sub="Apply Across Every New Screening Run."
          >
            <SettingsFieldRow
              label="Minimum Confidence"
              hint="Below This, a Criterion Match Is Flagged for Manual Review."
            >
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <select
                  className="sel"
                  value={confidenceThreshold}
                  onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                  style={{ minWidth: 180 }}
                  aria-label="Minimum Confidence Threshold"
                >
                  {CONFIDENCE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <Btn
                  variant="ghost"
                  disabled={saving}
                  onClick={() => save({ confidence_threshold: confidenceThreshold })}
                >
                  Save
                </Btn>
              </div>
            </SettingsFieldRow>
            {confidenceLabel && (
              <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                Current: <strong>{confidenceLabel}</strong>
              </p>
            )}
            <SettingsFieldRow
              label="Table Density"
              hint="Comfortable Spacing for Job and Run Lists, or Compact Rows for Large Workspaces."
            >
              <select
                className="sel"
                value={tableDensity}
                onChange={(e) => {
                  const next = e.target.value === 'compact' ? 'compact' : 'comfy'
                  setTableDensity(next)
                  writeTableDensity(next)
                }}
                style={{ minWidth: 180 }}
                aria-label="Table Row Density"
              >
                <option value="comfy">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </SettingsFieldRow>
          </SettingsPanel>

          <SettingsPanel
            id="team"
            icon="users"
            title="Team & Credits"
            sub="Editors Run Screenings. Viewers See Results Only. Add AI Credits When Someone Runs Out, or Set Unlimited Pay-as-You-Go."
            flush
          >
            <TeamAccessPanel
              team={team}
              teamLoading={teamLoading}
              teamError={teamError}
              topUpDrafts={creditTopUpDrafts}
              creditSaving={creditSaving}
              onInviteClick={() => setShowInvite(true)}
              onRoleChange={handleRoleChange}
              onTopUpDraftChange={(id, value) => setCreditTopUpDrafts((prev) => ({ ...prev, [id]: value }))}
              onTopUp={handleTopUp}
              onSetUnlimited={handleSetUnlimited}
              onRemoveMember={setConfirmRemove}
              onRevokeInvite={setConfirmRemove}
            />
          </SettingsPanel>

          <InviteMemberModal
            open={showInvite}
            onClose={() => setShowInvite(false)}
            onInvite={handleInvite}
            inviting={inviting}
          />

          <ConfirmModal
            open={Boolean(confirmRemove)}
            onClose={() => setConfirmRemove(null)}
            onConfirm={handleRemove}
            title={confirmRemove?.type === 'invite' ? 'Revoke Invite?' : 'Remove Member?'}
            message={
              confirmRemove
                ? `${confirmRemove.label} Will Lose Access to This Workspace.`
                : undefined
            }
            confirmLabel={confirmRemove?.type === 'invite' ? 'Revoke' : 'Remove'}
            variant="danger"
          />

          {settings?.has_recruitee_key && (
            <SettingsPanel
              id="integrations"
              icon="database"
              title="Integrations"
              sub="Recruitee Is Connected Via a Platform-Managed API Token."
            >
              <div className="settings-integration-callout">
                <div className="settings-integration-callout__icon" aria-hidden>
                  <Icon name="database" size={20} />
                </div>
                <p style={{ margin: 0 }}>
                  Pipeline Pushes from Screening Results Update Recruitee Using the Shared Integration Token.
                  Recruitee Audit Logs Will Show{' '}
                  <strong>{settings.recruitee_platform_actor_label ?? 'The Platform Integration Account'}</strong>,
                  Not the Caliper User Who Clicked. Caliper Always Records Who Made Each Disposition Decision.
                </p>
              </div>
            </SettingsPanel>
          )}

          <SettingsPanel
            id="retention"
            icon="history"
            title="Data Retention"
            sub="Uploaded CV Files and Old Screening Runs Are Purged Automatically. Recruitee CVs Are Never Stored in Caliper."
            footer={
              <Btn
                variant="primary"
                disabled={saving}
                onClick={() => save({
                  cv_retention_days: cvRetentionDays,
                  evaluation_retention_days: evaluationRetentionDays === 'never' ? null : evaluationRetentionDays,
                })}
              >
                Save Retention
              </Btn>
            }
          >
            <SettingsFieldRow label="CV Files" hint="Uploaded PDFs in S3 Only, Not Recruitee.">
              <select
                className="sel"
                style={{ minWidth: 160 }}
                value={cvRetentionDays}
                onChange={(e) => setCvRetentionDays(Number(e.target.value))}
                aria-label="CV File Retention"
              >
                <option value={30}>30 Days</option>
                <option value={90}>90 Days</option>
                <option value={180}>180 Days</option>
                <option value={365}>1 Year</option>
              </select>
            </SettingsFieldRow>
            <SettingsFieldRow label="Evaluation Results" hint="Scores, Quotes, and Run History.">
              <select
                className="sel"
                style={{ minWidth: 160 }}
                value={evaluationRetentionDays === 'never' ? 'never' : evaluationRetentionDays}
                onChange={(e) => {
                  const v = e.target.value
                  setEvaluationRetentionDays(v === 'never' ? 'never' : Number(v))
                }}
                aria-label="Evaluation Retention"
              >
                <option value={180}>180 Days</option>
                <option value={365}>1 Year</option>
                <option value={730}>2 Years</option>
                <option value="never">Indefinite</option>
              </select>
            </SettingsFieldRow>
            <SettingsFieldRow
              label="Recruiter Overrides"
              hint="Runs with an Override Are Kept Until You Delete Them Manually."
            >
              <span className="mono muted" style={{ fontSize: 13 }}>Audit-Protected · Not Auto-Deleted</span>
            </SettingsFieldRow>
          </SettingsPanel>
        </main>
      </div>
    </div>
  )
}

export default SettingsPage
