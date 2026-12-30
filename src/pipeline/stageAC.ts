import { SMB_TAXONOMY, TAXONOMY_BY_ID } from '../data/taxonomy';
import { detectOwnership } from './ownershipAndConnect';
import type {
  AuditLead,
  DigitalSignals,
  DuplicateMergeRecord,
  RawOsmElement,
  SocialLinks,
  StrippedRecord,
} from '../types/audit';

const NOISE_AMENITIES = new Set([
  'atm',
  'bank',
  'post_office',
  'post_box',
  'police',
  'fire_station',
  'townhall',
  'courthouse',
  'prison',
  'embassy',
  'toilets',
  'drinking_water',
  'water_point',
  'bench',
  'waste_basket',
  'recycling',
  'parking',
  'bicycle_parking',
  'fuel',
  'place_of_worship',
  'grave_yard',
  'community_centre',
  'library',
  'public_building',
]);

const NOISE_OFFICES = new Set([
  'government',
  'administrative',
  'association',
  'ngo',
  'political_party',
  'religion',
  'quango',
]);

const NOISE_NAME_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\batm\b/i, reason: 'ATM kiosk (non-SMB)' },
  { regex: /\bpost office\b|\bsub post\b|\bbranch post\b|\bpostal\b/i, reason: 'Postal/government facility' },
  { regex: /\bpanchayat\b|\bblock development\b|\bbdo office\b|\bmunicipal\b|\bcollectorate\b|\btreasury\b/i, reason: 'Government administrative office' },
  { regex: /\bpolice station\b|\bthana\b|\btraffic guard\b|\bpolice outpost\b/i, reason: 'Law enforcement facility' },
  { regex: /\bfire station\b|\bfire brigade\b/i, reason: 'Emergency government service' },
  { regex: /\belectricity board\b|\bwbsedcl\b|\bcesc office\b|\bsubstation\b|\bbsnl exchange\b/i, reason: 'Public utility office' },
  { regex: /\brailway station\b|\bbus stand\b|\bplatform\b/i, reason: 'Public transit infrastructure' },
  { regex: /\bgovt\b|\bgovernment\b|\bprimary health centre\b|\bphc\b/i, reason: 'Government-run office/institution' },
  { regex: /\btemple\b|\bmosque\b|\bmasjid\b|\bchurch\b|\bmandir\b|\bgurudwara\b|\bdargah\b/i, reason: 'Religious place (non-SMB)' },
];

function getCoords(el: RawOsmElement): { lat: number; lon: number } | null {
  if (typeof el.lat === 'number' && typeof el.lon === 'number') {
    return { lat: el.lat, lon: el.lon };
  }
  if (el.center && typeof el.center.lat === 'number' && typeof el.center.lon === 'number') {
    return { lat: el.center.lat, lon: el.center.lon };
  }
  return null;
}

function summarizeTags(tags: Record<string, string>): string {
  const keys = ['amenity', 'shop', 'healthcare', 'craft', 'office', 'tourism', 'leisure'];
  const parts = keys.filter((k) => tags[k]).map((k) => `${k}=${tags[k]}`);
  return parts.slice(0, 3).join(', ') || 'untyped';
}

function detectNoiseReason(tags: Record<string, string>, name: string): string | null {
  const amenity = (tags.amenity ?? '').toLowerCase();
  const office = (tags.office ?? '').toLowerCase();

  if (NOISE_AMENITIES.has(amenity)) {
    return `Excluded amenity=${amenity} (non-SMB)`;
  }
  if (NOISE_OFFICES.has(office)) {
    return `Excluded office=${office} (non-SMB)`;
  }
  if (tags.highway || tags.railway) {
    return 'Transit/highway element (non-SMB)';
  }
  if (!name || name.trim().length < 2) {
    return 'Unnamed OSM feature';
  }
  if (/^(shop|store|unnamed|building|office|clinic)$/i.test(name.trim())) {
    return 'Generic placeholder name';
  }

  for (const rule of NOISE_NAME_PATTERNS) {
    if (rule.regex.test(name)) {
      // Allow private banks only if explicitly an insurance/finance agent, otherwise skip public banks
      return rule.reason;
    }
  }

  // Strip pure bank branches unless marked as finance/microfinance/BC point
  if (
    /\b(state bank|sbi|hdfc bank|icici bank|axis bank|pnb|bank of baroda|bank of india|canara bank|union bank|uco bank|indian bank)\b/i.test(
      name
    ) &&
    !/\b(bc point|csp|mini bank|correspondent|atm)\b/i.test(name)
  ) {
    return 'National/commercial bank branch (non-SMB)';
  }

  return null;
}

function normalizeSinglePhone(raw: string): string | undefined {
  const cleaned = raw.trim();
  if (!cleaned) return undefined;
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits[1])) {
    const local = digits.slice(1);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits[2])) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits;
  }
  if (digits.length >= 7 && digits.length <= 15) {
    return cleaned;
  }
  return undefined;
}

export function normalizePhone(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const parts = raw.split(/[;/,]/).map((p) => normalizeSinglePhone(p)).filter((p): p is string => Boolean(p));
  if (parts.length === 0) return undefined;
  // Prefer mobile (+91 9/8/7/6...) when multiple numbers are listed so WhatsApp + Call both work
  const mobile = parts.find((p) => /^\+91 [6-9]/.test(p));
  return mobile ?? parts[0];
}

export function normalizeEmail(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const first = raw.split(/[;,]/)[0]?.trim().toLowerCase();
  if (!first || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(first)) return undefined;
  return first;
}

export function normalizeUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 4) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^www\./i.test(trimmed) || /^[a-z0-9-]+\.[a-z]{2,}/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return undefined;
}

export function isSocialOnlyUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /(facebook\.com|fb\.com|instagram\.com|wa\.me|whatsapp\.com|t\.me|linktr\.ee)/i.test(url);
}

function extractSocials(tags: Record<string, string>, website: string | undefined): SocialLinks {
  const socials: SocialLinks = {};
  const ig = tags['contact:instagram'] || tags.instagram;
  const fb = tags['contact:facebook'] || tags.facebook || tags['contact:fb'];
  const wa = tags['contact:whatsapp'] || tags.whatsapp || tags['phone:whatsapp'];

  if (ig) socials.instagram = ig.trim();
  if (fb) socials.facebook = fb.trim();
  if (wa) socials.whatsapp = normalizePhone(wa) ?? wa.trim();

  if (website) {
    if (/instagram\.com/i.test(website) && !socials.instagram) socials.instagram = website;
    if (/(facebook\.com|fb\.com)/i.test(website) && !socials.facebook) socials.facebook = website;
    if (/(wa\.me|whatsapp\.com)/i.test(website) && !socials.whatsapp) socials.whatsapp = website;
  }
  return socials;
}

function buildAddress(tags: Record<string, string>, fallbackArea: string): string {
  const parts = [
    [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(', '),
    tags['addr:neighbourhood'],
    tags['addr:suburb'],
    tags['addr:hamlet'],
    tags['addr:village'],
    tags['addr:town'],
    tags['addr:city'],
    tags['addr:district'],
    tags['addr:state'],
    tags['addr:postcode'],
  ]
    .map((p) => (p ?? '').trim())
    .filter(Boolean);

  if (parts.length > 0) {
    return [...new Set(parts)].join(', ');
  }
  if (tags['addr:full']) return tags['addr:full'].trim();
  return fallbackArea ? `Near ${fallbackArea}` : 'Local area (coordinates recorded)';
}

export function computeDigitalSignals(
  website: string | undefined,
  socials: SocialLinks,
  phone: string | undefined,
  email: string | undefined,
  openingHours: string | undefined
): DigitalSignals {
  const hasWebsite = Boolean(website);
  const hasStandaloneWebsite = Boolean(website && !isSocialOnlyUrl(website));
  const hasWhatsApp = Boolean(socials.whatsapp);
  const hasSocial = Boolean(socials.instagram || socials.facebook);
  const hasPhone = Boolean(phone);
  const hasEmail = Boolean(email);
  const hasOpeningHours = Boolean(openingHours);

  let score = 0;
  if (hasStandaloneWebsite) score += 35;
  else if (hasWebsite) score += 10;
  if (hasWhatsApp) score += 25;
  if (hasSocial) score += 12;
  if (hasPhone) score += 12;
  if (hasEmail) score += 8;
  if (hasOpeningHours) score += 8;

  return {
    hasWebsite,
    hasStandaloneWebsite,
    hasWhatsApp,
    hasSocial,
    hasPhone,
    hasEmail,
    hasOpeningHours,
    digitalScore: Math.min(100, score),
  };
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeNameForDedup(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(the|pvt|ltd|private|limited|llp|co|store|stores|shop|centre|center)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length >= 5 && b.length >= 5 && (a.includes(b) || b.includes(a))) {
    return 0.88;
  }
  const setA = new Set(a.split(' ').filter((w) => w.length > 1));
  const setB = new Set(b.split(' ').filter((w) => w.length > 1));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) if (setB.has(w)) intersection++;
  return intersection / (setA.size + setB.size - intersection);
}

export function classifyBusiness(
  tags: Record<string, string>,
  name: string
): {
  categoryId: number;
  categoryName: string;
  subcategory: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
} {
  const lowerName = ` ${name.toLowerCase()} `;
  const tagText = Object.entries(tags)
    .filter(([k]) => ['description', 'cuisine', 'brand', 'healthcare:speciality', 'craft'].includes(k))
    .map(([, v]) => v.toLowerCase())
    .join(' ');
  const haystack = `${lowerName} ${tagText}`;

  let bestScore = 0;
  let bestCatId = 10; // Fallback default: Professional & Business Services (strictly 1..20)
  let bestSub = TAXONOMY_BY_ID[10].defaultSubcategory;
  let bestReason = 'Fallback general SMB match';

  for (const cat of SMB_TAXONOMY) {
    for (const matcher of cat.osmMatchers) {
      const val = (tags[matcher.key] ?? '').toLowerCase();
      if (!val) continue;
      const splitVals = val.split(/[;,]/).map((s) => s.trim());
      if (matcher.values.some((mv) => splitVals.includes(mv))) {
        const w = matcher.weight ?? 10;
        if (w > bestScore) {
          bestScore = w;
          bestCatId = cat.id;
          bestSub = matcher.subcategory;
          bestReason = `OSM tag ${matcher.key}=${val}`;
        }
      }
    }

    for (const km of cat.keywordMatchers) {
      for (const kw of km.keywords) {
        if (haystack.includes(kw)) {
          const w = (km.weight ?? 9) + (kw.length > 7 ? 0.5 : 0);
          if (w > bestScore) {
            bestScore = w;
            bestCatId = cat.id;
            bestSub = km.subcategory;
            bestReason = `Keyword "${kw.trim()}"`;
          }
        }
      }
    }
  }

  // Last-resort shop/office/amenity sanity fallback so nothing is ever uncategorized
  if (bestScore === 0) {
    if (tags.shop) {
      bestCatId = 2;
      bestSub = 'Grocery Stores';
      bestReason = `Generic shop=${tags.shop}`;
      bestScore = 3;
    } else if (tags.amenity) {
      bestCatId = 1;
      bestSub = 'Restaurants';
      bestReason = `Generic amenity=${tags.amenity}`;
      bestScore = 3;
    } else if (tags.office) {
      bestCatId = 10;
      bestSub = 'Business Consultants';
      bestReason = `Generic office=${tags.office}`;
      bestScore = 3;
    } else if (tags.tourism) {
      bestCatId = 13;
      bestSub = 'Hotels';
      bestReason = `Generic tourism=${tags.tourism}`;
      bestScore = 3;
    }
  }

  const cat = TAXONOMY_BY_ID[bestCatId];
  const confidence: 'high' | 'medium' | 'low' =
    bestScore >= 10 ? 'high' : bestScore >= 6 ? 'medium' : 'low';

  return {
    categoryId: cat.id,
    categoryName: cat.name,
    subcategory: bestSub,
    confidence,
    reason: bestReason,
  };
}

export interface StageACResult {
  leads: AuditLead[];
  strippedRecords: StrippedRecord[];
  mergedDuplicates: DuplicateMergeRecord[];
}

export function runStageAC(
  rawElements: RawOsmElement[],
  fallbackArea: string,
  onLog?: (level: 'info' | 'success' | 'warn', message: string) => void
): StageACResult {
  onLog?.('info', `Stage A-C Auditor started on ${rawElements.length} raw OSM elements.`);

  const strippedRecords: StrippedRecord[] = [];
  const mergedDuplicates: DuplicateMergeRecord[] = [];
  const keptLeads: AuditLead[] = [];

  for (const el of rawElements) {
    const tags = el.tags ?? {};
    const name = (tags.name || tags['name:en'] || tags.brand || '').trim();
    const osmRef = `${el.type}/${el.id}`;
    const coords = getCoords(el);

    if (!coords) {
      strippedRecords.push({
        id: `strip-${el.type}-${el.id}`,
        name: name || '(unnamed)',
        osmRef,
        reason: 'Missing lat/lon coordinates',
        tagsSummary: summarizeTags(tags),
      });
      continue;
    }

    const noiseReason = detectNoiseReason(tags, name);
    if (noiseReason) {
      strippedRecords.push({
        id: `strip-${el.type}-${el.id}`,
        name: name || '(unnamed)',
        osmRef,
        reason: noiseReason,
        tagsSummary: summarizeTags(tags),
      });
      continue;
    }

    const phone = normalizePhone(
      tags['contact:phone'] ||
        tags.phone ||
        tags['contact:mobile'] ||
        tags.mobile ||
        tags['phone:mobile'] ||
        tags['contact:telephone'] ||
        tags.telephone
    );
    const email = normalizeEmail(tags['contact:email'] || tags.email);
    const website = normalizeUrl(
      tags['contact:website'] ||
        tags.website ||
        tags.url ||
        tags['contact:url'] ||
        tags['website:menu'] ||
        tags['brand:website'] ||
        tags['operator:website']
    );
    const ownerName = (tags['contact:person'] || tags.owner || '').trim() || undefined;
    const socials = extractSocials(tags, website);
    const address = buildAddress(tags, fallbackArea);
    const openingHours = tags.opening_hours?.trim() || undefined;
    const normName = normalizeNameForDedup(name);

    // Check proximity + name deduplication (within 55m, similarity >= 0.78)
    let matchedIdx = -1;
    let matchedDist = 0;
    let matchedSim = 0;

    for (let i = 0; i < keptLeads.length; i++) {
      const existing = keptLeads[i];
      const dist = haversineMeters(coords.lat, coords.lon, existing.lat, existing.lon);
      if (dist > 60) continue;
      const existingNorm = normalizeNameForDedup(existing.name);
      const sim = tokenSimilarity(normName, existingNorm);
      if (sim >= 0.78 || (dist < 18 && sim >= 0.6)) {
        matchedIdx = i;
        matchedDist = dist;
        matchedSim = sim;
        break;
      }
    }

    if (matchedIdx >= 0) {
      const target = keptLeads[matchedIdx];
      target.osmIds.push(osmRef);
      target.mergedCount += 1;
      if (!target.phone && phone) target.phone = phone;
      if (!target.email && email) target.email = email;
      if (!target.website && website) target.website = website;
      if (!target.ownerName && ownerName) target.ownerName = ownerName;
      if (!target.socials.instagram && socials.instagram) target.socials.instagram = socials.instagram;
      if (!target.socials.facebook && socials.facebook) target.socials.facebook = socials.facebook;
      if (!target.socials.whatsapp && socials.whatsapp) target.socials.whatsapp = socials.whatsapp;
      if (!target.openingHours && openingHours) target.openingHours = openingHours;
      if (target.address.startsWith('Near ') && !address.startsWith('Near ')) {
        target.address = address;
      }
      target.rawTags = { ...tags, ...target.rawTags };
      target.digitalSignals = computeDigitalSignals(
        target.website,
        target.socials,
        target.phone,
        target.email,
        target.openingHours
      );

      mergedDuplicates.push({
        keptId: target.id,
        keptName: target.name,
        mergedOsmRef: osmRef,
        mergedName: name,
        distanceMeters: Math.round(matchedDist),
        similarity: Number(matchedSim.toFixed(2)),
      });
      continue;
    }

    const classification = classifyBusiness(tags, name);
    const ownership = detectOwnership(tags, name, classification.categoryId);
    const digitalSignals = computeDigitalSignals(website, socials, phone, email, openingHours);

    keptLeads.push({
      id: `lead-${el.type[0]}${el.id}`,
      osmIds: [osmRef],
      name,
      categoryId: classification.categoryId,
      categoryName: classification.categoryName,
      subcategory: classification.subcategory,
      classificationConfidence: classification.confidence,
      classificationReason: classification.reason,
      ownership,
      ownerName,
      contactOrigin: 'osm',
      lat: coords.lat,
      lon: coords.lon,
      address,
      phone,
      email,
      website,
      socials,
      openingHours,
      rawTags: tags,
      digitalSignals,
      status: 'A_C_APPROVED',
      mergedCount: 0,
    });
  }

  // Sort leads by Category ID (1..20), then lowest digital score first (best opportunities on top!)
  keptLeads.sort((a, b) => {
    if (a.categoryId !== b.categoryId) return a.categoryId - b.categoryId;
    if (a.digitalSignals.digitalScore !== b.digitalSignals.digitalScore) {
      return a.digitalSignals.digitalScore - b.digitalSignals.digitalScore;
    }
    return a.name.localeCompare(b.name);
  });

  onLog?.(
    'success',
    `Stage A-C complete: ${keptLeads.length} A_C_APPROVED SMBs · ${strippedRecords.length} noise stripped · ${mergedDuplicates.length} duplicates merged.`
  );

  return {
    leads: keptLeads,
    strippedRecords,
    mergedDuplicates,
  };
}
