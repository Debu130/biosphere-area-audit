import { Trash2 } from 'lucide-react';
import type { PipelineLogEntry } from '../types/audit';
import { STAGE_LABEL, STAGE_SYMBOL } from '../utils/stepMeta';

interface LiveLogPanelProps {
  logs: PipelineLogEntry[];
  onClear: () => void;
}

export function LiveLogPanel({ logs, onClear }: LiveLogPanelProps) {
  return (
    <section className="surface-card">
      <div className="panel-head">
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <strong style={{ fontSize: '0.94rem', fontWeight: 600 }}>Execution Logs</strong>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
            {logs.length} entries
          </span>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClear} disabled={logs.length === 0}>
          <Trash2 size={14} />
          <span>Clear</span>
        </button>
      </div>

      <div className="log-list" role="log" aria-live="polite">
        {logs.length === 0 ? (
          <div style={{ color: 'var(--ink-muted)', padding: '24px 6px', textAlign: 'center' }}>
            Logs will appear here when you run a scan or load the sample dataset.
          </div>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className={`log-entry ${entry.level}`}>
              <span className="log-time">{entry.timestamp}</span>
              <span className={`log-stage stage-${entry.stage.toLowerCase()}`}>
                {STAGE_SYMBOL[entry.stage]} {STAGE_LABEL[entry.stage]}
              </span>
              <span className="log-msg">{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
