import { CheckCircle2, CloudUpload, Loader2, Printer, ShieldCheck } from 'lucide-react';
import { memo } from 'react';
import { formatInr, SMB_TAXONOMY } from '../data/taxonomy';
import type { AuditLead, AuditSession } from '../types/audit';

interface MasterPdfReportProps {
  session: AuditSession;
  onPrintPdf?: () => void;
  onSaveToDrive?: () => void;
  isSavingToDrive?: boolean;
  showPreviewBar?: boolean;
}

export const MasterPdfReport = memo(function MasterPdfReport({
  session,
  onPrintPdf,
  onSaveToDrive,
  isSavingToDrive = false,
  showPreviewBar = true,
}: MasterPdfReportProps) {
  const leadsByCategory = new Map<number, AuditLead[]>();
  for (const cat of SMB_TAXONOMY) {
    leadsByCategory.set(cat.id, []);
  }
  for (const lead of session.leads) {
    const arr = leadsByCategory.get(lead.categoryId) ?? [];
    arr.push(lead);
    leadsByCategory.set(lead.categoryId, arr);
  }

  const populatedCategories = SMB_TAXONOMY.filter(
    (c) => (leadsByCategory.get(c.id)?.length ?? 0) > 0
  );

  const gapRate =
    session.stats.approvedACCount > 0
      ? Math.round((session.stats.noWebsiteCount / session.stats.approvedACCount) * 100)
      : 0;

  const auditDate = new Date(session.updatedAt).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const providerLabel =
    session.providerUsed === 'gemini'
      ? `Google Gemini (${session.modelUsed})`
      : session.providerUsed === 'groq'
        ? `Groq Free (${session.modelUsed})`
        : session.providerUsed === 'sample'
          ? 'Sample Preview Dataset (Canning, West Bengal)'
          : 'Biosphere Offline Rule Engine';

  return (
    <div className="pdf-document">
      {showPreviewBar && (onPrintPdf || onSaveToDrive) && (
        <div className="pdf-preview-bar no-print">
          <div>
            <strong style={{ fontSize: '0.96rem' }}>Master Dossier A4 Print Preview</strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              Save directly to <strong>Google Drive</strong> (no login needed) or print as{' '}
              <strong>ISO A4 PDF</strong>.
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {onSaveToDrive && (
              <button
                id="btn-save-pdf-drive"
                type="button"
                className="btn btn-tonal-brand"
                disabled={isSavingToDrive}
                onClick={onSaveToDrive}
              >
                {isSavingToDrive ? (
                  <Loader2 size={16} className="spin" />
                ) : (
                  <CloudUpload size={16} />
                )}
                <span>{isSavingToDrive ? 'Preparing PDF...' : 'Save to Drive'}</span>
              </button>
            )}
            {onPrintPdf && (
              <button id="btn-download-master-pdf" type="button" className="btn btn-primary" onClick={onPrintPdf}>
                <Printer size={16} />
                <span>Download / Save as PDF</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* PAGE 1: Executive Cover & Masthead */}
      <section className="pdf-page-sheet pdf-cover">
        <div className="pdf-cover-top">
          <div>
            <div className="pdf-kicker">Biosphere AI & Web SaaS · Area Audit Master Dossier</div>
            <h1 className="pdf-cover-title">Local SMB Digital Gap &amp; AI Solution Report</h1>
            <div className="pdf-cover-area">{session.geocodedArea?.displayName ?? session.areaQuery}</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, color: '#202124' }}>
              <img
                src="./biosphere-logo.png"
                alt="Biosphere"
                width={22}
                height={22}
                style={{ borderRadius: 6, display: 'block' }}
              />
              <span>BIOSPHERE</span>
            </div>
            <div>{auditDate}</div>
            <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', marginTop: 2 }}>
              {session.isSampleData ? 'SAMPLE PREVIEW' : 'LIVE OSM HARVEST'}
            </div>
          </div>
        </div>

        <div className="pdf-meta-grid">
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">Raw OSM Harvested</div>
            <div className="pdf-meta-value">{session.stats.rawOsmCount}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">Noise Stripped (A-C)</div>
            <div className="pdf-meta-value">{session.stats.strippedNoiseCount}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">Duplicates Merged</div>
            <div className="pdf-meta-value">{session.stats.duplicatesMergedCount}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">B_C_APPROVED Leads</div>
            <div className="pdf-meta-value emerald">{session.stats.approvedBCCount}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">No Standalone Website</div>
            <div className="pdf-meta-value">{gapRate}%</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
              {session.stats.noWebsiteCount} of {session.stats.approvedACCount} SMBs
            </div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">No WhatsApp Listed</div>
            <div className="pdf-meta-value">{session.stats.noWhatsAppCount}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">Est. Setup Pipeline</div>
            <div className="pdf-meta-value emerald">{formatInr(session.stats.totalSetupPipelineInr)}</div>
          </div>
          <div className="pdf-meta-box">
            <div className="pdf-meta-label">Est. Monthly Retainers</div>
            <div className="pdf-meta-value">{formatInr(session.stats.totalMonthlyRetainerInr)}</div>
          </div>
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 8,
            background: 'var(--bg-surface-sunk)',
            border: '1px solid var(--line-subtle)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: 10,
            fontSize: '0.8rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--ink-muted)', fontWeight: 700 }}>
              Target Coordinates
            </div>
            <div className="mono">
              {session.geocodedArea
                ? `${session.geocodedArea.lat.toFixed(5)}, ${session.geocodedArea.lon.toFixed(5)}`
                : 'N/A'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--ink-muted)', fontWeight: 700 }}>
              Bounding Box
            </div>
            <div className="mono" style={{ fontSize: '0.72rem' }}>
              {session.geocodedArea
                ? `${session.geocodedArea.scanBbox.south.toFixed(3)},${session.geocodedArea.scanBbox.west.toFixed(3)} → ${session.geocodedArea.scanBbox.north.toFixed(3)},${session.geocodedArea.scanBbox.east.toFixed(3)}`
                : 'N/A'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--ink-muted)', fontWeight: 700 }}>
              Architect Engine
            </div>
            <div>{providerLabel}</div>
          </div>
          <div>
            <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: 'var(--ink-muted)', fontWeight: 700 }}>
              Categories Covered
            </div>
            <div>{populatedCategories.length} of 20 SMB Categories</div>
          </div>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
          This dossier was generated by the 5-stage <strong>Biosphere Area Audit Pipeline</strong>{' '}
          (Stage A OSM Scout → Stage A-C Quality Gate &amp; Deduplication → Stage B Solution
          Architect → Stage B-C Claims &amp; INR Pricing Compliance Check → Master PDF). All INR
          estimates are calibrated to realistic Tier-2/Tier-3 Indian local SMB budgets without
          exaggerated revenue promises.
        </p>
      </section>

      {/* PAGE 2: Mandatory 20-Category Executive Summary Table */}
      <section className="pdf-page-sheet pdf-summary-sheet">
        <div className="pdf-section-header">
          <h2>20-Category SMB Audit Summary</h2>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
            {session.stats.approvedACCount} Approved Businesses
          </span>
        </div>

        <div className="pdf-table-wrap">
          <table className="pdf-summary-table">
            <thead>
              <tr>
                <th>#</th>
                <th>SMB Category</th>
                <th className="num">Leads</th>
                <th className="num">B_C Approved</th>
                <th className="num">No Website</th>
                <th className="num">No WhatsApp</th>
                <th className="num">Setup Pipeline</th>
                <th className="num">Monthly MRR</th>
              </tr>
            </thead>
            <tbody>
              {SMB_TAXONOMY.map((cat) => {
                const list = leadsByCategory.get(cat.id) ?? [];
                const bcCount = list.filter((l) => l.status === 'B_C_APPROVED').length;
                const noWeb = list.filter((l) => !l.digitalSignals.hasStandaloneWebsite).length;
                const noWa = list.filter((l) => !l.digitalSignals.hasWhatsApp).length;
                const setupSum = list.reduce((s, l) => s + (l.solution?.pricing.setupFeeInr ?? 0), 0);
                const mrrSum = list.reduce((s, l) => s + (l.solution?.pricing.monthlyRetainerInr ?? 0), 0);
                return (
                  <tr key={cat.id} className={list.length === 0 ? 'zero-row' : ''}>
                    <td className="mono">{String(cat.id).padStart(2, '0')}</td>
                    <td>
                      <strong>{cat.name}</strong>
                    </td>
                    <td className="num">{list.length}</td>
                    <td className="num">{bcCount}</td>
                    <td className="num">{noWeb}</td>
                    <td className="num">{noWa}</td>
                    <td className="num">{setupSum > 0 ? formatInr(setupSum) : '—'}</td>
                    <td className="num">{mrrSum > 0 ? formatInr(mrrSum) : '—'}</td>
                  </tr>
                );
              })}
              <tr style={{ background: 'var(--success-bg)', fontWeight: 700 }}>
                <td />
                <td>Total Addressable Area Pipeline</td>
                <td className="num">{session.stats.approvedACCount}</td>
                <td className="num">{session.stats.approvedBCCount}</td>
                <td className="num">{session.stats.noWebsiteCount}</td>
                <td className="num">{session.stats.noWhatsAppCount}</td>
                <td className="num">{formatInr(session.stats.totalSetupPipelineInr)}</td>
                <td className="num">{formatInr(session.stats.totalMonthlyRetainerInr)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* CATEGORY-GROUPED BUSINESS DOSSIER PAGES */}
      {populatedCategories.map((cat) => {
        const list = leadsByCategory.get(cat.id) ?? [];
        const catSetup = list.reduce((s, l) => s + (l.solution?.pricing.setupFeeInr ?? 0), 0);
        return (
          <section key={cat.id} className="pdf-page-sheet pdf-category-section">
            <div className="pdf-section-header">
              <h2>
                {String(cat.id).padStart(2, '0')}. {cat.name}
              </h2>
              <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                {`${list.length} ${list.length === 1 ? 'business' : 'businesses'}`}
                {catSetup > 0 ? ` · ${formatInr(catSetup)} setup potential` : ''}
              </span>
            </div>

            <div className="pdf-category-cards">
              {list.map((lead) => (
                <article key={lead.id} className="pdf-biz-card">
                  <div className="pdf-biz-head">
                    <div>
                      <div className="pdf-biz-sub">
                        {lead.subcategory}
                        {lead.ownership ? ` · ${lead.ownership.label}` : ''}
                      </div>
                      <h3 className="pdf-biz-name">{lead.name}</h3>
                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                        {lead.address} ·{' '}
                        <span className="mono">
                          {lead.lat.toFixed(5)}, {lead.lon.toFixed(5)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', marginTop: 2 }}>
                        Phone: <strong>{lead.phone ?? 'Not listed'}</strong> · Email:{' '}
                        {lead.email ?? '—'} · Web:{' '}
                        {lead.digitalSignals.hasStandaloneWebsite ? lead.website : 'None'} · WhatsApp:{' '}
                        {lead.socials.whatsapp ?? 'None'}
                        {lead.socials.instagram ? ` · IG: ${lead.socials.instagram}` : ''}
                        {lead.socials.facebook ? ` · FB: ${lead.socials.facebook}` : ''}
                        {lead.openingHours ? ` · Hours: ${lead.openingHours}` : ''}
                        {lead.ownerName ? ` · Contact: ${lead.ownerName}` : ''}
                        {lead.contactOrigin && lead.contactOrigin !== 'osm' && lead.contactOrigin !== 'sample'
                          ? ` (${lead.contactOrigin === 'gemini_search' ? 'web verified' : 'manual'})`
                          : ''}
                      </div>
                    </div>
                    <span
                      className={`status-badge ${
                        lead.status === 'B_C_APPROVED' ? 'status-approved' : 'status-ac'
                      }`}
                    >
                      <CheckCircle2 size={11} />
                      {lead.status}
                    </span>
                  </div>

                  {lead.solution ? (
                    <>
                      <div className="pdf-biz-grid">
                        <div className="pdf-biz-block">
                          <h4>Digital Gaps Identified</h4>
                          <ul>
                            {lead.solution.digitalGaps.map((g, i) => (
                              <li key={i}>{g}</li>
                            ))}
                          </ul>
                          <h4 style={{ marginTop: 8 }}>Exact Biosphere Deliverables</h4>
                          <ul>
                            {lead.solution.deliverables.map((d, i) => (
                              <li key={i}>{d}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="pdf-biz-block">
                          <h4>How They Will Make More Money</h4>
                          <p style={{ marginBottom: 8 }}>{lead.solution.revenueMechanism}</p>
                          <h4>How It Works</h4>
                          <ol>
                            {lead.solution.howItWorks.map((s, i) => (
                              <li key={i}>{s}</li>
                            ))}
                          </ol>
                        </div>
                      </div>

                      {lead.solution.connectPlan && (
                        <div
                          style={{
                            marginTop: 8,
                            padding: '8px 10px',
                            borderRadius: 6,
                            background: '#f8f9fa',
                            fontSize: '0.74rem',
                            color: '#3c4043',
                          }}
                        >
                          <strong>
                            How to Connect (Best: {lead.solution.connectPlan.bestChannel}
                            {lead.ownership ? ` · ${lead.ownership.label}` : ''}):
                          </strong>{' '}
                          {lead.solution.connectPlan.howToConnect}{' '}
                          <span style={{ color: '#5f6368' }}>
                            ({lead.solution.connectPlan.bestTimeHint}
                            {lead.ownership ? ` ${lead.ownership.decisionMakerNote}` : ''})
                          </span>
                        </div>
                      )}

                      <div className="pdf-biz-footer">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' }}>
                          <ShieldCheck size={13} color="var(--success-ink)" />
                          <span>
                            {lead.compliance?.notes.join(' · ') ?? 'Stage B-C compliance pending'}
                          </span>
                        </div>
                        <div className="mono tabular-nums" style={{ fontWeight: 700, color: 'var(--success-ink)', fontSize: '0.84rem' }}>
                          Quote ({lead.solution.pricing.tier}): {lead.solution.pricing.rangeLabel}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                      OSM listing approved in Stage A-C. Run Stage B Solution Architect to generate
                      deliverables, ROI explanation, and INR quote for this lead.
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
});
