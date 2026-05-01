import { DEFAULT_GEMINI_MODEL_KEY, normalizeGeminiModelKey } from './models.js'

const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
const MAX_INPUT_LENGTH = 8_000

export class GeminiNicheClient {
  constructor({
    apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GEMINI_API_KEY,
    apiKeyProvider = null,
    model = process.env.DOOMSWARM_NICHE_GEMINI_MODEL,
    debugStore = null
  } = {}) {
    this.apiKey = apiKey
    this.apiKeyProvider = apiKeyProvider
    this.model = normalizeGeminiModelKey(model || DEFAULT_GEMINI_MODEL_KEY)
    this.debugStore = debugStore
  }

  async analyze({ sourceType, value, modelKey }) {
    const normalizedSourceType = normalizeSourceType(sourceType)
    const normalizedValue = normalizeValue(value)
    const normalizedModelKey = normalizeGeminiModelKey(modelKey || this.model)
    const prompt = createNichePrompt({ sourceType: normalizedSourceType, value: normalizedValue })
    const data = await this.postGenerateContent(prompt, normalizedModelKey)
    const text = extractGeminiText(data)

    if (!text) {
      throw new Error('Gemini returned no readable niche summary.')
    }

    return {
      sourceType: normalizedSourceType,
      input: normalizedValue,
      output: text,
      updatedAt: Date.now(),
      provider: 'gemini',
      model: normalizedModelKey,
      grounding: extractGrounding(data)
    }
  }

  async testConnection({ modelKey } = {}) {
    const normalizedModelKey = normalizeGeminiModelKey(modelKey || this.model)
    const data = await this.postGenerateContent('Reply with exactly OK.', normalizedModelKey, {
      useSearch: false,
      maxOutputTokens: 8
    })
    const text = extractGeminiText(data)

    return {
      ok: Boolean(text),
      message: text ? `Gemini answered: ${text.slice(0, 80)}` : 'Gemini returned an empty response.'
    }
  }

  async generateContent({ prompt, modelKey, parts = [], inputImages = [], kind = 'text', generationConfig = {} }) {
    const normalizedModelKey = normalizeGeminiModelKey(modelKey || this.model)
    const normalizedPrompt = String(prompt ?? '').trim()

    if (!normalizedPrompt) {
      throw new Error('A prompt is required.')
    }

    const debugRequestId = this.debugStore?.beginRequest({
      provider: `gemini:${normalizedModelKey}`,
      kind,
      prompt: normalizedPrompt,
      inputImages,
      options: generationConfig
    })

    try {
      const data = await this.postGenerateContentParts(
        [...parts, { text: normalizedPrompt }],
        normalizedModelKey,
        generationConfig
      )

      if (debugRequestId) {
        this.debugStore.completeRequest(debugRequestId, { response: data })
      }

      return data
    } catch (error) {
      if (debugRequestId) {
        this.debugStore.failRequest(debugRequestId, error)
      }

      throw error
    }
  }

  async postGenerateContent(prompt, modelKey, { useSearch = true, maxOutputTokens = 900 } = {}) {
    const body = {
      contents: [
        {
          parts: [{ text: prompt }]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        topP: 0.9,
        maxOutputTokens
      }
    }

    if (useSearch) {
      body.tools = [
        {
          google_search: {}
        }
      ]
    }

    const response = await fetch(`${GEMINI_API_URL}/${encodeURIComponent(modelKey)}:generateContent`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': this.getApiKey(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    })
    const responseText = await response.text()
    const data = responseText ? parseJsonResponse(responseText) : null

    if (!response.ok) {
      throw new Error(`Gemini request failed (${response.status}): ${getGeminiErrorMessage(data, response.statusText)}`)
    }

    return data
  }

  async postGenerateContentParts(parts, modelKey, generationConfig = {}) {
    const response = await fetch(`${GEMINI_API_URL}/${encodeURIComponent(modelKey)}:generateContent`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': this.getApiKey(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [
          {
            parts
          }
        ],
        generationConfig: {
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 4096,
          ...generationConfig
        }
      })
    })
    const responseText = await response.text()
    const data = responseText ? parseJsonResponse(responseText) : null

    if (!response.ok) {
      throw new Error(`Gemini request failed (${response.status}): ${getGeminiErrorMessage(data, response.statusText)}`)
    }

    return data
  }

  getApiKey() {
    const apiKey = typeof this.apiKeyProvider === 'function' ? this.apiKeyProvider() : this.apiKey

    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured.')
    }

    return apiKey
  }
}

function createNichePrompt({ sourceType, value }) {
  const sourceLabel = getSourceLabel(sourceType)

  return [
    'You are a niche strategist for a short-form content research app.',
    'Use Google Search grounding when the input is a website or social profile. If the input is a self-description, summarize only from the supplied description and use search only if the text names a public brand/person that needs clarification.',
    'Infer the user niche narrowly enough that future content agents can use it as a targeting variable.',
    'Return plain text only. Do not use Markdown, headings, bullet points, citations, or JSON.',
    'Write 3 short paragraphs:',
    '1. A concise niche statement.',
    '2. What the user does, sells, teaches, or represents.',
    '3. The content this user should look for or create, including themes, audience, and formats.',
    `Input type: ${sourceLabel}`,
    'Input:',
    value
  ].join('\n\n')
}

function normalizeSourceType(sourceType) {
  const normalizedSourceType = String(sourceType ?? '').trim()

  if (['website', 'social', 'description'].includes(normalizedSourceType)) {
    return normalizedSourceType
  }

  throw new Error('Choose website, social, or description.')
}

function normalizeValue(value) {
  const normalizedValue = String(value ?? '').trim()

  if (!normalizedValue) {
    throw new Error('Enter something to analyze.')
  }

  return normalizedValue.slice(0, MAX_INPUT_LENGTH)
}

function getSourceLabel(sourceType) {
  if (sourceType === 'website') {
    return 'Website'
  }

  if (sourceType === 'social') {
    return 'Social media link'
  }

  return 'Self-description'
}

function extractGeminiText(value) {
  const parts = value?.candidates?.[0]?.content?.parts ?? []

  return parts
    .map((part) => part?.text)
    .filter(Boolean)
    .join('\n')
    .trim()
}

function extractGrounding(value) {
  const metadata = value?.candidates?.[0]?.groundingMetadata

  if (!metadata) {
    return null
  }

  return {
    webSearchQueries: metadata.webSearchQueries ?? [],
    sources: (metadata.groundingChunks ?? [])
      .map((chunk) => chunk?.web)
      .filter((web) => web?.uri)
      .map((web) => ({
        title: web.title ?? web.uri,
        uri: web.uri
      }))
  }
}

function getGeminiErrorMessage(data, fallback) {
  return data?.error?.message ?? data?.errors?.[0]?.message ?? fallback
}

function parseJsonResponse(responseText) {
  try {
    return JSON.parse(responseText)
  } catch {
    throw new Error(`Gemini returned a non-JSON response: ${responseText.slice(0, 200)}`)
  }
}
