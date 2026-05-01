import fs from 'node:fs'
import path from 'node:path'
import { AI_FEATURES, AI_FEATURE_ORDER, normalizeAiFeatureKey } from './features.js'
import { DEFAULT_GEMINI_MODEL_KEY, normalizeGeminiModelKey } from './gemini/models.js'
import { DEFAULT_WIRO_MODEL_KEY, normalizeWiroModelKey } from './wiro/models.js'

const DEFAULT_PROVIDER_BY_FEATURE = {
  [AI_FEATURES.VIDEO_ANALYSIS]: 'wiro',
  [AI_FEATURES.SPEECH_TO_TEXT]: 'wiro',
  [AI_FEATURES.NICHE_GENERATION]: 'gemini'
}

const DEFAULT_FEATURE_SETTINGS = {
  [AI_FEATURES.VIDEO_ANALYSIS]: {
    modelKeyByProvider: {
      wiro: DEFAULT_WIRO_MODEL_KEY,
      gemini: DEFAULT_GEMINI_MODEL_KEY
    }
  },
  [AI_FEATURES.SPEECH_TO_TEXT]: {
    modelKeyByProvider: {}
  },
  [AI_FEATURES.NICHE_GENERATION]: {
    modelKeyByProvider: {
      gemini: DEFAULT_GEMINI_MODEL_KEY
    }
  }
}

export class ProviderSettingsStore {
  constructor({ app }) {
    this.app = app
    this.state = {
      selectedProviders: { ...DEFAULT_PROVIDER_BY_FEATURE },
      featureSettings: structuredClone(DEFAULT_FEATURE_SETTINGS)
    }
  }

  load() {
    try {
      const savedState = JSON.parse(fs.readFileSync(this.getStatePath(), 'utf8'))

      this.state = normalizeState(savedState)
    } catch {
      this.state = this.loadLegacyState()
      this.save()
    }
  }

  save() {
    fs.writeFileSync(this.getStatePath(), JSON.stringify(this.state, null, 2))
  }

  setFeatureProvider(featureKey, providerKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)

    this.state = {
      ...this.state,
      selectedProviders: {
        ...this.state.selectedProviders,
        [normalizedFeatureKey]: String(providerKey ?? '').trim()
      }
    }
    this.save()

    return this.getSnapshot()
  }

  setFeatureModel(featureKey, providerKey, modelKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const normalizedProviderKey = String(providerKey ?? '').trim()

    if (!normalizedProviderKey) {
      throw new Error('A provider is required.')
    }

    this.state = {
      ...this.state,
      featureSettings: {
        ...this.state.featureSettings,
        [normalizedFeatureKey]: {
          ...(this.state.featureSettings[normalizedFeatureKey] ?? {}),
          modelKeyByProvider: {
            ...(this.state.featureSettings[normalizedFeatureKey]?.modelKeyByProvider ?? {}),
            [normalizedProviderKey]: normalizeModelKeyForProvider(normalizedProviderKey, modelKey)
          }
        }
      }
    }
    this.save()

    return this.getSnapshot()
  }

  getSelectedProviderKey(featureKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)

    return this.state.selectedProviders[normalizedFeatureKey] ?? DEFAULT_PROVIDER_BY_FEATURE[normalizedFeatureKey]
  }

  getFeatureModelKey(featureKey, providerKey) {
    const normalizedFeatureKey = normalizeAiFeatureKey(featureKey)
    const normalizedProviderKey = String(providerKey ?? this.getSelectedProviderKey(normalizedFeatureKey)).trim()

    return this.state.featureSettings[normalizedFeatureKey]?.modelKeyByProvider?.[normalizedProviderKey] ?? null
  }

  getSnapshot() {
    return structuredClone(this.state)
  }

  getStatePath() {
    return path.join(this.app.getPath('userData'), 'ai-provider-state.json')
  }

  loadLegacyState() {
    const state = {
      selectedProviders: { ...DEFAULT_PROVIDER_BY_FEATURE },
      featureSettings: structuredClone(DEFAULT_FEATURE_SETTINGS)
    }

    try {
      const legacyState = JSON.parse(fs.readFileSync(path.join(this.app.getPath('userData'), 'llm-model-state.json'), 'utf8'))
      state.featureSettings[AI_FEATURES.VIDEO_ANALYSIS].modelKeyByProvider.wiro = normalizeWiroModelKey(
        legacyState.selectedModelKey
      )
    } catch {
      state.featureSettings[AI_FEATURES.VIDEO_ANALYSIS].modelKeyByProvider.wiro = DEFAULT_WIRO_MODEL_KEY
    }

    return state
  }
}

function normalizeState(value) {
  const selectedProviders = { ...DEFAULT_PROVIDER_BY_FEATURE }

  for (const featureKey of AI_FEATURE_ORDER) {
    const providerKey = String(value?.selectedProviders?.[featureKey] ?? selectedProviders[featureKey] ?? '').trim()

    if (providerKey) {
      selectedProviders[featureKey] = providerKey
    }
  }

  const featureSettings = structuredClone(DEFAULT_FEATURE_SETTINGS)
  const legacyWiroModelKey = value?.providerSettings?.wiro?.selectedModelKey

  try {
    featureSettings[AI_FEATURES.VIDEO_ANALYSIS].modelKeyByProvider.wiro = normalizeWiroModelKey(
      value?.featureSettings?.[AI_FEATURES.VIDEO_ANALYSIS]?.modelKeyByProvider?.wiro ?? legacyWiroModelKey
    )
  } catch {
    featureSettings[AI_FEATURES.VIDEO_ANALYSIS].modelKeyByProvider.wiro = DEFAULT_WIRO_MODEL_KEY
  }

  for (const featureKey of AI_FEATURE_ORDER) {
    const savedFeatureSettings = value?.featureSettings?.[featureKey]

    if (!savedFeatureSettings?.modelKeyByProvider || typeof savedFeatureSettings.modelKeyByProvider !== 'object') {
      continue
    }

    for (const [providerKey, modelKey] of Object.entries(savedFeatureSettings.modelKeyByProvider)) {
      if (featureKey === AI_FEATURES.VIDEO_ANALYSIS && providerKey === 'wiro') {
        continue
      }

      featureSettings[featureKey].modelKeyByProvider[providerKey] = normalizeModelKeyForProvider(providerKey, modelKey)
    }
  }

  return {
    selectedProviders,
    featureSettings
  }
}

function normalizeModelKeyForProvider(providerKey, modelKey) {
  if (providerKey === 'wiro') {
    return normalizeWiroModelKey(modelKey)
  }

  if (providerKey === 'gemini') {
    return normalizeGeminiModelKey(modelKey)
  }

  return String(modelKey ?? '').trim()
}
