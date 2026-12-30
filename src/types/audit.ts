export type LLMProvider = 'gemini' | 'groq';

export type PipelineStageId = 'A' | 'AC' | 'B' | 'BC' | 'PDF';

export type StageStatus = 'idle' | 'running' | 'completed' | 'error' | 'paused' | 'skipped';

export type LeadStatus =
  | 'RAW_OSM'
  | 'STRIPPED_NOISE'
  | 'MERGED_DUPLICATE'
  | 'A_C_APPROVED'
  | 'B_ARCHITECTED'
  | 'B_C_APPROVED'
  | 'B_C_FLAGGED';

export type ScanRadiusOption = '1.5' | '3' | '5' | 'full';

export type CoreStepId = 'A' | 'AC' | 'B' | 'BC';

export interface StepApiConfig {
  provider: LLMProvider;
  apiKey: string;
  model: string;
}

export interface StepQuotaRecord {
  dateKey: string; // YYYY-MM-DD local calendar day
  requestsToday: number;
  errorsToday: number;
  tokensToday: number;
  dailyLimit: number;
  lastUsedAt?: string;
  lastStatus?: number;
  // Live values parsed from Groq response headers when available
  headerRequestsLimit?: number;
  headerRequestsRemaining?: number;
  headerTokensLimit?: number;
  headerTokensRemaining?: number;
}

export interface StepQuotaSummary {
  usedPercent: number;
  remainingPercent: number;
  source: 'groq_headers' | 'daily_estimate';
  requestsToday: number;
  dailyLimit: number;
  tokensToday: number;
  errorsToday: number;
  lastStatus?: number;
  lastUsedAt?: string;
  headerRequestsRemaining?: number;
  headerRequestsLimit?: number;
  headerTokensRemaining?: number;
  headerTokensLimit?: number;
  tone: 'ok' | 'warn' | 'critical';
  label: string;
}

export interface AppSettings {
  provider: LLMProvider;
  geminiApiKey: string;
  groqApiKey: string;
  geminiModel: string;
  groqModel: string;
  stepConfigs: Record<CoreStepId, StepApiConfig>;
  radiusKm: ScanRadiusOption;
  maxShopsForLlm: number;
  canVisitShop: boolean;
}

export interface BoundingBox {
  south: number;
  north: number;
  west: number;
  east: number;
}

export interface GeocodedArea {
  query: string;
  displayName: string;
  lat: number;
  lon: number;
  nominatimBbox: BoundingBox;
  scanBbox: BoundingBox;
  radiusLabel: string;
  geocodedAt: string;
}

export interface RawOsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  _batchIndex?: number;
  _batchLabel?: string;
}

export interface StrippedRecord {
  id: string;
  name: string;
  osmRef: string;
  reason: string;
  tagsSummary: string;
}

export interface DuplicateMergeRecord {
  keptId: string;
  keptName: string;
  mergedOsmRef: string;
  mergedName: string;
  distanceMeters: number;
  similarity: number;
}

export interface SocialLinks {
  instagram?: string;
  facebook?: string;
  whatsapp?: string;
}

export interface DigitalSignals {
  hasWebsite: boolean;
  hasStandaloneWebsite: boolean;
  hasWhatsApp: boolean;
  hasSocial: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  hasOpeningHours: boolean;
  digitalScore: number; // 0 to 100
}

export interface InrPricing {
  setupFeeInr: number;
  monthlyRetainerInr: number;
  rangeLabel: string;
  tier: 'Starter' | 'Growth' | 'Pro';
}

export type OwnershipType = 'independent' | 'franchise_chain' | 'authorized_dealer';

export type ContactSourceOrigin = 'osm' | 'gemini_search' | 'manual' | 'sample';

export interface ContactSourceRef {
  title: string;
  url: string;
}

export interface OwnershipInfo {
  type: OwnershipType;
  label: string;
  confidence: 'high' | 'medium' | 'low';
  matchedBrand?: string;
  reason: string;
  decisionMakerNote: string;
  source?: 'rules' | 'gemini_search' | 'manual';
  manualOverride?: boolean;
}

export interface ConnectChannel {
  type: 'call' | 'whatsapp' | 'email' | 'instagram' | 'facebook' | 'website' | 'walk_in';
  label: string;
  value: string;
  href: string;
  primary: boolean;
}

export interface LookupLink {
  type: 'google' | 'maps' | 'justdial' | 'indiamart' | 'instagram_search';
  label: string;
  href: string;
}

export interface ConnectPlan {
  bestChannel: string;
  channels: ConnectChannel[];
  lookupLinks: LookupLink[];
  howToConnect: string;
  bestTimeHint: string;
  introMessage: string;
  hasDirectRemoteContact: boolean;
}

export interface SolutionBlueprint {
  source: 'gemini' | 'groq' | 'offline_heuristic' | 'sample';
  modelUsed: string;
  digitalGaps: string[];
  deliverables: string[];
  revenueMechanism: string;
  howItWorks: string[];
  pricing: InrPricing;
  pitchHook: string;
  connectPlan?: ConnectPlan;
  generatedAt: string;
}

export interface ComplianceReport {
  status: 'B_C_APPROVED' | 'B_C_FLAGGED';
  checkedAt: string;
  claimsSanitized: number;
  pricingAdjusted: boolean;
  franchiseChecked?: boolean;
  connectChecked?: boolean;
  contactChannelCount?: number;
  fixesApplied: string[];
  notes: string[];
}

export interface AuditLead {
  id: string;
  osmIds: string[];
  name: string;
  categoryId: number; // 1..20
  categoryName: string;
  subcategory: string;
  classificationConfidence: 'high' | 'medium' | 'low';
  classificationReason: string;
  ownership?: OwnershipInfo;
  ownerName?: string;
  contactOrigin?: ContactSourceOrigin;
  contactSources?: ContactSourceRef[];
  contactEnrichedAt?: string;
  contactEnrichNote?: string;
  lat: number;
  lon: number;
  address: string;
  phone?: string;
  email?: string;
  website?: string;
  socials: SocialLinks;
  openingHours?: string;
  rawTags: Record<string, string>;
  digitalSignals: DigitalSignals;
  status: LeadStatus;
  mergedCount: number;
  solution?: SolutionBlueprint;
  compliance?: ComplianceReport;
}

export interface StageState {
  status: StageStatus;
  progress: number; // 0..100
  detail: string;
  startedAt?: string;
  completedAt?: string;
}

export interface PipelineLogEntry {
  id: string;
  timestamp: string;
  stage: PipelineStageId | 'SYS';
  level: 'info' | 'success' | 'warn' | 'error';
  message: string;
}

export interface AuditStats {
  rawOsmCount: number;
  strippedNoiseCount: number;
  duplicatesMergedCount: number;
  approvedACCount: number;
  architectedBCount: number;
  approvedBCCount: number;
  noWebsiteCount: number;
  noWhatsAppCount: number;
  totalSetupPipelineInr: number;
  totalMonthlyRetainerInr: number;
}

export interface AuditSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  isSampleData: boolean;
  areaQuery: string;
  providerUsed: LLMProvider | 'offline_heuristic' | 'sample';
  modelUsed: string;
  geocodedArea?: GeocodedArea;
  rawElements: RawOsmElement[];
  strippedRecords: StrippedRecord[];
  mergedDuplicates: DuplicateMergeRecord[];
  leads: AuditLead[];
  stageStates: Record<PipelineStageId, StageState>;
  stats: AuditStats;
}

export interface PricingBand {
  setupMin: number;
  setupMax: number;
  defaultSetup: number;
  monthlyMin: number;
  monthlyMax: number;
  defaultMonthly: number;
  tier: 'Starter' | 'Growth' | 'Pro';
}

export interface PdfExportRecord {
  id: string;
  sessionId: string;
  areaQuery: string;
  exportedAt: string;
  totalLeads: number;
  verifiedLeads: number;
  setupPipelineInr: number;
  monthlyRetainerInr: number;
  isSampleData: boolean;
}

export interface TaxonomyCategory {
  id: number;
  name: string;
  shortName: string;
  subcategories: string[];
  pricingBand: PricingBand;
  osmMatchers: Array<{ key: string; values: string[]; subcategory: string; weight?: number }>;
  keywordMatchers: Array<{ keywords: string[]; subcategory: string; weight?: number }>;
  defaultSubcategory: string;
  defaultDeliverables: string[];
  defaultRevenueAngle: string;
  defaultSteps: string[];
}
