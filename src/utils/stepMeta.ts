import type { CoreStepId, PipelineStageId } from '../types/audit';

export interface StepDisplayMeta {
  id: CoreStepId;
  label: string;
  symbol: string;
  subtitle: string;
  homeDesc: string;
  bestFor: string;
  recommendedNote: string;
}

export const STEP_META: Record<CoreStepId, StepDisplayMeta> = {
  A: {
    id: 'A',
    label: 'Scout',
    symbol: '◎',
    subtitle: 'Find local shops',
    homeDesc: 'Geocode area & discover local SMBs across all 20 categories.',
    bestFor: 'Location & Shop Discovery',
    recommendedNote:
      'Optional key reserved for discovery assistance. OpenStreetMap lookup stays 100% free and keyless.',
  },
  AC: {
    id: 'AC',
    label: 'Clean',
    symbol: '◇',
    subtitle: 'Filter & contacts',
    homeDesc: 'Remove noise, merge duplicates, classify & find real contacts.',
    bestFor: 'Quality Filter & Contact Finder',
    recommendedNote:
      'Recommended: Google Gemini Free — unlocks live Google Search grounding to find real phone, WhatsApp, email & social links.',
  },
  B: {
    id: 'B',
    label: 'Design',
    symbol: '✦',
    subtitle: 'Solutions & quotes',
    homeDesc: 'Craft tailored Website / WhatsApp AI plans & INR estimates.',
    bestFor: 'AI Solution & INR Quote Builder',
    recommendedNote:
      'Recommended: Groq (llama-3.3-70b) or Gemini 2.5 Flash — using a separate key keeps Design rate limits isolated from Clean.',
  },
  BC: {
    id: 'BC',
    label: 'Verify',
    symbol: '✓',
    subtitle: 'Check & approve',
    homeDesc: 'Audit claims, INR bands, franchise status & outreach links.',
    bestFor: 'Compliance, Ownership & Connect Check',
    recommendedNote:
      'Runs strict claim, INR, franchise & outreach verification before marking leads ready for your final report.',
  },
};

export const STAGE_LABEL: Record<PipelineStageId | 'SYS', string> = {
  A: 'Scout',
  AC: 'Clean',
  B: 'Design',
  BC: 'Verify',
  PDF: 'Report',
  SYS: 'System',
};

export const STAGE_SYMBOL: Record<PipelineStageId | 'SYS', string> = {
  A: '◎',
  AC: '◇',
  B: '✦',
  BC: '✓',
  PDF: '▤',
  SYS: '•',
};
