import {
  AlertCircle,
  Check,
  Cpu,
  Loader2,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import type { AuditStats, PipelineStageId, StageState } from '../types/audit';

interface PipelineStepperProps {
  stageStates: Record<PipelineStageId, StageState>;
  stats: AuditStats;
  isRunning: boolean;
  hasRawElements: boolean;
  hasLeads: boolean;
  hasArchitectedLeads: boolean;
  pendingBCount: number;
  hasActiveKey: boolean;
  onRunStageA: () => void;
  onRunStageAC: () => void;
  onRunStageB: (offlineMode: boolean) => void;
  onRunStageBC: () => void;
  onOpenPdf: () => void;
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
  hasRawElements,
  hasLeads,
  hasArchitectedLeads,
  pendingBCount,
  hasActiveKey,
  onRunStageA,
  onRunStageAC,
  onRunStageB,
  onRunStageBC,
  onOpenPdf,
  onOpenSettings,
}: PipelineStepperProps) {
  const renderStageAction = (id: PipelineStageId) => {
    const style = { minHeight: 26, padding: '0 9px', fontSize: '0.7rem', marginTop: 2 } as const;
    switch (id) {
      case 'A':
        return (
          <button
            id="btn-run-stage-a"
            type="button"
            className="btn btn-tonal btn-sm"
            style={style}
            disabled={isRunning}
            onClick={onRunStageA}
          >
            <Play size={10} fill="currentColor" />
            <span>{hasRawElements ? 'Re-run A' : 'Run A'}</span>
          </button>
        );
      case 'AC':
        return (
          <button
            id="btn-run-stage-ac"
            type="button"
            className="btn btn-tonal btn-sm"
            style={style}
            disabled={isRunning || !hasRawElements}
            onClick={onRunStageAC}
          >
            <Play size={10} fill="currentColor" />
            <span>{hasLeads ? 'Re-run A-C' : 'Run A-C'}</span>
          </button>
        );
      case 'B':
        return (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2 }}>
            <button
              id="btn-run-stage-b"
              type="button"
              className="btn btn-tonal-brand btn-sm"
              style={{ ...style, marginTop: 0 }}
              disabled={isRunning || !hasLeads}
              onClick={() => (hasActiveKey ? onRunStageB(false) : onOpenSettings())}
              title={hasActiveKey ? 'Run Stage B using free LLM API' : 'Add free Gemini/Groq API key'}
            >
              <Sparkles size={10} />
              <span>{hasActiveKey ? (pendingBCount > 0 ? `Run B` : 'Re-run B') : 'Key for B'}</span>
            </button>
            <button
              id="btn-run-stage-b-offline"
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ ...style, marginTop: 0, padding: '0 7px' }}
              disabled={isRunning || !hasLeads}
              onClick={() => onRunStageB(true)}
              title="Draft Stage B with offline rules (no API key)"
            >
              <Cpu size={10} />
              <span>Draft</span>
            </button>
          </div>
        );
      case 'BC':
        return (
          <button
            id="btn-run-stage-bc"
            type="button"
            className="btn btn-tonal btn-sm"
            style={style}
            disabled={isRunning || !hasArchitectedLeads}
            onClick={onRunStageBC}
          >
            <Play size={10} fill="currentColor" />
            <span>{stageStates.BC.status === 'completed' ? 'Re-run B-C' : 'Run B-C'}</span>
          </button>
        );
      case 'PDF':
        return (
          <button
            id="btn-run-stage-pdf"
            type="button"
            className="btn btn-tonal btn-sm"
            style={style}
            disabled={!hasLeads}
            onClick={onOpenPdf}
          >
            <span>Open PDF</span>
          </button>
        );
    }
  };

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
        <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
          Run any stage individually below
        </span>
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
              {renderStageAction(meta.id)}
            </div>
          );
        })}
      </div>
    </section>
  );
}
