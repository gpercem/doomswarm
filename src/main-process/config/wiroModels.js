export const DEFAULT_WIRO_MODEL_KEY = 'xai/grok-4-1-fast'

export const WIRO_MODEL_ORDER = [
  'xai/grok-4-1-fast',
  'xai/grok-4-20',
  'google/gemini-3-flash'
]

export const WIRO_MODELS = {
  'xai/grok-4-1-fast': {
    key: 'xai/grok-4-1-fast',
    label: 'Grok 4.1 Fast',
    providerKey: 'wiro:xai/grok-4-1-fast',
    runPath: '/Run/xai/grok-4-1-fast',
    inputFileField: 'inputImage',
    optionFields: ['reasoning', 'webSearch', 'maxOutputTokens', 'temperature', 'topP', 'callbackUrl'],
    defaultOptions: {
      reasoning: false,
      webSearch: false,
      maxOutputTokens: 65536,
      temperature: 1,
      topP: 1
    }
  },
  'xai/grok-4-20': {
    key: 'xai/grok-4-20',
    label: 'Grok 4.20',
    providerKey: 'wiro:xai/grok-4-20',
    runPath: '/Run/xai/grok-4-20',
    inputFileField: 'inputImage',
    optionFields: [
      'user_id',
      'session_id',
      'reasoning',
      'webSearch',
      'systemInstructions',
      'maxOutputTokens',
      'temperature',
      'topP',
      'callbackUrl'
    ],
    defaultOptions: {
      reasoning: false,
      webSearch: false,
      maxOutputTokens: 65536,
      temperature: 1,
      topP: 1
    }
  },
  'google/gemini-3-flash': {
    key: 'google/gemini-3-flash',
    label: 'Gemini 3 Flash',
    providerKey: 'wiro:google/gemini-3-flash',
    runPath: '/Run/google/gemini-3-flash',
    inputFileField: 'inputAll',
    optionFields: [
      'user_id',
      'session_id',
      'systemInstructions',
      'thinkingLevel',
      'temperature',
      'topP',
      'maxOutputTokens',
      'callbackUrl'
    ],
    defaultOptions: {
      thinkingLevel: 'low',
      maxOutputTokens: 65536,
      temperature: 1,
      topP: 1
    }
  }
}

export function getWiroModel(modelKey) {
  const normalizedModelKey = normalizeWiroModelKey(modelKey)

  return WIRO_MODELS[normalizedModelKey]
}

export function normalizeWiroModelKey(modelKey) {
  const normalizedModelKey = String(modelKey || DEFAULT_WIRO_MODEL_KEY).trim().toLowerCase()

  if (!WIRO_MODELS[normalizedModelKey]) {
    throw new Error(`Unknown Wiro model: ${modelKey}`)
  }

  return normalizedModelKey
}

export function listWiroModels() {
  return WIRO_MODEL_ORDER.map((modelKey) => {
    const model = WIRO_MODELS[modelKey]

    return {
      key: model.key,
      label: model.label
    }
  })
}
