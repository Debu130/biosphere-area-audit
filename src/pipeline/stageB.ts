import { formatInr, TAXONOMY_BY_ID } from '../data/taxonomy';
import { recordApiUsage } from '../utils/quotaTracker';
import { buildConnectPlan, detectOwnership, hasRemoteContactInfo } from './ownershipAndConnect';
import type { AuditLead, LLMProvider, SolutionBlueprint } from '../types/audit';

export const STAGE_B_BATCH_SIZE = 5;
const STAGE_B_DELAY_MS = 1800;

interface LlmShopOutput {
  id: string;
  digitalGaps?: string[];
  deliverables?: string[];
  revenueMechanism?: string;
  howItWorks?: string[];
  setupFeeInr?: number;
  monthlyRetainerInr?: number;
  tier?: 'Starter' | 'Growth' | 'Pro';
  pitchHook?: string;
  howToConnect?: string;
}

function buildPrompt(batch: AuditLead[], areaName: string, canVisitShop = true): string {
  const shopPayload = batch.map((s) => {
    const ownership = s.ownership ?? detectOwnership(s.rawTags, s.name, s.categoryId);
    return {
      id: s.id,
      name: s.name,
      category: s.categoryName,
      subcategory: s.subcategory,
      ownershipType: ownership.label,
      matchedBrand: ownership.matchedBrand ?? null,
      address: s.address,
      phone: s.phone ?? null,
      email: s.email ?? null,
      whatsapp: s.socials.whatsapp ?? null,
      instagram: s.socials.instagram ?? null,
      facebook: s.socials.facebook ?? null,
      openingHours: s.openingHours ?? null,
      hasStandaloneWebsite: s.digitalSignals.hasStandaloneWebsite,
      hasWhatsApp: s.digitalSignals.hasWhatsApp,
      hasSocial: s.digitalSignals.hasSocial,
      hasPhone: s.digitalSignals.hasPhone,
      hasEmail: s.digitalSignals.hasEmail,
      hasOpeningHours: s.digitalSignals.hasOpeningHours,
      websiteUrl: s.website ?? null,
      recommendedBandInr: {
        setupMin: TAXONOMY_BY_ID[s.categoryId].pricingBand.setupMin,
        setupMax: TAXONOMY_BY_ID[s.categoryId].pricingBand.setupMax,
        monthlyMin: TAXONOMY_BY_ID[s.categoryId].pricingBand.monthlyMin,
        monthlyMax: TAXONOMY_BY_ID[s.categoryId].pricingBand.monthlyMax,
      },
    };
  });

  const outreachConstraint = canVisitShop
    ? `- Every shop may be approached remotely or via a polite walk-in visit using ONLY the real phone/email/social/hours listed.`
    : `- REMOTE-ONLY MODE (USER CANNOT VISIT IN PERSON): Never suggest walking in, dropping by, or visiting the shop counter. Design 100% remote-closeable outreach using ONLY the shop's verified phone, WhatsApp, email, Instagram, Facebook, or website, plus remote video/WhatsApp demo steps and exact follow-up script.`;

  return `You are a practical Solutions Architect at "Biosphere", an AI & Web SaaS startup serving Indian local SMBs in ${areaName}.
Analyze each shop below and return ONLY valid JSON matching this exact schema:
{
  "solutions": [
    {
      "id": "<exact shop id>",
      "digitalGaps": ["<specific gap 1>", "<specific gap 2>", "<specific gap 3>"],
      "deliverables": ["<exact Biosphere deliverable: Custom Website, WhatsApp AI Receptionist, or Automated Workflow — with concise scope>"],
      "revenueMechanism": "<1-2 concrete sentences on how they make more money realistically — NO hype, NO 'guaranteed 10x', NO exaggerated promises>",
      "howItWorks": ["<step 1>", "<step 2>", "<step 3>"],
      "setupFeeInr": <realistic integer INR setup fee inside recommendedBandInr>,
      "monthlyRetainerInr": <realistic integer INR monthly fee inside recommendedBandInr>,
      "tier": "Starter" | "Growth" | "Pro",
      "pitchHook": "<one respectful, practical first outreach sentence referencing their shop name>",
      "howToConnect": "<1-2 practical sentences on how Biosphere should contact this exact shop using ONLY the real phone/email/social/website listed, noting franchise authority if applicable>"
    }
  ]
}

Rules:
- Be grounded and tailored to the exact Indian town/SMB context (${areaName}).
- Keep pricing realistic for Indian Tier-2/Tier-3 local SMBs inside each shop's recommendedBandInr.
- Every shop MUST include 2-4 digitalGaps, 2-3 deliverables, 2-3 simple operational steps in howItWorks.
- NEVER invent a phone number, email, WhatsApp, or website that is null in the input.
- Never promise guaranteed viral growth, overnight results, or #1 rankings.
${outreachConstraint}

Shops to architect:
${JSON.stringify(shopPayload, null, 2)}`;
}

function extractJsonObject(rawText: string): { solutions?: LlmShopOutput[] } {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as { solutions?: LlmShopOutput[] } | LlmShopOutput[];
    if (Array.isArray(parsed)) return { solutions: parsed };
    return parsed;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as { solutions?: LlmShopOutput[] };
    }
    throw new Error('LLM returned non-JSON output that could not be parsed.');
  }
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function callGemini(
  prompt: string,
  apiKey: string,
  model: string,
  signal?: AbortSignal
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.35,
        responseMimeType: 'application/json',
      },
    }),
    signal,
  });

  if (!res.ok) {
    recordApiUsage('B', 'gemini', model, { status: res.status, ok: false });
    const errText = await res.text().catch(() => '');
    const err = new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 200)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { totalTokenCount?: number };
  };
  recordApiUsage('B', 'gemini', model, {
    status: res.status,
    ok: true,
    tokensUsed: data.usageMetadata?.totalTokenCount ?? 0,
  });
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API returned an empty candidate response.');
  return text;
}

async function callGroq(
  prompt: string,
  apiKey: string,
  model: string,
  signal?: AbortSignal
): Promise<string> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.35,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: 'You are a concise Biosphere SaaS solutions architect. Always output strictly valid JSON.',
        },
        { role: 'user', content: prompt },
      ],
    }),
    signal,
  });

  if (!res.ok) {
    recordApiUsage('B', 'groq', model, { status: res.status, ok: false, headers: res.headers });
    const errText = await res.text().catch(() => '');
    const err = new Error(`Groq API HTTP ${res.status}: ${errText.slice(0, 200)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  recordApiUsage('B', 'groq', model, {
    status: res.status,
    ok: true,
    tokensUsed: data.usage?.total_tokens ?? 0,
    headers: res.headers,
  });
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Groq API returned an empty completion.');
  return text;
}

function buildFallbackGaps(lead: AuditLead): string[] {
  const gaps: string[] = [];
  if (!lead.digitalSignals.hasStandaloneWebsite) {
    gaps.push(
      lead.digitalSignals.hasWebsite
        ? 'Links only to a social profile instead of a standalone mobile website'
        : 'No website found for local Google search visibility or digital catalogue'
    );
  }
  if (!lead.digitalSignals.hasWhatsApp) {
    gaps.push('No WhatsApp AI booking, ordering, or instant inquiry workflow listed');
  }
  if (!lead.digitalSignals.hasOpeningHours) {
    gaps.push('Missing structured opening hours and service availability online');
  }
  if (!lead.digitalSignals.hasPhone) {
    gaps.push('No direct public phone number indexed on OpenStreetMap listing');
  }
  if (gaps.length < 2) {
    gaps.push('Manual follow-ups, billing reminders, and repeat-customer tracking');
  }
  if (gaps.length < 3) {
    gaps.push('Under-optimized local discovery and review collection flow');
  }
  return gaps.slice(0, 4);
}

export function buildOfflineDraftSolution(lead: AuditLead, canVisitShop = true): SolutionBlueprint {
  const cat = TAXONOMY_BY_ID[lead.categoryId];
  const gapBonus =
    (!lead.digitalSignals.hasStandaloneWebsite ? 1000 : 0) +
    (!lead.digitalSignals.hasWhatsApp ? 500 : 0);
  const setupFeeInr = Math.min(cat.pricingBand.setupMax, Math.round((cat.pricingBand.defaultSetup + gapBonus) / 500) * 500);
  const monthlyRetainerInr = cat.pricingBand.defaultMonthly;

  const deliverables = [...cat.defaultDeliverables];
  if (!lead.digitalSignals.hasOpeningHours || !lead.digitalSignals.hasPhone) {
    deliverables.push('Google Maps Profile Optimization & Review Capture Workflow');
  }

  const ownership = lead.ownership ?? detectOwnership(lead.rawTags, lead.name, lead.categoryId);
  const pitchHook =
    ownership.type === 'franchise_chain'
      ? `Hi ${lead.name} team — we mapped local ${lead.subcategory.toLowerCase()} listings nearby. Does this outlet manage local WhatsApp inquiries & web presence directly? Happy to share a brief 1-page audit.`
      : canVisitShop
        ? `Hi ${lead.name} team — we mapped local ${lead.subcategory.toLowerCase()} listings nearby and built a simple WhatsApp + web plan to capture more direct customer inquiries without changing how your counter runs.`
        : `Hi ${lead.name} team — we reviewed your ${lead.subcategory.toLowerCase()} listing online and prepared a short 1-page WhatsApp + web plan to bring more direct inquiries. Happy to share it right here or walk through it on a quick 10-minute call.`;

  return {
    source: 'offline_heuristic',
    modelUsed: 'biosphere-rule-engine-v1',
    digitalGaps: buildFallbackGaps(lead),
    deliverables,
    revenueMechanism: `${lead.name} (${lead.subcategory}): ${cat.defaultRevenueAngle}`,
    howItWorks: cat.defaultSteps,
    pricing: {
      setupFeeInr,
      monthlyRetainerInr,
      rangeLabel: `${formatInr(setupFeeInr)} setup + ${formatInr(monthlyRetainerInr)}/mo`,
      tier: cat.pricingBand.tier,
    },
    pitchHook,
    connectPlan: buildConnectPlan(lead, ownership, pitchHook, undefined, !canVisitShop),
    generatedAt: new Date().toISOString(),
  };
}

function normalizeLlmOutput(
  item: LlmShopOutput | undefined,
  lead: AuditLead,
  provider: LLMProvider,
  modelUsed: string,
  canVisitShop = true
): SolutionBlueprint {
  if (!item) {
    return { ...buildOfflineDraftSolution(lead, canVisitShop), source: provider, modelUsed: `${modelUsed} (fallback)` };
  }

  const cat = TAXONOMY_BY_ID[lead.categoryId];
  const rawSetup = Number(item.setupFeeInr);
  const rawMonthly = Number(item.monthlyRetainerInr);
  const setupFeeInr =
    Number.isFinite(rawSetup) && rawSetup > 0
      ? Math.round(rawSetup / 100) * 100
      : cat.pricingBand.defaultSetup;
  const monthlyRetainerInr =
    Number.isFinite(rawMonthly) && rawMonthly > 0
      ? Math.round(rawMonthly / 100) * 100
      : cat.pricingBand.defaultMonthly;

  const digitalGaps =
    Array.isArray(item.digitalGaps) && item.digitalGaps.length > 0
      ? item.digitalGaps.map((g) => String(g).trim()).filter(Boolean).slice(0, 5)
      : buildFallbackGaps(lead);

  const deliverables =
    Array.isArray(item.deliverables) && item.deliverables.length > 0
      ? item.deliverables.map((d) => String(d).trim()).filter(Boolean).slice(0, 4)
      : [...cat.defaultDeliverables];

  const howItWorks =
    Array.isArray(item.howItWorks) && item.howItWorks.length >= 2
      ? item.howItWorks.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
      : [...cat.defaultSteps];

  const revenueMechanism =
    item.revenueMechanism && item.revenueMechanism.trim().length > 12
      ? item.revenueMechanism.trim()
      : cat.defaultRevenueAngle;

  const validTier: 'Starter' | 'Growth' | 'Pro' =
    item.tier === 'Starter' || item.tier === 'Growth' || item.tier === 'Pro'
      ? item.tier
      : cat.pricingBand.tier;

  const ownership = lead.ownership ?? detectOwnership(lead.rawTags, lead.name, lead.categoryId);
  const pitchHook =
    item.pitchHook?.trim() ||
    `Hello ${lead.name} team — Biosphere prepared a quick digital growth blueprint tailored for ${lead.subcategory.toLowerCase()} businesses in your area.`;

  return {
    source: provider,
    modelUsed,
    digitalGaps,
    deliverables,
    revenueMechanism,
    howItWorks,
    pricing: {
      setupFeeInr,
      monthlyRetainerInr,
      rangeLabel: `${formatInr(setupFeeInr)} setup + ${formatInr(monthlyRetainerInr)}/mo`,
      tier: validTier,
    },
    pitchHook,
    connectPlan: buildConnectPlan(lead, ownership, pitchHook, item.howToConnect, !canVisitShop),
    generatedAt: new Date().toISOString(),
  };
}

export interface StageBOptions {
  provider: LLMProvider;
  apiKey: string;
  model: string;
  areaName: string;
  maxShops: number;
  offlineMode?: boolean;
  forceRerun?: boolean;
  canVisitShop?: boolean;
  onLog: (level: 'info' | 'success' | 'warn' | 'error', message: string) => void;
  onProgress: (progress: number, detail: string) => void;
  onBatchUpdated: (updatedLeads: AuditLead[]) => void;
}

export async function runStageB(
  allLeads: AuditLead[],
  options: StageBOptions,
  signal?: AbortSignal
): Promise<AuditLead[]> {
  const canVisitShop = options.canVisitShop !== false;
  const leadsSource = canVisitShop
    ? allLeads
    : allLeads.filter((l) => hasRemoteContactInfo(l));

  if (!canVisitShop && leadsSource.length < allLeads.length) {
    const removedCount = allLeads.length - leadsSource.length;
    options.onLog(
      'warn',
      `Design Remote-Only Mode: removed ${removedCount} shop(s) with no phone/WhatsApp/email/social/website. Keeping ${leadsSource.length} reachable shop(s).`
    );
  }

  const leads = leadsSource.map((l) => ({ ...l }));
  const pendingIndices: number[] = [];

  if (leads.length === 0) {
    options.onBatchUpdated([]);
    options.onProgress(100, canVisitShop ? 'No shops to design' : 'No shops with remote contact');
    options.onLog(
      'warn',
      canVisitShop
        ? 'Design: No leads available.'
        : 'Design Remote-Only Mode: 0 shops have reachable contact info. Try Clean Gemini Search or switch "Can visit shop" to Yes.'
    );
    return leads;
  }

  for (let i = 0; i < leads.length; i++) {
    if (
      options.forceRerun ||
      !leads[i].solution ||
      (options.offlineMode === false &&
        (leads[i].solution?.source === 'offline_heuristic' || leads[i].solution?.source === 'sample'))
    ) {
      pendingIndices.push(i);
    }
  }

  const targetIndices = pendingIndices.slice(0, Math.max(1, options.maxShops));

  if (targetIndices.length === 0) {
    options.onBatchUpdated(leads);
    options.onProgress(100, 'All selected shops already designed');
    options.onLog('info', 'Design: No pending shops needed solution blueprints.');
    return leads;
  }

  if (options.offlineMode) {
    options.onLog(
      'warn',
      `Design running in Offline Rule-Engine mode (no LLM key) for ${targetIndices.length} ${canVisitShop ? '' : 'reachable '}shops.`
    );
    for (let i = 0; i < targetIndices.length; i++) {
      const idx = targetIndices[i];
      leads[idx] = {
        ...leads[idx],
        solution: buildOfflineDraftSolution(leads[idx], canVisitShop),
        status: 'B_ARCHITECTED',
      };
    }
    options.onProgress(100, `Drafted ${targetIndices.length} offline blueprints`);
    options.onBatchUpdated(leads);
    return leads;
  }

  const totalBatches = Math.ceil(targetIndices.length / STAGE_B_BATCH_SIZE);
  options.onLog(
    'info',
    `Design started — ${options.provider.toUpperCase()} (${options.model}) · ${targetIndices.length} ${canVisitShop ? '' : 'remote-reachable '}shops across ${totalBatches} batches of up to ${STAGE_B_BATCH_SIZE}.`
  );

  for (let b = 0; b < totalBatches; b++) {
    if (signal?.aborted) {
      throw new DOMException('Scan aborted', 'AbortError');
    }
    const slice = targetIndices.slice(b * STAGE_B_BATCH_SIZE, (b + 1) * STAGE_B_BATCH_SIZE);
    const batchLeads = slice.map((idx) => leads[idx]);
    const prompt = buildPrompt(batchLeads, options.areaName, canVisitShop);

    options.onProgress(
      Math.round((b / totalBatches) * 95),
      `Batch ${b + 1}/${totalBatches} (${batchLeads.length} shops) via ${options.provider.toUpperCase()}...`
    );
    options.onLog(
      'info',
      `Design batch ${b + 1}/${totalBatches}: [${batchLeads.map((l) => l.name).join(', ')}]`
    );

    let rawResponse: string | null = null;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= 3; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Scan aborted', 'AbortError');
      }
      try {
        rawResponse =
          options.provider === 'gemini'
            ? await callGemini(prompt, options.apiKey, options.model, signal)
            : await callGroq(prompt, options.apiKey, options.model, signal);
        break;
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          throw new DOMException('Scan aborted', 'AbortError');
        }
        lastError = err instanceof Error ? err : new Error(String(err));
        const status = (err as { status?: number }).status;
        if (status === 401 || status === 403) {
          throw new Error(
            `${options.provider.toUpperCase()} API rejected the key (HTTP ${status}). Please verify your free API key.`
          );
        }
        if (attempt < 3) {
          const waitMs = status === 429 ? 5000 * attempt : 2000 * attempt;
          options.onLog(
            'warn',
            `Batch ${b + 1} attempt ${attempt} failed (${lastError.message}). Retrying in ${(waitMs / 1000).toFixed(0)}s...`
          );
          await sleepWithAbort(waitMs, signal);
        }
      }
    }

    if (!rawResponse) {
      options.onLog(
        'warn',
        `Batch ${b + 1} failed after retries (${lastError?.message}). Applying offline heuristic fallback for these ${batchLeads.length} shops so progress continues.`
      );
      for (const idx of slice) {
        leads[idx] = {
          ...leads[idx],
          solution: buildOfflineDraftSolution(leads[idx], canVisitShop),
          status: 'B_ARCHITECTED',
        };
      }
    } else {
      let parsedMap = new Map<string, LlmShopOutput>();
      try {
        const parsed = extractJsonObject(rawResponse);
        for (const item of parsed.solutions ?? []) {
          if (item && item.id) parsedMap.set(item.id, item);
        }
      } catch (parseErr) {
        options.onLog(
          'warn',
          `Batch ${b + 1} JSON parse issue (${parseErr instanceof Error ? parseErr.message : 'parse error'}). Falling back safely.`
        );
      }

      for (let j = 0; j < slice.length; j++) {
        const idx = slice[j];
        const lead = leads[idx];
        const matched =
          parsedMap.get(lead.id) ??
          (parsedMap.size === slice.length ? [...parsedMap.values()][j] : undefined);
        leads[idx] = {
          ...lead,
          solution: matched
            ? normalizeLlmOutput(matched, lead, options.provider, options.model, canVisitShop)
            : buildOfflineDraftSolution(lead, canVisitShop),
          status: 'B_ARCHITECTED',
        };
      }
      options.onLog('success', `Design batch ${b + 1}/${totalBatches} completed & checkpointed.`);
    }

    options.onBatchUpdated(leads.map((l) => ({ ...l })));

    if (b < totalBatches - 1) {
      await sleepWithAbort(STAGE_B_DELAY_MS, signal);
    }
  }

  options.onProgress(100, `Designed ${targetIndices.length} shops`);
  options.onLog('success', `Design complete — ${targetIndices.length} solutions generated.`);
  return leads;
}
