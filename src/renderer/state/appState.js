export const PLATFORM_ORDER = ['youtube', 'instagram']

export const INITIAL_APP_STATE = {
  activeLoginPlatform: null,
  focusedScreenId: null,
  totalScreens: 0,
  screens: [],
  memories: [],
  aiDebugRequests: [],
  automation: {
    likeSimilarVideosToNiche: false,
    useSoundRecording: false,
    nicheLikeSimilarityThreshold: 6
  },
  userNiche: {
    sourceType: null,
    input: '',
    output: '',
    updatedAt: null,
    provider: null,
    model: null,
    grounding: null
  },
  llm: {
    selectedModelKey: 'xai/grok-4-1-fast',
    models: [
      { key: 'xai/grok-4-1-fast', label: 'Grok 4.1 Fast' },
      { key: 'xai/grok-4-20', label: 'Grok 4.20' },
      { key: 'google/gemini-3-flash', label: 'Gemini 3 Flash' }
    ]
  },
  platforms: {
    youtube: { label: 'YouTube', screenLabel: 'Shorts', loggedIn: false, count: 0 },
    instagram: { label: 'Instagram', screenLabel: 'Reels', loggedIn: false, count: 0 }
  }
}
