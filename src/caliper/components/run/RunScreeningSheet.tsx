// @ts-nocheck
import React from 'react'
import { HERO_PROFILE } from '@/caliper/data'
import { api } from '@/services/api'
import type { JobPriorScreening } from '@/services/api'
import { labelForModel, resolveRunnableModel } from '@/lib/screening-models'
import { getCachedApplicants, loadRecruiteeApplicants } from '@/lib/applicants-cache'
import {
  buildPipelineColumns,
  pipelineStageIdSet,
  resolveStageBucketId,
} from '@/lib/recruitee-pipeline'
import { shapeJobRow } from '@/lib/job-profile'
import { ChecklistRow } from '@/caliper/components/CriteriaChecklist'
import { CTA } from '@/config/copy'
import { RerunConflictAlert, formatPriorScreeningMeta } from '@/caliper/components/RerunConflictAlert'
import { getCriteriaListsForProfile } from '@/caliper/components/jobs/jobs-utils'
import { Icon, Btn, IconBtn, Badge } from '@/caliper/ui'
import { ProgressBar } from '@/components/ui/progress-bar'

function formatFileSizeJob(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}



function delayJob(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildPriorScreeningIndex(screenings: JobPriorScreening[]) {
  const byRecruiteeId = new Map();

  for (const s of screenings ?? []) {
    const id = s.recruitee_applicant_id;
    if (!id || String(id) === 'undefined') continue;
    const key = String(id);
    const existing = byRecruiteeId.get(key);
    if (existing) existing.count += 1;
    else byRecruiteeId.set(key, { latest: s, count: 1 });
  }
  return { byRecruiteeId };
}

/** Match prior screenings by Recruitee applicant id only (never email — avoids false positives). */
function lookupPriorForRow(row, priorIndex) {
  return priorIndex.byRecruiteeId.get(applicantIdForRow(row)) ?? null;
}

function isPriorScreenedRow(row, priorIndex) {
  return priorIndex.byRecruiteeId.has(applicantIdForRow(row));
}

function lookupPriorConflict(row, rowIndex, priorIndex) {
  const hit = lookupPriorForRow(row, priorIndex);
  if (!hit?.latest?.run_id) return null;
  return {
    rowIndex,
    applicantId: String(row.id),
    name: row.name,
    run_id: hit.latest.run_id,
    run_status: hit.latest.run_status,
    run_created_at: hit.latest.run_created_at,
    score: hit.latest.score,
    priorRunCount: hit.count,
  };
}

/** null = every selectable applicant in the current list is selected. */
function pickInitialApplicantSelection(applicants, stages, initialStageId) {
  if (!initialStageId || initialStageId === 'all') return null;
  const pipelineStageIds = pipelineStageIdSet(stages);
  const ids = new Set();
  for (const applicant of applicants) {
    if (applicant.disqualified) continue;
    if (resolveStageBucketId(applicant.stage_id, pipelineStageIds) !== initialStageId) continue;
    ids.add(String(applicant.id));
  }
  return ids;
}

function applicantIdForRow(row) {
  return String(row?.id);
}

function effectiveApplicantIdSet(selectedIds, rows) {
  const allIds = rows.map((r) => applicantIdForRow(r));
  return selectedIds === null ? new Set(allIds) : new Set(selectedIds);
}

/** Build selection for run sheet, skipping applicants already screened on this job. */
function buildRunSheetSelection({ rows, priorIndex, stageId = null, pipelineStageIds }) {
  const next = new Set();
  for (const row of rows) {
    if (stageId && resolveStageBucketId(row.stage_id, pipelineStageIds) !== stageId) continue;
    if (isPriorScreenedRow(row, priorIndex)) continue;
    next.add(applicantIdForRow(row));
  }
  return next;
}

function excludePriorScreenedFromSelection(selectedIds, rows, priorScreenings) {
  const index = buildPriorScreeningIndex(priorScreenings);
  if (index.byRecruiteeId.size === 0) return { next: selectedIds, changed: false };
  const next = effectiveApplicantIdSet(selectedIds, rows);
  let changed = false;
  for (const row of rows) {
    const id = applicantIdForRow(row);
    if (index.byRecruiteeId.has(id) && next.has(id)) {
      next.delete(id);
      changed = true;
    }
  }
  return { next: changed ? next : selectedIds, changed };
}

export function RunScreeningSheet({ profile: initialProfile, initialStage, onClose, go, onEditCriteria }) {
  const [profile, setProfile] = React.useState(initialProfile);
  const [workspaceSettings, setWorkspaceSettings] = React.useState(null);

  React.useEffect(() => {
    setProfile(initialProfile);
  }, [initialProfile]);

  React.useEffect(() => {
    api.settings.get().then(setWorkspaceSettings).catch(() => setWorkspaceSettings(null));
  }, []);

  React.useEffect(() => {
    if (!initialProfile.id || initialProfile.id === HERO_PROFILE.id) return;
    api.jobs
      .get(initialProfile.id)
      .then((job) => setProfile(shapeJobRow(job as unknown as Record<string, unknown>)))
      .catch(() => {});
  }, [initialProfile.id]);

  const preferredModel = profile.screeningModel || workspaceSettings?.default_model || 'claude-sonnet-4-6';
  const runnable = React.useMemo(
    () => resolveRunnableModel(preferredModel, workspaceSettings?.allowed_models, workspaceSettings),
    [preferredModel, workspaceSettings],
  );

  const criteria = React.useMemo(() => getCriteriaListsForProfile(profile), [profile]);
  const criteriaCount = criteria.must.length + criteria.nice.length + criteria.flag.length;
  const hasCriteria = criteriaCount > 0;

  const [step, setStep] = React.useState(1);
  const [cvMode, setCvMode] = React.useState(profile.source === 'recruitee' ? 'recruitee' : 'manual');
  const [selectedApplicantIds, setSelectedApplicantIds] = React.useState(null);
  const [stageScope, setStageScope] = React.useState(initialStage ?? 'all');

  React.useEffect(() => {
    if (initialStage != null) setStageScope(initialStage);
  }, [initialStage]);
  const [uploadedFiles, setUploadedFiles] = React.useState([]);
  const [activeUploadId, setActiveUploadId] = React.useState(null);
  const [completedUploadIds, setCompletedUploadIds] = React.useState(() => new Set());
  const [recruiteeApplicants, setRecruiteeApplicants] = React.useState([]);
  const [pipelineStages, setPipelineStages] = React.useState([]);
  const [recruiteeLoading, setRecruiteeLoading] = React.useState(false);
  const [runProcessing, setRunProcessing] = React.useState(null);
  const [runError, setRunError] = React.useState(null);
  const [runNote, setRunNote] = React.useState('');
  const [priorScreenings, setPriorScreenings] = React.useState([]);
  const [priorScreeningsReady, setPriorScreeningsReady] = React.useState(false);
  const [usageEstimate, setUsageEstimate] = React.useState(null);
  const runCancelRef = React.useRef(false);
  const fileInputRef = React.useRef(null);
  const autoExcludedPriorRef = React.useRef(false);
  const applicantSelectionInitializedRef = React.useRef(false);
  const isHero = profile.id === HERO_PROFILE.id;

  React.useEffect(() => {
    setStep(1);
    setCvMode(profile.source === 'recruitee' ? 'recruitee' : 'manual');
    setSelectedApplicantIds(null);
    setUploadedFiles([]);
    setActiveUploadId(null);
    setCompletedUploadIds(new Set());
    setRunProcessing(null);
    setRunError(null);
    setRunNote('');
    autoExcludedPriorRef.current = false;
    applicantSelectionInitializedRef.current = false;
    runCancelRef.current = false;
  }, [profile.id]);

  React.useEffect(() => () => { runCancelRef.current = true; }, []);

  React.useEffect(() => {
    if (isHero || !profile?.id) {
      setPriorScreenings([]);
      setPriorScreeningsReady(false);
      return;
    }
    let cancelled = false;
    setPriorScreeningsReady(false);
    api.jobs.priorScreenings(profile.id)
      .then(({ screenings }) => {
        if (!cancelled) {
          setPriorScreenings(screenings ?? []);
          setPriorScreeningsReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPriorScreenings([]);
          setPriorScreeningsReady(true);
        }
      });
    return () => { cancelled = true; };
  }, [profile.id, isHero]);

  React.useEffect(() => {
    if (!profile.sourceRef || profile.source !== 'recruitee') {
      setRecruiteeApplicants([]);
      setPipelineStages([]);
      setRecruiteeLoading(false);
      return;
    }
    const applyPayload = (data) => {
      setRecruiteeApplicants(data.applicants ?? []);
      setPipelineStages(data.pipeline?.stages ?? []);
      if (applicantSelectionInitializedRef.current) return;
      applicantSelectionInitializedRef.current = true;
      setSelectedApplicantIds(
        pickInitialApplicantSelection(
          data.applicants ?? [],
          data.pipeline?.stages ?? [],
          initialStage,
        ),
      );
    };
    let cancelled = false;
    const cached = getCachedApplicants(profile.sourceRef);
    if (cached?.applicants?.length) {
      applyPayload(cached);
      setRecruiteeLoading(false);
    } else {
      setRecruiteeLoading(true);
    }
    loadRecruiteeApplicants(profile.sourceRef)
      .then((data) => {
        if (cancelled) return;
        applyPayload(data);
      })
      .catch(() => {
        if (!cancelled) {
          setRecruiteeApplicants([]);
          setPipelineStages([]);
        }
      })
      .finally(() => {
        if (!cancelled) setRecruiteeLoading(false);
      });
    return () => { cancelled = true; };
  }, [profile.id, profile.sourceRef, profile.source, initialStage]);

  /** Disqualified applicants are never screenable, so they never reach the sheet. */
  const rows = React.useMemo(
    () =>
      recruiteeApplicants
        .filter((a) => !a.disqualified)
        .map((a) => {
          const hasDirectCv = Boolean(a.cv_url?.startsWith('http'));
          const hasFetchableCv =
            hasDirectCv || Boolean(a.cv_url?.startsWith('recruitee-applicant:'));
          return {
            id: a.id,
            placement_id: a.placement_id ?? null,
            name: a.name || 'Unknown',
            email: a.email ?? null,
            loc: a.location || '-',
            stage_id: a.stage_id ?? null,
            cv_url: a.cv_url,
            status: hasFetchableCv ? 'ok' : 'warn',
            cvLabel: hasDirectCv ? 'Attached' : hasFetchableCv ? 'On Recruitee' : 'Missing',
            reason: hasFetchableCv ? '' : 'No CV Attached in Recruitee',
          };
        }),
    [recruiteeApplicants],
  );

  const pipelineStageIds = React.useMemo(() => pipelineStageIdSet(pipelineStages), [pipelineStages]);

  const disqualifiedExcludedCount = React.useMemo(
    () => recruiteeApplicants.filter((a) => a.disqualified).length,
    [recruiteeApplicants],
  );

  const priorIndex = React.useMemo(
    () => buildPriorScreeningIndex(priorScreenings),
    [priorScreenings],
  );

  const rowSel = React.useMemo(() => {
    return rows.map((r) => {
      if (selectedApplicantIds === null) {
        return !isPriorScreenedRow(r, priorIndex);
      }
      return selectedApplicantIds.has(applicantIdForRow(r));
    });
  }, [rows, selectedApplicantIds, priorIndex]);

  const nSelectedRec = rowSel.filter(Boolean).length;
  const nSelectedOkRec = rows.filter((c, i) => rowSel[i] && c.status === 'ok').length;
  const nWarnSelected = rows.filter((c, i) => rowSel[i] && c.status === 'warn').length;
  const selectableApplicantCount = rows.filter((r) => !isPriorScreenedRow(r, priorIndex)).length;
  const recruiteeScreenableCount = rows.filter((r) => r.status === 'ok' && !isPriorScreenedRow(r, priorIndex)).length;

  const nExcludedScreened = React.useMemo(
    () => rows.filter((r) => isPriorScreenedRow(r, priorIndex)).length,
    [rows, priorIndex],
  );

  React.useEffect(() => {
    if (autoExcludedPriorRef.current) return;
    if (cvMode !== 'recruitee' || recruiteeLoading || isHero) return;
    if (!recruiteeApplicants.length) return;
    if (!priorScreeningsReady) return;

    autoExcludedPriorRef.current = true;
    const { next, changed } = excludePriorScreenedFromSelection(
      selectedApplicantIds,
      rows,
      priorScreenings,
    );
    if (changed) {
      setSelectedApplicantIds(next);
      setStageScope('custom');
    }
  }, [
    cvMode,
    recruiteeLoading,
    isHero,
    priorScreenings,
    priorScreeningsReady,
    recruiteeApplicants,
    rows,
    selectedApplicantIds,
  ]);

  const rowIndexById = React.useMemo(() => {
    const map = new Map();
    rows.forEach((row, index) => map.set(applicantIdForRow(row), index));
    return map;
  }, [rows]);

  const stageColumns = React.useMemo(
    () => buildPipelineColumns(pipelineStages, rows),
    [pipelineStages, rows],
  );

  const sheetGroups = React.useMemo(
    () =>
      stageColumns.map(({ stage, items }) => ({
        stage,
        rows: items.map((row) => ({ r: row, i: rowIndexById.get(applicantIdForRow(row)) })),
      })),
    [stageColumns, rowIndexById],
  );

  const visibleSheetGroups =
    stageScope === 'all' || stageScope === 'custom'
      ? sheetGroups
      : sheetGroups.filter((g) => g.stage.id === stageScope);

  const scopedStageName =
    stageColumns.find((col) => col.stage.id === stageScope)?.stage.name ?? null;

  const applyStageScope = (stageId) => {
    setStageScope(stageId);
    setSelectedApplicantIds(
      buildRunSheetSelection({
        rows,
        priorIndex,
        stageId: stageId === 'all' ? null : stageId,
        pipelineStageIds,
      }),
    );
  };
  const toggleRecruiteeRow = (i) => {
    const row = rows[i];
    if (!row) return;
    const id = applicantIdForRow(row);
    if (!id || id === 'undefined') return;
    setSelectedApplicantIds((prev) => {
      const next = effectiveApplicantIdSet(prev, rows);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setStageScope('custom');
  };
  const toggleStageRows = (stageId, select) => {
    setSelectedApplicantIds((prev) => {
      const next = effectiveApplicantIdSet(prev, rows);
      for (const row of rows) {
        if (resolveStageBucketId(row.stage_id, pipelineStageIds) !== stageId) continue;
        const id = applicantIdForRow(row);
        if (!id || id === 'undefined') continue;
        if (select) {
          if (!isPriorScreenedRow(row, priorIndex)) next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
    setStageScope('custom');
  };

  const rerunConflicts = React.useMemo(() => {
    if (cvMode !== 'recruitee' || !priorScreeningsReady) return [];
    const list = [];
    rows.forEach((row, i) => {
      const id = applicantIdForRow(row);
      const selected = selectedApplicantIds === null
        ? !isPriorScreenedRow(row, priorIndex)
        : selectedApplicantIds.has(id);
      if (!selected || row.status !== 'ok') return;
      const conflict = lookupPriorConflict(row, i, priorIndex);
      if (conflict) list.push(conflict);
    });
    return list;
  }, [cvMode, rows, selectedApplicantIds, priorIndex, priorScreeningsReady]);

  const deselectConflict = React.useCallback((rowIndex) => {
    const applicantId = applicantIdForRow(rows[rowIndex]);
    if (!applicantId || applicantId === 'undefined') return;
    setSelectedApplicantIds((prev) => {
      const next = effectiveApplicantIdSet(prev, rows);
      next.delete(applicantId);
      return next;
    });
    setStageScope('custom');
  }, [rows]);

  const deselectAllConflicts = React.useCallback(() => {
    setSelectedApplicantIds((prev) => {
      const next = effectiveApplicantIdSet(prev, rows);
      rows.forEach((row) => {
        const id = applicantIdForRow(row);
        if (row.status === 'ok' && id && id !== 'undefined' && priorIndex.byRecruiteeId.has(id)) {
          next.delete(id);
        }
      });
      return next;
    });
    setStageScope('custom');
  }, [rows, priorIndex]);

  const addUploadedFiles = (fileList) => {
    const maxBytes = 25 * 1024 * 1024;
    const next = [...uploadedFiles];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!f || !f.name) continue;
      if (f.size > maxBytes) continue;
      const lower = f.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.docx') && !lower.endsWith('.doc')) continue;
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      next.push({
        id: `up-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
        file: f,
        name: f.name,
        size: f.size,
      });
    }
    setUploadedFiles(next);
  };

  const cvSum = {
    selected: cvMode === 'manual' ? uploadedFiles.length : nSelectedOkRec,
    warnings: cvMode === 'recruitee' ? nWarnSelected : 0,
    noteLines: cvMode === 'manual'
      ? (uploadedFiles.length ? uploadedFiles.map((f) => `${f.name} · ${formatFileSizeJob(f.size)}`) : ['No Files Added Yet.'])
      : (nWarnSelected > 0 ? rows.filter((c, i) => rowSel[i] && c.status === 'warn').map((c) => `${c.name}: ${c.reason}`) : ['No Parse Warnings.']),
  };

  React.useEffect(() => {
    if (step !== 2 || isHero || !cvSum.selected) {
      setUsageEstimate(null);
      return;
    }
    let cancelled = false;
    api.usage.estimate({
      cv_count: cvSum.selected,
      criteria_count: criteriaCount,
      model: runnable.modelId,
    })
      .then((est) => { if (!cancelled) setUsageEstimate(est); })
      .catch(() => { if (!cancelled) setUsageEstimate(null); });
    return () => { cancelled = true; };
  }, [step, isHero, cvSum.selected, criteriaCount, runnable.modelId]);

  const budgetBlocked = usageEstimate?.status === 'blocked';
  const budgetWarn = usageEstimate?.status === 'warn';

  const formatEstUsd = (n) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return '-';
    return v < 0.01 ? `$${v.toFixed(4)}` : v < 1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`;
  };

  const canRun =
    hasCriteria
    && !runnable.error
    && !budgetBlocked
    && !(cvMode === 'manual' && uploadedFiles.length === 0)
    && !(cvMode === 'recruitee' && nSelectedOkRec === 0);

  const continueBlockedReason = !hasCriteria
    ? 'Add and Save at Least One Criterion on the Criteria Tab First'
    : budgetBlocked
      ? 'AI Credits Exhausted'
    : runnable.error
      ? runnable.error
      : cvMode === 'recruitee' && !priorScreeningsReady
        ? 'Loading Prior Screening History…'
      : cvMode === 'recruitee' && nSelectedOkRec === 0
        ? (nSelectedRec > 0 ? 'Selected Applicants Need Attached CVs' : 'Select at Least One Applicant with a CV')
        : cvMode === 'recruitee' && !rowSel.some(Boolean)
          ? 'Select at Least One Applicant'
          : cvMode === 'manual' && !uploadedFiles.length
            ? 'Upload at Least One CV'
            : null;

  const startRealRun = React.useCallback(async () => {
    if (!canRun) return;
    runCancelRef.current = false;
    setRunError(null);
    try {
      let cvSources = [];
      if (cvMode === 'manual') {
        const total = uploadedFiles.length;
        setCompletedUploadIds(new Set());
        setActiveUploadId(null);
        setRunProcessing({ label: 'Uploading CVs…', progress: 5 });
        for (let i = 0; i < uploadedFiles.length; i++) {
          if (runCancelRef.current) {
            setActiveUploadId(null);
            setCompletedUploadIds(new Set());
            setRunProcessing(null);
            return;
          }
          const file = uploadedFiles[i];
          setActiveUploadId(file.id);
          setRunProcessing({
            label: `Uploading ${file.name}… (${i + 1}/${total})`,
            progress: Math.max(5, Math.round((i / total) * 75)),
          });
          const { path, filename } = await api.cv.upload(file.file);
          cvSources.push({ type: 'storage', path, name: filename });
          setCompletedUploadIds((prev) => new Set(prev).add(file.id));
          setRunProcessing({
            label: `Uploaded ${filename} (${i + 1}/${total})`,
            progress: Math.round(((i + 1) / total) * 75),
          });
        }
        setActiveUploadId(null);
      } else {
        const sel = rowSel;
        cvSources = rows
          .filter((r, i) => sel[i] && r.status === 'ok')
          .map((r) => ({
            type: 'recruitee',
            applicant_id: r.id,
            placement_id: r.placement_id ?? undefined,
            cv_url: r.cv_url?.startsWith('http')
              ? r.cv_url
              : `Recruitee-applicant:${r.id}`,
            name: r.name,
            ...(r.email ? { email: r.email } : {}),
          }));
      }
      if (runCancelRef.current) { setRunProcessing(null); return; }
      setRunProcessing({ label: 'Starting Screening Run…', progress: 85 });
      const modelId = profile.screeningModel || undefined;
      const created = await api.runs.create({
        job_id: profile.id,
        cv_sources: cvSources,
        ...(modelId ? { model_id: modelId } : {}),
        ...(runNote.trim() ? { run_note: runNote.trim() } : {}),
      });
      const { run_id } = created;
      if (created.model_notice) {
        setRunError(created.model_notice);
        await delayJob(2500);
        setRunError(null);
      }
      setRunProcessing({ label: 'Run Created. Opening Results…', progress: 100 });
      await delayJob(300);
      if (runCancelRef.current) { setRunProcessing(null); return; }
      setRunProcessing(null);
      onClose();
      go('results', run_id);
    } catch (err) {
      setActiveUploadId(null);
      setCompletedUploadIds(new Set());
      setRunProcessing(null);
      setRunError(err?.message ?? 'Failed to Start Run. Please Try Again.');
    }
  }, [canRun, cvMode, uploadedFiles, rowSel, rows, profile.id, profile.screeningModel, runNote, go, onClose]);

  React.useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="detail detail--centered" onClick={onClose}>
      <div className="run-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="run-sheet__head">
          <div>
            <p className="run-sheet__eyebrow">{CTA.runScreening}</p>
            <h2 className="run-sheet__title">{profile.name}</h2>
            <p className="run-sheet__sub">
              {profile.dept} · {criteriaCount} saved criteria · {labelForModel(runnable.modelId)}
              {runnable.substituted && profile.screeningModel && runnable.modelId !== profile.screeningModel
                ? ` (Substituted; Add Key for ${labelForModel(profile.screeningModel)})`
                : ''}
            </p>
          </div>
          <IconBtn name="x" size={16} onClick={onClose} aria-label="Close Run Screening" />
        </div>

        <div className="run-sheet__body">
        <div className="run-sheet__layout">
        <div className="run-sheet__main">
        <div className="run-sheet__steps" role="tablist" aria-label="Run Screening Steps">
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            className={`run-sheet__step${step === 1 ? ' is-active' : ''}`}
            onClick={() => setStep(1)}
          >
            <span className="run-sheet__step-num">1</span>
            Select CVs
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            className={`run-sheet__step${step === 2 ? ' is-active' : ''}`}
            onClick={() => setStep(2)}
          >
            <span className="run-sheet__step-num">2</span>
            Review &amp; Run
          </button>
        </div>

          {!hasCriteria && (
            <div className="callout" style={{ marginBottom: 16 }}>
              Add at Least One Criterion on This Job&apos;s <strong>Criteria</strong> Tab and Click{' '}
              <strong>{CTA.saveCriteriaAndModel}</strong> Before Continuing. Screening Always Uses a Saved Rubric.
              {onEditCriteria && (
                <div style={{ marginTop: 10 }}>
                  <Btn size="sm" variant="default" icon="edit" onClick={onEditCriteria}>
                    Set Up Criteria
                  </Btn>
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              <p className="wiz__pane-sub" style={{ marginBottom: 14 }}>
                Pull Applicants from Recruitee When This Job Is Linked, or Upload PDF / DOCX Files.
              </p>
              <div className="run-sheet__source-cards">
                <button
                  type="button"
                  className={`run-sheet__source-card${cvMode === 'recruitee' ? ' is-selected' : ''}`}
                  onClick={() => setCvMode('recruitee')}
                >
                  <div className="run-sheet__source-card__title">
                    <Icon name="database" size={16} aria-hidden />
                    Recruitee Applicants
                  </div>
                  <div className="run-sheet__source-card__sub">
                    {recruiteeLoading
                      ? 'Loading…'
                      : `${recruiteeScreenableCount} Screenable Applicant${recruiteeScreenableCount === 1 ? '' : 's'}`}
                  </div>
                </button>
                <button
                  type="button"
                  className={`run-sheet__source-card${cvMode === 'manual' ? ' is-selected' : ''}`}
                  onClick={() => setCvMode('manual')}
                >
                  <div className="run-sheet__source-card__title">
                    <Icon name="upload" size={16} aria-hidden />
                    Upload CVs
                  </div>
                  <div className="run-sheet__source-card__sub">
                    {uploadedFiles.length
                      ? `${uploadedFiles.length} file${uploadedFiles.length === 1 ? '' : 's'} added`
                      : 'PDF or DOCX from Your Computer'}
                  </div>
                </button>
              </div>

              {cvMode === 'recruitee' && profile.source !== 'recruitee' && (
                <div className="callout" style={{ marginTop: 12, marginBottom: 0 }}>
                  This Job Is Not Linked to a Recruitee Position. Switch to <strong>Upload</strong> to Add CVs Manually.
                </div>
              )}
              {cvMode === 'manual' ? (
                <div className="col" style={{ marginTop: 18, gap: 14 }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="sr-only"
                    accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                    multiple
                    onChange={(e) => {
                      addUploadedFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div
                    className="dropzone dropzone--interactive"
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (e.dataTransfer.files && e.dataTransfer.files.length) addUploadedFiles(e.dataTransfer.files);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon name="upload" size={22} className="muted"/>
                    <div style={{ marginTop: 10, fontSize: 14 }}>
                      Drag <strong>PDF</strong> or <strong>DOCX</strong> Here, or <button type="button" className="linkish" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>Browse</button>.
                    </div>
                  </div>
                  {uploadedFiles.length > 0 && (
                    <div className="card">
                      <div className="card__head">
                        <span className="card__title" style={{ fontSize: 13 }}>Files</span>
                        <Btn size="sm" variant="ghost" onClick={() => setUploadedFiles([])}>Remove All</Btn>
                      </div>
                      <div className="card__body" style={{ paddingTop: 0 }}>
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                          {uploadedFiles.map((f) => {
                            const isUploading = Boolean(runProcessing) && activeUploadId === f.id;
                            const isDone = completedUploadIds.has(f.id);
                            const showBar = Boolean(runProcessing) && cvMode === 'manual';
                            return (
                              <li key={f.id} className="run-sheet__file-row">
                                <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                                  <span style={{ fontSize: 13, minWidth: 0 }} className="cell-truncate">{f.name}</span>
                                  {!runProcessing ? (
                                    <Btn size="sm" variant="ghost" onClick={() => setUploadedFiles(uploadedFiles.filter((x) => x.id !== f.id))}>Remove</Btn>
                                  ) : null}
                                </div>
                                {showBar ? (
                                  <ProgressBar
                                    className="run-sheet__file-progress"
                                    value={isDone ? 100 : isUploading ? null : 0}
                                    label={f.name}
                                    pendingLabel={isUploading ? 'Uploading' : isDone ? 'Done' : 'Waiting'}
                                    completeLabel="Uploaded"
                                  />
                                ) : null}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="col" style={{ marginTop: 18, gap: 12 }}>
                  {recruiteeLoading ? (
                    <div className="muted" style={{ padding: 24, textAlign: 'center', fontSize: 13 }}>Loading Applicants from Recruitee…</div>
                  ) : rows.length === 0 ? (
                    <div className="callout">
                      {disqualifiedExcludedCount > 0
                        ? `All ${disqualifiedExcludedCount} Applicants for This Position Are Disqualified in Recruitee, So None Can Be Screened.`
                        : 'No Applicants Found in Recruitee for This Position.'}
                    </div>
                  ) : (
                    <>
                      <div className="wiz__pane-sub" style={{ marginBottom: 2 }}>
                        Screen Everyone, or Pick a Pipeline Stage to Screen Just That Segment.
                      </div>
                      <div className="seg-chips">
                        <button
                          type="button"
                          className={`seg-chip${stageScope === 'all' ? ' is-active' : ''}`}
                          onClick={() => applyStageScope('all')}
                        >
                          All stages <span className="seg-chip__n">{rows.length}</span>
                        </button>
                        {stageColumns.map(({ stage, items }) => (
                          <button
                            key={stage.id}
                            type="button"
                            className={`seg-chip${stageScope === stage.id ? ' is-active' : ''}`}
                            onClick={() => applyStageScope(stage.id)}
                            disabled={items.length === 0}
                          >
                            {stage.name} <span className="seg-chip__n">{items.length}</span>
                          </button>
                        ))}
                      </div>
                      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="muted" style={{ fontSize: 12 }}>
                          {stageScope === 'all'
                            ? 'Screening Every Qualified Applicant.'
                            : stageScope === 'custom'
                              ? 'Custom Selection.'
                              : <>Screening the <strong>{scopedStageName ?? 'Selected'}</strong> Stage.</>}
                          {' '}<span className="mono">{nSelectedRec}</span> of <span className="mono">{selectableApplicantCount}</span> Selected.
                        </span>
                        {nWarnSelected > 0
                          ? <Badge tone="warn" dot>{nWarnSelected} Without CV</Badge>
                          : <Badge tone="ok" dot>All Have CVs</Badge>}
                      </div>
                      {nExcludedScreened > 0 && (
                        <div className="callout" style={{ fontSize: 12, marginBottom: 0 }}>
                          <strong>{nExcludedScreened}</strong> Applicants Were Already Screened on This Job and Are Left Unselected.
                        </div>
                      )}
                      {disqualifiedExcludedCount > 0 && (
                        <div className="callout" style={{ fontSize: 12, marginBottom: 0 }}>
                          <strong>{disqualifiedExcludedCount}</strong> Disqualified Applicants Are Not Screenable and Are Excluded from These Counts.
                        </div>
                      )}
                      {rerunConflicts.length > 0 && (
                        <RerunConflictAlert
                          prominent
                          conflicts={rerunConflicts}
                          onRemove={deselectConflict}
                          onRemoveAll={deselectAllConflicts}
                        />
                      )}
                      <div className="run-sheet__table card">
                        <table className="tbl">
                          <thead>
                            <tr>
                              <th style={{ width: 32 }}/>
                              <th>Applicant</th>
                              <th style={{ width: 120 }}>Location</th>
                              <th>CV</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleSheetGroups.map((g) => {
                              if (g.rows.length === 0) return null;
                              const groupSel = g.rows.filter((x) => rowSel[x.i]).length;
                              const allSel = groupSel === g.rows.length;
                              return (
                                <React.Fragment key={g.stage.id}>
                                  <tr className="tbl-group">
                                    <td colSpan={4}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <span className="tbl-group__label">
                                          <span className="tbl-group__dot" />
                                          {g.stage.name}
                                        </span>
                                        <span className="tbl-group__count">{groupSel}/{g.rows.length} selected</span>
                                        <Btn
                                          size="sm"
                                          variant="ghost"
                                          style={{ marginLeft: 'auto' }}
                                          onClick={() => toggleStageRows(g.stage.id, !allSel)}
                                        >
                                          {allSel ? 'Clear' : 'Select Stage'}
                                        </Btn>
                                      </div>
                                    </td>
                                  </tr>
                                  {g.rows.map(({ r: c, i }) => (
                                    <tr
                                      key={c.id}
                                      className={rowSel[i] ? 'is-selected' : ''}
                                      onClick={() => toggleRecruiteeRow(i)}
                                      style={{ cursor: 'pointer' }}
                                    >
                                      <td>
                                        <span style={{
                                          display: 'inline-grid', placeItems: 'center', width: 16, height: 16,
                                          border: `1.5px solid ${rowSel[i] ? 'var(--brand-primary)' : 'var(--faint)'}`,
                                          background: rowSel[i] ? 'var(--brand-primary)' : 'var(--surface)',
                                          borderRadius: 3, color: 'var(--bg)',
                                        }}>{rowSel[i] && <Icon name="check" size={10} stroke={2.4}/>}</span>
                                      </td>
                                      <td>
                                        <strong style={{ fontWeight: 500 }}>{c.name}</strong>
                                        {(() => {
                                          const priorMeta = formatPriorScreeningMeta(lookupPriorForRow(c, priorIndex)?.latest);
                                          return priorMeta ? (
                                            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{priorMeta}</div>
                                          ) : null;
                                        })()}
                                      </td>
                                      <td className="muted">{c.loc}</td>
                                      <td>
                                        {c.status === 'ok'
                                          ? <Badge tone="ok" dot>{c.cvLabel}</Badge>
                                          : <span className="row" style={{ gap: 6 }}><Badge tone="warn" dot>Missing</Badge><span className="muted" style={{ fontSize: 11 }}>{c.reason}</span></span>}
                                      </td>
                                    </tr>
                                  ))}
                                </React.Fragment>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {step === 2 && (
            <div className="col" style={{ gap: 12 }}>
              {runnable.error && (
                <div className="callout" style={{ color: 'var(--bad-ink)' }}>{runnable.error}</div>
              )}
              {budgetBlocked && (
                <div className="callout" style={{ color: 'var(--bad-ink)' }}>
                  AI credits exhausted. You cannot start new screenings until your admin adds credits.{' '}
                  <a href="/usage" style={{ color: 'inherit' }}>View Usage →</a>
                </div>
              )}
              {budgetWarn && !budgetBlocked && (
                <div className="callout" style={{ color: 'var(--warn-ink, #b45309)' }}>
                  Low credits ({usageEstimate?.pct_used ?? '-'}% used). This run adds ~{formatEstUsd(usageEstimate?.estimated_cost_usd)}.
                </div>
              )}
              {usageEstimate && !budgetBlocked && !budgetWarn && usageEstimate.budget_usd != null && (
                <div className="callout muted" style={{ fontSize: 12.5 }}>
                  ~{formatEstUsd(usageEstimate.estimated_cost_usd)} Estimated · {formatEstUsd(usageEstimate.spent_usd)} Spent of {formatEstUsd(usageEstimate.budget_usd)} Allocated ({usageEstimate.pct_used ?? 0}%)
                </div>
              )}
              {usageEstimate && usageEstimate.budget_usd == null && (
                <div className="callout muted" style={{ fontSize: 12.5 }}>
                  ~{formatEstUsd(usageEstimate.estimated_cost_usd)} Estimated for This Run · Pay as You Go (Unlimited)
                </div>
              )}
              {runnable.substituted && !runnable.error && (
                <div className="callout">
                  Screening Will Use <strong>{labelForModel(runnable.modelId)}</strong> Because the Job&apos;s
                  Model Has No API Key Configured. Add Keys in Settings → AI Provider.
                </div>
              )}
              {cvMode === 'recruitee' && rerunConflicts.length > 0 && (
                <RerunConflictAlert
                  prominent
                  conflicts={rerunConflicts}
                  onRemove={deselectConflict}
                  onRemoveAll={deselectAllConflicts}
                />
              )}
              <div className="card">
                <div className="card__head">
                  <span className="card__title" style={{ fontSize: 12 }}>Scoring Configuration</span>
                  <span className="mono muted" style={{ fontSize: 11 }}>{criteriaCount} checklist items</span>
                </div>
                <div className="card__body col" style={{ gap: 12, paddingTop: 8 }}>
                  <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.55, margin: 0 }}>
                    Each CV Is Scored Against This Rubric. Every Line Is <strong>Met</strong> or <strong>Not Met</strong> (binary).
                    Overall score = % of must + nice met, minus red-flag deductions.
                  </p>
                  {[
                    { kind: 'must', label: 'Must-haves', items: criteria.must },
                    { kind: 'nice', label: 'Nice-to-have', items: criteria.nice },
                    { kind: 'flag', label: 'Red Flags', items: criteria.flag },
                  ].filter((s) => s.items.length > 0).map((sec) => (
                    <div key={sec.kind}>
                      <div className="eval-sec">
                        <span>{sec.label}</span>
                        <span className="eval-sec__line"/>
                        <span className="mono">{sec.items.length}</span>
                      </div>
                      {sec.items.map((it) => (
                        <ChecklistRow
                          key={it.id}
                          name={it.name}
                          met={false}
                          kind={sec.kind}
                          weight={it.weight}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <div className="card">
                <div className="card__head">
                  <span className="card__title" style={{ fontSize: 12 }}>CVs</span>
                </div>
                <div className="card__body">
                  <div className="row" style={{ gap: 24 }}>
                    <div><div className="stats__lbl">Selected</div><div style={{ fontSize: 20, fontWeight: 500 }}>{cvSum.selected}</div></div>
                    <div><div className="stats__lbl">Parse Warnings</div><div style={{ fontSize: 20, fontWeight: 500, color: cvSum.warnings ? 'var(--warn-ink)' : 'var(--muted)' }}>{cvSum.warnings}</div></div>
                  </div>
                </div>
              </div>
              <div className="card">
                <div className="card__head">
                  <span className="card__title" style={{ fontSize: 12 }}>Run Note</span>
                  <span className="mono muted" style={{ fontSize: 11 }}>Optional</span>
                </div>
                <div className="card__body" style={{ paddingTop: 8 }}>
                  <textarea
                    className="ta"
                    rows={3}
                    placeholder="E.g. TA Interview Batch, Focus on Procurement Experience in EU Markets"
                    value={runNote}
                    onChange={(e) => setRunNote(e.target.value)}
                    maxLength={2000}
                    aria-label="Run Note"
                  />
                  <p className="muted" style={{ fontSize: 11.5, margin: '8px 0 0', lineHeight: 1.45 }}>
                    Saved with This Run So You and Your Team Can Remember Why It Was Started.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="run-sheet__aside" aria-label="Run Summary">
          <div className="run-sheet__summary-title">Summary</div>
          <div className="run-sheet__summary-row">
            <span>Selected CVs</span>
            <span className="run-sheet__summary-val mono">{cvSum.selected}</span>
          </div>
          <div className="run-sheet__summary-row">
            <span>Criteria</span>
            <span className="run-sheet__summary-val">{criteriaCount}</span>
          </div>
          <div className="run-sheet__summary-row">
            <span>Model</span>
            <span className="run-sheet__summary-val" style={{ fontSize: 11.5 }}>{labelForModel(runnable.modelId)}</span>
          </div>
          {usageEstimate && (
            <div className="run-sheet__summary-row">
              <span>Est. Cost</span>
              <span className="run-sheet__summary-val mono">{formatEstUsd(usageEstimate.estimated_cost_usd)}</span>
            </div>
          )}
          {cvMode === 'recruitee' && step === 1 && (
            <div className="run-sheet__summary-row">
              <span>Applicants</span>
              <span className="run-sheet__summary-val mono">{nSelectedRec}/{selectableApplicantCount}</span>
            </div>
          )}
        </aside>
        </div>
        </div>

        <div className="run-sheet__foot run-sheet__foot--sticky">
          {runError && (
            <div className="callout" style={{ color: 'var(--bad)', marginBottom: 8, flex: '1 1 100%' }}>
              {runError}
            </div>
          )}
          {step === 1 && cvSum.selected > 0 && (
            <div className="run-sheet__foot-selection">
              <strong className="mono">{cvSum.selected}</strong> selected
              {cvMode === 'recruitee' && nWarnSelected > 0 && (
                <span className="muted"> · {nWarnSelected} without CV</span>
              )}
            </div>
          )}
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginLeft: 'auto' }}>
            {step === 2 ? (
              <Btn variant="ghost" onClick={() => setStep(1)}>Back</Btn>
            ) : (
              <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
            )}
            {step === 1 ? (
              <Btn
                variant="primary"
                iconRight="chevron-right"
                onClick={() => setStep(2)}
                disabled={
                  !hasCriteria
                  || budgetBlocked
                  || (cvMode === 'manual' && !uploadedFiles.length)
                  || (cvMode === 'recruitee' && (!priorScreeningsReady || nSelectedOkRec === 0))
                }
                title={continueBlockedReason || undefined}
              >
                {cvSum.selected > 0 ? `Continue · ${cvSum.selected} CV${cvSum.selected === 1 ? '' : 's'}` : 'Continue'}
              </Btn>
            ) : (
              <Btn variant="primary" icon="play" disabled={!canRun} onClick={startRealRun} title={budgetBlocked ? 'AI Credits Exhausted' : undefined}>{CTA.runNow}</Btn>
            )}
          </div>
        </div>
      </div>

      {runProcessing && (
        <div className="demo-run-overlay" role="dialog" aria-modal="true" aria-labelledby="run-progress-title">
          <div className="demo-run-overlay__card">
            <div className="demo-run-overlay__head">
              <div>
                <h2 id="run-progress-title" className="demo-run-overlay__title">Running Screening…</h2>
                <p className="demo-run-overlay__sub">{runProcessing.label}</p>
              </div>
              <Btn
                variant="ghost"
                size="sm"
                onClick={() => {
                  runCancelRef.current = true;
                  setActiveUploadId(null);
                  setCompletedUploadIds(new Set());
                  setRunProcessing(null);
                }}
              >
                Cancel
              </Btn>
            </div>
            <ProgressBar
              className="demo-run-overlay__progress-bar"
              value={runProcessing.progress}
              label={runProcessing.label}
              pendingLabel="Working"
              completeLabel="Run Created"
            />
          </div>
        </div>
      )}
    </div>
  );
}
