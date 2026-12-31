import {
  Code2,
  FileText,
  Layers,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AnimatedNumber } from './components/AnimatedNumber';
import { ContactEditModal } from './components/ContactEditModal';
import { HomeDashboard } from './components/HomeDashboard';
import { IntroSplash } from './components/IntroSplash';
import { JsonInspector } from './components/JsonInspector';
import { LeadExplorer } from './components/LeadExplorer';
import { LiveLogPanel } from './components/LiveLogPanel';
import { MasterPdfReport } from './components/MasterPdfReport';
import { PipelineStepper } from './components/PipelineStepper';
import { SettingsModal } from './components/SettingsModal';
import { TopControlBar } from './components/TopControlBar';
import { createSampleCanningSession } from './data/sampleCanning';
import { formatInr } from './data/taxonomy';
import {
  applyContactPatch,
  enrichMissingContactsBatch,
  enrichSingleLeadWithGeminiSearch,
  type ContactPatch,
} from './pipeline/contactEnricher';
import { runStageA } from './pipeline/stageA';
import { runStageAC } from './pipeline/stageAC';
import { runStageB } from './pipeline/stageB';
import { runStageBC } from './pipeline/stageBC';
import type {
  AppSettings,
  AuditLead,
  AuditSession,
  CoreStepId,
  PdfExportRecord,
  PipelineLogEntry,
  PipelineStageId,
  StageState,
  StepApiConfig,
} from './types/audit';
import {
  printMasterPdf,
  startBackgroundAudit,
  stopBackgroundAudit,
  updateBackgroundAudit,
} from './utils/nativeBridge';
import { savePdfToDrive } from './utils/pdfDriveExport';
import {
  clearSavedSession,
  computeAuditStats,
  CORE_STEPS,
  createEmptyStageStates,
  deleteAuditFromHistory,
  deletePdfRecord,
  exportLeadsCsv,
  exportSessionJson,
  loadAuditHistory,
  loadPdfHistory,
  loadSavedSession,
  loadSettings,
  recordPdfExport,
  saveSession,
  saveSettings,
  upsertAuditInHistory,
} from './utils/storage';

type ActiveTab = 'leads' | 'pdf' | 'logs' | 'json';
type ActiveView = 'home' | 'workspace';

function makeLogTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const EMPTY_STAGE_STATES = createEmptyStageStates();
const EMPTY_STATS = computeAuditStats([], 0, 0, 0);
const PERSIST_DEBOUNCE_MS = 350;

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [session, setSession] = useState<AuditSession | null>(() => loadSavedSession());
  const [auditHistory, setAuditHistory] = useState<AuditSession[]>(() => loadAuditHistory());
  const [pdfHistory, setPdfHistory] = useState<PdfExportRecord[]>(() => loadPdfHistory());
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [areaQuery, setAreaQuery] = useState<string>(
    () => loadSavedSession()?.areaQuery || 'Canning, West Bengal'
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('leads');
  const [logs, setLogs] = useState<PipelineLogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isEnrichingContacts, setIsEnrichingContacts] = useState(false);
  const [savingDriveId, setSavingDriveId] = useState<string | null>(null);
  const [enrichingLeadId, setEnrichingLeadId] = useState<string | null>(null);
  const [editingLead, setEditingLead] = useState<AuditLead | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialStep, setSettingsInitialStep] = useState<CoreStepId>('A');
  const [showIntro, setShowIntro] = useState(true);
  const [isPrinting, setIsPrinting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
  }, []);

  const openStepSettings = useCallback((step: CoreStepId = 'A') => {
    setSettingsInitialStep(step);
    setSettingsOpen(true);
  }, []);

  const abortRef = useRef<AbortController | null>(null);
  const isRunningRef = useRef(false);
  const runTokenRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const pendingPersistRef = useRef<AuditSession | null>(null);
  const printResetTimerRef = useRef<number | null>(null);
  const sessionRef = useRef<AuditSession | null>(session);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const cancelPersistSession = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    pendingPersistRef.current = null;
  }, []);

  const flushPersistSession = useCallback(() => {
    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    const pending = pendingPersistRef.current;
    if (!pending) return;
    pendingPersistRef.current = null;
    saveSession(pending);
    setAuditHistory(upsertAuditInHistory(pending));
  }, []);

  const schedulePersistSession = useCallback(
    (next: AuditSession) => {
      pendingPersistRef.current = next;
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
      persistTimerRef.current = window.setTimeout(() => {
        persistTimerRef.current = null;
        const target = pendingPersistRef.current;
        if (!target) return;
        pendingPersistRef.current = null;
        saveSession(target);
        setAuditHistory(upsertAuditInHistory(target));
      }, PERSIST_DEBOUNCE_MS);
    },
    []
  );

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => {
      if (printResetTimerRef.current !== null) {
        window.clearTimeout(printResetTimerRef.current);
        printResetTimerRef.current = null;
      }
      setIsPrinting(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPersistSession();
      }
    };
    const onPageHide = () => flushPersistSession();

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (printResetTimerRef.current !== null) {
        window.clearTimeout(printResetTimerRef.current);
      }
      flushPersistSession();
    };
  }, [flushPersistSession]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const appendLog = useCallback(
    (stage: PipelineStageId | 'SYS', level: PipelineLogEntry['level'], message: string) => {
      setLogs((prev) => [
        ...prev.slice(-299),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: makeLogTime(),
          stage,
          level,
          message,
        },
      ]);
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const updateStepConfig = useCallback((step: CoreStepId, patch: Partial<StepApiConfig>) => {
    setSettings((prev) => {
      const current = prev.stepConfigs[step];
      const updated: StepApiConfig = { ...current, ...patch };
      const next: AppSettings = {
        ...prev,
        stepConfigs: {
          ...prev.stepConfigs,
          [step]: updated,
        },
      };
      saveSettings(next);
      return next;
    });
  }, []);

  const applyConfigToAllSteps = useCallback(
    (config: StepApiConfig) => {
      setSettings((prev) => {
        const nextSteps = { ...prev.stepConfigs };
        for (const s of CORE_STEPS) {
          nextSteps[s] = { ...config };
        }
        const next: AppSettings = { ...prev, stepConfigs: nextSteps };
        saveSettings(next);
        return next;
      });
      showToast(`Applied ${config.provider.toUpperCase()} key to all 4 steps`);
    },
    [showToast]
  );

  const commitSession = useCallback(
    (updater: (prev: AuditSession) => AuditSession) => {
      const prev = sessionRef.current;
      if (!prev) return;
      const next = updater(prev);
      sessionRef.current = next;
      setSession(next);
      schedulePersistSession(next);
    },
    [schedulePersistSession]
  );

  const setStageState = useCallback(
    (stage: PipelineStageId, patch: Partial<StageState>) => {
      commitSession((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        stageStates: {
          ...prev.stageStates,
          [stage]: { ...prev.stageStates[stage], ...patch },
        },
      }));
    },
    [commitSession]
  );

  const sessionArea = session?.areaQuery;
  useEffect(() => {
    document.title =
      activeView === 'workspace' && sessionArea
        ? `${sessionArea} — Biosphere Area Audit`
        : 'Biosphere — Area Audit & PDF Generator';
  }, [activeView, sessionArea]);

  const stepACConfig = settings.stepConfigs.AC;
  const stepBConfig = settings.stepConfigs.B;
  const stepBCKeyReady = Boolean(settings.stepConfigs.BC.apiKey.trim());
  const activeApiKey = stepBConfig.apiKey.trim();
  const activeModel = stepBConfig.model;
  const hasGeminiACKey =
    stepACConfig.provider === 'gemini' && Boolean(stepACConfig.apiKey.trim());

  const handleLoadSample = useCallback(() => {
    const rawSample = createSampleCanningSession();
    const existingSample = loadAuditHistory().find((s) => s.isSampleData);
    const sample = existingSample ? { ...rawSample, id: existingSample.id } : rawSample;
    sessionRef.current = sample;
    setSession(sample);
    saveSession(sample);
    setAuditHistory(upsertAuditInHistory(sample));
    setAreaQuery(sample.areaQuery);
    setActiveTab('leads');
    setActiveView('workspace');
    setLogs([]);
    appendLog('SYS', 'info', 'Loaded Canning, West Bengal sample preview (all 20 categories).');
    appendLog('A', 'success', `Sample harvest: ${sample.stats.rawOsmCount} OSM elements.`);
    appendLog(
      'AC',
      'success',
      `Deduplicated ${sample.stats.duplicatesMergedCount} duplicate(s), stripped ${sample.stats.strippedNoiseCount} noise record(s) → ${sample.stats.approvedACCount} approved.`
    );
    appendLog('B', 'success', `Sample blueprints ready for ${sample.stats.architectedBCount} SMBs.`);
    appendLog('BC', 'success', `Compliance check passed: ${sample.stageStates.BC.detail}.`);
    appendLog('PDF', 'success', 'A4 Master Dossier ready. Tap "Save PDF" anytime.');
    showToast('Loaded Canning, West Bengal sample');
  }, [appendLog, showToast]);

  const handleClearSession = useCallback(() => {
    cancelPersistSession();
    clearSavedSession();
    sessionRef.current = null;
    setSession(null);
    setLogs([]);
    setActiveTab('leads');
    setActiveView('home');
    showToast('Returned to Homepage (saved history kept)');
  }, [cancelPersistSession, showToast]);

  const handleRunFullScan = useCallback(async () => {
    if (isRunningRef.current) return;
    const trimmedArea = areaQuery.trim();
    if (!trimmedArea) {
      showToast('Enter a target town or city first.');
      return;
    }

    const token = ++runTokenRef.current;
    isRunningRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setActiveTab('leads');
    setActiveView('workspace');
    setLogs([]);
    void startBackgroundAudit(`Scanning ${trimmedArea}`, '◎ Scout · Geocoding area...');

    const now = new Date().toISOString();
    const initialSession: AuditSession = {
      id: `audit-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
      isSampleData: false,
      areaQuery: trimmedArea,
      providerUsed: activeApiKey ? stepBConfig.provider : 'offline_heuristic',
      modelUsed: activeApiKey ? activeModel : 'pending-llm-key',
      rawElements: [],
      strippedRecords: [],
      mergedDuplicates: [],
      leads: [],
      stageStates: {
        ...createEmptyStageStates(),
        A: { status: 'running', progress: 4, detail: 'Geocoding area...', startedAt: now },
      },
      stats: computeAuditStats([], 0, 0, 0),
    };

    sessionRef.current = initialSession;
    setSession(initialSession);
    saveSession(initialSession);
    setAuditHistory(upsertAuditInHistory(initialSession));

    try {
      const stageAResult = await runStageA(
        trimmedArea,
        settings.radiusKm,
        {
          onLog: (lvl, msg) => {
            if (runTokenRef.current === token) appendLog('A', lvl, msg);
          },
          onProgress: (progress, detail) => {
            if (runTokenRef.current !== token) return;
            setStageState('A', { status: 'running', progress, detail });
            void updateBackgroundAudit(`Scanning ${trimmedArea}`, `◎ Scout · ${detail}`);
          },
          onBatchComplete: (batchElements) => {
            if (runTokenRef.current !== token) return;
            commitSession((prev) => {
              const rawElements = [...prev.rawElements, ...batchElements];
              return {
                ...prev,
                rawElements,
                updatedAt: new Date().toISOString(),
                stats: computeAuditStats(
                  prev.leads,
                  rawElements.length,
                  prev.strippedRecords.length,
                  prev.mergedDuplicates.length
                ),
              };
            });
          },
        },
        controller.signal
      );
      if (runTokenRef.current !== token) return;

      commitSession((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        geocodedArea: stageAResult.geocodedArea,
        rawElements: stageAResult.rawElements,
        stageStates: {
          ...prev.stageStates,
          A: {
            status: 'completed',
            progress: 100,
            detail: `${stageAResult.rawElements.length} elements`,
            completedAt: new Date().toISOString(),
          },
          AC: { status: 'running', progress: 20, detail: 'Filtering & classifying...' },
        },
      }));
      void updateBackgroundAudit(`Scanning ${trimmedArea}`, '◇ Clean · Deduplicating & classifying...');

      const acResult = runStageAC(
        stageAResult.rawElements,
        stageAResult.geocodedArea.displayName.split(',')[0] || trimmedArea,
        (lvl, msg) => {
          if (runTokenRef.current === token) appendLog('AC', lvl, msg);
        }
      );
      if (runTokenRef.current !== token) return;

      let currentLeads = acResult.leads;
      const acDoneAt = new Date().toISOString();

      commitSession((prev) => ({
        ...prev,
        updatedAt: acDoneAt,
        strippedRecords: acResult.strippedRecords,
        mergedDuplicates: acResult.mergedDuplicates,
        leads: currentLeads,
        stats: computeAuditStats(
          currentLeads,
          stageAResult.rawElements.length,
          acResult.strippedRecords.length,
          acResult.mergedDuplicates.length
        ),
        stageStates: {
          ...prev.stageStates,
          AC: {
            status: 'completed',
            progress: 100,
            detail: `${currentLeads.length} kept · ${acResult.strippedRecords.length} stripped`,
            completedAt: acDoneAt,
          },
        },
      }));

      if (currentLeads.length === 0) {
        appendLog(
          'SYS',
          'warn',
          'No SMB businesses found in this bounding box. Try widening the radius.'
        );
        setStageState('B', { status: 'skipped', progress: 0, detail: 'No leads found' });
        setStageState('BC', { status: 'skipped', progress: 0, detail: 'Skipped' });
        setStageState('PDF', { status: 'idle', progress: 0, detail: 'No data' });
        showToast('No businesses found — try a wider radius.');
        return;
      }

      if (!activeApiKey) {
        appendLog(
          'B',
          'warn',
          `No ${stepBConfig.provider.toUpperCase()} API key saved for Design. Add a key or tap Draft.`
        );
        setStageState('B', { status: 'paused', progress: 0, detail: 'Needs Design key' });
        setStageState('BC', { status: 'idle', progress: 0, detail: 'Waiting on Design' });
        setStageState('PDF', { status: 'completed', progress: 100, detail: 'Directory ready' });
        showToast('Scan complete — add Design key or tap Draft.');
        return;
      }

      setStageState('B', {
        status: 'running',
        progress: 5,
        detail: `Running ${stepBConfig.provider.toUpperCase()}...`,
      });
      void updateBackgroundAudit(`Scanning ${trimmedArea}`, `✦ Design · Crafting solutions...`);
      currentLeads = await runStageB(
        currentLeads,
        {
          provider: stepBConfig.provider,
          apiKey: activeApiKey,
          model: activeModel,
          areaName: trimmedArea,
          maxShops: settings.maxShopsForLlm,
          offlineMode: false,
          canVisitShop: settings.canVisitShop,
          onLog: (lvl, msg) => {
            if (runTokenRef.current === token) appendLog('B', lvl, msg);
          },
          onProgress: (progress, detail) => {
            if (runTokenRef.current !== token) return;
            setStageState('B', { status: 'running', progress, detail });
            void updateBackgroundAudit(`Scanning ${trimmedArea}`, `✦ Design · ${detail}`);
          },
          onBatchUpdated: (updated) => {
            if (runTokenRef.current !== token) return;
            commitSession((prev) => ({
              ...prev,
              updatedAt: new Date().toISOString(),
              leads: updated,
              stats: computeAuditStats(
                updated,
                prev.rawElements.length,
                prev.strippedRecords.length,
                prev.mergedDuplicates.length
              ),
            }));
          },
        },
        controller.signal
      );
      if (runTokenRef.current !== token) return;

      setStageState('B', {
        status: 'completed',
        progress: 100,
        detail: `${currentLeads.filter((l) => l.solution).length} designed`,
        completedAt: new Date().toISOString(),
      });

      setStageState('BC', {
        status: 'running',
        progress: 40,
        detail: settings.canVisitShop ? 'Checking claims & INR...' : 'Refining remote-only leads...',
      });
      void updateBackgroundAudit(`Scanning ${trimmedArea}`, '✓ Verify · Final quality check...');
      const bcResult = runStageBC(
        currentLeads,
        (lvl, msg) => {
          if (runTokenRef.current === token) appendLog('BC', lvl, msg);
        },
        { canVisitShop: settings.canVisitShop }
      );
      if (runTokenRef.current !== token) return;

      commitSession((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        providerUsed: stepBConfig.provider,
        modelUsed: activeModel,
        leads: bcResult.leads,
        stats: computeAuditStats(
          bcResult.leads,
          prev.rawElements.length,
          prev.strippedRecords.length,
          prev.mergedDuplicates.length
        ),
        stageStates: {
          ...prev.stageStates,
          BC: {
            status: 'completed',
            progress: 100,
            detail:
              bcResult.removedNoContactCount > 0
                ? `${bcResult.approvedCount} verified · ${bcResult.removedNoContactCount} removed`
                : `${bcResult.approvedCount} verified · ${bcResult.totalClaimsSanitized} softened`,
            completedAt: new Date().toISOString(),
          },
          PDF: {
            status: 'completed',
            progress: 100,
            detail: 'Report ready',
            completedAt: new Date().toISOString(),
          },
        },
      }));

      appendLog('PDF', 'success', 'Master A4 Report ready. Tap "Save PDF" anytime.');
      showToast(
        bcResult.removedNoContactCount > 0
          ? `${bcResult.approvedCount} remote leads verified · ${bcResult.removedNoContactCount} removed`
          : `${bcResult.approvedCount} leads verified & report ready`
      );
    } catch (err) {
      if (runTokenRef.current !== token) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        // Already handled immediately by handleStopScan
        return;
      } else {
        const message = err instanceof Error ? err.message : 'Unexpected pipeline error';
        appendLog('SYS', 'error', message);
        commitSession((prev) => {
          const nextStages = { ...prev.stageStates };
          (Object.keys(nextStages) as PipelineStageId[]).forEach((k) => {
            if (nextStages[k].status === 'running') {
              nextStages[k] = { ...nextStages[k], status: 'error', detail: message.slice(0, 60) };
            }
          });
          return { ...prev, stageStates: nextStages };
        });
        showToast(`Error: ${message.slice(0, 72)}`);
      }
    } finally {
      if (runTokenRef.current === token) {
        flushPersistSession();
        isRunningRef.current = false;
        setIsRunning(false);
        abortRef.current = null;
        void stopBackgroundAudit();
      }
    }
  }, [areaQuery, activeApiKey, activeModel, stepBConfig.provider, settings, appendLog, commitSession, flushPersistSession, setStageState, showToast]);

  // Individual Scout runner (Nominatim + 5-batch Overpass ONLY)
  const handleRunStageAOnly = useCallback(async () => {
    if (isRunningRef.current) return;
    const trimmedArea = areaQuery.trim();
    if (!trimmedArea) {
      showToast('Enter a target town or city first.');
      return;
    }

    const token = ++runTokenRef.current;
    isRunningRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    void startBackgroundAudit(`Scouting ${trimmedArea}`, '◎ Scout · Geocoding area...');

    const now = new Date().toISOString();
    const baseSession: AuditSession = {
      id: `audit-${Date.now()}`,
      createdAt: now,
      updatedAt: now,
      isSampleData: false,
      areaQuery: trimmedArea,
      providerUsed: activeApiKey ? stepBConfig.provider : 'offline_heuristic',
      modelUsed: activeApiKey ? activeModel : 'pending-llm-key',
      rawElements: [],
      strippedRecords: [],
      mergedDuplicates: [],
      leads: [],
      stageStates: {
        ...createEmptyStageStates(),
        A: { status: 'running', progress: 4, detail: 'Geocoding area...', startedAt: now },
      },
      stats: computeAuditStats([], 0, 0, 0),
    };
    sessionRef.current = baseSession;
    setSession(baseSession);
    saveSession(baseSession);
    setAuditHistory(upsertAuditInHistory(baseSession));
    setActiveView('workspace');

    try {
      const stageAResult = await runStageA(
        trimmedArea,
        settings.radiusKm,
        {
          onLog: (lvl, msg) => {
            if (runTokenRef.current === token) appendLog('A', lvl, msg);
          },
          onProgress: (progress, detail) => {
            if (runTokenRef.current !== token) return;
            setStageState('A', { status: 'running', progress, detail });
            void updateBackgroundAudit(`Scouting ${trimmedArea}`, `◎ Scout · ${detail}`);
          },
          onBatchComplete: (batchElements) => {
            if (runTokenRef.current !== token) return;
            commitSession((prev) => {
              const rawElements = [...prev.rawElements, ...batchElements];
              return {
                ...prev,
                rawElements,
                updatedAt: new Date().toISOString(),
                stats: computeAuditStats(
                  prev.leads,
                  rawElements.length,
                  prev.strippedRecords.length,
                  prev.mergedDuplicates.length
                ),
              };
            });
          },
        },
        controller.signal
      );
      if (runTokenRef.current !== token) return;

      commitSession((prev) => ({
        ...prev,
        updatedAt: new Date().toISOString(),
        geocodedArea: stageAResult.geocodedArea,
        rawElements: stageAResult.rawElements,
        stats: computeAuditStats([], stageAResult.rawElements.length, 0, 0),
        stageStates: {
          ...createEmptyStageStates(),
          A: {
            status: 'completed',
            progress: 100,
            detail: `${stageAResult.rawElements.length} elements`,
            completedAt: new Date().toISOString(),
          },
          AC: { status: 'idle', progress: 0, detail: 'Ready to clean' },
        },
      }));
      showToast(`Scout complete: ${stageAResult.rawElements.length} raw OSM elements`);
    } catch (err) {
      if (runTokenRef.current !== token) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      } else {
        const message = err instanceof Error ? err.message : 'Scout error';
        appendLog('A', 'error', message);
        setStageState('A', { status: 'error', detail: message.slice(0, 60) });
        showToast(message.slice(0, 72));
      }
    } finally {
      if (runTokenRef.current === token) {
        flushPersistSession();
        isRunningRef.current = false;
        setIsRunning(false);
        abortRef.current = null;
        void stopBackgroundAudit();
      }
    }
  }, [areaQuery, activeApiKey, activeModel, stepBConfig.provider, settings, appendLog, commitSession, flushPersistSession, setStageState, showToast]);

  // Individual Clean runner (noise stripping, dedup, normalize, 20-cat classify, franchise detect)
  const handleRunStageACOnly = useCallback(() => {
    if (!session || session.rawElements.length === 0) {
      showToast('Run Scout first (no raw OSM elements loaded).');
      return;
    }
    setStageState('AC', { status: 'running', progress: 30, detail: 'Filtering & classifying...' });
    const fallback = session.geocodedArea?.displayName.split(',')[0] || session.areaQuery;
    const acResult = runStageAC(session.rawElements, fallback, (lvl, msg) => appendLog('AC', lvl, msg));
    const now = new Date().toISOString();

    commitSession((prev) => ({
      ...prev,
      updatedAt: now,
      strippedRecords: acResult.strippedRecords,
      mergedDuplicates: acResult.mergedDuplicates,
      leads: acResult.leads,
      stats: computeAuditStats(
        acResult.leads,
        prev.rawElements.length,
        acResult.strippedRecords.length,
        acResult.mergedDuplicates.length
      ),
      stageStates: {
        ...prev.stageStates,
        AC: {
          status: 'completed',
          progress: 100,
          detail: `${acResult.leads.length} kept · ${acResult.strippedRecords.length} stripped`,
          completedAt: now,
        },
        B: { status: 'idle', progress: 0, detail: 'Ready to design' },
        BC: { status: 'idle', progress: 0, detail: 'Waiting on Design' },
        PDF: { status: 'completed', progress: 100, detail: 'Directory ready' },
      },
    }));
    showToast(`Clean complete: ${acResult.leads.length} approved leads`);
  }, [session, appendLog, commitSession, setStageState, showToast]);

  // Individual Design runner (LLM batches of 5 OR offline rule draft)
  const handleRunStageBOnly = useCallback(
    async (offlineMode: boolean) => {
      if (isRunningRef.current) return;
      if (!session || session.leads.length === 0) {
        showToast('Run Clean first to approve SMB leads.');
        return;
      }
      if (!offlineMode && !activeApiKey) {
        openStepSettings('B');
        return;
      }

      const token = ++runTokenRef.current;
      isRunningRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsRunning(true);
      void startBackgroundAudit(
        `Designing ${session.areaQuery}`,
        offlineMode ? '✦ Design · Offline draft...' : `✦ Design · ${stepBConfig.provider.toUpperCase()}...`
      );

      const pendingCount = session.leads.filter(
        (l) => !l.solution || (!offlineMode && (l.solution.source === 'offline_heuristic' || l.solution.source === 'sample'))
      ).length;
      const forceRerun = pendingCount === 0;

      try {
        setStageState('B', {
          status: 'running',
          progress: 5,
          detail: offlineMode ? 'Drafting offline...' : `Running ${stepBConfig.provider.toUpperCase()}...`,
        });

        const updatedLeads = await runStageB(
          session.leads,
          {
            provider: stepBConfig.provider,
            apiKey: activeApiKey,
            model: activeModel,
            areaName: session.areaQuery,
            maxShops: settings.maxShopsForLlm,
            offlineMode,
            forceRerun,
            canVisitShop: settings.canVisitShop,
            onLog: (lvl, msg) => {
              if (runTokenRef.current === token) appendLog('B', lvl, msg);
            },
            onProgress: (progress, detail) => {
              if (runTokenRef.current !== token) return;
              setStageState('B', { status: 'running', progress, detail });
              void updateBackgroundAudit(`Designing ${session.areaQuery}`, `✦ Design · ${detail}`);
            },
            onBatchUpdated: (updated) => {
              if (runTokenRef.current !== token) return;
              commitSession((prev) => ({
                ...prev,
                updatedAt: new Date().toISOString(),
                leads: updated,
                stats: computeAuditStats(
                  updated,
                  prev.rawElements.length,
                  prev.strippedRecords.length,
                  prev.mergedDuplicates.length
                ),
              }));
            },
          },
          controller.signal
        );
        if (runTokenRef.current !== token) return;

        commitSession((prev) => ({
          ...prev,
          updatedAt: new Date().toISOString(),
          providerUsed: offlineMode ? 'offline_heuristic' : stepBConfig.provider,
          modelUsed: offlineMode ? 'biosphere-rule-engine-v1' : activeModel,
          leads: updatedLeads,
          stats: computeAuditStats(
            updatedLeads,
            prev.rawElements.length,
            prev.strippedRecords.length,
            prev.mergedDuplicates.length
          ),
          stageStates: {
            ...prev.stageStates,
            B: {
              status: 'completed',
              progress: 100,
              detail: `${updatedLeads.filter((l) => l.solution).length} designed`,
              completedAt: new Date().toISOString(),
            },
            BC: { status: 'idle', progress: 0, detail: 'Ready to verify' },
          },
        }));

        showToast(
          settings.canVisitShop
            ? `Design complete: ${updatedLeads.filter((l) => l.solution).length} blueprints ready`
            : `Design remote-only: ${updatedLeads.filter((l) => l.solution).length} reachable blueprints ready`
        );
      } catch (err) {
        if (runTokenRef.current !== token) return;
        const message = err instanceof Error ? err.message : 'Design error';
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        } else {
          appendLog('B', 'error', message);
          setStageState('B', { status: 'error', detail: message.slice(0, 60) });
          showToast(message.slice(0, 72));
        }
      } finally {
        if (runTokenRef.current === token) {
          flushPersistSession();
          isRunningRef.current = false;
          setIsRunning(false);
          abortRef.current = null;
          void stopBackgroundAudit();
        }
      }
    },
    [session, activeApiKey, activeModel, stepBConfig.provider, openStepSettings, settings, appendLog, commitSession, flushPersistSession, setStageState, showToast]
  );

  // Individual Verify runner (compliance, INR, franchise check, contact/connect check)
  const handleRunStageBCOnly = useCallback(() => {
    if (!session || !session.leads.some((l) => Boolean(l.solution))) {
      showToast('Run Design first to generate solutions.');
      return;
    }
    setStageState('BC', {
      status: 'running',
      progress: 40,
      detail: settings.canVisitShop
        ? 'Verifying claims, INR & connect...'
        : 'Removing non-contact shops & refining...',
    });
    const bcResult = runStageBC(
      session.leads,
      (lvl, msg) => appendLog('BC', lvl, msg),
      { canVisitShop: settings.canVisitShop }
    );
    if (stepBCKeyReady) {
      appendLog(
        'BC',
        'info',
        `Verify key configured (${settings.stepConfigs.BC.provider.toUpperCase()} · ${settings.stepConfigs.BC.model}).`
      );
    }
    const now = new Date().toISOString();

    commitSession((prev) => ({
      ...prev,
      updatedAt: now,
      leads: bcResult.leads,
      stats: computeAuditStats(
        bcResult.leads,
        prev.rawElements.length,
        prev.strippedRecords.length,
        prev.mergedDuplicates.length
      ),
      stageStates: {
        ...prev.stageStates,
        BC: {
          status: 'completed',
          progress: 100,
          detail:
            bcResult.removedNoContactCount > 0
              ? `${bcResult.approvedCount} verified · ${bcResult.removedNoContactCount} removed`
              : `${bcResult.approvedCount} verified · ${bcResult.franchisesCount} franchise`,
          completedAt: now,
        },
        PDF: {
          status: 'completed',
          progress: 100,
          detail: 'Report ready',
          completedAt: now,
        },
      },
    }));
    showToast(
      bcResult.removedNoContactCount > 0
        ? `Remote verify: ${bcResult.approvedCount} kept · ${bcResult.removedNoContactCount} removed (no contact)`
        : `Verify complete: ${bcResult.approvedCount} verified (${bcResult.directContactCount} direct contact)`
    );
  }, [session, stepBCKeyReady, settings.canVisitShop, settings.stepConfigs.BC.provider, settings.stepConfigs.BC.model, appendLog, commitSession, setStageState, showToast]);

  const handleStopScan = useCallback(() => {
    // 1. Invalidate any in-flight async callbacks immediately & abort network requests
    runTokenRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    isRunningRef.current = false;
    setIsRunning(false);
    setIsEnrichingContacts(false);
    void stopBackgroundAudit();

    // 2. Build an incomplete/partial report from whatever was harvested so far
    const current = sessionRef.current;
    if (current) {
      let nextSession = current;
      const now = new Date().toISOString();

      // If Scout collected raw OSM elements before Clean ran, process them right now
      if (current.leads.length === 0 && current.rawElements.length > 0) {
        const fallback = current.geocodedArea?.displayName.split(',')[0] || current.areaQuery;
        const acResult = runStageAC(current.rawElements, fallback, (lvl, msg) =>
          appendLog('AC', lvl, msg)
        );
        const nextStages = { ...current.stageStates };
        (Object.keys(nextStages) as PipelineStageId[]).forEach((k) => {
          if (nextStages[k].status === 'running') {
            nextStages[k] = { ...nextStages[k], status: 'paused', detail: 'Stopped (partial)' };
          }
        });
        nextStages.AC = {
          status: 'completed',
          progress: 100,
          detail: `${acResult.leads.length} partial leads`,
          completedAt: now,
        };
        if (acResult.leads.length > 0) {
          nextStages.PDF = {
            status: 'completed',
            progress: 100,
            detail: 'Partial report ready',
            completedAt: now,
          };
        }
        nextSession = {
          ...current,
          updatedAt: now,
          strippedRecords: acResult.strippedRecords,
          mergedDuplicates: acResult.mergedDuplicates,
          leads: acResult.leads,
          stats: computeAuditStats(
            acResult.leads,
            current.rawElements.length,
            acResult.strippedRecords.length,
            acResult.mergedDuplicates.length
          ),
          stageStates: nextStages,
        };
      } else {
        const nextStages = { ...current.stageStates };
        (Object.keys(nextStages) as PipelineStageId[]).forEach((k) => {
          if (nextStages[k].status === 'running') {
            nextStages[k] = { ...nextStages[k], status: 'paused', detail: 'Stopped (partial)' };
          }
        });
        if (current.leads.length > 0) {
          nextStages.PDF = {
            status: 'completed',
            progress: 100,
            detail: 'Partial report ready',
            completedAt: now,
          };
        }
        nextSession = {
          ...current,
          updatedAt: now,
          stageStates: nextStages,
        };
      }

      sessionRef.current = nextSession;
      setSession(nextSession);
      saveSession(nextSession);
      setAuditHistory(upsertAuditInHistory(nextSession));
      flushPersistSession();

      if (nextSession.leads.length > 0) {
        appendLog(
          'SYS',
          'warn',
          `Stopped by user — incomplete report ready with ${nextSession.leads.length} lead(s).`
        );
        setActiveTab('pdf');
        showToast(`Stopped — incomplete report ready (${nextSession.leads.length} leads)`);
      } else {
        appendLog('SYS', 'warn', 'Stopped by user before any shops were collected.');
        showToast('Scan stopped');
      }
    } else {
      appendLog('SYS', 'warn', 'Scan stopped.');
      showToast('Scan stopped');
    }
  }, [appendLog, flushPersistSession, showToast]);

  const handleFindContactsBatch = useCallback(async () => {
    if (isRunningRef.current) return;
    if (!session || session.leads.length === 0) return;
    const acCfg = settings.stepConfigs.AC;
    const geminiKey = acCfg.provider === 'gemini' ? acCfg.apiKey.trim() : '';
    if (!geminiKey) {
      showToast('Add a free Google Gemini API key on Clean to auto-search Google for contacts.');
      openStepSettings('AC');
      return;
    }

    const token = ++runTokenRef.current;
    isRunningRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsEnrichingContacts(true);
    void startBackgroundAudit(`Finding contacts`, `◇ Clean · Searching ${session.areaQuery}...`);

    try {
      const result = await enrichMissingContactsBatch(
        session.leads,
        {
          apiKey: geminiKey,
          model: acCfg.model,
          areaName: session.areaQuery,
          maxLeads: Math.min(25, settings.maxShopsForLlm),
          remoteOnly: !settings.canVisitShop,
          onLog: (lvl, msg) => {
            if (runTokenRef.current === token) appendLog('AC', lvl, msg);
          },
          onProgress: (done, total, name) => {
            if (runTokenRef.current !== token) return;
            if (done < total) {
              showToast(`Finding contact ${done + 1}/${total}: ${name}`);
              void updateBackgroundAudit('Finding contacts', `${done + 1}/${total} · ${name}`);
            }
          },
          onUpdated: (updatedLeads) => {
            if (runTokenRef.current !== token) return;
            commitSession((prev) => ({
              ...prev,
              updatedAt: new Date().toISOString(),
              leads: updatedLeads,
              stats: computeAuditStats(
                updatedLeads,
                prev.rawElements.length,
                prev.strippedRecords.length,
                prev.mergedDuplicates.length
              ),
            }));
          },
        },
        controller.signal
      );
      if (runTokenRef.current !== token) return;

      showToast(
        `Contact search done: enriched ${result.enrichedCount} of ${result.checkedCount} lead(s).`
      );
    } catch (err) {
      if (runTokenRef.current !== token) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog('AC', 'warn', 'Contact search stopped.');
      } else {
        const msg = err instanceof Error ? err.message : 'Contact search failed';
        appendLog('AC', 'error', msg);
        showToast(msg.slice(0, 80));
      }
    } finally {
      if (runTokenRef.current === token) {
        isRunningRef.current = false;
        setIsEnrichingContacts(false);
        abortRef.current = null;
        void stopBackgroundAudit();
      }
    }
  }, [session, settings, appendLog, commitSession, openStepSettings, showToast]);

  const handleFindSingleContact = useCallback(
    async (leadId: string) => {
      if (!session) return;
      const target = session.leads.find((l) => l.id === leadId);
      if (!target) return;

      const acCfg = settings.stepConfigs.AC;
      const geminiKey = acCfg.provider === 'gemini' ? acCfg.apiKey.trim() : '';
      if (!geminiKey) {
        showToast('Add a free Gemini key on Step A-C to auto-find contacts, or tap Google/Maps/Justdial.');
        openStepSettings('AC');
        return;
      }

      setEnrichingLeadId(leadId);
      appendLog('AC', 'info', `Searching public web contacts for "${target.name}"...`);

      try {
        const res = await enrichSingleLeadWithGeminiSearch(
          target,
          session.areaQuery,
          geminiKey,
          acCfg.model,
          undefined,
          !settings.canVisitShop
        );
        commitSession((prev) => {
          const leads = prev.leads.map((l) => (l.id === leadId ? res.lead : l));
          return {
            ...prev,
            updatedAt: new Date().toISOString(),
            leads,
            stats: computeAuditStats(
              leads,
              prev.rawElements.length,
              prev.strippedRecords.length,
              prev.mergedDuplicates.length
            ),
          };
        });
        appendLog('AC', res.foundAny ? 'success' : 'info', `${target.name}: ${res.note}`);
        showToast(res.foundAny ? `Contact updated for ${target.name}` : res.note.slice(0, 72));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lookup failed';
        appendLog('AC', 'error', `Contact lookup failed for "${target.name}": ${msg}`);
        showToast(msg.slice(0, 80));
      } finally {
        setEnrichingLeadId(null);
      }
    },
    [session, settings, appendLog, commitSession, openStepSettings, showToast]
  );

  const handleSaveManualContact = useCallback(
    (leadId: string, patch: ContactPatch) => {
      commitSession((prev) => {
        const leads = prev.leads.map((l) =>
          l.id === leadId
            ? applyContactPatch(
                l,
                patch,
                'manual',
                undefined,
                'Updated manually by user',
                !settings.canVisitShop
              )
            : l
        );
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          leads,
          stats: computeAuditStats(
            leads,
            prev.rawElements.length,
            prev.strippedRecords.length,
            prev.mergedDuplicates.length
          ),
        };
      });
      appendLog('AC', 'success', `Manual contact saved for lead ${leadId}.`);
      showToast('Contact saved & connect links updated');
    },
    [appendLog, commitSession, settings.canVisitShop, showToast]
  );

  const handlePrintPdf = useCallback(() => {
    if (!session || session.leads.length === 0) return;
    flushPersistSession();
    const jobName = `Biosphere-Audit-${session.areaQuery.replace(/[^a-zA-Z0-9]+/g, '-')}`;
    setPdfHistory(recordPdfExport(session));
    appendLog('PDF', 'info', 'Opening Print / Save as PDF dialog (ISO A4)...');
    if (activeTab !== 'pdf') {
      flushSync(() => {
        setIsPrinting(true);
      });
    }
    if (printResetTimerRef.current !== null) {
      window.clearTimeout(printResetTimerRef.current);
    }
    // Safety fallback in case a WebView omits the afterprint event
    printResetTimerRef.current = window.setTimeout(() => {
      printResetTimerRef.current = null;
      setIsPrinting(false);
    }, 60000);
    void printMasterPdf(jobName);
  }, [session, activeTab, appendLog, flushPersistSession]);

  const handleSavePdfToDrive = useCallback(
    async (target?: AuditSession) => {
      const targetSession = target ?? session;
      if (!targetSession || targetSession.leads.length === 0) return;
      flushPersistSession();
      setSavingDriveId(targetSession.id);
      appendLog('PDF', 'info', `Generating real A4 PDF for Google Drive (${targetSession.areaQuery})...`);
      try {
        const mode = await savePdfToDrive(targetSession);
        setPdfHistory(recordPdfExport(targetSession));
        if (mode === 'drive') {
          appendLog('PDF', 'success', 'Opened Google Drive — tap Save to store PDF in your Drive.');
          showToast('Opened Google Drive — tap Save');
        } else if (mode === 'shared') {
          appendLog('PDF', 'success', 'Opened share sheet — pick Google Drive to save your PDF.');
          showToast('Pick Google Drive to save PDF');
        } else {
          appendLog('PDF', 'success', 'PDF downloaded — ready to save in Google Drive.');
          showToast('PDF downloaded — upload to drive.google.com');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to prepare PDF for Drive';
        appendLog('PDF', 'error', msg);
        showToast(msg.slice(0, 72));
      } finally {
        setSavingDriveId(null);
      }
    },
    [session, appendLog, flushPersistSession, showToast]
  );

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as AuditSession;
        if (!parsed || !Array.isArray(parsed.leads) || !parsed.areaQuery) {
          throw new Error('Invalid backup JSON file.');
        }
        cancelPersistSession();
        sessionRef.current = parsed;
        setSession(parsed);
        saveSession(parsed);
        setAuditHistory(upsertAuditInHistory(parsed));
        setAreaQuery(parsed.areaQuery);
        setActiveTab('leads');
        setActiveView('workspace');
        appendLog('SYS', 'success', `Restored "${parsed.areaQuery}" (${parsed.leads.length} leads).`);
        showToast(`Restored ${parsed.leads.length} leads`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import JSON');
      }
    },
    [appendLog, cancelPersistSession, showToast]
  );

  const handleOpenAudit = useCallback(
    (target: AuditSession, tab: 'leads' | 'pdf' = 'leads') => {
      cancelPersistSession();
      sessionRef.current = target;
      setSession(target);
      saveSession(target);
      setAreaQuery(target.areaQuery);
      setActiveTab(tab);
      setActiveView('workspace');
      setLogs([]);
      appendLog(
        'SYS',
        'info',
        `Opened saved audit "${target.areaQuery}" (${target.leads.length} leads).`
      );
      showToast(`Opened ${target.areaQuery}`);
    },
    [appendLog, cancelPersistSession, showToast]
  );

  const handleDeleteAudit = useCallback(
    (sessionId: string) => {
      const next = deleteAuditFromHistory(sessionId);
      setAuditHistory(next);
      if (session?.id === sessionId) {
        cancelPersistSession();
        clearSavedSession();
        sessionRef.current = null;
        setSession(null);
      }
      showToast('Deleted saved audit');
    },
    [session, cancelPersistSession, showToast]
  );

  const handleDeletePdfRecord = useCallback(
    (recordId: string) => {
      setPdfHistory(deletePdfRecord(recordId));
      showToast('Removed PDF record');
    },
    [showToast]
  );

  const handleOpenDefaultSettings = useCallback(() => openStepSettings('A'), [openStepSettings]);
  const handleCloseSettings = useCallback(() => setSettingsOpen(false), []);
  const handleGoHome = useCallback(() => {
    flushPersistSession();
    setActiveView('home');
  }, [flushPersistSession]);
  const handleOpenPdfTab = useCallback(() => setActiveTab('pdf'), []);
  const handleToggleCanVisitShop = useCallback(
    (canVisit: boolean) => {
      updateSettings({ canVisitShop: canVisit });
      showToast(
        canVisit
          ? 'Visit mode ON — keeps all shops (walk-in + remote)'
          : 'Remote-only mode ON — Design & Verify keep only shops with contact info'
      );
    },
    [updateSettings, showToast]
  );
  const handleExportCurrentJson = useCallback(() => {
    if (sessionRef.current) void exportSessionJson(sessionRef.current);
  }, []);
  const handleExportCurrentCsv = useCallback(() => {
    if (sessionRef.current) void exportLeadsCsv(sessionRef.current);
  }, []);
  const handleExportAuditJson = useCallback((s: AuditSession) => {
    void exportSessionJson(s);
  }, []);
  const handleExportAuditCsv = useCallback((s: AuditSession) => {
    void exportLeadsCsv(s);
  }, []);
  const handleSaveAuditToDrive = useCallback(
    (s: AuditSession) => {
      void handleSavePdfToDrive(s);
    },
    [handleSavePdfToDrive]
  );
  const handleTriggerRunFullScan = useCallback(() => {
    void handleRunFullScan();
  }, [handleRunFullScan]);
  const handleTriggerFindContactsBatch = useCallback(() => {
    void handleFindContactsBatch();
  }, [handleFindContactsBatch]);
  const handleTriggerFindSingleContact = useCallback(
    (id: string) => {
      void handleFindSingleContact(id);
    },
    [handleFindSingleContact]
  );
  const handleTriggerImportJson = useCallback(
    (f: File) => {
      void handleImportJson(f);
    },
    [handleImportJson]
  );
  const handleEditContact = useCallback((lead: AuditLead) => setEditingLead(lead), []);
  const handleCloseContactEdit = useCallback(() => setEditingLead(null), []);

  const hasLeads = Boolean(session && session.leads.length > 0);
  const hasRawElements = Boolean(session && session.rawElements.length > 0);
  const hasArchitectedLeads = useMemo(
    () => Boolean(session && session.leads.some((l) => Boolean(l.solution))),
    [session]
  );
  const stageStates = session?.stageStates ?? EMPTY_STAGE_STATES;
  const stats = session?.stats ?? EMPTY_STATS;
  const pendingBCount = useMemo(() => {
    if (!session) return 0;
    const hasKey = Boolean(activeApiKey);
    return session.leads.filter(
      (l) =>
        !l.solution ||
        (hasKey && (l.solution.source === 'offline_heuristic' || l.solution.source === 'sample'))
    ).length;
  }, [session, activeApiKey]);

  return (
    <div className="app-shell">
      {showIntro && <IntroSplash onFinish={handleFinishIntro} />}

      <TopControlBar
        areaQuery={areaQuery}
        onAreaQueryChange={setAreaQuery}
        settings={settings}
        onUpdateSettings={updateSettings}
        isRunning={isRunning || isEnrichingContacts}
        hasLeads={activeView === 'workspace' && hasLeads}
        showSearchInBar={activeView === 'workspace'}
        onRunFullScan={handleTriggerRunFullScan}
        onStopScan={handleStopScan}
        onPrintPdf={handlePrintPdf}
        onOpenSettings={handleOpenDefaultSettings}
        onGoHome={handleGoHome}
      />

      <main className="main-container">
        {activeView === 'home' ? (
          <HomeDashboard
            areaQuery={areaQuery}
            onAreaQueryChange={setAreaQuery}
            settings={settings}
            onUpdateSettings={updateSettings}
            auditHistory={auditHistory}
            pdfHistory={pdfHistory}
            onRunFullScan={handleTriggerRunFullScan}
            onLoadSample={handleLoadSample}
            onOpenStepKey={openStepSettings}
            onImportJson={handleTriggerImportJson}
            onOpenAudit={handleOpenAudit}
            onSaveAuditToDrive={handleSaveAuditToDrive}
            savingDriveId={savingDriveId}
            onExportAuditJson={handleExportAuditJson}
            onExportAuditCsv={handleExportAuditCsv}
            onDeleteAudit={handleDeleteAudit}
            onDeletePdfRecord={handleDeletePdfRecord}
          />
        ) : (
          <>
            {session?.isSampleData && (
              <div className="sample-banner no-print">
                <span>
                  Viewing <strong>Canning, West Bengal sample data</strong> across all 20 categories.
                  Search any town above for live OpenStreetMap data.
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={isRunning || isEnrichingContacts}
                  onClick={handleClearSession}
                >
                  <Trash2 size={14} />
                  <span>Close sample</span>
                </button>
              </div>
            )}

            <PipelineStepper
              stageStates={stageStates}
              stats={stats}
              settings={settings}
              isRunning={isRunning || isEnrichingContacts}
              hasRawElements={hasRawElements}
              hasLeads={hasLeads}
              hasArchitectedLeads={hasArchitectedLeads}
              pendingBCount={pendingBCount}
              onRunStageA={handleRunStageAOnly}
              onRunStageAC={handleRunStageACOnly}
              onRunStageB={handleRunStageBOnly}
              onRunStageBC={handleRunStageBCOnly}
              onOpenPdf={handleOpenPdfTab}
              onOpenStepKey={openStepSettings}
              onToggleCanVisitShop={handleToggleCanVisitShop}
            />

            {hasLeads && (
              <section className="surface-card kpi-card no-print" aria-label="Audit Summary Metrics">
                <div className="kpi-cell">
                  <span className="kpi-label">Harvested</span>
                  <span className="kpi-value">
                    <AnimatedNumber value={stats.rawOsmCount} />
                  </span>
                  <span className="kpi-sub">5 batches</span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Cleaned</span>
                  <span className="kpi-value">
                    <AnimatedNumber value={stats.strippedNoiseCount} /> /{' '}
                    <AnimatedNumber value={stats.duplicatesMergedCount} />
                  </span>
                  <span className="kpi-sub">noise / dups</span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Verified</span>
                  <span className="kpi-value accent">
                    <AnimatedNumber value={stats.approvedBCCount} />
                  </span>
                  <span className="kpi-sub">of {stats.approvedACCount} SMBs</span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">No website</span>
                  <span className="kpi-value">
                    <AnimatedNumber value={stats.noWebsiteCount} />
                  </span>
                  <span className="kpi-sub">
                    {stats.approvedACCount > 0
                      ? `${Math.round((stats.noWebsiteCount / stats.approvedACCount) * 100)}% gap`
                      : '—'}
                  </span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Setup pipeline</span>
                  <span className="kpi-value accent">
                    <AnimatedNumber value={stats.totalSetupPipelineInr} formatter={formatInr} />
                  </span>
                  <span className="kpi-sub">estimated INR</span>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Monthly MRR</span>
                  <span className="kpi-value">
                    <AnimatedNumber value={stats.totalMonthlyRetainerInr} formatter={formatInr} />
                  </span>
                  <span className="kpi-sub">retainers</span>
                </div>
              </section>
            )}

            <div className="workspace-bar no-print">
              <div className="segmented" role="tablist" aria-label="Workspace views">
                <button
                  id="tab-leads"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'leads'}
                  className={`seg-btn ${activeTab === 'leads' ? 'active' : ''}`}
                  onClick={() => setActiveTab('leads')}
                >
                  <Layers size={15} />
                  <span>Leads</span>
                  <span className="seg-count">{session?.leads.length ?? 0}</span>
                </button>
                <button
                  id="tab-pdf"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'pdf'}
                  className={`seg-btn ${activeTab === 'pdf' ? 'active' : ''}`}
                  onClick={() => setActiveTab('pdf')}
                >
                  <FileText size={15} />
                  <span>PDF Report</span>
                </button>
                <button
                  id="tab-logs"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'logs'}
                  className={`seg-btn ${activeTab === 'logs' ? 'active' : ''}`}
                  onClick={() => setActiveTab('logs')}
                >
                  <Terminal size={15} />
                  <span>Logs</span>
                  <span className="seg-count">{logs.length}</span>
                </button>
                <button
                  id="tab-json"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'json'}
                  className={`seg-btn ${activeTab === 'json' ? 'active' : ''}`}
                  onClick={() => setActiveTab('json')}
                >
                  <Code2 size={15} />
                  <span>JSON</span>
                </button>
              </div>

              {session && !session.isSampleData && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={isRunning}
                  onClick={handleClearSession}
                >
                  <Trash2 size={14} />
                  <span>New scan</span>
                </button>
              )}
            </div>

            <div className="screen-workspace-content">
              <div key={activeTab} className="tab-panel-enter">
                {activeTab === 'leads' &&
                  (hasLeads ? (
                    <LeadExplorer
                      leads={session!.leads}
                      isEnrichingContacts={isEnrichingContacts}
                      enrichingLeadId={enrichingLeadId}
                      hasGeminiKey={hasGeminiACKey}
                      onFindContactsBatch={handleTriggerFindContactsBatch}
                      onFindSingleContact={handleTriggerFindSingleContact}
                      onEditContact={handleEditContact}
                      onExportJson={handleExportCurrentJson}
                      onExportCsv={handleExportCurrentCsv}
                      onImportJson={handleTriggerImportJson}
                    />
                  ) : (
                    <section
                      className="surface-card"
                      style={{ padding: 36, textAlign: 'center', color: 'var(--ink-secondary)' }}
                    >
                      {isRunning
                        ? 'Harvesting OpenStreetMap businesses across 5 sequential batches...'
                        : 'No businesses harvested yet for this query.'}
                    </section>
                  ))}

                {activeTab === 'pdf' &&
                  (hasLeads ? (
                    <MasterPdfReport
                      session={session!}
                      onPrintPdf={handlePrintPdf}
                      onSaveToDrive={() => void handleSavePdfToDrive(session!)}
                      isSavingToDrive={savingDriveId === session!.id}
                    />
                  ) : (
                    <section
                      className="surface-card"
                      style={{ padding: 36, textAlign: 'center', color: 'var(--ink-secondary)' }}
                    >
                      PDF report will be ready once leads are collected.
                    </section>
                  ))}

                {activeTab === 'logs' && <LiveLogPanel logs={logs} onClear={() => setLogs([])} />}

                {activeTab === 'json' && <JsonInspector session={session} />}
              </div>
            </div>

            {hasLeads && isPrinting && activeTab !== 'pdf' && (
              <div className="print-only-container" aria-hidden="true">
                <MasterPdfReport session={session!} showPreviewBar={false} />
              </div>
            )}
          </>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        initialStep={settingsInitialStep}
        settings={settings}
        onUpdateSettings={updateSettings}
        onUpdateStepConfig={updateStepConfig}
        onApplyConfigToAllSteps={applyConfigToAllSteps}
        onClose={handleCloseSettings}
      />

      <ContactEditModal
        lead={editingLead}
        onSave={handleSaveManualContact}
        onClose={handleCloseContactEdit}
      />

      {toast && (
        <div className="toast no-print" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
