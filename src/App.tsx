import {
  Code2,
  FileText,
  KeyRound,
  Layers,
  Play,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatedNumber } from './components/AnimatedNumber';
import { ContactEditModal } from './components/ContactEditModal';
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
  PipelineLogEntry,
  PipelineStageId,
  ScanRadiusOption,
  StageState,
  StepApiConfig,
} from './types/audit';
import { printMasterPdf } from './utils/nativeBridge';
import {
  clearSavedSession,
  computeAuditStats,
  CORE_STEPS,
  countConfiguredStepKeys,
  createEmptyStageStates,
  exportLeadsCsv,
  exportSessionJson,
  loadSavedSession,
  loadSettings,
  saveSession,
  saveSettings,
} from './utils/storage';

type ActiveTab = 'leads' | 'pdf' | 'logs' | 'json';

function makeLogTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [session, setSession] = useState<AuditSession | null>(() => loadSavedSession());
  const [areaQuery, setAreaQuery] = useState<string>(
    () => loadSavedSession()?.areaQuery || 'Canning, West Bengal'
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('leads');
  const [logs, setLogs] = useState<PipelineLogEntry[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isEnrichingContacts, setIsEnrichingContacts] = useState(false);
  const [enrichingLeadId, setEnrichingLeadId] = useState<string | null>(null);
  const [editingLead, setEditingLead] = useState<AuditLead | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialStep, setSettingsInitialStep] = useState<CoreStepId>('A');
  const [showIntro, setShowIntro] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
  }, []);

  const openStepSettings = useCallback((step: CoreStepId = 'A') => {
    setSettingsInitialStep(step);
    setSettingsOpen(true);
  }, []);

  const abortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const heroImportRef = useRef<HTMLInputElement>(null);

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

  const commitSession = useCallback((updater: (prev: AuditSession) => AuditSession) => {
    setSession((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      saveSession(next);
      return next;
    });
  }, []);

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
    document.title = sessionArea
      ? `${sessionArea} — Biosphere Area Audit`
      : 'Biosphere — Area Audit & PDF Generator';
  }, [sessionArea]);

  const stepACConfig = settings.stepConfigs.AC;
  const stepBConfig = settings.stepConfigs.B;
  const stepBCKeyReady = Boolean(settings.stepConfigs.BC.apiKey.trim());
  const activeApiKey = stepBConfig.apiKey.trim();
  const activeModel = stepBConfig.model;
  const configuredKeyCount = countConfiguredStepKeys(settings);
  const hasGeminiACKey =
    stepACConfig.provider === 'gemini' && Boolean(stepACConfig.apiKey.trim());

  const handleLoadSample = useCallback(() => {
    const sample = createSampleCanningSession();
    setSession(sample);
    saveSession(sample);
    setAreaQuery(sample.areaQuery);
    setActiveTab('leads');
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
    clearSavedSession();
    setSession(null);
    setLogs([]);
    setActiveTab('leads');
    showToast('Cleared audit session');
  }, [showToast]);

  const handleRunFullScan = useCallback(async () => {
    const trimmedArea = areaQuery.trim();
    if (!trimmedArea) {
      showToast('Enter a target town or city first.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setActiveTab('leads');
    setLogs([]);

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

    setSession(initialSession);
    saveSession(initialSession);

    try {
      const stageAResult = await runStageA(
        trimmedArea,
        settings.radiusKm,
        {
          onLog: (lvl, msg) => appendLog('A', lvl, msg),
          onProgress: (progress, detail) =>
            setStageState('A', { status: 'running', progress, detail }),
          onBatchComplete: (batchElements) => {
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
          AC: { status: 'running', progress: 20, detail: 'Auditing & classifying...' },
        },
      }));

      const acResult = runStageAC(
        stageAResult.rawElements,
        stageAResult.geocodedArea.displayName.split(',')[0] || trimmedArea,
        (lvl, msg) => appendLog('AC', lvl, msg)
      );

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
          `No ${stepBConfig.provider.toUpperCase()} API key saved for Step B. Add a key or tap Draft.`
        );
        setStageState('B', { status: 'paused', progress: 0, detail: 'Needs Step B key' });
        setStageState('BC', { status: 'idle', progress: 0, detail: 'Waiting on Step B' });
        setStageState('PDF', { status: 'completed', progress: 100, detail: 'Directory ready' });
        showToast('Scan complete — add Step B key or tap Draft.');
        return;
      }

      setStageState('B', {
        status: 'running',
        progress: 5,
        detail: `Running ${stepBConfig.provider.toUpperCase()}...`,
      });
      currentLeads = await runStageB(
        currentLeads,
        {
          provider: stepBConfig.provider,
          apiKey: activeApiKey,
          model: activeModel,
          areaName: trimmedArea,
          maxShops: settings.maxShopsForLlm,
          offlineMode: false,
          onLog: (lvl, msg) => appendLog('B', lvl, msg),
          onProgress: (progress, detail) =>
            setStageState('B', { status: 'running', progress, detail }),
          onBatchUpdated: (updated) => {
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

      setStageState('B', {
        status: 'completed',
        progress: 100,
        detail: `${currentLeads.filter((l) => l.solution).length} architected`,
        completedAt: new Date().toISOString(),
      });

      setStageState('BC', { status: 'running', progress: 40, detail: 'Checking claims & INR...' });
      const bcResult = runStageBC(currentLeads, (lvl, msg) => appendLog('BC', lvl, msg));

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
            detail: `${bcResult.approvedCount} verified · ${bcResult.totalClaimsSanitized} softened`,
            completedAt: new Date().toISOString(),
          },
          PDF: {
            status: 'completed',
            progress: 100,
            detail: 'Ready for PDF',
            completedAt: new Date().toISOString(),
          },
        },
      }));

      appendLog('PDF', 'success', 'Master A4 PDF ready. Tap "Save PDF" anytime.');
      showToast(`${bcResult.approvedCount} leads verified & ready for PDF`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog('SYS', 'warn', 'Scan stopped. Completed progress remains saved.');
        commitSession((prev) => {
          const nextStages = { ...prev.stageStates };
          (Object.keys(nextStages) as PipelineStageId[]).forEach((k) => {
            if (nextStages[k].status === 'running') {
              nextStages[k] = { ...nextStages[k], status: 'paused', detail: 'Stopped' };
            }
          });
          return { ...prev, stageStates: nextStages };
        });
        showToast('Scan stopped — progress saved');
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
      setIsRunning(false);
      abortRef.current = null;
    }
  }, [areaQuery, activeApiKey, activeModel, stepBConfig.provider, settings, appendLog, commitSession, setStageState, showToast]);

  // Individual Stage A runner (Nominatim + 5-batch Overpass ONLY)
  const handleRunStageAOnly = useCallback(async () => {
    const trimmedArea = areaQuery.trim();
    if (!trimmedArea) {
      showToast('Enter a target town or city first.');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);

    const now = new Date().toISOString();
    const baseSession: AuditSession = {
      id: session?.id ?? `audit-${Date.now()}`,
      createdAt: session?.createdAt ?? now,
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
    setSession(baseSession);
    saveSession(baseSession);

    try {
      const stageAResult = await runStageA(
        trimmedArea,
        settings.radiusKm,
        {
          onLog: (lvl, msg) => appendLog('A', lvl, msg),
          onProgress: (progress, detail) =>
            setStageState('A', { status: 'running', progress, detail }),
        },
        controller.signal
      );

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
          AC: { status: 'idle', progress: 0, detail: 'Ready to run A-C' },
        },
      }));
      showToast(`Stage A complete: ${stageAResult.rawElements.length} raw OSM elements`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog('A', 'warn', 'Stage A stopped by user.');
        setStageState('A', { status: 'paused', detail: 'Stopped' });
      } else {
        const message = err instanceof Error ? err.message : 'Stage A error';
        appendLog('A', 'error', message);
        setStageState('A', { status: 'error', detail: message.slice(0, 60) });
        showToast(message.slice(0, 72));
      }
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  }, [areaQuery, session, activeApiKey, activeModel, stepBConfig.provider, settings, appendLog, commitSession, setStageState, showToast]);

  // Individual Stage A-C runner (noise stripping, dedup, normalize, 20-cat classify, franchise detect)
  const handleRunStageACOnly = useCallback(() => {
    if (!session || session.rawElements.length === 0) {
      showToast('Run Stage A first (no raw OSM elements loaded).');
      return;
    }
    setStageState('AC', { status: 'running', progress: 30, detail: 'Auditing & classifying...' });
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
        B: { status: 'idle', progress: 0, detail: 'Ready to run B' },
        BC: { status: 'idle', progress: 0, detail: 'Waiting on Stage B' },
        PDF: { status: 'completed', progress: 100, detail: 'Directory ready' },
      },
    }));
    showToast(`Stage A-C complete: ${acResult.leads.length} approved leads`);
  }, [session, appendLog, commitSession, setStageState, showToast]);

  // Individual Stage B runner (LLM batches of 5 OR offline rule draft)
  const handleRunStageBOnly = useCallback(
    async (offlineMode: boolean) => {
      if (!session || session.leads.length === 0) {
        showToast('Run Stage A-C first to approve SMB leads.');
        return;
      }
      if (!offlineMode && !activeApiKey) {
        openStepSettings('B');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setIsRunning(true);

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
            onLog: (lvl, msg) => appendLog('B', lvl, msg),
            onProgress: (progress, detail) =>
              setStageState('B', { status: 'running', progress, detail }),
            onBatchUpdated: (updated) => {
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
              detail: `${updatedLeads.filter((l) => l.solution).length} architected`,
              completedAt: new Date().toISOString(),
            },
            BC: { status: 'idle', progress: 0, detail: 'Ready to run B-C' },
          },
        }));

        showToast(`Stage B complete: ${updatedLeads.filter((l) => l.solution).length} blueprints ready`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Stage B error';
        if (err instanceof DOMException && err.name === 'AbortError') {
          appendLog('SYS', 'warn', 'Stage B stopped.');
          setStageState('B', { status: 'paused', detail: 'Paused' });
        } else {
          appendLog('B', 'error', message);
          setStageState('B', { status: 'error', detail: message.slice(0, 60) });
          showToast(message.slice(0, 72));
        }
      } finally {
        setIsRunning(false);
        abortRef.current = null;
      }
    },
    [session, activeApiKey, activeModel, stepBConfig.provider, openStepSettings, settings, appendLog, commitSession, setStageState, showToast]
  );

  // Individual Stage B-C runner (compliance, INR, franchise check, contact/connect check)
  const handleRunStageBCOnly = useCallback(() => {
    if (!session || !session.leads.some((l) => Boolean(l.solution))) {
      showToast('Run Stage B first to generate solutions.');
      return;
    }
    setStageState('BC', { status: 'running', progress: 40, detail: 'Verifying claims, INR & connect...' });
    const bcResult = runStageBC(session.leads, (lvl, msg) => appendLog('BC', lvl, msg));
    if (stepBCKeyReady) {
      appendLog(
        'BC',
        'info',
        `Step B-C key configured (${settings.stepConfigs.BC.provider.toUpperCase()} · ${settings.stepConfigs.BC.model}).`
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
          detail: `${bcResult.approvedCount} verified · ${bcResult.franchisesCount} franchise`,
          completedAt: now,
        },
        PDF: {
          status: 'completed',
          progress: 100,
          detail: 'Ready for PDF',
          completedAt: now,
        },
      },
    }));
    showToast(`Stage B-C complete: ${bcResult.approvedCount} verified (${bcResult.directContactCount} direct contact)`);
  }, [session, stepBCKeyReady, settings.stepConfigs.BC.provider, settings.stepConfigs.BC.model, appendLog, commitSession, setStageState, showToast]);

  const handleStopScan = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleFindContactsBatch = useCallback(async () => {
    if (!session || session.leads.length === 0) return;
    const acCfg = settings.stepConfigs.AC;
    const geminiKey = acCfg.provider === 'gemini' ? acCfg.apiKey.trim() : '';
    if (!geminiKey) {
      showToast('Add a free Google Gemini API key on Step A-C to auto-search Google for contacts.');
      openStepSettings('AC');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsEnrichingContacts(true);

    try {
      const result = await enrichMissingContactsBatch(
        session.leads,
        {
          apiKey: geminiKey,
          model: acCfg.model,
          areaName: session.areaQuery,
          maxLeads: Math.min(25, settings.maxShopsForLlm),
          onLog: (lvl, msg) => appendLog('AC', lvl, msg),
          onProgress: (done, total, name) => {
            if (done < total) showToast(`Finding contact ${done + 1}/${total}: ${name}`);
          },
          onUpdated: (updatedLeads) => {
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

      showToast(
        `Contact search done: enriched ${result.enrichedCount} of ${result.checkedCount} lead(s).`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        appendLog('AC', 'warn', 'Contact search stopped.');
      } else {
        const msg = err instanceof Error ? err.message : 'Contact search failed';
        appendLog('AC', 'error', msg);
        showToast(msg.slice(0, 80));
      }
    } finally {
      setIsEnrichingContacts(false);
      abortRef.current = null;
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
          acCfg.model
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
            ? applyContactPatch(l, patch, 'manual', undefined, 'Updated manually by user')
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
    [appendLog, commitSession, showToast]
  );

  const handlePrintPdf = useCallback(() => {
    if (!session || session.leads.length === 0) return;
    const jobName = `Biosphere-Audit-${session.areaQuery.replace(/[^a-zA-Z0-9]+/g, '-')}`;
    appendLog('PDF', 'info', 'Opening Print / Save as PDF dialog (ISO A4)...');
    void printMasterPdf(jobName);
  }, [session, appendLog]);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as AuditSession;
        if (!parsed || !Array.isArray(parsed.leads) || !parsed.areaQuery) {
          throw new Error('Invalid backup JSON file.');
        }
        setSession(parsed);
        saveSession(parsed);
        setAreaQuery(parsed.areaQuery);
        setActiveTab('leads');
        appendLog('SYS', 'success', `Restored "${parsed.areaQuery}" (${parsed.leads.length} leads).`);
        showToast(`Restored ${parsed.leads.length} leads`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import JSON');
      }
    },
    [appendLog, showToast]
  );

  const hasSession = Boolean(session);
  const hasLeads = Boolean(session && session.leads.length > 0);
  const stageStates = session?.stageStates ?? createEmptyStageStates();
  const stats = session?.stats ?? computeAuditStats([], 0, 0, 0);
  const pendingBCount = session
    ? session.leads.filter(
        (l) => !l.solution || (Boolean(activeApiKey) && l.solution.source === 'offline_heuristic')
      ).length
    : 0;

  return (
    <div className="app-shell">
      {showIntro && <IntroSplash onFinish={handleFinishIntro} />}

      <TopControlBar
        areaQuery={areaQuery}
        onAreaQueryChange={setAreaQuery}
        settings={settings}
        onUpdateSettings={updateSettings}
        isRunning={isRunning || isEnrichingContacts}
        hasLeads={hasLeads}
        showSearchInBar={hasSession}
        onRunFullScan={handleRunFullScan}
        onStopScan={handleStopScan}
        onPrintPdf={handlePrintPdf}
        onOpenSettings={() => openStepSettings('A')}
        onGoHome={() => setActiveTab('leads')}
      />

      <main className="main-container">
        {!hasSession ? (
          /* Clean Google Material 3 Home Screen */
          <section className="hero-empty no-print">
            <img
              src="./biosphere-logo.png"
              alt="Biosphere"
              width={52}
              height={52}
              style={{ borderRadius: 15, display: 'block', boxShadow: '0 4px 16px rgba(11, 87, 208, 0.12)' }}
            />
            <h1 className="hero-title">Audit any local market</h1>
            <p className="hero-sub">
              4 independent AI steps — <strong>A</strong>, <strong>A-C</strong>, <strong>B</strong>,
              and <strong>B-C</strong> — each with its own API key, plus a clean A4 Master PDF.
            </p>

            <form
              className="hero-search-pill"
              onSubmit={(e) => {
                e.preventDefault();
                void handleRunFullScan();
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
                onChange={(e) => setAreaQuery(e.target.value)}
                autoComplete="off"
                aria-label="Target Town, City, or Area"
              />
              <select
                id="radius-select"
                className="radius-chip-select"
                value={settings.radiusKm}
                onChange={(e) => updateSettings({ radiusKm: e.target.value as ScanRadiusOption })}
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

            <div className="hero-quick-links">
              <button
                id="btn-load-sample"
                type="button"
                className="btn btn-tonal-primary btn-sm"
                onClick={handleLoadSample}
              >
                <Sparkles size={14} />
                <span>Try Canning sample</span>
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => openStepSettings('A')}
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
                  if (f) void handleImportJson(f);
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
                return (
                  <button
                    key={id}
                    type="button"
                    className="hero-cap-item"
                    onClick={() => openStepSettings(id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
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
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <>
            {session?.isSampleData && (
              <div className="sample-banner no-print">
                <span>
                  Viewing <strong>Canning, West Bengal sample data</strong> across all 20 categories.
                  Search any town above for live OpenStreetMap data.
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleClearSession}>
                  <Trash2 size={14} />
                  <span>Close sample</span>
                </button>
              </div>
            )}

            <PipelineStepper
              stageStates={stageStates}
              stats={stats}
              settings={settings}
              isRunning={isRunning}
              hasRawElements={Boolean(session && session.rawElements.length > 0)}
              hasLeads={hasLeads}
              hasArchitectedLeads={Boolean(session && session.leads.some((l) => Boolean(l.solution)))}
              pendingBCount={pendingBCount}
              onRunStageA={handleRunStageAOnly}
              onRunStageAC={handleRunStageACOnly}
              onRunStageB={handleRunStageBOnly}
              onRunStageBC={handleRunStageBCOnly}
              onOpenPdf={() => setActiveTab('pdf')}
              onOpenStepKey={openStepSettings}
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
              {activeTab === 'leads' &&
                (hasLeads ? (
                  <LeadExplorer
                    leads={session!.leads}
                    isEnrichingContacts={isEnrichingContacts}
                    enrichingLeadId={enrichingLeadId}
                    hasGeminiKey={hasGeminiACKey}
                    onFindContactsBatch={() => void handleFindContactsBatch()}
                    onFindSingleContact={(id) => void handleFindSingleContact(id)}
                    onEditContact={(lead) => setEditingLead(lead)}
                    onExportJson={() => session && void exportSessionJson(session)}
                    onExportCsv={() => session && void exportLeadsCsv(session)}
                    onImportJson={handleImportJson}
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
                  <MasterPdfReport session={session!} onPrintPdf={handlePrintPdf} />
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

            {hasLeads && (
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
        onClose={() => setSettingsOpen(false)}
      />

      <ContactEditModal
        lead={editingLead}
        onSave={handleSaveManualContact}
        onClose={() => setEditingLead(null)}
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
