export const DEFAULT_GEMINI_MODEL_KEY = 'gemini-2.5-flash'

export const GEMINI_MODEL_ORDER = ['gemini-2.5-flash']

export const GEMINI_MODELS = {
  'gemini-2.5-flash': {
    key: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash'
  }
}

export function normalizeGeminiModelKey(modelKey) {
  const normalizedModelKey = String(modelKey || DEFAULT_GEMINI_MODEL_KEY).trim()

  if (!GEMINI_MODELS[normalizedModelKey]) {
    throw new Error(`Unknown Gemini model: ${modelKey}`)
  }

  return normalizedModelKey
}

export function listGeminiModels() {
  return GEMINI_MODEL_ORDER.map((modelKey) => GEMINI_MODELS[modelKey])
}
