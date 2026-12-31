import type { BoundingBox, GeocodedArea, RawOsmElement, ScanRadiusOption } from '../types/audit';

export const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export const BATCH_DELAY_MS = 2500;
const MIRROR_TIMEOUT_MS = 22000;

export interface OverpassBatchDef {
  index: number;
  label: string;
  categoriesCovered: string;
  buildSelectors: (bboxStr: string) => string[];
}

export const OVERPASS_BATCHES: OverpassBatchDef[] = [
  {
    index: 1,
    label: 'Batch 1/5 — Food, Grocery & Agriculture',
    categoriesCovered: 'Cat 1 (Food & Beverage), Cat 2 (Grocery), Cat 16 (Agriculture)',
    buildSelectors: (b) => [
      `nwr["amenity"~"^(restaurant|cafe|fast_food|bar|pub|ice_cream|food_court|canteen|juice_bar|marketplace)$"](${b});`,
      `nwr["shop"~"^(bakery|pastry|confectionery|chocolate|sweets|tea|coffee|beverages|supermarket|convenience|general|greengrocer|butcher|fishmonger|seafood|dairy|deli|organic|health_food|spices|frozen_food|water|farm|agrarian|farm_supplies|garden_centre)$"](${b});`,
    ],
  },
  {
    index: 2,
    label: 'Batch 2/5 — Fashion, Beauty & Pet Care',
    categoriesCovered: 'Cat 3 (Fashion), Cat 4 (Beauty), Cat 20 (Pets)',
    buildSelectors: (b) => [
      `nwr["shop"~"^(clothes|boutique|fashion|department_store|shoes|bag|jewelry|watches|tailor|fabric|fashion_accessories|accessories|beauty|cosmetics|perfumery|hairdresser|tattoo|pet|pet_grooming|aquarium)$"](${b});`,
      `nwr["amenity"~"^(spa|veterinary|animal_boarding)$"](${b});`,
      `nwr["craft"~"^(tailor|dressmaker)$"](${b});`,
    ],
  },
  {
    index: 3,
    label: 'Batch 3/5 — Healthcare, Education & Fitness',
    categoriesCovered: 'Cat 5 (Healthcare), Cat 6 (Education), Cat 12 (Sports & Fitness)',
    buildSelectors: (b) => [
      `nwr["amenity"~"^(pharmacy|clinic|doctors|dentist|hospital|nursing_home|school|college|university|kindergarten|childcare|language_school|music_school|dancing_school|driving_school|training|prep_school)$"](${b});`,
      `nwr["healthcare"](${b});`,
      `nwr["shop"~"^(optician|medical_supply|hearing_aids|sports)$"](${b});`,
      `nwr["leisure"~"^(fitness_centre|sports_centre|swimming_pool|amusement_arcade)$"](${b});`,
    ],
  },
  {
    index: 4,
    label: 'Batch 4/5 — Electronics, Home, Auto & Repairs',
    categoriesCovered: 'Cat 7 (Electronics), Cat 8 (Home), Cat 9 (Automotive), Cat 14 (Repairs)',
    buildSelectors: (b) => [
      `nwr["shop"~"^(mobile_phone|telecommunication|computer|electronics|hifi|television|video_games|electronics_repair|furniture|bed|mattress|interior_decoration|curtain|carpet|lighting|hardware|doityourself|paint|bathroom_furnishing|tiles|electrical|glaziery|kitchen|car|motorcycle|car_repair|motorcycle_repair|tyres|car_parts|repair)$"](${b});`,
      `nwr["craft"~"^(electrician|plumber|carpenter|hvac|locksmith|shoemaker|watchmaker)$"](${b});`,
      `nwr["amenity"~"^(car_wash|car_rental|charging_station|taxi)$"](${b});`,
    ],
  },
  {
    index: 5,
    label: 'Batch 5/5 — Services, Construction, Hospitality, Finance & Wholesale',
    categoriesCovered: 'Cat 10, 11, 13, 15, 17, 18, 19',
    buildSelectors: (b) => [
      `nwr["office"](${b});`,
      `nwr["tourism"~"^(hotel|motel|guest_house|resort|hostel|chalet|gallery)$"](${b});`,
      `nwr["amenity"~"^(cinema|theatre|studio|events_venue|conference_centre|internet_cafe|money_transfer|bureau_de_change|courier|bank|post_office|atm|townhall|police)$"](${b});`,
      `nwr["shop"~"^(copyshop|printing|photo|gift|florist|cake|laundry|dry_cleaning|travel_agency|musical_instrument|building_materials|wholesale|trade|stationery|books)$"](${b});`,
    ],
  },
];

function computeRadiusBbox(lat: number, lon: number, radiusKm: number): BoundingBox {
  const latDelta = radiusKm / 111.0;
  const lonDelta = radiusKm / (111.0 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return {
    south: Number((lat - latDelta).toFixed(6)),
    north: Number((lat + latDelta).toFixed(6)),
    west: Number((lon - lonDelta).toFixed(6)),
    east: Number((lon + lonDelta).toFixed(6)),
  };
}

function estimateBboxDiagonalKm(bbox: BoundingBox): number {
  const dLat = (bbox.north - bbox.south) * 111;
  const avgLat = ((bbox.north + bbox.south) / 2) * (Math.PI / 180);
  const dLon = (bbox.east - bbox.west) * 111 * Math.cos(avgLat);
  return Math.sqrt(dLat * dLat + dLon * dLon);
}

export function buildOverpassQuery(bbox: BoundingBox, batch: OverpassBatchDef): string {
  const bboxStr = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const selectors = batch.buildSelectors(bboxStr).join('\n  ');
  return `[out:json][timeout:30];\n(\n  ${selectors}\n);\nout center tags;`;
}

export async function geocodeArea(
  query: string,
  radiusOption: ScanRadiusOption,
  signal?: AbortSignal
): Promise<GeocodedArea> {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new Error('Please enter a target town, city, or area name.');
  }

  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(trimmed)}&format=json&limit=1`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!res.ok) {
    throw new Error(`Nominatim geocoding failed (HTTP ${res.status}). Try again in a moment.`);
  }

  const data = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    boundingbox: [string, string, string, string];
  }>;

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`Location "${trimmed}" was not found on OpenStreetMap. Try adding state/country (e.g., "Canning, West Bengal").`);
  }

  const first = data[0];
  const lat = Number.parseFloat(first.lat);
  const lon = Number.parseFloat(first.lon);
  const nominatimBbox: BoundingBox = {
    south: Number.parseFloat(first.boundingbox[0]),
    north: Number.parseFloat(first.boundingbox[1]),
    west: Number.parseFloat(first.boundingbox[2]),
    east: Number.parseFloat(first.boundingbox[3]),
  };

  let scanBbox: BoundingBox;
  let radiusLabel: string;

  if (radiusOption === 'full') {
    const diag = estimateBboxDiagonalKm(nominatimBbox);
    if (diag > 35) {
      scanBbox = computeRadiusBbox(lat, lon, 6);
      radiusLabel = '6 km cap (area bbox > 35 km)';
    } else {
      scanBbox = nominatimBbox;
      radiusLabel = `Full bbox (~${diag.toFixed(1)} km diag)`;
    }
  } else {
    const r = Number.parseFloat(radiusOption);
    scanBbox = computeRadiusBbox(lat, lon, r);
    radiusLabel = `${r} km radius`;
  }

  return {
    query: trimmed,
    displayName: first.display_name,
    lat,
    lon,
    nominatimBbox,
    scanBbox,
    radiusLabel,
    geocodedAt: new Date().toISOString(),
  };
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Scan aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new DOMException('Scan aborted', 'AbortError'));
    };
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchOverpassWithFailover(
  query: string,
  signal: AbortSignal | undefined,
  onLog: (level: 'info' | 'warn', msg: string) => void
): Promise<{ elements: RawOsmElement[]; mirrorUsed: string }> {
  let lastError: Error | null = null;

  for (const mirror of OVERPASS_MIRRORS) {
    if (signal?.aborted) {
      throw new DOMException('Scan aborted', 'AbortError');
    }
    const mirrorHost = new URL(mirror).host;
    const mirrorController = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      mirrorController.abort();
    }, MIRROR_TIMEOUT_MS);
    const onParentAbort = () => mirrorController.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      const body = `data=${encodeURIComponent(query)}`;
      const res = await fetch(mirror, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json',
        },
        body,
        signal: mirrorController.signal,
      });

      if (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) {
        onLog('warn', `Mirror ${mirrorHost} returned HTTP ${res.status}. Trying backup mirror...`);
        lastError = new Error(`Overpass mirror ${mirrorHost} returned HTTP ${res.status}`);
        await sleepWithAbort(1000, signal);
        continue;
      }

      if (!res.ok) {
        lastError = new Error(`Overpass HTTP ${res.status} from ${mirrorHost}`);
        continue;
      }

      const json = (await res.json()) as { elements?: RawOsmElement[] };
      return {
        elements: Array.isArray(json.elements) ? json.elements : [],
        mirrorUsed: mirrorHost,
      };
    } catch (err) {
      if (signal?.aborted) {
        throw new DOMException('Scan aborted', 'AbortError');
      }
      if (timedOut) {
        lastError = new Error(`Overpass mirror ${mirrorHost} timed out after ${MIRROR_TIMEOUT_MS / 1000}s`);
        onLog('warn', `${lastError.message}. Trying next mirror...`);
        continue;
      }
      lastError = err instanceof Error ? err : new Error(String(err));
      onLog('warn', `Mirror error (${mirrorHost}): ${lastError.message}. Trying next mirror...`);
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onParentAbort);
    }
  }

  throw lastError ?? new Error('All Overpass API mirrors failed. Please retry shortly.');
}

export interface StageACallbacks {
  onLog: (level: 'info' | 'success' | 'warn' | 'error', message: string) => void;
  onProgress: (progress: number, detail: string) => void;
  onBatchComplete?: (batchElements: RawOsmElement[], batchIndex: number) => void;
}

export async function runStageA(
  areaQuery: string,
  radiusOption: ScanRadiusOption,
  callbacks: StageACallbacks,
  signal?: AbortSignal
): Promise<{ geocodedArea: GeocodedArea; rawElements: RawOsmElement[] }> {
  callbacks.onProgress(5, `Geocoding "${areaQuery}" via Nominatim...`);
  callbacks.onLog('info', `Scout started — geocoding "${areaQuery}" with OpenStreetMap Nominatim.`);

  const geocodedArea = await geocodeArea(areaQuery, radiusOption, signal);
  callbacks.onLog(
    'success',
    `Geocoded: ${geocodedArea.displayName} (${geocodedArea.lat.toFixed(4)}, ${geocodedArea.lon.toFixed(4)}) · ${geocodedArea.radiusLabel}`
  );
  callbacks.onProgress(12, `Bounding box locked (${geocodedArea.radiusLabel})`);

  const collected: RawOsmElement[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < OVERPASS_BATCHES.length; i++) {
    if (signal?.aborted) {
      throw new DOMException('Scan aborted', 'AbortError');
    }
    const batch = OVERPASS_BATCHES[i];
    const query = buildOverpassQuery(geocodedArea.scanBbox, batch);

    callbacks.onProgress(
      12 + Math.round((i / OVERPASS_BATCHES.length) * 80),
      `Running ${batch.label}...`
    );
    callbacks.onLog('info', `${batch.label} — querying [${batch.categoriesCovered}]`);

    const { elements, mirrorUsed } = await fetchOverpassWithFailover(
      query,
      signal,
      (lvl, msg) => callbacks.onLog(lvl, msg)
    );

    let newlyAdded = 0;
    const taggedBatch: RawOsmElement[] = [];

    for (const el of elements) {
      const osmKey = `${el.type}/${el.id}`;
      if (seenKeys.has(osmKey)) continue;
      seenKeys.add(osmKey);
      const tagged: RawOsmElement = {
        ...el,
        _batchIndex: batch.index,
        _batchLabel: batch.label,
      };
      collected.push(tagged);
      taggedBatch.push(tagged);
      newlyAdded++;
    }

    callbacks.onLog(
      'success',
      `${batch.label} complete via ${mirrorUsed}: ${elements.length} returned, ${newlyAdded} unique OSM elements.`
    );
    callbacks.onBatchComplete?.(taggedBatch, batch.index);

    if (i < OVERPASS_BATCHES.length - 1) {
      callbacks.onProgress(
        12 + Math.round(((i + 0.9) / OVERPASS_BATCHES.length) * 80),
        `Rate-limit cooldown: 2.5s before Batch ${i + 2}/5...`
      );
      callbacks.onLog('info', `Waiting 2.5 seconds before Batch ${i + 2}/5 (Overpass rate-limit protection)...`);
      await sleepWithAbort(BATCH_DELAY_MS, signal);
    }
  }

  callbacks.onProgress(100, `Harvested ${collected.length} unique raw OSM elements`);
  callbacks.onLog('success', `Scout complete — harvested ${collected.length} unique OSM elements across 5 batches.`);

  return { geocodedArea, rawElements: collected };
}
