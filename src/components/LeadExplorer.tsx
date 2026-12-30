import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { formatInr, SMB_TAXONOMY } from '../data/taxonomy';
import { buildLookupLinks, toWhatsAppDigits } from '../pipeline/ownershipAndConnect';
import type { AuditLead } from '../types/audit';
import { openExternalUrl } from '../utils/nativeBridge';

interface LeadExplorerProps {
  leads: AuditLead[];
  isEnrichingContacts: boolean;
  enrichingLeadId: string | null;
  hasGeminiKey: boolean;
  onFindContactsBatch: () => void;
  onFindSingleContact: (leadId: string) => void;
  onEditContact: (lead: AuditLead) => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJson: (file: File) => void;
}

type QuickFilter =
  | 'all'
  | 'bc_approved'
  | 'independent_only'
  | 'franchises_only'
  | 'hide_franchises'
  | 'has_phone'
  | 'missing_contact'
  | 'no_website'
  | 'no_whatsapp';

export function LeadExplorer({
  leads,
  isEnrichingContacts,
  enrichingLeadId,
  hasGeminiKey,
  onFindContactsBatch,
  onFindSingleContact,
  onEditContact,
  onExportJson,
  onExportCsv,
  onImportJson,
}: LeadExplorerProps) {
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const missingContactCount = useMemo(
    () => leads.filter((l) => !l.phone && !l.email && !l.socials.whatsapp).length,
    [leads]
  );

  const franchiseCount = useMemo(
    () => leads.filter((l) => l.ownership?.type === 'franchise_chain').length,
    [leads]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleOpenLink = (e: React.MouseEvent, url: string) => {
    e.preventDefault();
    void openExternalUrl(url);
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1600);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedId(key);
        window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 1600);
      } catch {
        // Ignore
      }
      document.body.removeChild(ta);
    }
  };

  const countsByCategory = useMemo(() => {
    const map: Record<number, number> = {};
    for (const c of SMB_TAXONOMY) map[c.id] = 0;
    for (const lead of leads) map[lead.categoryId] = (map[lead.categoryId] ?? 0) + 1;
    return map;
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (selectedCategory !== 'all' && lead.categoryId !== selectedCategory) return false;
      if (quickFilter === 'bc_approved' && lead.status !== 'B_C_APPROVED') return false;
      if (quickFilter === 'independent_only' && lead.ownership?.type === 'franchise_chain') return false;
      if (quickFilter === 'independent_only' && lead.ownership?.type === 'authorized_dealer') return false;
      if (quickFilter === 'franchises_only' && lead.ownership?.type !== 'franchise_chain') return false;
      if (quickFilter === 'hide_franchises' && lead.ownership?.type === 'franchise_chain') return false;
      if (quickFilter === 'no_website' && lead.digitalSignals.hasStandaloneWebsite) return false;
      if (quickFilter === 'no_whatsapp' && lead.digitalSignals.hasWhatsApp) return false;
      if (quickFilter === 'has_phone' && !lead.digitalSignals.hasPhone) return false;
      if (quickFilter === 'missing_contact' && (lead.phone || lead.email || lead.socials.whatsapp)) {
        return false;
      }
      if (!q) return true;
      return [
        lead.name,
        lead.categoryName,
        lead.subcategory,
        lead.address,
        lead.phone ?? '',
        lead.ownerName ?? '',
        lead.ownership?.label ?? '',
        lead.solution?.deliverables.join(' ') ?? '',
        lead.solution?.digitalGaps.join(' ') ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [leads, selectedCategory, quickFilter, searchQuery]);

  return (
    <section className="surface-card">
      <div className="explorer-toolbar">
        <div className="explorer-row">
          <div className="search-box input-wrap">
            <span className="input-icon">
              <Search size={15} />
            </span>
            <input
              id="lead-search-input"
              type="search"
              className="text-input has-left-icon"
              placeholder="Filter businesses, category, address, owner..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {missingContactCount > 0 && (
              <button
                id="btn-find-contacts-batch"
                type="button"
                className="btn btn-tonal-brand btn-sm"
                disabled={isEnrichingContacts}
                onClick={onFindContactsBatch}
                title={
                  hasGeminiKey
                    ? 'Auto-search Google via Gemini Grounding for missing public contacts'
                    : 'Add a free Gemini API key to auto-find contacts'
                }
              >
                {isEnrichingContacts ? (
                  <Loader2 size={14} className="spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                <span>
                  {isEnrichingContacts
                    ? 'Searching...'
                    : `Find Contacts (${missingContactCount})`}
                </span>
              </button>
            )}

            <button id="btn-export-json" type="button" className="btn btn-tonal btn-sm" onClick={onExportJson}>
              <Download size={14} />
              <span>JSON</span>
            </button>
            <button id="btn-export-csv" type="button" className="btn btn-tonal btn-sm" onClick={onExportCsv}>
              <FileSpreadsheet size={14} />
              <span>CSV</span>
            </button>
            <button
              id="btn-import-json"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>Restore</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.target.value = '';
              }}
            />

            <div className="segmented" style={{ padding: 2 }}>
              <button
                type="button"
                className={`seg-btn ${viewMode === 'cards' ? 'active' : ''}`}
                style={{ minHeight: 32, padding: '0 10px' }}
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                className={`seg-btn ${viewMode === 'table' ? 'active' : ''}`}
                style={{ minHeight: 32, padding: '0 10px' }}
                onClick={() => setViewMode('table')}
                aria-label="Table view"
              >
                <List size={14} />
              </button>
            </div>
          </div>
        </div>

        <div className="explorer-row">
          <div className="filter-chips">
            {(
              [
                ['all', 'All'],
                ['bc_approved', 'Verified'],
                ['independent_only', 'Independent'],
                ['hide_franchises', 'Hide franchises'],
                ['franchises_only', `Franchises (${franchiseCount})`],
                ['has_phone', 'Has phone'],
                ['missing_contact', `Missing contact (${missingContactCount})`],
                ['no_website', 'No website'],
                ['no_whatsapp', 'No WhatsApp'],
              ] as Array<[QuickFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`chip-btn ${quickFilter === key ? 'active' : ''}`}
                onClick={() => setQuickFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
            {filteredLeads.length} of {leads.length}
          </span>
        </div>

        <div className="category-strip" role="tablist" aria-label="20 SMB Category Filters">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            className={`chip-btn ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            <span>All 20</span>
            <span className="cat-count">{leads.length}</span>
          </button>
          {SMB_TAXONOMY.map((cat) => {
            const count = countsByCategory[cat.id] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat.id}
                className={`chip-btn ${selectedCategory === cat.id ? 'active' : ''} ${
                  count === 0 ? 'empty' : ''
                }`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <span>{cat.shortName}</span>
                <span className="cat-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="leads-body">
        {filteredLeads.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 16px', color: 'var(--ink-secondary)' }}>
            <p>No businesses match your filters.</p>
            <button
              type="button"
              className="btn btn-tonal btn-sm"
              style={{ marginTop: 12 }}
              onClick={() => {
                setSelectedCategory('all');
                setQuickFilter('all');
                setSearchQuery('');
              }}
            >
              Reset filters
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="leads-grid">
            {filteredLeads.map((lead) => {
              const isExpanded = expandedIds.has(lead.id);
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lead.lat.toFixed(6)},${lead.lon.toFixed(6)}`;
              const dialHref = lead.phone ? `tel:${lead.phone.replace(/[^+\d]/g, '')}` : '';
              const waDigits =
                lead.socials.whatsapp || lead.phone
                  ? toWhatsAppDigits(lead.socials.whatsapp || lead.phone || '')
                  : null;
              const introText =
                lead.solution?.connectPlan?.introMessage ??
                `Hi ${lead.name} team — we'd love to share a quick local digital audit.`;
              const waHref = waDigits
                ? `https://wa.me/${waDigits}?text=${encodeURIComponent(introText)}`
                : '';
              const lookupLinks = lead.solution?.connectPlan?.lookupLinks ?? buildLookupLinks(lead);
              const missingDirect = !lead.phone && !lead.email && !lead.socials.whatsapp;
              const isEnrichingThis = enrichingLeadId === lead.id;

              return (
                <article key={lead.id} className="lead-card">
                  <div className="lead-head">
                    <div style={{ minWidth: 0 }}>
                      <div className="lead-cat">
                        {String(lead.categoryId).padStart(2, '0')} · {lead.subcategory}
                        {lead.ownership && (
                          <span
                            style={{
                              marginLeft: 6,
                              padding: '1px 7px',
                              borderRadius: 999,
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              background:
                                lead.ownership.type === 'franchise_chain'
                                  ? 'var(--warn-bg)'
                                  : lead.ownership.type === 'authorized_dealer'
                                    ? 'var(--info-bg)'
                                    : 'var(--bg-tonal)',
                              color:
                                lead.ownership.type === 'franchise_chain'
                                  ? 'var(--warn-ink)'
                                  : lead.ownership.type === 'authorized_dealer'
                                    ? 'var(--info-ink)'
                                    : 'var(--ink-secondary)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {lead.ownership.type === 'franchise_chain'
                              ? 'Franchise / Chain'
                              : lead.ownership.type === 'authorized_dealer'
                                ? 'Brand Dealer'
                                : 'Independent'}
                          </span>
                        )}
                      </div>
                      <h3 className="lead-name">{lead.name}</h3>
                    </div>
                    {lead.status === 'B_C_APPROVED' ? (
                      <span className="status-badge status-approved">
                        <CheckCircle2 size={11} />
                        Verified
                      </span>
                    ) : lead.status === 'B_C_FLAGGED' ? (
                      <span className="status-badge status-err">Flagged</span>
                    ) : (
                      <span className="status-badge status-ac">{lead.status}</span>
                    )}
                  </div>

                  {/* Directly clickable contact row (native Android intents inside APK) */}
                  <div className="lead-meta">
                    {lead.phone ? (
                      <a
                        className="lead-meta-item"
                        href={dialHref}
                        onClick={(e) => handleOpenLink(e, dialHref)}
                      >
                        <Phone size={13} />
                        <span>{lead.phone}</span>
                      </a>
                    ) : (
                      <span className="lead-meta-item missing">
                        <Phone size={13} />
                        <span>No phone on OSM</span>
                      </span>
                    )}

                    {waHref ? (
                      <a
                        className="lead-meta-item"
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => handleOpenLink(e, waHref)}
                        style={{ color: 'var(--brand-ink)', fontWeight: 500 }}
                      >
                        <MessageCircle size={13} />
                        <span>{lead.socials.whatsapp ? 'WhatsApp' : 'WA (mobile)'}</span>
                      </a>
                    ) : (
                      <span className="lead-meta-item missing">
                        <MessageCircle size={13} />
                        <span>No WhatsApp</span>
                      </span>
                    )}

                    {lead.email && (
                      <a
                        className="lead-meta-item"
                        href={`mailto:${lead.email}`}
                        onClick={(e) => handleOpenLink(e, `mailto:${lead.email}`)}
                      >
                        <Mail size={13} />
                        <span>{lead.email}</span>
                      </a>
                    )}

                    {lead.website ? (
                      <a
                        className="lead-meta-item"
                        href={lead.website}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => handleOpenLink(e, lead.website!)}
                      >
                        <Globe size={13} />
                        <span>Website</span>
                      </a>
                    ) : (
                      <span className="lead-meta-item missing">
                        <Globe size={13} />
                        <span>No website</span>
                      </span>
                    )}

                    <span className="lead-meta-item">
                      <MapPin size={13} />
                      <span>{lead.address}</span>
                    </span>

                    <a
                      className="lead-meta-item mono"
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => handleOpenLink(e, mapsUrl)}
                      style={{ fontSize: '0.74rem' }}
                    >
                      <span>
                        {lead.lat.toFixed(4)}, {lead.lon.toFixed(4)}
                      </span>
                      <ExternalLink size={10} />
                    </a>
                  </div>

                  {/* Quick Contact Actions: auto-show lookup + edit strip when OSM lacks phone/email */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                    {missingDirect && (
                      <>
                        {lookupLinks.slice(0, 3).map((lk) => (
                          <a
                            key={lk.type}
                            href={lk.href}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => handleOpenLink(e, lk.href)}
                            className="chip-btn"
                            style={{ minHeight: 28, padding: '0 10px', fontSize: '0.73rem', textDecoration: 'none' }}
                          >
                            <span>{lk.label}</span>
                            <ExternalLink size={10} />
                          </a>
                        ))}
                        <button
                          type="button"
                          className="chip-btn active"
                          style={{ minHeight: 28, padding: '0 10px', fontSize: '0.73rem' }}
                          disabled={isEnrichingContacts || isEnrichingThis}
                          onClick={() => onFindSingleContact(lead.id)}
                        >
                          {isEnrichingThis ? (
                            <Loader2 size={11} className="spin" />
                          ) : (
                            <Sparkles size={11} />
                          )}
                          <span>{isEnrichingThis ? 'Searching...' : 'Auto-find'}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="chip-btn"
                      style={{ minHeight: 28, padding: '0 10px', fontSize: '0.73rem' }}
                      onClick={() => onEditContact(lead)}
                    >
                      <Pencil size={10} />
                      <span>{missingDirect ? 'Add contact' : 'Edit contact'}</span>
                    </button>
                    {lead.contactOrigin && lead.contactOrigin !== 'osm' && lead.contactOrigin !== 'sample' && (
                      <span
                        className="mono"
                        style={{ fontSize: '0.68rem', color: 'var(--brand-ink)', marginLeft: 2 }}
                      >
                        {lead.contactOrigin === 'gemini_search' ? 'web verified' : 'saved manually'}
                      </span>
                    )}
                  </div>

                  {lead.ownerName && (
                    <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                      Contact person: <strong style={{ color: 'var(--ink-primary)' }}>{lead.ownerName}</strong>
                    </div>
                  )}

                  {lead.solution ? (
                    <>
                      <div className="lead-divider" />

                      <div>
                        <div className="lead-block-title">Gaps</div>
                        <div className="gap-chips">
                          {lead.solution.digitalGaps.slice(0, isExpanded ? undefined : 2).map((gap, i) => (
                            <span key={i} className="gap-chip">
                              {gap}
                            </span>
                          ))}
                          {!isExpanded && lead.solution.digitalGaps.length > 2 && (
                            <span className="gap-chip">+{lead.solution.digitalGaps.length - 2} more</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="lead-block-title">Recommended Biosphere Solution</div>
                        <ul className="clean-list">
                          {lead.solution.deliverables.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      </div>

                      {isExpanded && (
                        <div className="expanded-details">
                          <div>
                            <div className="lead-block-title">How they make more money</div>
                            <p style={{ color: 'var(--ink-primary)' }}>{lead.solution.revenueMechanism}</p>
                          </div>
                          <div>
                            <div className="lead-block-title">How it works</div>
                            <ol className="clean-list">
                              {lead.solution.howItWorks.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ol>
                          </div>

                          {lead.solution.connectPlan && (
                            <div>
                              <div className="lead-block-title">
                                How to connect · Best: {lead.solution.connectPlan.bestChannel}
                              </div>
                              <p style={{ color: 'var(--ink-primary)', marginBottom: 6 }}>
                                {lead.solution.connectPlan.howToConnect}
                              </p>
                              <p style={{ color: 'var(--ink-secondary)', fontSize: '0.77rem', marginBottom: 8 }}>
                                {lead.solution.connectPlan.bestTimeHint}
                                {lead.ownership ? ` · ${lead.ownership.label}: ${lead.ownership.decisionMakerNote}` : ''}
                              </p>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {lead.solution.connectPlan.channels.map((ch, idx) => (
                                  <a
                                    key={`${ch.type}-${idx}`}
                                    href={ch.href}
                                    target={ch.type === 'call' || ch.type === 'email' ? undefined : '_blank'}
                                    rel={ch.type === 'call' || ch.type === 'email' ? undefined : 'noreferrer'}
                                    onClick={(e) => handleOpenLink(e, ch.href)}
                                    className={`chip-btn ${ch.primary ? 'active' : ''}`}
                                    style={{ minHeight: 30, fontSize: '0.75rem', textDecoration: 'none' }}
                                  >
                                    <span>{ch.label}</span>
                                    <ExternalLink size={10} />
                                  </a>
                                ))}
                                {lead.phone && (
                                  <button
                                    type="button"
                                    className="chip-btn"
                                    style={{ minHeight: 30, fontSize: '0.75rem' }}
                                    onClick={() => void handleCopyText(`ph-${lead.id}`, lead.phone!)}
                                  >
                                    {copiedId === `ph-${lead.id}` ? <Check size={11} /> : <Copy size={11} />}
                                    <span>{copiedId === `ph-${lead.id}` ? 'Phone copied' : 'Copy phone'}</span>
                                  </button>
                                )}
                              </div>

                              {/* 1-tap web lookup directories */}
                              <div style={{ marginBottom: 8 }}>
                                <div className="lead-block-title" style={{ marginBottom: 4 }}>
                                  Find real public contacts online
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                                  {lookupLinks.map((lk) => (
                                    <a
                                      key={lk.type}
                                      href={lk.href}
                                      target="_blank"
                                      rel="noreferrer"
                                      onClick={(e) => handleOpenLink(e, lk.href)}
                                      className="chip-btn"
                                      style={{ minHeight: 28, padding: '0 9px', fontSize: '0.72rem', textDecoration: 'none' }}
                                    >
                                      <span>{lk.label}</span>
                                      <ExternalLink size={10} />
                                    </a>
                                  ))}
                                </div>
                              </div>

                              {lead.contactSources && lead.contactSources.length > 0 && (
                                <div style={{ marginBottom: 8, fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
                                  <strong>Verified sources: </strong>
                                  {lead.contactSources.slice(0, 3).map((src, i) => (
                                    <span key={src.url}>
                                      {i > 0 ? ' · ' : ''}
                                      <a
                                        href={src.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={(e) => handleOpenLink(e, src.url)}
                                      >
                                        {src.title}
                                      </a>
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div
                                style={{
                                  fontSize: '0.76rem',
                                  color: 'var(--ink-secondary)',
                                  padding: '8px 10px',
                                  borderRadius: 8,
                                  background: 'var(--bg-surface)',
                                  border: '1px solid var(--line-subtle)',
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                }}
                              >
                                <div>
                                  <strong style={{ color: 'var(--ink-primary)' }}>Intro message: </strong>
                                  {lead.solution.connectPlan.introMessage}
                                </div>
                                <button
                                  type="button"
                                  className="input-mini-btn"
                                  style={{ width: 28, height: 28, flexShrink: 0 }}
                                  aria-label="Copy intro message"
                                  onClick={() =>
                                    void handleCopyText(
                                      `msg-${lead.id}`,
                                      lead.solution!.connectPlan!.introMessage
                                    )
                                  }
                                >
                                  {copiedId === `msg-${lead.id}` ? <Check size={13} color="#137333" /> : <Copy size={13} />}
                                </button>
                              </div>
                            </div>
                          )}

                          {lead.compliance && (
                            <div className="compliance-note">
                              <ShieldCheck size={14} color="#137333" />
                              <span>{lead.compliance.notes.join(' · ')}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="lead-footer">
                        <div className="lead-price">
                          {formatInr(lead.solution.pricing.setupFeeInr)}{' '}
                          <span>+ {formatInr(lead.solution.pricing.monthlyRetainerInr)}/mo</span>
                        </div>
                        <button
                          type="button"
                          className="expand-btn"
                          onClick={() => toggleExpand(lead.id)}
                          aria-expanded={isExpanded}
                        >
                          <span>{isExpanded ? 'Hide blueprint' : 'View blueprint'}</span>
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', paddingTop: 4 }}>
                      Ready for Stage B solution architecture.
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Category</th>
                  <th>Business</th>
                  <th>Contact</th>
                  <th>Address</th>
                  <th>Estimate</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <span
                        className={`status-badge ${
                          lead.status === 'B_C_APPROVED' ? 'status-approved' : 'status-ac'
                        }`}
                      >
                        {lead.status === 'B_C_APPROVED' ? 'Verified' : lead.status}
                      </span>
                    </td>
                    <td>
                      <strong>{lead.subcategory}</strong>
                      <div style={{ color: 'var(--ink-muted)', fontSize: '0.76rem' }}>
                        {String(lead.categoryId).padStart(2, '0')} · {lead.categoryName}
                      </div>
                    </td>
                    <td>
                      <strong>{lead.name}</strong>
                      {lead.ownership && (
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                          {lead.ownership.label}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>
                        {lead.phone ? (
                          <a
                            href={`tel:${lead.phone.replace(/[^+\d]/g, '')}`}
                            onClick={(e) => handleOpenLink(e, `tel:${lead.phone!.replace(/[^+\d]/g, '')}`)}
                          >
                            {lead.phone}
                          </a>
                        ) : (
                          <button
                            type="button"
                            className="expand-btn"
                            style={{ padding: 0, fontSize: '0.78rem' }}
                            onClick={() => onEditContact(lead)}
                          >
                            + Add contact
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                        {lead.solution?.connectPlan
                          ? `Best: ${lead.solution.connectPlan.bestChannel}`
                          : lead.digitalSignals.hasStandaloneWebsite
                            ? lead.website
                            : 'No website'}
                      </div>
                    </td>
                    <td>
                      <div>{lead.address}</div>
                      <a
                        className="mono"
                        href={`https://www.google.com/maps/search/?api=1&query=${lead.lat.toFixed(6)},${lead.lon.toFixed(6)}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) =>
                          handleOpenLink(
                            e,
                            `https://www.google.com/maps/search/?api=1&query=${lead.lat.toFixed(6)},${lead.lon.toFixed(6)}`
                          )
                        }
                        style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}
                      >
                        {lead.lat.toFixed(4)}, {lead.lon.toFixed(4)}
                      </a>
                    </td>
                    <td className="mono">
                      {lead.solution ? (
                        <>
                          <div>{formatInr(lead.solution.pricing.setupFeeInr)}</div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                            +{formatInr(lead.solution.pricing.monthlyRetainerInr)}/mo
                          </div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
