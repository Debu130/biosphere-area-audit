import type { AuditLead, ConnectChannel, ConnectPlan, LookupLink, OwnershipInfo } from '../types/audit';

// Strict Indian & global franchise/chain brand rules with category guards
// Ambiguous names (e.g., "Bandhan", "Reliance", "Titan", "Apollo", "LIC") ONLY trigger inside their matching category.
interface BrandRule {
  name: string;
  regex: RegExp;
  kind: 'franchise_chain' | 'authorized_dealer';
  allowedCategories?: number[];
}

const FRANCHISE_BRANDS: BrandRule[] = [
  // Food & Beverage chains (Cat 1)
  { name: "Domino's Pizza", regex: /\bdomino'?s\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Pizza Hut', regex: /\bpizza hut\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'KFC', regex: /\bkfc\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: "McDonald's", regex: /\bmcdonald'?s\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Burger King', regex: /\bburger king\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Subway', regex: /\bsubway\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Baskin Robbins', regex: /\bbaskin\s*robbins\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Mio Amore', regex: /\bmio amore\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Monginis', regex: /\bmonginis\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Café Coffee Day', regex: /\b(cafe coffee day|ccd)\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Starbucks', regex: /\bstarbucks\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Wow! Momo', regex: /\bwow!?\s*momo\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Arsalan', regex: /\barsalan\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Keventer', regex: /\bkeventers?\b/i, kind: 'franchise_chain', allowedCategories: [1] },
  { name: 'Amul', regex: /\bamul\b/i, kind: 'franchise_chain', allowedCategories: [1, 2] },
  { name: 'Mother Dairy', regex: /\bmother dairy\b/i, kind: 'franchise_chain', allowedCategories: [1, 2] },
  // Grocery & Retail chains (Cat 2, 3, 7, 19)
  {
    name: 'Reliance',
    regex: /\breliance\s+(smart|fresh|digital|trends|mart|jewels|retail|footprint|market|jiomart)\b/i,
    kind: 'franchise_chain',
    allowedCategories: [2, 3, 7, 19],
  },
  { name: "Spencer's", regex: /\bspencer'?s\b/i, kind: 'franchise_chain', allowedCategories: [2] },
  { name: 'DMart', regex: /\bd-?mart\b/i, kind: 'franchise_chain', allowedCategories: [2, 3] },
  { name: 'More Supermarket', regex: /\bmore\s+(supermarket|megastore|retail)\b/i, kind: 'franchise_chain', allowedCategories: [2] },
  { name: 'Smart Bazaar', regex: /\bsmart bazaar\b/i, kind: 'franchise_chain', allowedCategories: [2] },
  { name: 'Zudio', regex: /\bzudio\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Pantaloons', regex: /\bpantaloons\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Max Fashion', regex: /\bmax fashion\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Bata', regex: /\bbata\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: "Khadim's", regex: /\bkhadim'?s?\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Sreeleathers', regex: /\bsreeleathers\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Lenskart', regex: /\blenskart\b/i, kind: 'franchise_chain', allowedCategories: [3, 5] },
  { name: 'Tanishq', regex: /\btanishq\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Kalyan Jewellers', regex: /\bkalyan jewellers\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Senco Gold', regex: /\bsenco gold\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Titan', regex: /\btitan\s*(world|eye|eyeplus|showroom|watches)\b|\btitan\b/i, kind: 'franchise_chain', allowedCategories: [3, 5] },
  { name: 'Raymond', regex: /\braymond\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  { name: 'Manyavar', regex: /\bmanyavar\b/i, kind: 'franchise_chain', allowedCategories: [3] },
  // Beauty & Wellness (Cat 4, 12)
  { name: 'Lakmé Salon', regex: /\blakm[eé]\s*(salon|studio|beauty)?\b/i, kind: 'franchise_chain', allowedCategories: [4] },
  { name: 'Jawed Habib', regex: /\bjawed habib\b/i, kind: 'franchise_chain', allowedCategories: [4] },
  { name: 'VLCC', regex: /\bvlcc\b/i, kind: 'franchise_chain', allowedCategories: [4] },
  { name: 'Naturals Salon', regex: /\bnaturals\s+(salon|unisex)\b/i, kind: 'franchise_chain', allowedCategories: [4] },
  { name: "Gold's Gym", regex: /\bgold'?s gym\b/i, kind: 'franchise_chain', allowedCategories: [12] },
  { name: 'Anytime Fitness', regex: /\banytime fitness\b/i, kind: 'franchise_chain', allowedCategories: [12] },
  // Healthcare & Diagnostics (Cat 5) and Apollo Tyres (Cat 9)
  { name: 'Apollo Pharmacy / Clinic', regex: /\bapollo\s+(pharmacy|clinic|diagnostics|hospital|dental|sugar|spectacle)\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'Apollo Tyres', regex: /\bapollo\s+tyres?\b/i, kind: 'franchise_chain', allowedCategories: [9] },
  { name: 'MedPlus', regex: /\bmedplus\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'Dr Lal PathLabs', regex: /\b(dr\.?\s*)?lal path\s*labs?\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'Thyrocare', regex: /\bthyrocare\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'SRL / Agilus Diagnostics', regex: /\b(srl|agilus)\s*diag/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'Frank Ross', regex: /\bfrank ross\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  { name: 'Suraksha Diagnostics', regex: /\bsuraksha\s*(diag|path|lab|clinic)\b/i, kind: 'franchise_chain', allowedCategories: [5] },
  // Education (Cat 6)
  { name: 'Kidzee', regex: /\bkidzee\b/i, kind: 'franchise_chain', allowedCategories: [6] },
  { name: 'EuroKids', regex: /\beurokids\b/i, kind: 'franchise_chain', allowedCategories: [6] },
  { name: 'NIIT', regex: /\bniit\b/i, kind: 'franchise_chain', allowedCategories: [6] },
  { name: 'Aptech', regex: /\baptech\b/i, kind: 'franchise_chain', allowedCategories: [6] },
  { name: 'Allen Career', regex: /\ballen\s+(career|coaching|institute)\b/i, kind: 'franchise_chain', allowedCategories: [6] },
  // Finance / Insurance / Couriers / Laundry (Cat 15, 18)
  { name: 'Muthoot Finance', regex: /\bmuthoot\b/i, kind: 'franchise_chain', allowedCategories: [18] },
  { name: 'Manappuram Finance', regex: /\bmanappuram\b/i, kind: 'franchise_chain', allowedCategories: [18] },
  { name: 'Bandhan Bank', regex: /\bbandhan\s*(bank|finance|branch|office|microfinance)?\b/i, kind: 'franchise_chain', allowedCategories: [18] },
  { name: 'LIC', regex: /\blic\b/i, kind: 'franchise_chain', allowedCategories: [18] },
  { name: 'Star Health', regex: /\bstar health\b/i, kind: 'franchise_chain', allowedCategories: [18] },
  { name: 'DTDC', regex: /\bdtdc\b/i, kind: 'franchise_chain', allowedCategories: [15] },
  { name: 'Blue Dart', regex: /\bblue\s*dart\b/i, kind: 'franchise_chain', allowedCategories: [15] },
  { name: 'Delhivery', regex: /\bdelhivery\b/i, kind: 'franchise_chain', allowedCategories: [15] },
  { name: 'Tumbledry', regex: /\btumbledry\b/i, kind: 'franchise_chain', allowedCategories: [15] },
  // Authorized Dealers / Branded Retail Partners
  { name: 'Asian Paints', regex: /\basian paints\b/i, kind: 'authorized_dealer', allowedCategories: [8, 11, 19] },
  { name: 'Berger Paints', regex: /\bberger\s*(paints)?\b/i, kind: 'authorized_dealer', allowedCategories: [8, 11, 19] },
  { name: 'UltraTech Cement', regex: /\bultratech\b/i, kind: 'authorized_dealer', allowedCategories: [11, 19] },
  { name: 'Ambuja Cement', regex: /\bambuja\b/i, kind: 'authorized_dealer', allowedCategories: [11, 19] },
  { name: 'Tata Tiscon', regex: /\btata tiscon\b/i, kind: 'authorized_dealer', allowedCategories: [11, 19] },
  { name: 'Shyam Steel', regex: /\bshyam steel\b/i, kind: 'authorized_dealer', allowedCategories: [11, 19] },
  { name: 'Sleepwell', regex: /\bsleepwell\b/i, kind: 'authorized_dealer', allowedCategories: [8] },
  { name: 'Kurlon', regex: /\bkurlon\b/i, kind: 'authorized_dealer', allowedCategories: [8] },
  { name: 'MRF / CEAT', regex: /\b(mrf|ceat)\b/i, kind: 'authorized_dealer', allowedCategories: [9] },
  { name: 'Exide / Amaron', regex: /\b(exide|amaron)\b/i, kind: 'authorized_dealer', allowedCategories: [9] },
  { name: 'Hero / Honda / Bajaj / TVS', regex: /\b(hero motocorp|royal enfield|bajaj auto|tvs motors)\b/i, kind: 'authorized_dealer', allowedCategories: [9] },
  { name: 'Maruti / Hyundai / Tata / Mahindra', regex: /\b(maruti suzuki|hyundai|tata motors|mahindra)\b/i, kind: 'authorized_dealer', allowedCategories: [9] },
  { name: 'Samsung / Vivo / Oppo / Realme / Jio / Airtel', regex: /\b(samsung plaza|vivo store|oppo store|realme store|jio store|airtel store)\b/i, kind: 'authorized_dealer', allowedCategories: [7] },
];

export function buildManualOwnership(
  type: OwnershipInfo['type'],
  matchedBrand?: string
): OwnershipInfo {
  if (type === 'franchise_chain') {
    return {
      type: 'franchise_chain',
      label: 'Likely Franchise / Chain',
      confidence: 'high',
      matchedBrand: matchedBrand || undefined,
      reason: 'Manually marked as Franchise / Chain',
      decisionMakerNote:
        'Confirm whether this outlet owner has permission for local WhatsApp/web campaigns or if approvals go through regional/HQ marketing.',
      source: 'manual',
      manualOverride: true,
    };
  }
  if (type === 'authorized_dealer') {
    return {
      type: 'authorized_dealer',
      label: 'Local Dealer (Brand Partner)',
      confidence: 'high',
      matchedBrand: matchedBrand || undefined,
      reason: 'Manually marked as Local Dealer (Brand Partner)',
      decisionMakerNote:
        'Usually independently owned — owner typically has full authority to run local website, catalog, and WhatsApp lead automation.',
      source: 'manual',
      manualOverride: true,
    };
  }
  return {
    type: 'independent',
    label: 'Independent Local SMB',
    confidence: 'high',
    reason: 'Manually verified as Independent Local SMB',
    decisionMakerNote:
      'Direct owner decision-making — ideal fit for Biosphere Custom Website, WhatsApp AI, and workflow setup.',
    source: 'manual',
    manualOverride: true,
  };
}

export function detectOwnership(
  tags: Record<string, string>,
  name: string,
  categoryId?: number
): OwnershipInfo {
  const osmBrand = (tags.brand || tags['brand:en'] || '').trim();
  const hasBrandWikidata = Boolean(tags['brand:wikidata'] || tags['operator:wikidata']);
  const operator = (tags.operator || '').trim();

  // 1. Check strict category-guarded brand signage rules
  for (const rule of FRANCHISE_BRANDS) {
    if (
      categoryId !== undefined &&
      rule.allowedCategories &&
      !rule.allowedCategories.includes(categoryId)
    ) {
      continue;
    }

    if (rule.regex.test(name) || (osmBrand && rule.regex.test(osmBrand))) {
      if (rule.kind === 'franchise_chain') {
        return {
          type: 'franchise_chain',
          label: 'Likely Franchise / Chain',
          confidence: 'high',
          matchedBrand: rule.name,
          reason: `Matched verified chain/franchise brand "${rule.name}"`,
          decisionMakerNote:
            'Confirm whether this outlet owner has permission for local WhatsApp/web campaigns or if approvals go through regional/HQ marketing.',
          source: 'rules',
        };
      }
      return {
        type: 'authorized_dealer',
        label: 'Local Dealer (Brand Partner)',
        confidence: 'medium',
        matchedBrand: rule.name,
        reason: `Local business carrying/representing "${rule.name}"`,
        decisionMakerNote:
          'Usually independently owned — owner typically has full authority to run local website, catalog, and WhatsApp lead automation.',
        source: 'rules',
      };
    }
  }

  // 2. Official OSM brand:wikidata / operator:wikidata tag (only when paired with a brand/operator label)
  if (hasBrandWikidata && (osmBrand || operator)) {
    const labelBrand = osmBrand || operator;
    return {
      type: 'franchise_chain',
      label: 'Likely Franchise / Chain',
      confidence: 'high',
      matchedBrand: labelBrand,
      reason: `Verified OSM wikidata brand tag (${labelBrand})`,
      decisionMakerNote:
        'Verify whether this is a corporate branch or an independent franchisee before pitching custom branding.',
      source: 'rules',
    };
  }

  // Note: Generic words like "Pvt Ltd", "Limited", "Outlet", "Branch", "Franchise"
  // and loose OSM brand= tags WITHOUT wikidata/known brand match are intentionally NOT flagged
  // to avoid false positives on independent local family businesses.
  return {
    type: 'independent',
    label: 'Independent Local SMB',
    confidence: 'high',
    reason: 'No verified franchise/chain brand signage or wikidata marker found',
    decisionMakerNote:
      'Direct owner decision-making — ideal fit for Biosphere Custom Website, WhatsApp AI, and workflow setup.',
    source: 'rules',
  };
}

function toDialHref(phone: string): string {
  const cleaned = phone.replace(/[^+\d]/g, '');
  return `tel:${cleaned}`;
}

export function toWhatsAppDigits(phoneOrWa: string): string | null {
  const digits = phoneOrWa.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits[1])) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits[2])) return digits;
  // Do NOT treat 12-digit Indian landlines (9133...) as WhatsApp mobile numbers
  if (digits.length === 12 && digits.startsWith('91')) return null;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

function normalizeSocialUrl(platform: 'instagram' | 'facebook', raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const handle = trimmed.replace(/^@/, '');
  return platform === 'instagram'
    ? `https://instagram.com/${handle}`
    : `https://facebook.com/${handle}`;
}

const B2B_CATEGORY_IDS = new Set([7, 8, 9, 11, 16, 19]);

export function buildLookupLinks(
  lead: Pick<AuditLead, 'name' | 'address' | 'categoryId' | 'lat' | 'lon'>
): LookupLink[] {
  const areaHint = lead.address.replace(/^Near\s+/i, '').split(',').slice(0, 2).join(' ').trim();
  const baseQuery = `${lead.name} ${areaHint}`.trim();
  const links: LookupLink[] = [
    {
      type: 'google',
      label: 'Find on Google',
      href: `https://www.google.com/search?q=${encodeURIComponent(`${baseQuery} phone number whatsapp`)}`,
    },
    {
      type: 'maps',
      label: 'Find on Maps',
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(baseQuery)}`,
    },
    {
      type: 'justdial',
      label: 'Justdial',
      href: `https://www.google.com/search?q=${encodeURIComponent(`site:justdial.com ${baseQuery}`)}`,
    },
  ];

  if (B2B_CATEGORY_IDS.has(lead.categoryId)) {
    links.push({
      type: 'indiamart',
      label: 'IndiaMART',
      href: `https://www.google.com/search?q=${encodeURIComponent(`site:indiamart.com ${baseQuery}`)}`,
    });
  }

  links.push({
    type: 'instagram_search',
    label: 'IG / FB Search',
    href: `https://www.google.com/search?q=${encodeURIComponent(`(site:instagram.com OR site:facebook.com) ${baseQuery}`)}`,
  });

  return links;
}

export function hasRemoteContactInfo(
  lead: Pick<AuditLead, 'phone' | 'email' | 'website' | 'socials'>
): boolean {
  const hasPhone = Boolean(lead.phone?.trim());
  const hasEmail = Boolean(lead.email?.trim());
  const hasWa = Boolean(lead.socials?.whatsapp?.trim());
  const hasIg = Boolean(lead.socials?.instagram?.trim());
  const hasFb = Boolean(lead.socials?.facebook?.trim());
  const hasWeb = Boolean(lead.website?.trim());
  return hasPhone || hasEmail || hasWa || hasIg || hasFb || hasWeb;
}

export function buildConnectPlan(
  lead: Pick<
    AuditLead,
    | 'name'
    | 'categoryId'
    | 'subcategory'
    | 'phone'
    | 'email'
    | 'website'
    | 'socials'
    | 'openingHours'
    | 'lat'
    | 'lon'
    | 'address'
  >,
  ownership: OwnershipInfo,
  pitchHook?: string,
  customHowToConnect?: string,
  remoteOnly = false
): ConnectPlan {
  const channels: ConnectChannel[] = [];
  const lookupLinks = buildLookupLinks(lead);
  const introMessage =
    pitchHook?.trim() ||
    (ownership.type === 'franchise_chain'
      ? `Hi ${lead.name} team — we mapped local ${lead.subcategory.toLowerCase()} listings nearby. Does your outlet handle local WhatsApp inquiries & Google profile updates directly? We'd love to share a quick 1-page audit.`
      : `Hi ${lead.name} team — we audited local ${lead.subcategory.toLowerCase()} listings in your area and put together a simple plan for getting more direct customer inquiries via WhatsApp and mobile web. Can we share the 1-page summary?`);

  const waSource = lead.socials.whatsapp || lead.phone;
  const waDigits = waSource ? toWhatsAppDigits(waSource) : null;

  if (lead.socials.whatsapp && waDigits) {
    channels.push({
      type: 'whatsapp',
      label: 'WhatsApp',
      value: lead.socials.whatsapp,
      href: `https://wa.me/${waDigits}?text=${encodeURIComponent(introMessage)}`,
      primary: true,
    });
  } else if (waDigits) {
    channels.push({
      type: 'whatsapp',
      label: 'WhatsApp (via Mobile)',
      value: lead.phone ?? waDigits,
      href: `https://wa.me/${waDigits}?text=${encodeURIComponent(introMessage)}`,
      primary: true,
    });
  }

  if (lead.phone) {
    channels.push({
      type: 'call',
      label: 'Phone Call',
      value: lead.phone,
      href: toDialHref(lead.phone),
      primary: !waDigits,
    });
  }

  if (lead.email) {
    channels.push({
      type: 'email',
      label: 'Email',
      value: lead.email,
      href: `mailto:${lead.email}?subject=${encodeURIComponent(
        `Quick digital audit for ${lead.name}`
      )}&body=${encodeURIComponent(introMessage)}`,
      primary: channels.length === 0,
    });
  }

  if (lead.socials.instagram) {
    channels.push({
      type: 'instagram',
      label: 'Instagram DM',
      value: lead.socials.instagram,
      href: normalizeSocialUrl('instagram', lead.socials.instagram),
      primary: false,
    });
  }

  if (lead.socials.facebook) {
    channels.push({
      type: 'facebook',
      label: 'Facebook',
      value: lead.socials.facebook,
      href: normalizeSocialUrl('facebook', lead.socials.facebook),
      primary: false,
    });
  }

  if (lead.website && !/(facebook\.com|fb\.com|instagram\.com|wa\.me|whatsapp\.com)/i.test(lead.website)) {
    channels.push({
      type: 'website',
      label: 'Website',
      value: lead.website.replace(/^https?:\/\//, ''),
      href: lead.website,
      primary: channels.length === 0,
    });
  }

  if (!remoteOnly) {
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lead.lat.toFixed(6)},${lead.lon.toFixed(6)}`;
    channels.push({
      type: 'walk_in',
      label: 'Walk-in / Directions',
      value: `${lead.lat.toFixed(4)}, ${lead.lon.toFixed(4)}`,
      href: mapsUrl,
      primary: channels.length === 0,
    });
  }

  const bestChannel = lead.socials.whatsapp
    ? 'WhatsApp Direct'
    : waDigits
      ? 'WhatsApp / Phone Call'
      : lead.phone
        ? 'Phone Call'
        : lead.email
          ? 'Email Outreach'
          : lead.socials.instagram
            ? 'Instagram DM'
            : lead.socials.facebook
              ? 'Facebook Message'
              : lead.website
                ? 'Website Contact Page'
                : 'Find Online / Walk-In Visit';

  const hasDirectRemoteContact = hasRemoteContactInfo(lead);

  let defaultHowToConnect: string;
  if (lead.socials.whatsapp || waDigits) {
    defaultHowToConnect =
      ownership.type === 'franchise_chain'
        ? `Send a polite WhatsApp note or call asking for the store owner/manager first, confirm local marketing authority, then share the 1-page PDF summary remotely.`
        : `Start with a brief WhatsApp intro message referencing ${lead.name} (follow up with a short 2-minute call if unread after 24h) and share the PDF audit remotely.`;
  } else if (lead.phone) {
    defaultHowToConnect = `Call ${lead.phone} during off-peak hours and ask if you can send the 1-page Biosphere audit to the owner's WhatsApp number.`;
  } else if (lead.email) {
    defaultHowToConnect = remoteOnly
      ? `Send a concise email to ${lead.email} with the 1-page PDF audit attached and offer a quick 10-minute WhatsApp/phone walkthrough.`
      : `Send a concise email to ${lead.email} with the 1-page audit attached, and pair it with a quick map-pin visit if local.`;
  } else if (lead.socials.instagram || lead.socials.facebook) {
    defaultHowToConnect = remoteOnly
      ? `Send a short direct message on ${lead.socials.instagram ? 'Instagram' : 'Facebook'} referencing ${lead.name} and ask for the owner's WhatsApp number or email to share the 1-page audit.`
      : `No phone or email is listed on OSM — send a short DM on ${lead.socials.instagram ? 'Instagram' : 'Facebook'} asking for the owner's WhatsApp number, or drop by in person.`;
  } else if (lead.website) {
    defaultHowToConnect = `Reach out through the contact form or phone/email listed on ${lead.website.replace(/^https?:\/\//, '')} and offer to send the 1-page Biosphere audit.`;
  } else {
    defaultHowToConnect = `No phone/email is entered on OpenStreetMap for this shop. Tap "Find Contact" (Gemini Search) or "Find on Google / Maps / Justdial" below to grab the real public number, save it via Edit Contact, or visit the map pin during off-peak hours.`;
  }

  const bestTimeHint = lead.openingHours
    ? `Listed hours: ${lead.openingHours} (best to reach mid-morning or late afternoon off-peak).`
    : `Best outreach window: 10:30 AM – 12:30 PM or 4:00 PM – 6:00 PM (avoid peak rush hours).`;

  return {
    bestChannel,
    channels,
    lookupLinks,
    howToConnect: customHowToConnect?.trim() || defaultHowToConnect,
    bestTimeHint,
    introMessage,
    hasDirectRemoteContact,
  };
}
