import type {
  CoreStepId,
  LLMProvider,
  StepApiConfig,
  StepQuotaRecord,
  StepQuotaSummary,
} from '../types/audit';

const QUOTA_KEY = 'biosphere_api_quota_v1';
export const QUOTA_UPDATED_EVENT = 'biosphere:quota-updated';

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultDailyLimitForModel(provider: LLMProvider, model: string): number {
  const m = model.toLowerCase();
  if (provider === 'groq') {
    if (m.includes('8b-instant')) return 14400;
    if (m.includes('70b')) return 1000;
    return 1000;
  }
  // Google Gemini free tier typical RPD reference values
  if (m.includes('2.5-flash')) return 250;
  if (m.includes('2.0-flash') || m.includes('1.5-flash')) return 1500;
  return 250;
}

function createEmptyRecord(provider: LLMProvider, model: string): StepQuotaRecord {
  return {
    dateKey: getTodayKey(),
    requestsToday: 0,
    errorsToday: 0,
    tokensToday: 0,
    dailyLimit: defaultDailyLimitForModel(provider, model),
  };
}

type QuotaStore = Partial<Record<string, StepQuotaRecord>>;

let cachedStore: QuotaStore | null = null;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === QUOTA_KEY || e.key === null) {
      cachedStore = null;
    }
  });
}

function makeQuotaKey(step: CoreStepId, provider: LLMProvider): string {
  return `${step}:${provider}`;
}

function readStore(): QuotaStore {
  if (cachedStore !== null) return cachedStore;
  try {
    const raw = localStorage.getItem(QUOTA_KEY);
    if (!raw) {
      cachedStore = {};
      return cachedStore;
    }
    const parsed = JSON.parse(raw) as QuotaStore;
    cachedStore = parsed && typeof parsed === 'object' ? parsed : {};
    return cachedStore;
  } catch {
    cachedStore = {};
    return cachedStore;
  }
}

function writeStore(store: QuotaStore): void {
  cachedStore = store;
  try {
    localStorage.setItem(QUOTA_KEY, JSON.stringify(store));
    window.dispatchEvent(new CustomEvent(QUOTA_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStepQuotaRecord(
  step: CoreStepId,
  config: StepApiConfig
): StepQuotaRecord {
  const store = readStore();
  const today = getTodayKey();
  const existing = store[makeQuotaKey(step, config.provider)];
  if (!existing) {
    return createEmptyRecord(config.provider, config.model);
  }
  if (existing.dateKey !== today) {
    return {
      dateKey: today,
      requestsToday: 0,
      errorsToday: 0,
      tokensToday: 0,
      dailyLimit: existing.dailyLimit || defaultDailyLimitForModel(config.provider, config.model),
    };
  }
  return existing;
}

export function recordApiUsage(
  step: CoreStepId,
  provider: LLMProvider,
  model: string,
  details: {
    status?: number;
    ok?: boolean;
    tokensUsed?: number;
    headers?: Headers;
  }
): StepQuotaRecord {
  const store = readStore();
  const today = getTodayKey();
  const key = makeQuotaKey(step, provider);
  const prev = store[key];
  const base: StepQuotaRecord =
    prev && prev.dateKey === today
      ? prev
      : createEmptyRecord(provider, model);

  const next: StepQuotaRecord = {
    ...base,
    dateKey: today,
    requestsToday: base.requestsToday + 1,
    errorsToday: details.ok === false ? base.errorsToday + 1 : base.errorsToday,
    tokensToday: base.tokensToday + Math.max(0, Math.round(details.tokensUsed ?? 0)),
    lastUsedAt: new Date().toISOString(),
    lastStatus: details.status ?? base.lastStatus,
  };

  if (details.headers) {
    const reqLimit = Number(details.headers.get('x-ratelimit-limit-requests'));
    const reqRem = Number(details.headers.get('x-ratelimit-remaining-requests'));
    const tokLimit = Number(details.headers.get('x-ratelimit-limit-tokens'));
    const tokRem = Number(details.headers.get('x-ratelimit-remaining-tokens'));

    if (Number.isFinite(reqLimit) && reqLimit > 0 && Number.isFinite(reqRem) && reqRem >= 0) {
      next.headerRequestsLimit = reqLimit;
      next.headerRequestsRemaining = reqRem;
    }
    if (Number.isFinite(tokLimit) && tokLimit > 0 && Number.isFinite(tokRem) && tokRem >= 0) {
      next.headerTokensLimit = tokLimit;
      next.headerTokensRemaining = tokRem;
    }
  }

  store[key] = next;
  writeStore(store);
  return next;
}

export function setStepDailyLimit(
  step: CoreStepId,
  config: StepApiConfig,
  limit: number
): void {
  const store = readStore();
  const current = getStepQuotaRecord(step, config);
  store[makeQuotaKey(step, config.provider)] = {
    ...current,
    dailyLimit: Math.max(10, Math.round(limit)),
  };
  writeStore(store);
}

export function resetStepQuota(step: CoreStepId, config: StepApiConfig): void {
  const store = readStore();
  store[makeQuotaKey(step, config.provider)] = createEmptyRecord(config.provider, config.model);
  writeStore(store);
}

export function getStepQuotaSummary(
  step: CoreStepId,
  config: StepApiConfig
): StepQuotaSummary {
  const rec = getStepQuotaRecord(step, config);
  const hasGroqHeader =
    config.provider === 'groq' &&
    typeof rec.headerRequestsLimit === 'number' &&
    rec.headerRequestsLimit > 0 &&
    typeof rec.headerRequestsRemaining === 'number';

  let usedPercent = 0;
  let source: StepQuotaSummary['source'] = 'daily_estimate';

  if (hasGroqHeader) {
    const limit = rec.headerRequestsLimit!;
    const remaining = rec.headerRequestsRemaining!;
    usedPercent = Math.min(100, Math.max(0, Math.round(((limit - remaining) / limit) * 100)));
    source = 'groq_headers';
  } else {
    const limit = Math.max(1, rec.dailyLimit || defaultDailyLimitForModel(config.provider, config.model));
    usedPercent = Math.min(100, Math.max(0, Math.round((rec.requestsToday / limit) * 100)));
  }

  const remainingPercent = Math.max(0, 100 - usedPercent);
  const tone: StepQuotaSummary['tone'] =
    usedPercent >= 85 || rec.lastStatus === 429
      ? 'critical'
      : usedPercent >= 55
        ? 'warn'
        : 'ok';

  return {
    usedPercent,
    remainingPercent,
    source,
    requestsToday: rec.requestsToday,
    dailyLimit: rec.dailyLimit,
    tokensToday: rec.tokensToday,
    errorsToday: rec.errorsToday,
    lastStatus: rec.lastStatus,
    lastUsedAt: rec.lastUsedAt,
    headerRequestsRemaining: rec.headerRequestsRemaining,
    headerRequestsLimit: rec.headerRequestsLimit,
    headerTokensRemaining: rec.headerTokensRemaining,
    headerTokensLimit: rec.headerTokensLimit,
    tone,
    label: source === 'groq_headers' ? 'Live Groq quota' : 'Est. daily quota',
  };
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}
