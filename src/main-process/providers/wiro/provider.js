import { AI_FEATURES } from '../features.js'
import { WiroGrokClient } from './client.js'
import { DEFAULT_WIRO_MODEL_KEY, listWiroModels } from './models.js'
import { WiroSpeechToTextClient } from './speechToTextClient.js'
import { WiroVideoAnalysisProvider } from './videoAnalysis.js'

export function createWiroProvider({ debugStore, settingsStore, secretStore }) {
  const modelStore = {
    getSelectedModelKey: () =>
      settingsStore.getFeatureModelKey(AI_FEATURES.VIDEO_ANALYSIS, 'wiro') ?? DEFAULT_WIRO_MODEL_KEY
  }
  const apiKeyProvider = () => secretStore.getApiKey('wiro')
  const wiroGrokClient = new WiroGrokClient({ apiKeyProvider, debugStore, modelStore })
  const wiroSpeechToTextClient = new WiroSpeechToTextClient({ apiKeyProvider, debugStore })
  const videoAnalysis = new WiroVideoAnalysisProvider({ wiroGrokClient, wiroSpeechToTextClient })

  return {
    key: 'wiro',
    label: 'Wiro',
    apiKeyLabel: 'Wiro API Key',
    featureSupport: {
      [AI_FEATURES.VIDEO_ANALYSIS]: {
        supported: true,
        label: 'Grok vision analysis',
        modelOptions: listWiroModels(),
        defaultModelKey: DEFAULT_WIRO_MODEL_KEY
      },
      [AI_FEATURES.SPEECH_TO_TEXT]: {
        supported: true,
        label: 'ElevenLabs speech to text'
      },
      [AI_FEATURES.NICHE_GENERATION]: {
        supported: false,
        reason: 'Wiro is not wired for grounded niche discovery in this app.'
      }
    },
    settingsSchema: [],
    analyzeVideo: (payload) => videoAnalysis.analyzeVideo(payload),
    transcribeAudio: (payload) => videoAnalysis.transcribeAudioCapture(payload),
    testFeature: async ({ featureKey, modelKey }) => {
      if (featureKey === AI_FEATURES.VIDEO_ANALYSIS) {
        const response = await wiroGrokClient.runText('Reply with exactly OK.', {
          modelKey,
          maxOutputTokens: 8,
          reasoning: false,
          webSearch: false,
          temperature: 0
        })

        return {
          ok: true,
          message: 'Wiro accepted a test LLM request.',
          response
        }
      }

      if (featureKey === AI_FEATURES.SPEECH_TO_TEXT) {
        wiroSpeechToTextClient.getApiKey()

        return {
          ok: true,
          message: 'Wiro API key is configured. Speech-to-text is fully tested during audio capture.'
        }
      }

      throw new Error('This Wiro feature cannot be tested.')
    },
    getTaskDetail: (taskReference) => wiroGrokClient.getTaskDetail(taskReference),
    cancelTask: (taskReference) => wiroGrokClient.cancelTask(taskReference),
    killTask: (taskReference) => wiroGrokClient.killTask(taskReference)
  }
}
