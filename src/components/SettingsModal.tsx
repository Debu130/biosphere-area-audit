import { Eye, EyeOff, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppSettings, LLMProvider } from '../types/audit';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

export function SettingsModal({ open, settings, onUpdateSettings, onClose }: SettingsModalProps) {
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeKey = settings.provider === 'gemini' ? settings.geminiApiKey : settings.groqApiKey;
  const keyHelperUrl =
    settings.provider === 'gemini'
      ? 'https://aistudio.google.com/apikey'
      : 'https://console.groq.com/keys';

  const handleKeyChange = (val: string) => {
    if (settings.provider === 'gemini') onUpdateSettings({ geminiApiKey: val });
    else onUpdateSettings({ groqApiKey: val });
  };

  const handleProviderChange = (provider: LLMProvider) => {
    onUpdateSettings({ provider });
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
      <div className="modal-card">
        <div className="modal-header">
          <h3 id="settings-title">AI Provider &amp; API Key</h3>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="control-field">
            <span className="control-label">Free LLM Provider</span>
            <div className="segmented" style={{ width: '100%' }}>
              <button
                id="btn-provider-gemini"
                type="button"
                className={`seg-btn ${settings.provider === 'gemini' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => handleProviderChange('gemini')}
              >
                Google Gemini Free
              </button>
              <button
                id="btn-provider-groq"
                type="button"
                className={`seg-btn ${settings.provider === 'groq' ? 'active' : ''}`}
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => handleProviderChange('groq')}
              >
                Groq Free
              </button>
            </div>
          </div>

          <div className="control-field">
            <label htmlFor="llm-api-key" className="control-label">
              <span>{settings.provider === 'gemini' ? 'Gemini API Key' : 'Groq API Key'}</span>
              <a href={keyHelperUrl} target="_blank" rel="noreferrer">
                Get free key ↗
              </a>
            </label>
            <div className="input-wrap">
              <input
                id="llm-api-key"
                type={showKey ? 'text' : 'password'}
                className="text-input has-right-btn mono"
                placeholder={
                  settings.provider === 'gemini' ? 'AIza...' : 'gsk_...'
                }
                value={activeKey}
                onChange={(e) => handleKeyChange(e.target.value)}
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
                {activeKey && (
                  <button
                    type="button"
                    className="input-mini-btn"
                    onClick={() => handleKeyChange('')}
                    aria-label="Clear saved API key"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
            <div className="control-field">
              <label htmlFor="active-model-select" className="control-label">
                Model
              </label>
              {settings.provider === 'gemini' ? (
                <select
                  id="active-model-select"
                  className="select-input mono"
                  value={settings.geminiModel}
                  onChange={(e) => onUpdateSettings({ geminiModel: e.target.value })}
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                  <option value="gemini-1.5-flash">gemini-1.5-flash</option>
                </select>
              ) : (
                <select
                  id="active-model-select"
                  className="select-input mono"
                  value={settings.groqModel}
                  onChange={(e) => onUpdateSettings({ groqModel: e.target.value })}
                >
                  <option value="llama-3.3-70b-versatile">llama-3.3-70b</option>
                  <option value="llama-3.1-8b-instant">llama-3.1-8b</option>
                  <option value="qwen/qwen3-32b">qwen3-32b</option>
                </select>
              )}
            </div>

            <div className="control-field">
              <label htmlFor="max-llm-shops" className="control-label">
                Stage B Limit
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

          <p className="modal-note">
            Your API key stays solely in this browser&apos;s <code>localStorage</code> and connects
            directly to {settings.provider === 'gemini' ? 'Google AI Studio' : 'Groq'}. Stage A
            uses free OpenStreetMap APIs with a 2.5s cooldown across 5 sequential batches; Stage B
            runs 5 shops per LLM request.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
