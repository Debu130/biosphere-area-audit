import {
  AlertCircle,
  Check,
  Cpu,
  FileText,
  KeyRound,
  Loader2,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { memo } from 'react';
import type {
  AppSettings,
  AuditStats,
  CoreStepId,
  PipelineStageId,
  StageState,
} from '../types/audit';
import { getStepQuotaSummary } from '../utils/quotaTracker';
import { useQuotaVersion } from '../utils/useQuotaVersion';

interface PipelineStepperProps {
  stageStates: Record<PipelineStageId, StageState>;
  stats: AuditStats;
  settings: AppSettings;
  isRunning: boolean;
  hasRawElements: boolean;
  hasLeads: boolean;
  hasArchitectedLeads: boolean;
  pendingBCount: number;
  onRunStageA: () => void;
  onRunStageAC: () => void;
  onRunStageB: (offlineMode: boolean) => void;
  onRunStageBC: () => void;
  onOpenPdf: () => void;
  onOpenStepKey: (step: CoreStepId) => void;
  onToggleCanVisitShop: (canVisit: boolean) => void;
}

const CORE_STEP_META: Array<{ id: CoreStepId; code: string; title: string; subtitle: string }> = [
  { id: 'A', code: 'A', title: 'Scout', subtitle: 'OSM 5-batch harvest' },
  { id: 'AC', code: 'A-C', title: 'Audit', subtitle: 'Filter, dedup & contacts' },
  { id: 'B', code: 'B', title: 'Architect', subtitle: 'Solutions & INR quotes' },
  { id: 'BC', code: 'B-C', title: 'Verify', subtitle: 'Claims, franchise & connect' },
];

function renderStatusIcon(status: StageState['status'], code: string) {
  switch (status) {
    case 'running':
      return <Loader2 size={14} className="spin" />;
    case 'completed':
      return <Check size={14} strokeWidth={2.5} />;
    case 'error':
      return <AlertCircle size={14} />;
    case 'paused':
      return <Pause size={13} />;
    default:
      return <span>{code}</span>;
  }
}

export const PipelineStepper = memo(function PipelineStepper({
  stageStates,
  stats,
  settings,
  isRunning,
  hasRawElements,
  hasLeads,
  hasArchitectedLeads,
  pendingBCount,
  onRunStageA,
  onRunStageAC,
  onRunStageB,
  onRunStageBC,
  onOpenPdf,
  onOpenStepKey,
  onToggleCanVisitShop,
}: PipelineStepperProps) {
  const quotaVersion = useQuotaVersion();
  void quotaVersion;

  const renderAction = (id: CoreStepId) => {
    const stepCfg = settings.stepConfigs[id];
    const hasKey = Boolean(stepCfg.apiKey.trim());

    switch (id) {
      case 'A':
        return (
          <button
            id="btn-run-stage-a"
            type="button"
            className="btn btn-tonal btn-sm step-action-btn"
            disabled={isRunning}
            onClick={onRunStageA}
          >
            <Play size={11} fill="currentColor" />
            <span>{hasRawElements ? 'Re-run' : 'Run A'}</span>
          </button>
        );
      case 'AC':
        return (
          <button
            id="btn-run-stage-ac"
            type="button"
            className="btn btn-tonal btn-sm step-action-btn"
            disabled={isRunning || !hasRawElements}
            onClick={onRunStageAC}
          >
            <Play size={11} fill="currentColor" />
            <span>{hasLeads ? 'Re-run' : 'Run A-C'}</span>
          </button>
        );
      case 'B':
        return (
          <div style={{ display: 'flex', gap: 5, width: '100%' }}>
            <button
              id="btn-run-stage-b"
              type="button"
              className="btn btn-tonal-brand btn-sm step-action-btn"
              style={{ flex: 1 }}
              disabled={isRunning || !hasLeads}
              onClick={() => (hasKey ? onRunStageB(false) : onOpenStepKey('B'))}
            >
              <Sparkles size={11} />
              <span>{hasKey ? (pendingBCount > 0 ? 'Run B' : 'Re-run') : 'Add key'}</span>
            </button>
            <button
              id="btn-run-stage-b-offline"
              type="button"
              className="btn btn-outline btn-sm step-action-btn"
              style={{ padding: '0 11px', flex: '0 0 auto' }}
              disabled={isRunning || !hasLeads}
              onClick={() => onRunStageB(true)}
              title="Draft Stage B with offline rules"
            >
              <Cpu size={11} />
              <span>Draft</span>
            </button>
          </div>
        );
      case 'BC':
        return (
          <button
            id="btn-run-stage-bc"
            type="button"
            className="btn btn-tonal btn-sm step-action-btn"
            disabled={isRunning || !hasArchitectedLeads}
            onClick={onRunStageBC}
          >
            <Play size={11} fill="currentColor" />
            <span>{stageStates.BC.status === 'completed' ? 'Re-run' : 'Run B-C'}</span>
          </button>
        );
    }
  };

  return (
    <section className="m3-stepper-wrap no-print" aria-label="4-Step Pipeline">
      <div className="stepper-top">
        <div className="stepper-summary-text">
          <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
            4-Step Pipeline
          </strong>
          {stats.rawOsmCount > 0 && (
            <span className="mono tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
              {stats.rawOsmCount} raw → {stats.approvedACCount} approved → {stats.approvedBCCount} verified
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="visit-seg visit-seg-compact" role="group" aria-label="Can walk or visit local shops">
            <span className="visit-seg-label">Can visit:</span>
            <button
              id="btn-step-visit-yes"
              type="button"
              className={`visit-seg-btn ${settings.canVisitShop ? 'active' : ''}`}
              aria-pressed={settings.canVisitShop}
              disabled={isRunning}
              onClick={() => onToggleCanVisitShop(true)}
            >
              Yes
            </button>
            <button
              id="btn-step-visit-no"
              type="button"
              className={`visit-seg-btn ${!settings.canVisitShop ? 'active remote' : ''}`}
              aria-pressed={!settings.canVisitShop}
              disabled={isRunning}
              onClick={() => onToggleCanVisitShop(false)}
            >
              No
            </button>
          </div>

          <button
            id="btn-run-stage-pdf"
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!hasLeads}
            onClick={onOpenPdf}
          >
            <FileText size={14} />
            <span>Master PDF</span>
          </button>
        </div>
      </div>

      <div className="m3-steps-grid">
        {CORE_STEP_META.map((meta) => {
          const st = stageStates[meta.id];
          const cfg = settings.stepConfigs[meta.id];
          const hasKey = Boolean(cfg.apiKey.trim());
          const q = getStepQuotaSummary(meta.id, cfg);
          return (
            <article key={meta.id} className={`m3-step-card ${st.status}`}>
              <div className="m3-step-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span className="m3-step-avatar">
                    {renderStatusIcon(st.status, meta.code)}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="m3-step-title">
                      {meta.code} · {meta.title}
                    </div>
                    <div className="m3-step-sub">{meta.subtitle}</div>
                  </div>
                </div>

                <button
                  id={`btn-step-key-${meta.id.toLowerCase()}`}
                  type="button"
                  className={`m3-key-chip ${hasKey ? 'ready' : 'missing'}`}
                  onClick={() => onOpenStepKey(meta.id)}
                  title={`Configure Step ${meta.code} API key · ${q.usedPercent}% used today`}
                >
                  <KeyRound size={11} />
                  <span>
                    {hasKey
                      ? `${cfg.provider === 'gemini' ? 'Gemini' : 'Groq'} · ${q.usedPercent}%`
                      : 'Key'}
                  </span>
                </button>
              </div>

              <div className="m3-step-progress-track" aria-hidden="true">
                <div
                  className="m3-step-progress-fill"
                  style={{ transform: `scaleX(${Math.min(1, Math.max(0, st.progress / 100))})` }}
                />
              </div>

              <div className="m3-step-detail" title={st.detail}>
                {st.detail}
              </div>

              <div className="m3-step-actions">{renderAction(meta.id)}</div>
            </article>
          );
        })}
      </div>
    </section>
  );
});
