import { runStageAC } from '../pipeline/stageAC';
import { buildOfflineDraftSolution } from '../pipeline/stageB';
import { runStageBC } from '../pipeline/stageBC';
import type { AuditSession, RawOsmElement } from '../types/audit';
import { computeAuditStats } from '../utils/storage';

// Clearly labeled sample/preview dataset representing realistic Canning, West Bengal SMBs
// spanning all 20 mandatory categories + intentional noise/duplicate records to demonstrate Stage A-C.
const SAMPLE_ELEMENTS: RawOsmElement[] = [
  // Cat 1 - Food & Beverage
  {
    type: 'node',
    id: 910001,
    lat: 22.3106,
    lon: 88.6632,
    tags: {
      name: 'Matla Misti Bhandar',
      shop: 'confectionery',
      phone: '9830123456',
      'addr:street': 'Station Road',
      'addr:town': 'Canning',
      'addr:state': 'West Bengal',
      'addr:postcode': '743329',
      opening_hours: '07:00-21:30',
    },
    _batchIndex: 1,
  },
  // Intentional duplicate within 20m to demonstrate A-C merge
  {
    type: 'way',
    id: 910002,
    center: { lat: 22.3107, lon: 88.6633 },
    tags: {
      name: 'Matla Misti Bhandar Shop',
      shop: 'confectionery',
      'contact:facebook': 'https://facebook.com/matlamisti',
    },
    _batchIndex: 1,
  },
  {
    type: 'node',
    id: 910003,
    lat: 22.3121,
    lon: 88.6644,
    tags: {
      name: 'Sundarban Biriyani House',
      amenity: 'restaurant',
      cuisine: 'biryani',
      phone: '9748552211',
      'addr:street': 'Hospital Road',
      'addr:town': 'Canning',
      'addr:postcode': '743329',
    },
    _batchIndex: 1,
  },
  // Cat 2 - Grocery
  {
    type: 'node',
    id: 910004,
    lat: 22.3098,
    lon: 88.6615,
    tags: {
      name: 'Biswas Kirana & Ration Store',
      shop: 'convenience',
      phone: '9831998877',
      'addr:street': 'Bazar Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 1,
  },
  // Cat 3 - Fashion
  {
    type: 'node',
    id: 910005,
    lat: 22.3112,
    lon: 88.6626,
    tags: {
      name: 'Ganga Bastralaya Saree Centre',
      shop: 'clothes',
      phone: '9836441122',
      'addr:street': 'Canning Bazar',
      'addr:town': 'Canning',
      'contact:instagram': '@gangabastralaya',
    },
    _batchIndex: 2,
  },
  // Cat 4 - Beauty
  {
    type: 'node',
    id: 910006,
    lat: 22.3132,
    lon: 88.6609,
    tags: {
      name: 'Aparna Bridal & Beauty Parlour',
      shop: 'beauty',
      phone: '9051223344',
      'addr:street': 'College Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 2,
  },
  // Cat 5 - Healthcare
  {
    type: 'node',
    id: 910007,
    lat: 22.3144,
    lon: 88.6621,
    tags: {
      name: 'Canning Care Diagnostic & Pathology',
      healthcare: 'laboratory',
      phone: '9830776655',
      email: 'canningcare.lab@example.com',
      'addr:street': 'Sub-Divisional Hospital More',
      'addr:town': 'Canning',
      opening_hours: '06:30-20:00',
    },
    _batchIndex: 3,
  },
  {
    type: 'node',
    id: 910008,
    lat: 22.3148,
    lon: 88.6617,
    tags: {
      name: 'LifeLine Medical Hall',
      amenity: 'pharmacy',
      phone: '9433112233',
      'addr:street': 'Hospital More',
      'addr:town': 'Canning',
    },
    _batchIndex: 3,
  },
  // Cat 6 - Education
  {
    type: 'node',
    id: 910009,
    lat: 22.3161,
    lon: 88.6594,
    tags: {
      name: 'FutureLink Computer Training Institute',
      amenity: 'training',
      phone: '9874332211',
      'addr:street': 'College Para',
      'addr:town': 'Canning',
    },
    _batchIndex: 3,
  },
  // Cat 7 - Electronics
  {
    type: 'node',
    id: 910010,
    lat: 22.3102,
    lon: 88.6641,
    tags: {
      name: 'Sarkar Mobile & Repair Hub',
      shop: 'mobile_phone',
      phone: '9674889900',
      'addr:street': 'Station Bazar',
      'addr:town': 'Canning',
    },
    _batchIndex: 4,
  },
  // Cat 8 - Home & Furniture
  {
    type: 'node',
    id: 910011,
    lat: 22.3088,
    lon: 88.6653,
    tags: {
      name: 'Mondal Hardware & Asian Paints',
      shop: 'hardware',
      phone: '9432667788',
      'addr:street': 'Ghat Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 4,
  },
  // Cat 9 - Automotive
  {
    type: 'node',
    id: 910012,
    lat: 22.3075,
    lon: 88.6602,
    tags: {
      name: 'New Bengal Tyre & Bike Garage',
      shop: 'motorcycle_repair',
      phone: '9831445566',
      'addr:street': 'Baruipur-Canning Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 4,
  },
  // Cat 10 - Professional Services
  {
    type: 'node',
    id: 910013,
    lat: 22.3118,
    lon: 88.6637,
    tags: {
      name: 'Roy Flex Printing & Xerox',
      shop: 'copyshop',
      phone: '9836001122',
      'addr:street': 'Station Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 11 - Real Estate & Construction
  {
    type: 'node',
    id: 910014,
    lat: 22.3069,
    lon: 88.6664,
    tags: {
      name: 'Matla Steel & Cement Suppliers',
      shop: 'building_materials',
      phone: '9434556677',
      'addr:street': 'Matla Bridge Approach',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 12 - Sports, Fitness & Recreation
  {
    type: 'node',
    id: 910015,
    lat: 22.3154,
    lon: 88.6648,
    tags: {
      name: 'IronCore Fitness Gym Canning',
      leisure: 'fitness_centre',
      phone: '9007334455',
      'addr:street': 'New Town Road',
      'addr:town': 'Canning',
      opening_hours: '05:30-21:30',
    },
    _batchIndex: 3,
  },
  // Cat 13 - Travel & Hospitality
  {
    type: 'node',
    id: 910016,
    lat: 22.3081,
    lon: 88.6685,
    tags: {
      name: 'Sundarban Gateway Eco Lodge',
      tourism: 'guest_house',
      phone: '9830991100',
      website: 'https://facebook.com/sundarbangateway',
      'addr:street': 'Ferry Ghat Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 14 - Repair & Maintenance
  {
    type: 'node',
    id: 910017,
    lat: 22.3125,
    lon: 88.6659,
    tags: {
      name: 'Das AC & RO Water Purifier Service',
      craft: 'hvac',
      phone: '9748119922',
      'addr:street': 'Taldi Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 4,
  },
  // Cat 15 - Personal & Lifestyle
  {
    type: 'node',
    id: 910018,
    lat: 22.3109,
    lon: 88.6612,
    tags: {
      name: 'Sweet Moment Cake & Gift Shop',
      shop: 'cake',
      phone: '9831778899',
      'addr:street': 'Main Bazar',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 16 - Agriculture & Rural
  {
    type: 'node',
    id: 910019,
    lat: 22.3054,
    lon: 88.6629,
    tags: {
      name: 'Krishi Bandhu Seed & Fish Feed Depot',
      shop: 'agrarian',
      phone: '9433887766',
      'addr:street': 'Khet Bari More',
      'addr:town': 'Canning',
    },
    _batchIndex: 1,
  },
  // Cat 17 - Entertainment & Creative
  {
    type: 'node',
    id: 910020,
    lat: 22.3138,
    lon: 88.6671,
    tags: {
      name: 'Rhythm Sound & DJ Event Rentals',
      amenity: 'studio',
      phone: '9874665544',
      'addr:street': 'Bus Stand Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 18 - Financial & Insurance
  {
    type: 'node',
    id: 910021,
    lat: 22.3114,
    lon: 88.6649,
    tags: {
      name: 'Sen Insurance & Mutual Fund Advisory',
      office: 'insurance',
      phone: '9432119988',
      'addr:street': 'Station Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 19 - Wholesale & Distribution
  {
    type: 'node',
    id: 910022,
    lat: 22.3091,
    lon: 88.6672,
    tags: {
      name: 'Naskar FMCG & Beverage Distributors',
      shop: 'wholesale',
      phone: '9830554433',
      'addr:street': 'Godown Lane',
      'addr:town': 'Canning',
    },
    _batchIndex: 5,
  },
  // Cat 20 - Pet & Animal Services
  {
    type: 'node',
    id: 910023,
    lat: 22.3129,
    lon: 88.6588,
    tags: {
      name: 'Paws & Fins Aquarium & Pet Care',
      shop: 'aquarium',
      phone: '9674223311',
      'addr:street': 'College Road',
      'addr:town': 'Canning',
    },
    _batchIndex: 2,
  },
  // Intentional noise elements to demonstrate Stage A-C stripping
  {
    type: 'node',
    id: 990001,
    lat: 22.3105,
    lon: 88.663,
    tags: { name: 'SBI ATM Station Road', amenity: 'atm' },
    _batchIndex: 5,
  },
  {
    type: 'node',
    id: 990002,
    lat: 22.314,
    lon: 88.6615,
    tags: { name: 'Canning Post Office', amenity: 'post_office' },
    _batchIndex: 5,
  },
  {
    type: 'node',
    id: 990003,
    lat: 22.315,
    lon: 88.6602,
    tags: { name: 'Canning BDO Office', office: 'government' },
    _batchIndex: 5,
  },
];

export function createSampleCanningSession(): AuditSession {
  const now = new Date().toISOString();
  const ac = runStageAC(SAMPLE_ELEMENTS, 'Canning, West Bengal');

  // Draft blueprints and inject one intentionally hype-worded claim so Stage B-C visibly cleans it
  const architected = ac.leads.map((lead) => {
    const sol = buildOfflineDraftSolution(lead);
    if (lead.name === 'Matla Misti Bhandar') {
      sol.revenueMechanism = `100% guaranteed orders for ${lead.name} via direct WhatsApp ordering and festive sweet pre-booking.`;
    }
    return {
      ...lead,
      solution: {
        ...sol,
        source: 'sample' as const,
        modelUsed: 'sample-preview-dataset',
      },
      status: 'B_ARCHITECTED' as const,
    };
  });

  const bc = runStageBC(architected);
  const stats = computeAuditStats(
    bc.leads,
    SAMPLE_ELEMENTS.length,
    ac.strippedRecords.length,
    ac.mergedDuplicates.length
  );

  return {
    id: `sample-canning-${Date.now()}`,
    createdAt: now,
    updatedAt: now,
    isSampleData: true,
    areaQuery: 'Canning, West Bengal',
    providerUsed: 'sample',
    modelUsed: 'sample-preview-dataset',
    geocodedArea: {
      query: 'Canning, West Bengal',
      displayName: 'Canning, South 24 Parganas, West Bengal, 743329, India',
      lat: 22.3106,
      lon: 88.6632,
      nominatimBbox: { south: 22.285, north: 22.336, west: 88.634, east: 88.693 },
      scanBbox: { south: 22.2836, north: 22.3376, west: 88.6341, east: 88.6923 },
      radiusLabel: '3 km sample preview',
      geocodedAt: now,
    },
    rawElements: SAMPLE_ELEMENTS,
    strippedRecords: ac.strippedRecords,
    mergedDuplicates: ac.mergedDuplicates,
    leads: bc.leads,
    stageStates: {
      A: { status: 'completed', progress: 100, detail: '26 sample OSM elements loaded', completedAt: now },
      AC: {
        status: 'completed',
        progress: 100,
        detail: `${bc.leads.length} approved · ${ac.strippedRecords.length} stripped · ${ac.mergedDuplicates.length} merged`,
        completedAt: now,
      },
      B: { status: 'completed', progress: 100, detail: `${bc.leads.length} blueprints ready (Sample)`, completedAt: now },
      BC: {
        status: 'completed',
        progress: 100,
        detail: `${bc.approvedCount} B_C_APPROVED · ${bc.totalClaimsSanitized} claim${bc.totalClaimsSanitized === 1 ? '' : 's'} softened`,
        completedAt: now,
      },
      PDF: { status: 'completed', progress: 100, detail: 'Ready to print / Save as PDF', completedAt: now },
    },
    stats,
  };
}
