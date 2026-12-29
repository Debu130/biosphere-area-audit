import type { AuditLead, ConnectChannel, ConnectPlan, LookupLink, OwnershipInfo } from '../types/audit';

// Recognizable Indian & global franchise/chain brands (strictly distinguished from authorized dealers)
const FRANCHISE_BRANDS: Array<{ name: string; regex: RegExp; kind: 'franchise_chain' | 'authorized_dealer' }> = [
  // Food & Beverage chains
  { name: "Domino's Pizza", regex: /\bdomino'?s\b/i, kind: 'franchise_chain' },
  { name: 'Pizza Hut', regex: /\bpizza hut\b/i, kind: 'franchise_chain' },
  { name: 'KFC', regex: /\bkfc\b/i, kind: 'franchise_chain' },
  { name: "McDonald's", regex: /\bmcdonald'?s\b/i, kind: 'franchise_chain' },
  { name: 'Burger King', regex: /\bburger king\b/i, kind: 'franchise_chain' },
  { name: 'Subway', regex: /\bsubway\b/i, kind: 'franchise_chain' },
  { name: 'Baskin Robbins', regex: /\bbaskin\s*robbins\b/i, kind: 'franchise_chain' },
  { name: 'Mio Amore', regex: /\bmio amore\b/i, kind: 'franchise_chain' },
  { name: 'Monginis', regex: /\bmonginis\b/i, kind: 'franchise_chain' },
  { name: 'Café Coffee Day', regex: /\b(cafe coffee day|ccd)\b/i, kind: 'franchise_chain' },
  { name: 'Starbucks', regex: /\bstarbucks\b/i, kind: 'franchise_chain' },
  { name: 'Wow! Momo', regex: /\bwow!?\s*momo\b/i, kind: 'franchise_chain' },
  { name: 'Arsalan', regex: /\barsalan\b/i, kind: 'franchise_chain' },
  { name: 'Keventer', regex: /\bkeventers?\b/i, kind: 'franchise_chain' },
  { name: 'Amul Parlour', regex: /\bamul\b/i, kind: 'franchise_chain' },
  { name: 'Mother Dairy', regex: /\bmother dairy\b/i, kind: 'franchise_chain' },
  // Grocery & Retail chains
  { name: 'Reliance Smart/Digital/Trends', regex: /\breliance\s*(smart|fresh|digital|trends|mart|jewels)?\b/i, kind: 'franchise_chain' },
  { name: "Spencer's", regex: /\bspencer'?s\b/i, kind: 'franchise_chain' },
  { name: 'DMart', regex: /\bd-?mart\b/i, kind: 'franchise_chain' },
  { name: 'More Supermarket', regex: /\bmore\s*(supermarket|megastore|retail)\b/i, kind: 'franchise_chain' },
  { name: 'Smart Bazaar', regex: /\bsmart bazaar\b/i, kind: 'franchise_chain' },
  { name: 'Zudio', regex: /\bzudio\b/i, kind: 'franchise_chain' },
  { name: 'Pantaloons', regex: /\bpantaloons\b/i, kind: 'franchise_chain' },
  { name: 'Max Fashion', regex: /\bmax fashion\b/i, kind: 'franchise_chain' },
  { name: 'Bata', regex: /\bbata\b/i, kind: 'franchise_chain' },
  { name: "Khadim's", regex: /\bkhadim'?s?\b/i, kind: 'franchise_chain' },
  { name: 'Sreeleathers', regex: /\bsreeleathers\b/i, kind: 'franchise_chain' },
  { name: 'Lenskart', regex: /\blenskart\b/i, kind: 'franchise_chain' },
  { name: 'Tanishq', regex: /\btanishq\b/i, kind: 'franchise_chain' },
  { name: 'Kalyan Jewellers', regex: /\bkalyan jewellers\b/i, kind: 'franchise_chain' },
  { name: 'Senco Gold', regex: /\bsenco gold\b/i, kind: 'franchise_chain' },
  { name: 'Titan', regex: /\btitan\s*(world|eye|showroom)?\b/i, kind: 'franchise_chain' },
  { name: 'Raymond', regex: /\braymond\b/i, kind: 'franchise_chain' },
  { name: 'Manyavar', regex: /\bmanyavar\b/i, kind: 'franchise_chain' },
  // Beauty & Wellness
  { name: 'Lakmé Salon', regex: /\blakm[eé]\b/i, kind: 'franchise_chain' },
  { name: 'Jawed Habib', regex: /\bjawed habib\b/i, kind: 'franchise_chain' },
  { name: 'VLCC', regex: /\bvlcc\b/i, kind: 'franchise_chain' },
  { name: 'Naturals Salon', regex: /\bnaturals\s*(salon|unisex)\b/i, kind: 'franchise_chain' },
  { name: 'Gold’s Gym', regex: /\bgold'?s gym\b/i, kind: 'franchise_chain' },
  { name: 'Anytime Fitness', regex: /\banytime fitness\b/i, kind: 'franchise_chain' },
  // Healthcare & Diagnostics
  { name: 'Apollo Pharmacy / Clinic', regex: /\bapollo\s*(pharmacy|clinic|diagnostics|hospital|tyre)\b/i, kind: 'franchise_chain' },
  { name: 'MedPlus', regex: /\bmedplus\b/i, kind: 'franchise_chain' },
  { name: 'Dr Lal PathLabs', regex: /\b(dr\.?\s*)?lal path\b/i, kind: 'franchise_chain' },
  { name: 'Thyrocare', regex: /\bthyrocare\b/i, kind: 'franchise_chain' },
  { name: 'SRL / Agilus Diagnostics', regex: /\b(srl|agilus)\s*diag/i, kind: 'franchise_chain' },
  { name: 'Frank Ross', regex: /\bfrank ross\b/i, kind: 'franchise_chain' },
  { name: 'Suraksha Diagnostics', regex: /\bsuraksha\b/i, kind: 'franchise_chain' },
  // Education
  { name: 'Kidzee', regex: /\bkidzee\b/i, kind: 'franchise_chain' },
  { name: 'EuroKids', regex: /\beurokids\b/i, kind: 'franchise_chain' },
  { name: 'NIIT', regex: /\bniit\b/i, kind: 'franchise_chain' },
  { name: 'Aptech', regex: /\baptech\b/i, kind: 'franchise_chain' },
  { name: 'Allen Career', regex: /\ballen\s*(career|coaching)\b/i, kind: 'franchise_chain' },
  // Finance / Insurance / Couriers / Laundry
  { name: 'Muthoot Finance', regex: /\bmuthoot\b/i, kind: 'franchise_chain' },
  { name: 'Manappuram Finance', regex: /\bmanappuram\b/i, kind: 'franchise_chain' },
  { name: 'Bandhan Bank', regex: /\bbandhan\b/i, kind: 'franchise_chain' },
  { name: 'LIC Office', regex: /\blic\b/i, kind: 'franchise_chain' },
  { name: 'Star Health', regex: /\bstar health\b/i, kind: 'franchise_chain' },
  { name: 'DTDC', regex: /\bdtdc\b/i, kind: 'franchise_chain' },
  { name: 'Blue Dart', regex: /\bblue\s*dart\b/i, kind: 'franchise_chain' },
  { name: 'Delhivery', regex: /\bdelhivery\b/i, kind: 'franchise_chain' },
  { name: 'Tumbledry', regex: /\btumbledry\b/i, kind: 'franchise_chain' },
  // Authorized Dealers / Branded Retail Partners (independent owner usually controls local marketing!)
  { name: 'Asian Paints', regex: /\basian paints\b/i, kind: 'authorized_dealer' },
  { name: 'Berger Paints', regex: /\bberger\b/i, kind: 'authorized_dealer' },
  { name: 'UltraTech Cement', regex: /\bultratech\b/i, kind: 'authorized_dealer' },
  { name: 'Ambuja Cement', regex: /\bambuja\b/i, kind: 'authorized_dealer' },
  { name: 'Tata Tiscon', regex: /\btata tiscon\b/i, kind: 'authorized_dealer' },
  { name: 'Shyam Steel', regex: /\bshyam steel\b/i, kind: 'authorized_dealer' },
  { name: 'Sleepwell', regex: /\bsleepwell\b/i, kind: 'authorized_dealer' },
  { name: 'Kurlon', regex: /\bkurlon\b/i, kind: 'authorized_dealer' },
  { name: 'MRF / CEAT', regex: /\b(mrf|ceat)\b/i, kind: 'authorized_dealer' },
  { name: 'Exide / Amaron', regex: /\b(exide|amaron)\b/i, kind: 'authorized_dealer' },
  { name: 'Hero / Honda / Bajaj / TVS', regex: /\b(hero motocorp|royal enfield|bajaj auto|tvs motors)\b/i, kind: 'authorized_dealer' },
  { name: 'Maruti / Hyundai / Tata / Mahindra', regex: /\b(maruti suzuki|hyundai|tata motors|mahindra)\b/i, kind: 'authorized_dealer' },
  { name: 'Samsung / Vivo / Oppo / Realme / Jio / Airtel', regex: /\b(samsung plaza|vivo store|oppo store|realme store|jio store|airtel store)\b/i, kind: 'authorized_dealer' },
];

export function detectOwnership(tags: Record<string, string>, name: string): OwnershipInfo {
  const osmBrand = (tags.brand || tags['brand:en'] || '').trim();
  const hasBrandWikidata = Boolean(tags['brand:wikidata'] || tags['operator:wikidata']);
  const operator = (tags.operator || '').trim();

  // Check explicit franchise/chain brands first
  for (const rule of FRANCHISE_BRANDS) {
    if (rule.regex.test(name) || (osmBrand && rule.regex.test(osmBrand))) {
      if (rule.kind === 'franchise_chain') {
        return {
          type: 'franchise_chain',
          label: 'Likely Franchise / Chain',
          confidence: 'high',
          matchedBrand: rule.name,
          reason: `Matched known chain/franchise brand "${rule.name}"`,
          decisionMakerNote:
            'Confirm whether this outlet owner has permission for local WhatsApp/web campaigns or if approvals go through regional/HQ marketing.',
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
      };
    }
  }

  // OSM brand / wikidata tag indicates a chain or franchise
  if (hasBrandWikidata || (osmBrand && osmBrand.toLowerCase() !== name.toLowerCase())) {
    const labelBrand = osmBrand || operator || 'Branded network';
    return {
      type: 'franchise_chain',
      label: 'Likely Franchise / Chain',
      confidence: hasBrandWikidata ? 'high' : 'medium',
      matchedBrand: labelBrand,
      reason: hasBrandWikidata
        ? `OSM brand:wikidata tag present (${labelBrand})`
        : `OSM brand tag differs from shop name (${labelBrand})`,
      decisionMakerNote:
        'Verify whether this is a corporate branch or an independent franchisee before pitching custom branding.',
    };
  }

  if (/\b(franchise|outlet|branch|pvt\.?\s*ltd|limited)\b/i.test(name)) {
    return {
      type: 'franchise_chain',
      label: 'Possible Franchise / Multi-Branch',
      confidence: 'low',
      reason: 'Name suggests a branch, franchise, or corporate entity',
      decisionMakerNote:
        'Ask for the branch manager or owner first to confirm local marketing decision authority.',
    };
  }

  return {
    type: 'independent',
    label: 'Independent Local SMB',
    confidence: 'high',
    reason: 'No franchise/chain brand markers found on OSM tags or name',
    decisionMakerNote:
      'Direct owner decision-making — ideal fit for Biosphere Custom Website, WhatsApp AI, and workflow setup.',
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
