import { Activity, CheckCircle2, CopyCheck, Eye, EyeOff, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppSettings, CoreStepId, LLMProvider, StepApiConfig } from '../types/audit';
import {
  formatTokenCount,
  getStepQuotaSummary,
  resetStepQuota,
  setStepDailyLimit,
} from '../utils/quotaTracker';
import { CORE_STEPS, countConfiguredStepKeys, defaultModelForProvider } from '../utils/storage';
import { useQuotaVersion } from '../utils/useQuotaVersion';

interface SettingsModalProps {
  open: boolean;
  initialStep: CoreStepId;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateStepConfig: (step: CoreStepId, patch: Partial<StepApiConfig>) => void;
  onApplyConfigToAllSteps: (config: StepApiConfig) => void;
  onClose: () => void;
}

const STEP_INFO: Record<
  CoreStepId,
  { code: string; name: string; bestFor: string; recommendedNote: string }
> = {
  A: {
    code: 'A',
    name: 'Scout',
    bestFor: 'OSM Harvest & Area Discovery',
    recommendedNote:
      'Optional key reserved for Step A location discovery assistance. Nominatim & Overpass stay 100% free and keyless.',
  },
  AC: {
    code: 'A-C',
    name: 'Audit & Contacts',
    bestFor: 'Google Search Contact Finder',
    recommendedNote:
      'Recommended: Google Gemini Free — unlocks live Google Search grounding to find real public phone, WhatsApp, email, website & social links.',
  },
  B: {
    code: 'B',
    name: 'Architect',
    bestFor: 'Solution & INR Quote (batches of 5)',
    recommendedNote:
      'Recommended: Groq (llama-3.3-70b) or Gemini 2.5 Flash — using a separate key here keeps Step B rate limits isolated from Step A-C.',
  },
  BC: {
    code: 'B-C',
    name: 'Verify',
    bestFor: 'Compliance, Franchise & Connect Audit',
    recommendedNote:
      'Runs deterministic claims, INR, franchise & anti-hallucination checks plus optional LLM review when this key is configured.',
  },
};

const PROVIDER_KEYS_STORAGE_KEY = 'biosphere_provider_keys_v1';

function readProviderKeyCache(): Partial<Record<string, string>> {
  try {
    const raw = localStorage.getItem(PROVIDER_KEYS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Record<string, string>>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProviderKeyCache(cache: Partial<Record<string, string>>): void {
  try {
    localStorage.setItem(PROVIDER_KEYS_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function InnerSettingsModal({
  initialStep,
  settings,
  onUpdateSettings,
  onUpdateStepConfig,
  onApplyConfigToAllSteps,
  onClose,
}: Omit<SettingsModalProps, 'open'>) {
  const [activeStep, setActiveStep] = useState<CoreStepId>(initialStep);
  const [showKey, setShowKey] = useState(false);
  const [providerKeyCache, setProviderKeyCache] = useState<Partial<Record<string, string>>>(() =>
    readProviderKeyCache()
  );
  const quotaVersion = useQuotaVersion();
  void quotaVersion;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const current = settings.stepConfigs[activeStep];
  const info = STEP_INFO[activeStep];
  const quota = getStepQuotaSummary(activeStep, current);
  const keyCount = countConfiguredStepKeys(settings);
  const helperUrl =
    current.provider === 'gemini'
      ? 'https://aistudio.google.com/apikey'
      : 'https://console.groq.com/keys';

  const persistCachedKey = (step: CoreStepId, provider: LLMProvider, key: string) => {
    const cacheId = `${step}:${provider}`;
    setProviderKeyCache((prev) => {
      const next = { ...prev, [cacheId]: key };
      writeProviderKeyCache(next);
      return next;
    });
  };

  const handleProviderChange = (provider: LLMProvider) => {
    if (provider === current.provider) return;
    const prevKeyId = `${activeStep}:${current.provider}`;
    const nextKeyId = `${activeStep}:${provider}`;
    const nextCache = {
      ...providerKeyCache,
      [prevKeyId]: current.apiKey,
    };
    setProviderKeyCache(nextCache);
    writeProviderKeyCache(nextCache);
    const restoredKey = nextCache[nextKeyId] ?? '';
    onUpdateStepConfig(activeStep, {
      provider,
      model: defaultModelForProvider(provider),
      apiKey: restoredKey,
    });
  };

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div>
            <h3 id="settings-title">Step API Keys</h3>
            <div className="modal-subtitle">
              {keyCount} of 4 steps configured · Stored only in this device&apos;s browser storage
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* Material 3 Step Selector Tabs */}
        <div className="step-key-tabs" role="tablist" aria-label="Pipeline step API key tabs">
          {CORE_STEPS.map((stepId) => {
            const cfg = settings.stepConfigs[stepId];
            const configured = Boolean(cfg.apiKey.trim());
            const tabQuota = getStepQuotaSummary(stepId, cfg);
            const meta = STEP_INFO[stepId];
            return (
              <button
                key={stepId}
                id={`key-tab-${stepId.toLowerCase()}`}
                type="button"
                role="tab"
                aria-selected={activeStep === stepId}
                className={`step-key-tab ${activeStep === stepId ? 'active' : ''}`}
                onClick={() => {
                  setActiveStep(stepId);
                  setShowKey(false);
                }}
              >
                <span className="step-key-tab-code">{meta.code}</span>
                <span className="step-key-tab-name">{meta.name}</span>
                <span className={`step-tab-quota ${tabQuota.tone}`}>
                  {tabQuota.usedPercent}%
                </span>
                <span
                  className={`step-key-status-dot ${configured ? 'ready' : 'missing'}`}
                  title={configured ? `${cfg.provider.toUpperCase()} ready` : 'Key missing'}
                />
              </button>
            );
          })}
        </div>

        <div key={activeStep} className="modal-body tab-panel-enter">
          <div className="step-key-info-box">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.9rem', color: 'var(--ink-primary)' }}>
                Step {info.code} · {info.name} — {info.bestFor}
              </strong>
              {current.apiKey.trim() ? (
                <span className="m3-badge m3-badge-success">
                  <CheckCircle2 size={12} />
                  <span>{current.provider === 'gemini' ? 'Gemini ready' : 'Groq ready'}</span>
                </span>
              ) : (
                <span className="m3-badge m3-badge-warn">No key set</span>
              )}
            </div>
            <p style={{ fontSize: '0.79rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
              {info.recommendedNote}
            </p>
          </div>

          {/* Per-Key Quota & Credit% Used Meter */}
          <div className={`quota-card tone-${quota.tone}`} aria-label={`Step ${info.code} quota usage`}>
            <div className="quota-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <Activity size={14} />
                <strong className="quota-title">
                  {quota.usedPercent}% credit used today
                </strong>
                <span className={`quota-source-pill ${quota.source}`}>
                  {quota.label}
                </span>
              </div>
              <span className="quota-left-pill">
                {quota.remainingPercent}% left
              </span>
            </div>

            <div className="quota-bar-track" aria-hidden="true">
              <div
                className={`quota-bar-fill tone-${quota.tone}`}
                style={{
                  transform: `scaleX(${Math.min(1, Math.max(quota.requestsToday > 0 ? 0.03 : 0, quota.usedPercent / 100))})`,
                }}
              />
            </div>

            <div className="quota-stats-row">
              <span className="mono">
                {quota.source === 'groq_headers' && quota.headerRequestsLimit
                  ? `${quota.headerRequestsRemaining}/${quota.headerRequestsLimit} req left`
                  : `${quota.requestsToday} / ${quota.dailyLimit} req today`}
              </span>
              <span className="mono">{formatTokenCount(quota.tokensToday)} tokens</span>
              {quota.errorsToday > 0 && (
                <span className="quota-err-text mono">{quota.errorsToday} err</span>
              )}
              {quota.lastStatus && (
                <span className="mono">HTTP {quota.lastStatus}</span>
              )}
            </div>

            <div className="quota-controls-row">
              <label htmlFor="daily-limit-select" className="quota-limit-label">
                <span>Daily ref limit:</span>
                <select
                  id="daily-limit-select"
                  className="quota-limit-select mono"
                  value={quota.dailyLimit}
                  onChange={(e) => setStepDailyLimit(activeStep, current, Number(e.target.value))}
                >
                  <option value={100}>100 / day</option>
                  <option value={250}>250 / day</option>
                  <option value={500}>500 / day</option>
                  <option value={1000}>1,000 / day</option>
                  <option value={1500}>1,500 / day</option>
                  <option value={14400}>14,400 / day</option>
                </select>
              </label>

              <button
                id="btn-reset-quota"
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                onClick={() => resetStepQuota(activeStep, current)}
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            </div>
            <p className="quota-footnote">
              {quota.source === 'groq_headers'
                ? 'Synced directly from Groq live rate-limit headers on the last API call.'
                : 'Free-tier APIs do not expose a live billing endpoint to browsers, so this tracks your real daily requests & tokens against the reference limit above (auto-resets daily).'}
            </p>
          </div>

          <div className="control-field">
            <span className="control-label">Provider for Step {info.code}</span>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                id="btn-provider-gemini"
                type="button"
                className={`seg-btn ${current.provider === 'gemini' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => handleProviderChange('gemini')}
              >
                Google Gemini Free
              </button>
              <button
                id="btn-provider-groq"
                type="button"
                className={`seg-btn ${current.provider === 'groq' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => handleProviderChange('groq')}
              >
                Groq Free
              </button>
            </div>
          </div>

          <div className="control-field">
            <label htmlFor="llm-api-key" className="control-label">
              <span>
                Step {info.code} {current.provider === 'gemini' ? 'Gemini' : 'Groq'} API Key
              </span>
              <a href={helperUrl} target="_blank" rel="noreferrer">
                Get free key ↗
              </a>
            </label>
            <div className="input-wrap">
              <input
                id="llm-api-key"
                type={showKey ? 'text' : 'password'}
                className="text-input has-right-btn mono"
                placeholder={current.provider === 'gemini' ? 'AIza...' : 'gsk_...'}
                value={current.apiKey}
                onChange={(e) => {
                  const val = e.target.value;
                  persistCachedKey(activeStep, current.provider, val);
                  onUpdateStepConfig(activeStep, { apiKey: val });
                }}
                autoComplete="off"
                spellCheck={false}
              />
              <div className="input-right-actions">
                <button
                  type="button"
                  className="input-mini-btn"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                >
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
                {current.apiKey && (
                  <button
                    type="button"
                    className="input-mini-btn"
                    onClick={() => {
                      persistCachedKey(activeStep, current.provider, '');
                      onUpdateStepConfig(activeStep, { apiKey: '' });
                    }}
                    aria-label="Clear saved API key"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div className="control-field">
              <label htmlFor="active-model-select" className="control-label">
                Model for Step {info.code}
              </label>
              {current.provider === 'gemini' ? (
                <select
                  id="active-model-select"
                  className="select-input mono"
                  value={current.model}
                  onChange={(e) => onUpdateStepConfig(activeStep, { model: e.target.value })}
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                  <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                </select>
              ) : (
                <select
                  id="active-model-select"
                  className="select-input mono"
                  value={current.model}
                  onChange={(e) => onUpdateStepConfig(activeStep, { model: e.target.value })}
                >
                  <option value="llama-3.3-70b-versatile">llama-3.3-70b-versatile</option>
                  <option value="llama-3.1-8b-instant">llama-3.1-8b-instant</option>
                  <option value="qwen/qwen3-32b">qwen/qwen3-32b</option>
                </select>
              )}
            </div>

            <div className="control-field">
              <label htmlFor="max-llm-shops" className="control-label">
                Max Shops per Stage B Run
              </label>
              <select
                id="max-llm-shops"
                className="select-input"
                value={settings.maxShopsForLlm}
                onChange={(e) => onUpdateSettings({ maxShopsForLlm: Number(e.target.value) })}
              >
                <option value={15}>15 shops</option>
                <option value={25}>25 shops</option>
                <option value={50}>50 shops</option>
                <option value={100}>100 shops</option>
                <option value={250}>250 shops</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
            <button
              id="btn-apply-key-all"
              type="button"
              className="btn btn-tonal btn-sm"
              style={{ minHeight: 40 }}
              disabled={!current.apiKey.trim()}
              onClick={() => onApplyConfigToAllSteps(current)}
            >
              <CopyCheck size={14} />
              <span>Use Step {info.code} key for all 4 steps</span>
            </button>

            <button type="button" className="btn btn-primary" style={{ minHeight: 40 }} onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({ open, ...rest }: SettingsModalProps) {
  if (!open) return null;
  return <InnerSettingsModal key={rest.initialStep} {...rest} />;
}
