import { AI_FEATURE_DEFINITIONS, AI_FEATURE_ORDER, AI_FEATURES, normalizeAiFeatureKey } from './features.js'
import { createGeminiProvider } from './gemini/provider.js'
import { createWiroProvider } from './wiro/provider.js'

const PROVIDER_FACTORIES = [createWiroProvider, createGeminiProvider]

export class AiProviderRegistry {
  constructor({ settingsStore, secretStore, debugStore }) {
    this.settingsStore = settingsStore
    this.secretStore = secretStore
    this.providers = new Map(
      PROVIDER_FACTORIES.map((createProvider) => {
        const provider = createProvider({ settingsStore, secretStore, debugStore })

        return [provider.key, provider]
      })
    )
  }

  getProvider(providerKey) {
    const normalizedProviderKey = String(providerKey ?? '').trim()
    const provider = this.providers.get(normalizedProviderKey)

    if (!provider) {
      throw new Error(`Unknown AI provider: ${providerKey}`)
    }

    return provider
  }

  getProviderForFeature(featureKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const provider = this.getProvider(this.settingsStore.getSelectedProviderKey(normalizedFeatureKey))
    const support = provider.featureSupport?.[normalizedFeatureKey]

    if (!support?.supported) {
      throw new Error(`${provider.label} does not support ${AI_FEATURE_DEFINITIONS[normalizedFeatureKey].label}.`)
    }

    return provider
  }

  setFeatureProvider(featureKey, providerKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const provider = this.getProvider(providerKey)
    const support = provider.featureSupport?.[normalizedFeatureKey]

    if (!support?.supported) {
      throw new Error(`${provider.label} does not support ${AI_FEATURE_DEFINITIONS[normalizedFeatureKey].label}.`)
    }

    this.settingsStore.setFeatureProvider(normalizedFeatureKey, provider.key)

    return this.getSnapshot()
  }

  setFeatureModel(featureKey, modelKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const provider = this.getProviderForFeature(normalizedFeatureKey)
    const support = provider.featureSupport?.[normalizedFeatureKey]

    if (!Array.isArray(support?.modelOptions) || support.modelOptions.length === 0) {
      throw new Error(`${provider.label} has no model choices for ${AI_FEATURE_DEFINITIONS[normalizedFeatureKey].label}.`)
    }

    if (!support.modelOptions.some((model) => model.key === modelKey)) {
      throw new Error(`Unknown ${provider.label} model for ${AI_FEATURE_DEFINITIONS[normalizedFeatureKey].label}.`)
    }

    this.settingsStore.setFeatureModel(normalizedFeatureKey, provider.key, modelKey)

    return this.getSnapshot()
  }

  setProviderApiKey(providerKey, apiKey) {
    this.getProvider(providerKey)
    this.secretStore.setApiKey(providerKey, apiKey)

    return this.getSnapshot()
  }

  clearProviderApiKey(providerKey) {
    this.getProvider(providerKey)
    this.secretStore.clearApiKey(providerKey)

    return this.getSnapshot()
  }

  async testFeature(featureKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const provider = this.getProviderForFeature(normalizedFeatureKey)
    const support = provider.featureSupport?.[normalizedFeatureKey]
    const modelKey = this.settingsStore.getFeatureModelKey(normalizedFeatureKey, provider.key)

    if (typeof provider.testFeature !== 'function') {
      return {
        ok: true,
        featureKey: normalizedFeatureKey,
        providerKey: provider.key,
        modelKey,
        message: `${provider.label} is selected. This provider does not expose an active test for this feature.`
      }
    }

    const result = await provider.testFeature({
      featureKey: normalizedFeatureKey,
      modelKey,
      support
    })

    return {
      ok: Boolean(result?.ok ?? true),
      featureKey: normalizedFeatureKey,
      providerKey: provider.key,
      modelKey,
      message: result?.message ?? 'Test completed.'
    }
  }

  async analyzeVideo(payload) {
    const transcription = payload?.transcription ?? (await this.transcribeAudio(payload?.audioCapture))
    const provider = this.getProviderForFeature(AI_FEATURES.VIDEO_ANALYSIS)

    return provider.analyzeVideo({
      ...payload,
      transcription,
      modelKey: this.settingsStore.getFeatureModelKey(AI_FEATURES.VIDEO_ANALYSIS, provider.key)
    })
  }

  async transcribeAudio(audioCapture) {
    if (!audioCapture?.path) {
      return audioCapture?.error
        ? {
            enabled: true,
            available: false,
            error: audioCapture.error
          }
        : null
    }

    const provider = this.getProviderForFeature(AI_FEATURES.SPEECH_TO_TEXT)

    if (typeof provider.transcribeAudio !== 'function') {
      throw new Error(`${provider.label} cannot transcribe audio.`)
    }

    return provider.transcribeAudio(audioCapture)
  }

  async analyzeNiche(payload) {
    const provider = this.getProviderForFeature(AI_FEATURES.NICHE_GENERATION)

    if (typeof provider.analyzeNiche !== 'function') {
      throw new Error(`${provider.label} cannot analyze niches.`)
    }

    return provider.analyzeNiche({
      ...payload,
      modelKey: this.settingsStore.getFeatureModelKey(AI_FEATURES.NICHE_GENERATION, provider.key)
    })
  }

  getVideoAnalysisProviderKey() {
    const provider = this.getProviderForFeature(AI_FEATURES.VIDEO_ANALYSIS)
    const modelKey = this.settingsStore.getFeatureModelKey(AI_FEATURES.VIDEO_ANALYSIS, provider.key)

    return modelKey ? `${provider.key}:${modelKey}` : provider.key
  }

  getSnapshot() {
    const settings = this.settingsStore.getSnapshot()

    return {
      features: AI_FEATURE_ORDER.map((featureKey) => ({
        ...AI_FEATURE_DEFINITIONS[featureKey],
        selectedProviderKey: settings.selectedProviders[featureKey] ?? null,
        selectedModelKey: getSelectedModelKeyForFeature({
          featureKey,
          settings,
          providers: this.providers
        }),
        modelOptions: getModelOptionsForFeature({
          featureKey,
          settings,
          providers: this.providers
        }),
        providers: [...this.providers.values()].map((provider) => {
          const support = provider.featureSupport?.[featureKey] ?? { supported: false, reason: 'Not declared.' }

          return {
            key: provider.key,
            label: provider.label,
            supported: Boolean(support.supported),
            supportLabel: support.label ?? '',
            unsupportedReason: support.supported ? '' : support.reason ?? 'Unsupported.'
          }
        })
      })),
      providers: [...this.providers.values()].map((provider) => ({
        key: provider.key,
        label: provider.label,
        apiKeyLabel: provider.apiKeyLabel ?? `${provider.label} API Key`,
        apiKey: this.secretStore.getProviderStatus(provider.key),
        settingsSchema: provider.settingsSchema ?? [],
        featureSupport: provider.featureSupport ?? {}
      }))
    }
  }
}

function getSelectedModelKeyForFeature({ featureKey, settings, providers }) {
  const providerKey = settings.selectedProviders[featureKey]
  const provider = providers.get(providerKey)
  const support = provider?.featureSupport?.[featureKey]

  if (!Array.isArray(support?.modelOptions) || support.modelOptions.length === 0) {
    return null
  }

  return settings.featureSettings?.[featureKey]?.modelKeyByProvider?.[providerKey] ?? support.defaultModelKey ?? support.modelOptions[0].key
}

function getModelOptionsForFeature({ featureKey, settings, providers }) {
  const providerKey = settings.selectedProviders[featureKey]
  const provider = providers.get(providerKey)
  const support = provider?.featureSupport?.[featureKey]

  return Array.isArray(support?.modelOptions) ? support.modelOptions : []
}
