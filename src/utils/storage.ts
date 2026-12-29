import type {
  AppSettings,
  AuditLead,
  AuditSession,
  AuditStats,
  CoreStepId,
  PdfExportRecord,
  StepApiConfig,
} from '../types/audit';
import { exportFileCrossPlatform } from './nativeBridge';

const SETTINGS_KEY = 'biosphere_audit_settings_v2';
const LEGACY_SETTINGS_KEY = 'biosphere_audit_settings_v1';
const SESSION_KEY = 'biosphere_audit_session_v1';
const HISTORY_KEY = 'biosphere_audit_history_v1';
const PDF_HISTORY_KEY = 'biosphere_pdf_history_v1';
const MAX_SAVED_AUDITS = 15;
const MAX_PDF_RECORDS = 30;

export const CORE_STEPS: CoreStepId[] = ['A', 'AC', 'B', 'BC'];

export function defaultModelForProvider(provider: 'gemini' | 'groq'): string {
  return provider === 'gemini' ? 'gemini-2.5-flash' : 'llama-3.3-70b-versatile';
}

export function createDefaultStepConfigs(): Record<CoreStepId, StepApiConfig> {
  return {
    A: { provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
    AC: { provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
    B: { provider: 'groq', apiKey: '', model: 'llama-3.3-70b-versatile' },
    BC: { provider: 'gemini', apiKey: '', model: 'gemini-2.5-flash' },
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'gemini',
  geminiApiKey: '',
  groqApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  groqModel: 'llama-3.3-70b-versatile',
  stepConfigs: createDefaultStepConfigs(),
  radiusKm: '3',
  maxShopsForLlm: 50,
  canVisitShop: true,
};

function mergeStepConfigs(
  rawSteps: Partial<Record<CoreStepId, Partial<StepApiConfig>>> | undefined,
  legacy?: Partial<AppSettings>
): Record<CoreStepId, StepApiConfig> {
  const defaults = createDefaultStepConfigs();
  const out = { ...defaults };

  const legacyProvider = legacy?.provider ?? 'gemini';
  const legacyKey =
    legacyProvider === 'gemini'
      ? (legacy?.geminiApiKey ?? '').trim()
      : (legacy?.groqApiKey ?? '').trim();
  const legacyModel =
    legacyProvider === 'gemini'
      ? legacy?.geminiModel || 'gemini-2.5-flash'
      : legacy?.groqModel || 'llama-3.3-70b-versatile';

  for (const step of CORE_STEPS) {
    const entry = rawSteps?.[step];
    if (entry && (entry.provider || entry.apiKey !== undefined || entry.model)) {
      const provider = entry.provider === 'groq' ? 'groq' : entry.provider === 'gemini' ? 'gemini' : defaults[step].provider;
      out[step] = {
        provider,
        apiKey: typeof entry.apiKey === 'string' ? entry.apiKey : '',
        model: typeof entry.model === 'string' && entry.model.trim() ? entry.model : defaultModelForProvider(provider),
      };
    } else if (legacyKey) {
      // Seamless migration from v1 single-key settings
      out[step] = {
        provider: legacyProvider,
        apiKey: legacyKey,
        model: legacyModel,
      };
    }
  }

  return out;
}

export function loadSettings(): AppSettings {
  try {
    const rawV2 = localStorage.getItem(SETTINGS_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        stepConfigs: mergeStepConfigs(parsed.stepConfigs, parsed),
      };
    }

    const rawLegacy = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (rawLegacy) {
      const parsed = JSON.parse(rawLegacy) as Partial<AppSettings>;
      const migrated: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...parsed,
        stepConfigs: mergeStepConfigs(undefined, parsed),
      };
      saveSettings(migrated);
      return migrated;
    }

    return {
      ...DEFAULT_SETTINGS,
      stepConfigs: createDefaultStepConfigs(),
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      stepConfigs: createDefaultStepConfigs(),
    };
  }
}

export function countConfiguredStepKeys(settings: AppSettings): number {
  return CORE_STEPS.filter((step) => Boolean(settings.stepConfigs?.[step]?.apiKey?.trim())).length;
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedSession(): AuditSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuditSession;
    if (!parsed || !Array.isArray(parsed.leads)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: AuditSession): boolean {
  try {
    // Cap raw elements saved in localStorage so large town scans never exceed the ~5MB quota
    const trimmed: AuditSession = {
      ...session,
      rawElements: session.rawElements.slice(0, 600),
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    try {
      const minimal: AuditSession = {
        ...session,
        rawElements: [],
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(minimal));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearSavedSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

function compactSessionForHistory(session: AuditSession): AuditSession {
  return {
    ...session,
    // Keep up to 120 raw elements per saved audit so multiple town scans fit cleanly in localStorage
    rawElements: session.rawElements.slice(0, 120),
  };
}

export function loadAuditHistory(): AuditSession[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuditSession[];
      if (Array.isArray(parsed)) {
        return parsed.filter((s) => s && s.id && Array.isArray(s.leads));
      }
    }
    // Migrate legacy single saved session into history automatically so no user data is lost
    const legacy = loadSavedSession();
    if (legacy) {
      const migrated = [compactSessionForHistory(legacy)];
      localStorage.setItem(HISTORY_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return [];
  } catch {
    return [];
  }
}

function persistAuditHistory(list: AuditSession[]): void {
  const capped = list.slice(0, MAX_SAVED_AUDITS).map(compactSessionForHistory);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(capped));
  } catch {
    // Fallback: strip rawElements to stay within localStorage ~5MB quota
    try {
      const lean = capped.map((s) => ({ ...s, rawElements: [] }));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(lean));
    } catch {
      // Ignore storage full errors
    }
  }
}

export function upsertAuditInHistory(session: AuditSession): AuditSession[] {
  const current = loadAuditHistory();
  const filtered = current.filter((item) => item.id !== session.id);
  const next = [compactSessionForHistory(session), ...filtered].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  persistAuditHistory(next);
  return next.slice(0, MAX_SAVED_AUDITS);
}

export function deleteAuditFromHistory(sessionId: string): AuditSession[] {
  const next = loadAuditHistory().filter((item) => item.id !== sessionId);
  persistAuditHistory(next);
  return next;
}

export function loadPdfHistory(): PdfExportRecord[] {
  try {
    const raw = localStorage.getItem(PDF_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PdfExportRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordPdfExport(session: AuditSession): PdfExportRecord[] {
  const record: PdfExportRecord = {
    id: `pdf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sessionId: session.id,
    areaQuery: session.areaQuery,
    exportedAt: new Date().toISOString(),
    totalLeads: session.stats.approvedACCount,
    verifiedLeads: session.stats.approvedBCCount,
    setupPipelineInr: session.stats.totalSetupPipelineInr,
    monthlyRetainerInr: session.stats.totalMonthlyRetainerInr,
    isSampleData: session.isSampleData,
  };
  const next = [record, ...loadPdfHistory()].slice(0, MAX_PDF_RECORDS);
  try {
    localStorage.setItem(PDF_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deletePdfRecord(recordId: string): PdfExportRecord[] {
  const next = loadPdfHistory().filter((r) => r.id !== recordId);
  try {
    localStorage.setItem(PDF_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function computeAuditStats(
  leads: AuditLead[],
  rawOsmCount: number,
  strippedNoiseCount: number,
  duplicatesMergedCount: number
): AuditStats {
  const approvedAC = leads.length;
  const architectedB = leads.filter((l) => Boolean(l.solution)).length;
  const approvedBC = leads.filter((l) => l.status === 'B_C_APPROVED').length;
  const noWebsiteCount = leads.filter((l) => !l.digitalSignals.hasStandaloneWebsite).length;
  const noWhatsAppCount = leads.filter((l) => !l.digitalSignals.hasWhatsApp).length;
  const totalSetupPipelineInr = leads.reduce(
    (sum, l) => sum + (l.solution?.pricing.setupFeeInr ?? 0),
    0
  );
  const totalMonthlyRetainerInr = leads.reduce(
    (sum, l) => sum + (l.solution?.pricing.monthlyRetainerInr ?? 0),
    0
  );

  return {
    rawOsmCount,
    strippedNoiseCount,
    duplicatesMergedCount,
    approvedACCount: approvedAC,
    architectedBCount: architectedB,
    approvedBCCount: approvedBC,
    noWebsiteCount,
    noWhatsAppCount,
    totalSetupPipelineInr,
    totalMonthlyRetainerInr,
  };
}

export function createEmptyStageStates(): AuditSession['stageStates'] {
  return {
    A: { status: 'idle', progress: 0, detail: 'Ready to scout OSM' },
    AC: { status: 'idle', progress: 0, detail: 'Awaiting Stage A data' },
    B: { status: 'idle', progress: 0, detail: '5 shops / LLM batch' },
    BC: { status: 'idle', progress: 0, detail: 'Compliance & INR check' },
    PDF: { status: 'idle', progress: 0, detail: 'A4 print dossier' },
  };
}

function slugifyFilePart(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'area'
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  void exportFileCrossPlatform(filename, content, mimeType);
}

export function exportSessionJson(session: AuditSession): Promise<'shared' | 'downloaded'> {
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `biosphere-audit-${slugifyFilePart(session.areaQuery)}-${datePart}.json`;
  return exportFileCrossPlatform(filename, JSON.stringify(session, null, 2), 'application/json');
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLeadsCsv(session: AuditSession): Promise<'shared' | 'downloaded'> {
  const headers = [
    'ID',
    'Status',
    'Category #',
    'Category',
    'Subcategory',
    'Business Name',
    'Phone',
    'Email',
    'Website',
    'WhatsApp',
    'Instagram',
    'Facebook',
    'Opening Hours',
    'Owner / Contact Person',
    'Contact Origin',
    'Verified Sources',
    'Ownership / Franchise?',
    'Matched Brand',
    'Best Connect Channel',
    'Available Channels',
    'How to Connect',
    'Address',
    'Latitude',
    'Longitude',
    'Digital Score',
    'Digital Gaps',
    'Biosphere Deliverables',
    'How They Make More Money',
    'How It Works',
    'Setup INR',
    'Monthly INR',
    'INR Quote Range',
    'Compliance Status',
    'Compliance Notes',
    'Source',
  ];

  const rows = session.leads.map((lead) => [
    lead.id,
    lead.status,
    lead.categoryId,
    lead.categoryName,
    lead.subcategory,
    lead.name,
    lead.phone ?? '',
    lead.email ?? '',
    lead.website ?? '',
    lead.socials.whatsapp ?? '',
    lead.socials.instagram ?? '',
    lead.socials.facebook ?? '',
    lead.openingHours ?? '',
    lead.ownerName ?? '',
    lead.contactOrigin ?? 'osm',
    lead.contactSources?.map((s) => s.url).join(' | ') ?? '',
    lead.ownership?.label ?? '',
    lead.ownership?.matchedBrand ?? '',
    lead.solution?.connectPlan?.bestChannel ?? '',
    lead.solution?.connectPlan?.channels.map((c) => c.label).join(' | ') ?? '',
    lead.solution?.connectPlan?.howToConnect ?? '',
    lead.address,
    lead.lat.toFixed(6),
    lead.lon.toFixed(6),
    lead.digitalSignals.digitalScore,
    lead.solution?.digitalGaps.join(' | ') ?? '',
    lead.solution?.deliverables.join(' | ') ?? '',
    lead.solution?.revenueMechanism ?? '',
    lead.solution?.howItWorks.join(' -> ') ?? '',
    lead.solution?.pricing.setupFeeInr ?? '',
    lead.solution?.pricing.monthlyRetainerInr ?? '',
    lead.solution?.pricing.rangeLabel ?? '',
    lead.compliance?.status ?? '',
    lead.compliance?.notes.join(' | ') ?? '',
    lead.solution?.source ?? 'osm',
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `biosphere-leads-${slugifyFilePart(session.areaQuery)}-${datePart}.csv`;
  return exportFileCrossPlatform(filename, `\uFEFF${csvContent}`, 'text/csv;charset=utf-8');
}
