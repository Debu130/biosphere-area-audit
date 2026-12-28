import {
  KeyRound,
  Play,
  Printer,
  Search,
  Square,
} from 'lucide-react';
import type { AppSettings, ScanRadiusOption } from '../types/audit';

interface TopControlBarProps {
  areaQuery: string;
  onAreaQueryChange: (val: string) => void;
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  isRunning: boolean;
  hasLeads: boolean;
  showSearchInBar: boolean;
  onRunFullScan: () => void;
  onStopScan: () => void;
  onPrintPdf: () => void;
  onOpenSettings: () => void;
  onGoHome: () => void;
}

export function TopControlBar({
  areaQuery,
  onAreaQueryChange,
  settings,
  onUpdateSettings,
  isRunning,
  hasLeads,
  showSearchInBar,
  onRunFullScan,
  onStopScan,
  onPrintPdf,
  onOpenSettings,
  onGoHome,
}: TopControlBarProps) {
  const hasActiveKey = Boolean(
    (settings.provider === 'gemini' ? settings.geminiApiKey : settings.groqApiKey).trim()
  );

  return (
    <header className="top-bar no-print">
      <div className="top-bar-inner">
        <button
          type="button"
          className="brand-lockup"
          onClick={onGoHome}
          aria-label="Biosphere Area Audit home"
        >
          <img
            src="./biosphere-logo.png"
            alt="Biosphere"
            width={34}
            height={34}
            style={{ borderRadius: 9, display: 'block', flexShrink: 0 }}
          />
          <span className="brand-wordmark">
            <span className="brand-title">Biosphere</span>
            <span className="brand-tag">Area Audit</span>
          </span>
        </button>

        {showSearchInBar ? (
          <form
            className="top-search-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isRunning) onRunFullScan();
            }}
          >
            <span className="search-lead-icon" aria-hidden="true">
              <Search size={16} />
            </span>
            <input
              id="area-input"
              type="text"
              className="top-area-input"
              placeholder="Search town or city (e.g., Canning, West Bengal)"
              value={areaQuery}
              onChange={(e) => onAreaQueryChange(e.target.value)}
              disabled={isRunning}
              autoComplete="off"
              aria-label="Target Town, City, or Area"
            />
            <select
              id="radius-select"
              className="radius-chip-select"
              value={settings.radiusKm}
              onChange={(e) => onUpdateSettings({ radiusKm: e.target.value as ScanRadiusOption })}
              disabled={isRunning}
              aria-label="Scan Radius"
            >
              <option value="1.5">1.5 km</option>
              <option value="3">3 km</option>
              <option value="5">5 km</option>
              <option value="full">Full area</option>
            </select>
            {isRunning ? (
              <button
                id="btn-stop-scan"
                type="button"
                className="btn btn-danger-tonal btn-sm"
                onClick={onStopScan}
              >
                <Square size={14} />
                <span>Stop</span>
              </button>
            ) : (
              <button id="btn-run-full-scan" type="submit" className="btn btn-primary btn-sm">
                <Play size={14} fill="currentColor" />
                <span>Scan</span>
              </button>
            )}
          </form>
        ) : (
          <div style={{ flex: 1 }} />
        )}

        <div className="top-actions">
          <button
            id="btn-open-settings"
            type="button"
            className="btn btn-tonal btn-sm"
            onClick={onOpenSettings}
            aria-label="API key and model settings"
            title={hasActiveKey ? `${settings.provider.toUpperCase()} key saved locally` : 'Add free Gemini or Groq API key'}
          >
            <KeyRound size={15} />
            <span>{settings.provider === 'gemini' ? 'Gemini' : 'Groq'}</span>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: hasActiveKey ? '#137333' : '#f29900',
              }}
              aria-hidden="true"
            />
          </button>

          <button
            id="btn-save-pdf-top"
            type="button"
            className={hasLeads ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
            disabled={!hasLeads}
            onClick={onPrintPdf}
          >
            <Printer size={15} />
            <span>Save PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
}
