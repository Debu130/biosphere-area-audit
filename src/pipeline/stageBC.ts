import { formatInr, TAXONOMY_BY_ID } from '../data/taxonomy';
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

export interface StageBCSummary {
  leads: AuditLead[];
  approvedCount: number;
  flaggedCount: number;
  totalClaimsSanitized: number;
  totalPricesAdjusted: number;
}

export function runStageBC(
  inputLeads: AuditLead[],
  onLog?: (level: 'info' | 'success' | 'warn', message: string) => void
): StageBCSummary {
  const architected = inputLeads.filter((l) => Boolean(l.solution)).length;
  onLog?.('info', `Stage B-C Compliance Checker started on ${architected} architected leads.`);

  let approvedCount = 0;
  let flaggedCount = 0;
  let totalClaimsSanitized = 0;
  let totalPricesAdjusted = 0;

  const checkedLeads = inputLeads.map((lead) => {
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

    // Round cleanly to nearest ₹100
    setupFeeInr = Math.round(setupFeeInr / 100) * 100;
    monthlyRetainerInr = Math.round(monthlyRetainerInr / 100) * 100;

    // Completeness check
    const hasCoreFields =
      cleanGaps.length >= 1 &&
      cleanDeliverables.length >= 1 &&
      revClean.cleaned.length >= 15 &&
      cleanSteps.length >= 2;

    if (claimsSanitized === 0 && !pricingAdjusted && hasCoreFields) {
      notes.push('No exaggerated claims detected; INR quote verified within category band.');
    } else {
      if (claimsSanitized > 0) notes.push(`Sanitized ${claimsSanitized} overstated phrasing item(s).`);
      if (pricingAdjusted) notes.push('Adjusted INR estimate to match realistic SMB tier band.');
      if (!hasCoreFields) notes.push('Missing one or more required solution sections.');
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
      fixesApplied,
      notes,
    };

    return {
      ...lead,
      status,
      solution: {
        ...lead.solution,
        digitalGaps: cleanGaps,
        deliverables: cleanDeliverables,
        revenueMechanism: revClean.cleaned,
        howItWorks: cleanSteps,
        pitchHook: hookClean.cleaned,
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
    `Stage B-C complete: ${approvedCount} B_C_APPROVED · ${flaggedCount} flagged · ${totalClaimsSanitized} claims softened · ${totalPricesAdjusted} INR quotes calibrated.`
  );

  return {
    leads: checkedLeads,
    approvedCount,
    flaggedCount,
    totalClaimsSanitized,
    totalPricesAdjusted,
  };
}
