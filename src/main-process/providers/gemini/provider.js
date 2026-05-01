import { AI_FEATURES } from '../features.js'
import { GeminiNicheClient } from './client.js'
import { DEFAULT_GEMINI_MODEL_KEY, listGeminiModels } from './models.js'
import { GeminiVideoAnalysisProvider } from './videoAnalysis.js'

export function createGeminiProvider({ secretStore, debugStore }) {
  const geminiNicheClient = new GeminiNicheClient({
    apiKeyProvider: () => secretStore.getApiKey('gemini'),
    debugStore
  })
  const videoAnalysis = new GeminiVideoAnalysisProvider({ geminiClient: geminiNicheClient })

  return {
    key: 'gemini',
    label: 'Gemini',
    apiKeyLabel: 'Gemini API Key',
    featureSupport: {
      [AI_FEATURES.VIDEO_ANALYSIS]: {
        supported: true,
        label: 'Gemini vision analysis',
        modelOptions: listGeminiModels(),
        defaultModelKey: DEFAULT_GEMINI_MODEL_KEY
      },
      [AI_FEATURES.SPEECH_TO_TEXT]: {
        supported: false,
        reason: 'Gemini speech-to-text is not implemented in this app yet.'
      },
      [AI_FEATURES.NICHE_GENERATION]: {
        supported: true,
        label: 'Gemini grounded niche discovery',
        modelOptions: listGeminiModels(),
        defaultModelKey: DEFAULT_GEMINI_MODEL_KEY
      }
    },
    settingsSchema: [],
    analyzeVideo: (payload) => videoAnalysis.analyzeVideo(payload),
    analyzeNiche: (payload) => geminiNicheClient.analyze(payload),
    testFeature: ({ modelKey }) => geminiNicheClient.testConnection({ modelKey })
  }
}
