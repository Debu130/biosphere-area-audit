import {
  Clock,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  KeyRound,
  Play,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { memo, useMemo, useRef, useState } from 'react';
import { formatInr } from '../data/taxonomy';
import type {
  AppSettings,
  AuditSession,
  CoreStepId,
  PdfExportRecord,
  ScanRadiusOption,
} from '../types/audit';
import { getStepQuotaSummary } from '../utils/quotaTracker';
import { countConfiguredStepKeys } from '../utils/storage';
import { useQuotaVersion } from '../utils/useQuotaVersion';

interface HomeDashboardProps {
  areaQuery: string;
  onAreaQueryChange: (val: string) => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  auditHistory: AuditSession[];
  pdfHistory: PdfExportRecord[];
  onRunFullScan: () => void;
  onLoadSample: () => void;
  onOpenStepKey: (step: CoreStepId) => void;
  onImportJson: (file: File) => void;
  onOpenAudit: (session: AuditSession, tab?: 'leads' | 'pdf') => void;
  onSaveAuditToDrive: (session: AuditSession) => void;
  savingDriveId: string | null;
  onExportAuditJson: (session: AuditSession) => void;
  onExportAuditCsv: (session: AuditSession) => void;
  onDeleteAudit: (sessionId: string) => void;
  onDeletePdfRecord: (recordId: string) => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const HomeDashboard = memo(function HomeDashboard({
  areaQuery,
  onAreaQueryChange,
  settings,
  onUpdateSettings,
  auditHistory,
  pdfHistory,
  onRunFullScan,
  onLoadSample,
  onOpenStepKey,
  onImportJson,
  onOpenAudit,
  onSaveAuditToDrive,
  savingDriveId,
  onExportAuditJson,
  onExportAuditCsv,
  onDeleteAudit,
  onDeletePdfRecord,
}: HomeDashboardProps) {
  const [historyFilter, setHistoryFilter] = useState('');
  const heroImportRef = useRef<HTMLInputElement>(null);
  const configuredKeyCount = countConfiguredStepKeys(settings);
  const quotaVersion = useQuotaVersion();
  void quotaVersion;

  const filteredHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    if (!q) return auditHistory;
    return auditHistory.filter((s) => s.areaQuery.toLowerCase().includes(q));
  }, [auditHistory, historyFilter]);

  const sessionById = useMemo(() => {
    const map = new Map<string, AuditSession>();
    for (const s of auditHistory) {
      map.set(s.id, s);
    }
    return map;
  }, [auditHistory]);

  const pdfCountBySession = useMemo(() => {
    const map: Record<string, number> = {};
    for (const rec of pdfHistory) {
      map[rec.sessionId] = (map[rec.sessionId] ?? 0) + 1;
    }
    return map;
  }, [pdfHistory]);

  return (
    <div className="home-stack view-enter no-print">
      {/* Clean Google Material 3 Hero */}
      <section className="hero-empty">
        <img
          src="./biosphere-logo.png"
          alt="Biosphere"
          width={54}
          height={54}
          style={{
            borderRadius: 16,
            display: 'block',
            boxShadow: '0 6px 20px rgba(11, 87, 208, 0.14)',
          }}
        />
        <h1 className="hero-title">Audit any local market</h1>
        <p className="hero-sub">
          4 independent AI steps — <strong>A</strong>,{' '}
          <strong style={{ whiteSpace: 'nowrap' }}>A-C</strong>, <strong>B</strong>, and{' '}
          <strong style={{ whiteSpace: 'nowrap' }}>B-C</strong> — each with its own API key, plus
          saved audit &amp; PDF tracking.
        </p>

        <form
          className="hero-search-pill"
          onSubmit={(e) => {
            e.preventDefault();
            onRunFullScan();
          }}
        >
          <span className="search-lead-icon" aria-hidden="true">
            <Search size={18} />
          </span>
          <input
            id="area-input"
            type="text"
            className="top-area-input"
            style={{ fontSize: '0.98rem' }}
            placeholder="Enter town or city (e.g., Canning, West Bengal)"
            value={areaQuery}
            onChange={(e) => onAreaQueryChange(e.target.value)}
            autoComplete="off"
            aria-label="Target Town, City, or Area"
          />
          <select
            id="radius-select"
            className="radius-chip-select"
            value={settings.radiusKm}
            onChange={(e) => onUpdateSettings({ radiusKm: e.target.value as ScanRadiusOption })}
            aria-label="Scan Radius"
          >
            <option value="1.5">1.5 km</option>
            <option value="3">3 km</option>
            <option value="5">5 km</option>
            <option value="full">Full area</option>
          </select>
          <button id="btn-run-full-scan" type="submit" className="btn btn-primary">
            <Play size={14} fill="currentColor" />
            <span>Run all</span>
          </button>
        </form>

        <div className="visit-toggle-bar" role="group" aria-label="Can walk or visit local shops">
          <div className="visit-toggle-text">
            <strong>Can walk / visit local shops?</strong>
            <span>
              {settings.canVisitShop
                ? 'Yes — keeps all shops (walk-in + remote)'
                : 'No — B & B-C keep only shops with contact info'}
            </span>
          </div>
          <div className="visit-seg">
            <button
              id="btn-home-visit-yes"
              type="button"
              className={`visit-seg-btn ${settings.canVisitShop ? 'active' : ''}`}
              aria-pressed={settings.canVisitShop}
              onClick={() => onUpdateSettings({ canVisitShop: true })}
            >
              Yes
            </button>
            <button
              id="btn-home-visit-no"
              type="button"
              className={`visit-seg-btn ${!settings.canVisitShop ? 'active remote' : ''}`}
              aria-pressed={!settings.canVisitShop}
              onClick={() => onUpdateSettings({ canVisitShop: false })}
            >
              No · Remote only
            </button>
          </div>
        </div>

        <div className="hero-quick-links">
          <button
            id="btn-load-sample"
            type="button"
            className="btn btn-tonal-brand btn-sm"
            onClick={onLoadSample}
          >
            <Sparkles size={14} />
            <span>Try Canning sample</span>
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onOpenStepKey('A')}
          >
            <KeyRound size={14} />
            <span>Configure 4 API keys ({configuredKeyCount}/4)</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => heroImportRef.current?.click()}
          >
            <Upload size={14} />
            <span>Restore JSON</span>
          </button>
          <input
            ref={heroImportRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportJson(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="hero-caps hero-caps-4">
          {(
            [
              ['A', 'Scout', 'Geocode & harvest 5 sequential Overpass batches across 20 SMB categories.'],
              ['AC', 'Audit', 'Clean noise, dedup, classify, detect franchises & auto-find real contacts.'],
              ['B', 'Architect', 'Design Website / WhatsApp AI solutions & INR quotes in batches of 5.'],
              ['BC', 'Verify', 'Check exaggerated claims, INR bands, ownership & connect links for PDF.'],
            ] as Array<[CoreStepId, string, string]>
          ).map(([id, title, desc]) => {
            const cfg = settings.stepConfigs[id];
            const hasKey = Boolean(cfg.apiKey.trim());
            const q = getStepQuotaSummary(id, cfg);
            return (
              <button
                key={id}
                type="button"
                className="hero-cap-item"
                onClick={() => onOpenStepKey(id)}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                  }}
                >
                  <span className="hero-cap-step">
                    Step {id === 'AC' ? 'A-C' : id === 'BC' ? 'B-C' : id}
                  </span>
                  <span className={`m3-key-chip ${hasKey ? 'ready' : 'missing'}`}>
                    <KeyRound size={10} />
                    <span>{hasKey ? (cfg.provider === 'gemini' ? 'Gemini' : 'Groq') : 'Set key'}</span>
                  </span>
                </div>
                <span className="hero-cap-title">{title}</span>
                <span className="hero-cap-desc">{desc}</span>
                <div className="quota-mini">
                  <div className="quota-mini-head">
                    <span>{q.usedPercent}% used</span>
                    <span className="mono">{q.requestsToday} req</span>
                  </div>
                  <div className="quota-mini-track" aria-hidden="true">
                    <div
                      className={`quota-bar-fill tone-${q.tone}`}
                      style={{
                        transform: `scaleX(${Math.min(1, Math.max(q.requestsToday > 0 ? 0.04 : 0, q.usedPercent / 100))})`,
                      }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Audits & Data Tracker */}
      <section className="surface-card home-section-card" aria-label="Saved Audits and Data">
        <div className="home-section-head">
          <div>
            <h2 className="home-section-title">Saved Audits &amp; Data</h2>
            <p className="home-section-sub">
              {auditHistory.length === 0
                ? 'Your previous town scans and sample audits will be saved here automatically.'
                : `${auditHistory.length} saved audit${auditHistory.length === 1 ? '' : 's'} stored on this device`}
            </p>
          </div>
          {auditHistory.length > 2 && (
            <div className="search-box input-wrap" style={{ maxWidth: 260 }}>
              <span className="input-icon">
                <Search size={14} />
              </span>
              <input
                type="search"
                className="text-input has-left-icon"
                style={{ minHeight: 36 }}
                placeholder="Filter saved areas..."
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
              />
            </div>
          )}
        </div>

        {filteredHistory.length === 0 ? (
          <div className="home-empty-row">
            {auditHistory.length === 0
              ? 'No saved audits yet. Enter an area above and press "Run all", or click "Try Canning sample".'
              : 'No saved audits match that filter.'}
          </div>
        ) : (
          <div className="history-grid">
            {filteredHistory.map((item, idx) => {
              const pdfExports = pdfCountBySession[item.id] ?? 0;
              return (
                <article
                  key={item.id}
                  className="history-card"
                  style={idx < 6 ? { animationDelay: `${idx * 35}ms` } : undefined}
                >
                  <div className="history-card-top">
                    <div style={{ minWidth: 0 }}>
                      <h3 className="history-area-name">{item.areaQuery}</h3>
                      <div className="history-meta-line">
                        <Clock size={12} />
                        <span>{formatDateTime(item.updatedAt)}</span>
                        {item.isSampleData ? (
                          <span className="m3-badge m3-badge-warn">Sample</span>
                        ) : (
                          <span className="m3-badge m3-badge-success">Live OSM</span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label={`Delete ${item.areaQuery} audit`}
                      onClick={() => onDeleteAudit(item.id)}
                      title="Delete saved audit"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="history-stats-row">
                    <div>
                      <span className="history-stat-label">Leads</span>
                      <span className="history-stat-val">{item.stats.approvedACCount}</span>
                    </div>
                    <div>
                      <span className="history-stat-label">Verified</span>
                      <span className="history-stat-val ok">{item.stats.approvedBCCount}</span>
                    </div>
                    <div>
                      <span className="history-stat-label">Pipeline</span>
                      <span className="history-stat-val blue">
                        {formatInr(item.stats.totalSetupPipelineInr)}
                      </span>
                    </div>
                    <div>
                      <span className="history-stat-label">PDFs</span>
                      <span className="history-stat-val">{pdfExports}</span>
                    </div>
                  </div>

                  <div className="history-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenAudit(item, 'leads')}
                    >
                      <FolderOpen size={14} />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-tonal-brand btn-sm"
                      disabled={item.leads.length === 0}
                      onClick={() => onOpenAudit(item, 'pdf')}
                    >
                      <FileText size={14} />
                      <span>PDF</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-tonal btn-sm"
                      disabled={item.leads.length === 0 || savingDriveId === item.id}
                      onClick={() => onSaveAuditToDrive(item)}
                      title="Save PDF directly to Google Drive (no login needed)"
                    >
                      <CloudUpload size={14} />
                      <span>{savingDriveId === item.id ? 'Saving...' : 'Drive'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onExportAuditJson(item)}
                      title="Download JSON backup"
                    >
                      <Download size={13} />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onExportAuditCsv(item)}
                      title="Download CSV"
                    >
                      <FileSpreadsheet size={13} />
                      <span>CSV</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Exported PDF History Tracker */}
      <section className="surface-card home-section-card" aria-label="Exported PDFs History">
        <div className="home-section-head">
          <div>
            <h2 className="home-section-title">Exported PDFs</h2>
            <p className="home-section-sub">
              Every time you tap Save PDF, it is logged here so you can track and re-open reports anytime.
            </p>
          </div>
        </div>

        {pdfHistory.length === 0 ? (
          <div className="home-empty-row">
            No PDFs exported yet. Open any audit and tap <strong>Save PDF</strong> to start tracking.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Area Report</th>
                  <th>Exported</th>
                  <th>Leads</th>
                  <th>Verified</th>
                  <th>Pipeline (INR)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pdfHistory.map((rec) => {
                  const matchingSession = sessionById.get(rec.sessionId);
                  return (
                    <tr key={rec.id}>
                      <td>
                        <strong>{rec.areaQuery}</strong>
                        {rec.isSampleData && (
                          <span className="m3-badge m3-badge-warn" style={{ marginLeft: 8 }}>
                            Sample
                          </span>
                        )}
                      </td>
                      <td className="mono" style={{ fontSize: '0.77rem', color: 'var(--ink-secondary)' }}>
                        {formatDateTime(rec.exportedAt)}
                      </td>
                      <td className="mono">{rec.totalLeads}</td>
                      <td className="mono" style={{ color: 'var(--success-ink)', fontWeight: 600 }}>
                        {rec.verifiedLeads}
                      </td>
                      <td className="mono">{formatInr(rec.setupPipelineInr)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          {matchingSession && (
                            <button
                              type="button"
                              className="btn btn-tonal-brand btn-sm"
                              style={{ minHeight: 30, padding: '0 10px', fontSize: '0.75rem' }}
                              onClick={() => onOpenAudit(matchingSession, 'pdf')}
                            >
                              <FileText size={12} />
                              <span>Re-open</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-icon"
                            style={{ width: 30, height: 30 }}
                            aria-label={`Remove PDF log for ${rec.areaQuery}`}
                            onClick={() => onDeletePdfRecord(rec.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
});
