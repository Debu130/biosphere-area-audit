import type { AuditLead, ContactSourceOrigin, ContactSourceRef, OwnershipInfo, OwnershipType } from '../types/audit';
import { recordApiUsage } from '../utils/quotaTracker';
import { buildConnectPlan, buildManualOwnership, detectOwnership } from './ownershipAndConnect';
import { computeDigitalSignals, normalizeEmail, normalizePhone, normalizeUrl } from './stageAC';

const ENRICH_DELAY_MS = 1800;

export interface ContactPatch {
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  instagram?: string;
  facebook?: string;
  openingHours?: string;
  ownerName?: string;
  ownershipType?: OwnershipType;
}

export function applyContactPatch(
  lead: AuditLead,
  patch: ContactPatch,
  origin: ContactSourceOrigin,
  sources?: ContactSourceRef[],
  note?: string,
  remoteOnly = false
): AuditLead {
  const nextPhone =
    patch.phone !== undefined
      ? patch.phone.trim()
        ? normalizePhone(patch.phone) ?? patch.phone.trim()
        : undefined
      : lead.phone;

  const nextEmail =
    patch.email !== undefined
      ? patch.email.trim()
        ? normalizeEmail(patch.email) ?? undefined
        : undefined
      : lead.email;

  const nextWebsite =
    patch.website !== undefined
      ? patch.website.trim()
        ? normalizeUrl(patch.website) ?? undefined
        : undefined
      : lead.website;

  const nextWaRaw =
    patch.whatsapp !== undefined
      ? patch.whatsapp.trim()
        ? normalizePhone(patch.whatsapp) ?? patch.whatsapp.trim()
        : undefined
      : lead.socials.whatsapp;

  const nextIg =
    patch.instagram !== undefined
      ? patch.instagram.trim() || undefined
      : lead.socials.instagram;

  const nextFb =
    patch.facebook !== undefined
      ? patch.facebook.trim() || undefined
      : lead.socials.facebook;

  const nextHours =
    patch.openingHours !== undefined
      ? patch.openingHours.trim() || undefined
      : lead.openingHours;

  const nextOwner =
    patch.ownerName !== undefined
      ? patch.ownerName.trim() || undefined
      : lead.ownerName;

  const nextSocials = {
    whatsapp: nextWaRaw,
    instagram: nextIg,
    facebook: nextFb,
  };

  const nextDigitalSignals = computeDigitalSignals(
    nextWebsite,
    nextSocials,
    nextPhone,
    nextEmail,
    nextHours
  );

  const ownership: OwnershipInfo = patch.ownershipType
    ? buildManualOwnership(patch.ownershipType, lead.ownership?.matchedBrand)
    : lead.ownership ?? detectOwnership(lead.rawTags, lead.name, lead.categoryId);

  const mergedSources =
    sources && sources.length > 0
      ? [...(lead.contactSources ?? []), ...sources].filter(
          (item, idx, arr) => arr.findIndex((x) => x.url === item.url) === idx
        )
      : lead.contactSources;

  const updatedLead: AuditLead = {
    ...lead,
    phone: nextPhone,
    email: nextEmail,
    website: nextWebsite,
    socials: nextSocials,
    openingHours: nextHours,
    ownerName: nextOwner,
    digitalSignals: nextDigitalSignals,
    ownership,
    contactOrigin: origin,
    contactSources: mergedSources,
    contactEnrichedAt: new Date().toISOString(),
    contactEnrichNote: note ?? lead.contactEnrichNote,
  };

  if (updatedLead.solution) {
    updatedLead.solution = {
      ...updatedLead.solution,
      connectPlan: buildConnectPlan(
        updatedLead,
        ownership,
        updatedLead.solution.pitchHook,
        undefined,
        remoteOnly
      ),
    };
  }

  return updatedLead;
}

function buildSearchPrompt(lead: AuditLead, areaName: string): string {
  return `Search the public web for the REAL, currently listed contact information for this local business in India:
- Business Name: ${lead.name}
- Category: ${lead.categoryName} / ${lead.subcategory}
- Area / Town: ${areaName}
- Street / Address Hint: ${lead.address}
- Coordinates: ${lead.lat.toFixed(5)}, ${lead.lon.toFixed(5)}

Return ONLY a valid JSON object matching this exact schema (use null if NOT found in search results):
{
  "phone": "<real public phone number string or null>",
  "whatsapp": "<real public WhatsApp number string or null>",
  "email": "<real public email address or null>",
  "website": "<real official website URL or null>",
  "instagram": "<real Instagram profile URL or @handle or null>",
  "facebook": "<real Facebook page URL or null>",
  "openingHours": "<real opening hours string or null>",
  "ownerName": "<real publicly listed owner/doctor/contact person name or null>",
  "ownershipType": "independent" | "franchise_chain" | "authorized_dealer" | "unknown",
  "matchedBrand": "<official chain/franchise brand name if franchise_chain or authorized_dealer, else null>",
  "ownershipReason": "<1 short factual sentence explaining why it is independent, franchise/chain, or dealer>",
  "confidence": "high" | "medium" | "low" | "not_found",
  "note": "<1 short sentence summarizing what public directory/site listed it or that nothing verified was found>"
}

STRICT ANTI-HALLUCINATION RULES:
1. NEVER guess, invent, or generate placeholder phone numbers, emails, or URLs.
2. Only include values that explicitly appear in the Google Search results for THIS exact business near ${areaName}.
3. For ownershipType: default to "independent" for local family-owned/proprietor shops (even if they include words like "Pvt Ltd", "Outlet", "Store", or "Branch"). Only mark "franchise_chain" if search confirms it is an official branch/franchise of a recognized chain brand.
4. If a field is not clearly verified in search results, output null.
5. Output JSON only — no markdown fences, no commentary.`;
}

function parseJsonLoose(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function cleanStr(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || /^(null|none|n\/a|unknown|not listed|not found|not available|-)$/i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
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

export interface SingleEnrichResult {
  lead: AuditLead;
  foundAny: boolean;
  note: string;
}

export async function enrichSingleLeadWithGeminiSearch(
  lead: AuditLead,
  areaName: string,
  apiKey: string,
  model: string,
  signal?: AbortSignal,
  remoteOnly = false
): Promise<SingleEnrichResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Add a free Google Gemini API key to auto-find public contacts via Google Search.');
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: buildSearchPrompt(lead, areaName) }] }],
      tools: [{ google_search: {} }],
      generationConfig: {
        temperature: 0.1,
      },
    }),
    signal,
  });

  if (!res.ok) {
    recordApiUsage('AC', 'gemini', model, { status: res.status, ok: false });
    const errText = await res.text().catch(() => '');
    const err = new Error(`Gemini Search HTTP ${res.status}: ${errText.slice(0, 180)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
    usageMetadata?: { totalTokenCount?: number };
  };
  recordApiUsage('AC', 'gemini', model, {
    status: res.status,
    ok: true,
    tokensUsed: data.usageMetadata?.totalTokenCount ?? 0,
  });

  const candidate = data.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('\n')
    .trim();

  const groundingSources: ContactSourceRef[] = [];
  for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
    const uri = chunk.web?.uri;
    if (uri && /^https?:\/\//i.test(uri)) {
      groundingSources.push({
        title: chunk.web?.title || new URL(uri).hostname.replace(/^www\./, ''),
        url: uri,
      });
    }
  }

  const parsed = parseJsonLoose(rawText);
  if (!parsed) {
    return {
      lead: {
        ...lead,
        contactSources: groundingSources.length > 0 ? groundingSources : lead.contactSources,
        contactEnrichedAt: new Date().toISOString(),
        contactEnrichNote: 'Web search returned no structured contact record.',
      },
      foundAny: false,
      note: 'No structured contact details found in search results.',
    };
  }

  const phone = normalizePhone(cleanStr(parsed.phone));
  const whatsapp = normalizePhone(cleanStr(parsed.whatsapp));
  const email = normalizeEmail(cleanStr(parsed.email));
  const website = normalizeUrl(cleanStr(parsed.website));
  const instagram = cleanStr(parsed.instagram);
  const facebook = cleanStr(parsed.facebook);
  const openingHours = cleanStr(parsed.openingHours);
  const ownerName = cleanStr(parsed.ownerName);
  const note =
    cleanStr(parsed.note) ||
    (phone || email || website || instagram || facebook
      ? 'Enriched via Gemini Google Search grounding.'
      : 'No verified public phone/email found in search.');

  // Only fill fields that aren't already present on the lead
  const patch: ContactPatch = {};
  let foundAny = false;
  if (!lead.phone && phone) {
    patch.phone = phone;
    foundAny = true;
  }
  if (!lead.socials.whatsapp && whatsapp) {
    patch.whatsapp = whatsapp;
    foundAny = true;
  }
  if (!lead.email && email) {
    patch.email = email;
    foundAny = true;
  }
  if (!lead.website && website) {
    patch.website = website;
    foundAny = true;
  }
  if (!lead.socials.instagram && instagram) {
    patch.instagram = instagram;
    foundAny = true;
  }
  if (!lead.socials.facebook && facebook) {
    patch.facebook = facebook;
    foundAny = true;
  }
  if (!lead.openingHours && openingHours) {
    patch.openingHours = openingHours;
    foundAny = true;
  }
  if (!lead.ownerName && ownerName) {
    patch.ownerName = ownerName;
    foundAny = true;
  }

  const updated = applyContactPatch(
    lead,
    patch,
    foundAny ? 'gemini_search' : lead.contactOrigin ?? 'osm',
    groundingSources,
    note,
    remoteOnly
  );

  // Apply AI-verified ownership (0 extra API calls) unless the user manually overrode it
  const aiOwnershipType = cleanStr(parsed.ownershipType)?.toLowerCase();
  if (
    !lead.ownership?.manualOverride &&
    (aiOwnershipType === 'independent' ||
      aiOwnershipType === 'franchise_chain' ||
      aiOwnershipType === 'authorized_dealer')
  ) {
    const matchedBrand = cleanStr(parsed.matchedBrand);
    const reason =
      cleanStr(parsed.ownershipReason) || 'Verified via Gemini Google Search grounding';
    const label =
      aiOwnershipType === 'franchise_chain'
        ? 'Likely Franchise / Chain'
        : aiOwnershipType === 'authorized_dealer'
          ? 'Local Dealer (Brand Partner)'
          : 'Independent Local SMB';
    const decisionMakerNote =
      aiOwnershipType === 'franchise_chain'
        ? 'Confirm whether this outlet owner has permission for local WhatsApp/web campaigns or if approvals go through regional/HQ marketing.'
        : aiOwnershipType === 'authorized_dealer'
          ? 'Usually independently owned — owner typically has full authority to run local website, catalog, and WhatsApp lead automation.'
          : 'Direct owner decision-making — ideal fit for Biosphere Custom Website, WhatsApp AI, and workflow setup.';

    const rawConf = cleanStr(parsed.confidence)?.toLowerCase();
    const confidence: OwnershipInfo['confidence'] =
      rawConf === 'high' ? 'high' : rawConf === 'low' || rawConf === 'not_found' ? 'low' : 'medium';

    updated.ownership = {
      type: aiOwnershipType,
      label,
      confidence,
      matchedBrand,
      reason,
      decisionMakerNote,
      source: 'gemini_search',
    };
    if (updated.solution) {
      updated.solution = {
        ...updated.solution,
        connectPlan: buildConnectPlan(
          updated,
          updated.ownership,
          updated.solution.pitchHook,
          undefined,
          remoteOnly
        ),
      };
    }
  }

  return { lead: updated, foundAny, note };
}

export interface BatchEnrichOptions {
  apiKey: string;
  model: string;
  areaName: string;
  maxLeads: number;
  remoteOnly?: boolean;
  onLog: (level: 'info' | 'success' | 'warn' | 'error', message: string) => void;
  onProgress: (done: number, total: number, currentName: string) => void;
  onUpdated: (updatedLeads: AuditLead[]) => void;
}

export async function enrichMissingContactsBatch(
  allLeads: AuditLead[],
  options: BatchEnrichOptions,
  signal?: AbortSignal
): Promise<{ leads: AuditLead[]; enrichedCount: number; checkedCount: number }> {
  const leads = allLeads.map((l) => ({ ...l }));
  const missingIndices: number[] = [];

  for (let i = 0; i < leads.length; i++) {
    const l = leads[i];
    if (!l.phone && !l.email && !l.socials.whatsapp) {
      missingIndices.push(i);
    }
  }

  const targets = missingIndices.slice(0, Math.max(1, options.maxLeads));
  if (targets.length === 0) {
    options.onLog('info', 'Contact Scout: All leads already have a phone, WhatsApp, or email.');
    return { leads, enrichedCount: 0, checkedCount: 0 };
  }

  options.onLog(
    'info',
    `Contact Scout started via Gemini Google Search grounding for ${targets.length} lead(s) missing contact info.`
  );

  let enrichedCount = 0;
  for (let t = 0; t < targets.length; t++) {
    const idx = targets[t];
    const lead = leads[idx];
    options.onProgress(t, targets.length, lead.name);

    try {
      const result = await enrichSingleLeadWithGeminiSearch(
        lead,
        options.areaName,
        options.apiKey,
        options.model,
        signal,
        Boolean(options.remoteOnly)
      );
      leads[idx] = result.lead;
      if (result.foundAny) {
        enrichedCount++;
        options.onLog(
          'success',
          `Found contact for "${lead.name}": ${[
            result.lead.phone,
            result.lead.email,
            result.lead.website ? 'website' : '',
            result.lead.socials.instagram ? 'IG' : '',
            result.lead.socials.facebook ? 'FB' : '',
          ]
            .filter(Boolean)
            .join(' · ') || 'hours/owner'}`
        );
      } else {
        options.onLog('info', `No public phone/email verified for "${lead.name}".`);
      }
      options.onUpdated(leads.map((l) => ({ ...l })));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      const status = (err as { status?: number }).status;
      const msg = err instanceof Error ? err.message : String(err);
      if (status === 401 || status === 403) {
        throw new Error(`Gemini API rejected the key (HTTP ${status}). Verify your free API key.`);
      }
      options.onLog('warn', `Contact lookup skipped for "${lead.name}": ${msg}`);
      if (status === 429) {
        await sleepWithAbort(4500, signal);
      }
    }

    if (t < targets.length - 1) {
      await sleepWithAbort(ENRICH_DELAY_MS, signal);
    }
  }

  options.onProgress(targets.length, targets.length, 'Complete');
  options.onLog(
    'success',
    `Contact Scout complete: enriched ${enrichedCount} of ${targets.length} lead(s).`
  );
  return { leads, enrichedCount, checkedCount: targets.length };
}
