import {
  Home,
  KeyRound,
  Play,
  Printer,
  Search,
  Square,
} from 'lucide-react';
import { memo } from 'react';
import type { AppSettings, ScanRadiusOption } from '../types/audit';
import { countConfiguredStepKeys } from '../utils/storage';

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

export const TopControlBar = memo(function TopControlBar({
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
  const configuredCount = countConfiguredStepKeys(settings);

  return (
    <header className="top-bar no-print">
      <div className="top-bar-inner">
        <button
          type="button"
          className="brand-lockup"
          data-active={!showSearchInBar}
          onClick={onGoHome}
          aria-label="Biosphere Area Audit home"
        >
          <img
            src="./biosphere-logo.png"
            alt="Biosphere"
            width={34}
            height={34}
            className="brand-logo-img"
          />
          <span className="brand-wordmark">
            <span className="brand-title">Biosphere</span>
            <span className="brand-tag">Audit</span>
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
              <Search size={17} />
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
                key="stop-scan"
                id="btn-stop-scan"
                type="button"
                className="btn btn-danger-tonal btn-sm"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onStopScan();
                }}
              >
                <Square size={13} />
                <span>Stop</span>
              </button>
            ) : (
              <button
                key="run-full-scan"
                id="btn-run-full-scan"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onRunFullScan}
              >
                <Play size={13} fill="currentColor" />
                <span>Run all</span>
              </button>
            )}
          </form>
        ) : (
          <div style={{ flex: 1 }} />
        )}

        <div className="top-actions">
          {showSearchInBar && (
            <button
              id="btn-go-home"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onGoHome}
              aria-label="Back to Homepage and history"
            >
              <Home size={14} />
              <span>Home</span>
            </button>
          )}
          <button
            id="btn-open-settings"
            type="button"
            className="btn btn-tonal btn-sm"
            onClick={onOpenSettings}
            aria-label="Manage 4 step API keys"
          >
            <KeyRound size={14} />
            <span>API Keys</span>
            <span className={`m3-count-pill ${configuredCount === 4 ? 'ready' : ''}`}>
              {configuredCount}/4
            </span>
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
      <div className={`top-aurora-ribbon ${isRunning ? 'active' : ''}`} aria-hidden="true" />
    </header>
  );
});
