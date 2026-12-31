import { formatInr, TAXONOMY_BY_ID } from '../data/taxonomy';
import { buildConnectPlan, detectOwnership, hasRemoteContactInfo } from './ownershipAndConnect';
import type { AuditLead, ComplianceReport } from '../types/audit';

const HYPE_REPLACEMENTS: Array<{ regex: RegExp; replacement: string; label: string }> = [
  { regex: /\b100%\s*guaranteed\b/gi, replacement: 'designed to support', label: '100% guaranteed' },
  { regex: /\bguaranteed\s*\d+x\b/gi, replacement: 'built to improve', label: 'guaranteed Nx' },
  { regex: /\bguaranteed\b/gi, replacement: 'targeted', label: 'guaranteed' },
  { regex: /\bdouble your (?:revenue|income|sales|profit) overnight\b/gi, replacement: 'grow repeat local inquiries steadily', label: 'double overnight' },
  { regex: /\bovernight success\b/gi, replacement: 'gradual compounding growth', label: 'overnight success' },
  { regex: /\binstant viral\b/gi, replacement: 'shareable local reach', label: 'instant viral' },
  { regex: /\bunlimited (?:leads|customers|sales|profits)\b/gi, replacement: 'consistent qualified inquiries', label: 'unlimited leads/sales' },
  { regex: /\brisk[- ]free profits?\b/gi, replacement: 'measurable ROI tracking', label: 'risk-free profit' },
  { regex: /\b#1 on google\b/gi, replacement: 'stronger local Google Maps visibility', label: '#1 on Google' },
  { regex: /\b10x (?:roi|growth|revenue|sales)\b/gi, replacement: 'meaningful local growth', label: '10x claim' },
  { regex: /\bzero effort\b/gi, replacement: 'minimal daily staff effort', label: 'zero effort' },
  { regex: /\bmagic(?:al|ally)?\b/gi, replacement: 'automated', label: 'magic claim' },
];

function sanitizeText(
  input: string,
  fixesApplied: string[]
): { cleaned: string; replacements: number } {
  let cleaned = input;
  let replacements = 0;

  for (const rule of HYPE_REPLACEMENTS) {
    const matches = cleaned.match(rule.regex);
    if (matches && matches.length > 0) {
      replacements += matches.length;
      cleaned = cleaned.replace(rule.regex, rule.replacement);
      fixesApplied.push(`Softened exaggerated claim "${rule.label}"`);
    }
  }
  cleaned = cleaned.trim();
  if (cleaned.length > 0 && /^[a-z]/.test(cleaned) && /^[A-Z0-9]/.test(input.trim())) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return { cleaned, replacements };
}

const WALK_IN_PATTERNS: Array<{ regex: RegExp; replacement: string; label: string }> = [
  { regex: /\b(?:or\s+)?drop\s+by\s+in\s+person\b/gi, replacement: 'and follow up remotely', label: 'in-person drop-by' },
  { regex: /\b(?:and\s+)?pair\s+it\s+with\s+a\s+quick\s+map-pin\s+visit(?:\s+if\s+local)?\b/gi, replacement: 'and offer a quick 10-minute phone/WhatsApp walkthrough', label: 'map-pin visit' },
  { regex: /\b(?:or\s+)?visit\s+the\s+map\s+pin(?:\s+during\s+off-peak\s+hours)?\b/gi, replacement: 'via their listed contact channel', label: 'map-pin visit' },
  { regex: /\bwalk[- ]in(?:\s+visit)?\b/gi, replacement: 'remote outreach', label: 'walk-in suggestion' },
];

export interface StageBCOptions {
  canVisitShop?: boolean;
}

export interface StageBCSummary {
  leads: AuditLead[];
  approvedCount: number;
  flaggedCount: number;
  removedNoContactCount: number;
  totalClaimsSanitized: number;
  totalPricesAdjusted: number;
  franchisesCount: number;
  directContactCount: number;
  walkInOnlyCount: number;
}

export function runStageBC(
  inputLeads: AuditLead[],
  onLog?: (level: 'info' | 'success' | 'warn', message: string) => void,
  options: StageBCOptions = {}
): StageBCSummary {
  const canVisitShop = options.canVisitShop !== false;
  const remoteOnly = !canVisitShop;

  // In remote-only mode, strictly remove every shop that has NO reachable contact info
  let workingLeads = inputLeads;
  let removedNoContactCount = 0;

  if (remoteOnly) {
    const kept: AuditLead[] = [];
    for (const lead of inputLeads) {
      if (hasRemoteContactInfo(lead)) {
        kept.push(lead);
      } else {
        removedNoContactCount++;
      }
    }
    workingLeads = kept;
    onLog?.(
      removedNoContactCount > 0 ? 'warn' : 'info',
      `Stage B-C Remote-Only Mode: removed ${removedNoContactCount} shop(s) with no phone/WhatsApp/email/social/website. Refining ${workingLeads.length} reachable shop(s).`
    );
  }

  const architected = workingLeads.filter((l) => Boolean(l.solution)).length;
  onLog?.(
    'info',
    `Stage B-C Compliance Checker started on ${architected} architected leads (claims, INR, franchise & ${remoteOnly ? 'remote-only ' : ''}contact check).`
  );

  let approvedCount = 0;
  let flaggedCount = 0;
  let totalClaimsSanitized = 0;
  let totalPricesAdjusted = 0;
  let franchisesCount = 0;
  let directContactCount = 0;
  let walkInOnlyCount = 0;

  const checkedLeads = workingLeads.map((lead) => {
    if (!lead.solution) return lead;

    const cat = TAXONOMY_BY_ID[lead.categoryId];
    const fixesApplied: string[] = [];
    const notes: string[] = [];
    let claimsSanitized = 0;
    let pricingAdjusted = false;

    const revClean = sanitizeText(lead.solution.revenueMechanism, fixesApplied);
    claimsSanitized += revClean.replacements;

    const hookClean = sanitizeText(lead.solution.pitchHook, fixesApplied);
    claimsSanitized += hookClean.replacements;

    const cleanDeliverables = lead.solution.deliverables.map((d) => {
      const r = sanitizeText(d, fixesApplied);
      claimsSanitized += r.replacements;
      return r.cleaned;
    });

    const cleanSteps = lead.solution.howItWorks.map((s) => {
      const r = sanitizeText(s, fixesApplied);
      claimsSanitized += r.replacements;
      return r.cleaned;
    });

    const cleanGaps = lead.solution.digitalGaps.map((g) => {
      const r = sanitizeText(g, fixesApplied);
      claimsSanitized += r.replacements;
      return r.cleaned;
    });

    // Franchise / ownership check (preserve manual override or AI-verified result; re-run strict rules otherwise)
    const ownership =
      lead.ownership?.manualOverride || lead.ownership?.source === 'gemini_search'
        ? lead.ownership
        : detectOwnership(lead.rawTags, lead.name, lead.categoryId);
    if (ownership.type === 'franchise_chain') {
      franchisesCount++;
      notes.push(
        `Franchise check: Likely franchise/chain (${ownership.matchedBrand ?? 'brand tag'}) — verify local decision authority.`
      );
    } else if (ownership.type === 'authorized_dealer') {
      notes.push(
        `Ownership check: Local dealer (${ownership.matchedBrand ?? 'partner brand'}) — typically independent owner.`
      );
    }

    // Contact info & "How to Connect" verification
    const rawHowToConnect = lead.solution.connectPlan?.howToConnect;
    const howToClean = rawHowToConnect
      ? sanitizeText(rawHowToConnect, fixesApplied)
      : { cleaned: '', replacements: 0 };
    claimsSanitized += howToClean.replacements;

    // Guard against hallucinated phone/email in howToConnect when lead actually lacks them
    let verifiedHowToConnect = howToClean.cleaned;
    if (
      verifiedHowToConnect &&
      !lead.phone &&
      !lead.socials.whatsapp &&
      /\b(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/.test(verifiedHowToConnect)
    ) {
      verifiedHowToConnect = '';
      fixesApplied.push('Removed unverified phone number from outreach instructions');
    }
    if (
      verifiedHowToConnect &&
      !lead.email &&
      /\b[^\s@]+@[^\s@]+\.[^\s@]{2,}\b/.test(verifiedHowToConnect)
    ) {
      verifiedHowToConnect = '';
      fixesApplied.push('Removed unverified email address from outreach instructions');
    }

    // In remote-only mode, strip walk-in wording so outreach stays 100% remote
    if (remoteOnly && verifiedHowToConnect) {
      for (const rule of WALK_IN_PATTERNS) {
        const next = verifiedHowToConnect.replace(rule.regex, rule.replacement);
        if (next !== verifiedHowToConnect) {
          verifiedHowToConnect = next;
          fixesApplied.push(`Refined for remote-only outreach (removed ${rule.label})`);
        }
      }
      verifiedHowToConnect = verifiedHowToConnect.trim();
    }

    const connectPlan = buildConnectPlan(
      lead,
      ownership,
      hookClean.cleaned,
      verifiedHowToConnect || undefined,
      remoteOnly
    );

    if (connectPlan.hasDirectRemoteContact) directContactCount++;
    else walkInOnlyCount++;

    // INR Pricing consistency verification
    let setupFeeInr = Math.round(lead.solution.pricing.setupFeeInr);
    let monthlyRetainerInr = Math.round(lead.solution.pricing.monthlyRetainerInr);

    if (!Number.isFinite(setupFeeInr) || setupFeeInr < cat.pricingBand.setupMin) {
      setupFeeInr = cat.pricingBand.setupMin;
      pricingAdjusted = true;
      fixesApplied.push(`Setup fee floored to ${formatInr(setupFeeInr)} (${cat.shortName} band)`);
    } else if (setupFeeInr > cat.pricingBand.setupMax) {
      setupFeeInr = cat.pricingBand.setupMax;
      pricingAdjusted = true;
      fixesApplied.push(`Setup fee capped to ${formatInr(setupFeeInr)} (${cat.shortName} band)`);
    }

    if (!Number.isFinite(monthlyRetainerInr) || monthlyRetainerInr < cat.pricingBand.monthlyMin) {
      monthlyRetainerInr = cat.pricingBand.monthlyMin;
      pricingAdjusted = true;
      fixesApplied.push(`Monthly retainer floored to ${formatInr(monthlyRetainerInr)}`);
    } else if (monthlyRetainerInr > cat.pricingBand.monthlyMax) {
      monthlyRetainerInr = cat.pricingBand.monthlyMax;
      pricingAdjusted = true;
      fixesApplied.push(`Monthly retainer capped to ${formatInr(monthlyRetainerInr)}`);
    }

    setupFeeInr = Math.round(setupFeeInr / 100) * 100;
    monthlyRetainerInr = Math.round(monthlyRetainerInr / 100) * 100;

    // Completeness check
    const hasCoreFields =
      cleanGaps.length >= 1 &&
      cleanDeliverables.length >= 1 &&
      revClean.cleaned.length >= 15 &&
      cleanSteps.length >= 2 &&
      connectPlan.channels.length >= 1 &&
      (!remoteOnly || connectPlan.hasDirectRemoteContact);

    if (claimsSanitized === 0 && !pricingAdjusted && hasCoreFields) {
      notes.unshift(
        remoteOnly
          ? 'Remote-only verified · Claims clean · INR verified · Direct contact confirmed.'
          : 'Claims clean · INR verified · Contact & connect plan verified.'
      );
    } else {
      if (claimsSanitized > 0) notes.unshift(`Sanitized ${claimsSanitized} overstated phrasing item(s).`);
      if (pricingAdjusted) notes.unshift('Adjusted INR estimate to realistic SMB tier band.');
      if (!hasCoreFields) notes.unshift('Missing one or more required solution sections.');
    }

    if (!connectPlan.hasDirectRemoteContact) {
      notes.push('No remote contact listed — walk-in map pin recommended.');
    } else {
      notes.push(`Best connect: ${connectPlan.bestChannel} (${connectPlan.channels.length} channel(s)).`);
    }

    const status: ComplianceReport['status'] = hasCoreFields ? 'B_C_APPROVED' : 'B_C_FLAGGED';
    if (status === 'B_C_APPROVED') approvedCount++;
    else flaggedCount++;

    totalClaimsSanitized += claimsSanitized;
    if (pricingAdjusted) totalPricesAdjusted++;

    const compliance: ComplianceReport = {
      status,
      checkedAt: new Date().toISOString(),
      claimsSanitized,
      pricingAdjusted,
      franchiseChecked: true,
      connectChecked: true,
      contactChannelCount: connectPlan.channels.length,
      fixesApplied,
      notes,
    };

    return {
      ...lead,
      ownership,
      status,
      solution: {
        ...lead.solution,
        digitalGaps: cleanGaps,
        deliverables: cleanDeliverables,
        revenueMechanism: revClean.cleaned,
        howItWorks: cleanSteps,
        pitchHook: hookClean.cleaned,
        connectPlan,
        pricing: {
          ...lead.solution.pricing,
          setupFeeInr,
          monthlyRetainerInr,
          rangeLabel: `${formatInr(setupFeeInr)} setup + ${formatInr(monthlyRetainerInr)}/mo`,
          tier: cat.pricingBand.tier,
        },
      },
      compliance,
    };
  });

  onLog?.(
    'success',
    remoteOnly
      ? `Stage B-C complete (Remote-Only): ${approvedCount} reachable leads approved · ${removedNoContactCount} removed (no contact info) · ${franchisesCount} franchise/chain.`
      : `Stage B-C complete: ${approvedCount} B_C_APPROVED · ${franchisesCount} franchise/chain · ${directContactCount} direct contact / ${walkInOnlyCount} walk-in only · ${totalClaimsSanitized} claims softened.`
  );

  return {
    leads: checkedLeads,
    approvedCount,
    flaggedCount,
    removedNoContactCount,
    totalClaimsSanitized,
    totalPricesAdjusted,
    franchisesCount,
    directContactCount,
    walkInOnlyCount,
  };
}
