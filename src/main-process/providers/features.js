export const AI_FEATURES = {
  VIDEO_ANALYSIS: 'videoAnalysis',
  SPEECH_TO_TEXT: 'speechToText',
  NICHE_GENERATION: 'nicheGeneration'
}

export const AI_FEATURE_ORDER = [
  AI_FEATURES.VIDEO_ANALYSIS,
  AI_FEATURES.SPEECH_TO_TEXT,
  AI_FEATURES.NICHE_GENERATION
]

export const AI_FEATURE_DEFINITIONS = {
  [AI_FEATURES.VIDEO_ANALYSIS]: {
    key: AI_FEATURES.VIDEO_ANALYSIS,
    label: 'Video Analysis',
    description: 'Reviews screenshots, metadata, transcript, and niche fit for captured memories.'
  },
  [AI_FEATURES.SPEECH_TO_TEXT]: {
    key: AI_FEATURES.SPEECH_TO_TEXT,
    label: 'Speech to Text',
    description: 'Transcribes captured video audio before analysis.'
  },
  [AI_FEATURES.NICHE_GENERATION]: {
    key: AI_FEATURES.NICHE_GENERATION,
    label: 'Niche Generation',
    description: 'Turns a site, social link, or description into the stored user niche.'
  }
}

export function normalizeAiFeatureKey(featureKey) {
  const normalizedFeatureKey = String(featureKey ?? '').trim()

  if (!AI_FEATURE_DEFINITIONS[normalizedFeatureKey]) {
    throw new Error(`Unknown AI feature: ${featureKey}`)
  }

  return normalizedFeatureKey
}
