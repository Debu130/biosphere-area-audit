import {
  AlertCircle,
  Check,
  Cpu,
  Loader2,
  Pause,
  Sparkles,
} from 'lucide-react';
import type { AuditStats, PipelineStageId, StageState } from '../types/audit';

interface PipelineStepperProps {
  stageStates: Record<PipelineStageId, StageState>;
  stats: AuditStats;
  isRunning: boolean;
  pendingBCount: number;
  hasActiveKey: boolean;
  onRunStageBAndBC: (offlineMode: boolean) => void;
  onOpenSettings: () => void;
}

const STAGE_META: Array<{ id: PipelineStageId; short: string; title: string }> = [
  { id: 'A', short: 'A', title: 'Scout' },
  { id: 'AC', short: 'A-C', title: 'Audit' },
  { id: 'B', short: 'B', title: 'Architect' },
  { id: 'BC', short: 'B-C', title: 'Verify' },
  { id: 'PDF', short: 'PDF', title: 'Report' },
];

function renderDotContent(status: StageState['status'], short: string) {
  switch (status) {
    case 'running':
      return <Loader2 size={13} className="spin" />;
    case 'completed':
      return <Check size={13} strokeWidth={2.6} />;
    case 'error':
      return <AlertCircle size={13} />;
    case 'paused':
      return <Pause size={12} />;
    default:
      return short.length <= 1 ? short : '·';
  }
}

export function PipelineStepper({
  stageStates,
  stats,
  isRunning,
  pendingBCount,
  hasActiveKey,
  onRunStageBAndBC,
  onOpenSettings,
}: PipelineStepperProps) {
  return (
    <section className="surface-card stepper-card no-print" aria-label="5-Stage Pipeline Progress">
      <div className="stepper-top">
        <div className="stepper-summary-text">
          <strong style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>Pipeline</strong>
          {stats.rawOsmCount > 0 && (
            <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
              {stats.rawOsmCount} raw → {stats.approvedACCount} approved → {stats.approvedBCCount} verified
            </span>
          )}
        </div>

        {pendingBCount > 0 && !isRunning && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {hasActiveKey ? (
              <button
                id="btn-resume-llm-b"
                type="button"
                className="btn btn-tonal-brand btn-sm"
                onClick={() => onRunStageBAndBC(false)}
              >
                <Sparkles size={14} />
                <span>Architect {pendingBCount}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-tonal btn-sm"
                onClick={onOpenSettings}
              >
                <Sparkles size={14} />
                <span>Add API key</span>
              </button>
            )}
            <button
              id="btn-draft-offline-b"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onRunStageBAndBC(true)}
            >
              <Cpu size={14} />
              <span>Offline draft</span>
            </button>
          </div>
        )}
      </div>

      <div className="stepper-rail">
        {STAGE_META.map((meta) => {
          const st = stageStates[meta.id];
          return (
            <div key={meta.id} className={`step-item ${st.status}`}>
              <div className="step-head">
                <span className="step-dot">{renderDotContent(st.status, meta.short)}</span>
                <div className="step-line" aria-hidden="true">
                  <div
                    className="step-line-fill"
                    style={{ width: `${Math.min(100, Math.max(0, st.progress))}%` }}
                  />
                </div>
              </div>
              <div className="step-title">
                {meta.short} · {meta.title}
              </div>
              <div className="step-detail" title={st.detail}>
                {st.detail}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
