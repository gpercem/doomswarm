import path from 'node:path'
import { Blob } from 'node:buffer'
import { readFile } from 'node:fs/promises'

const WIRO_RUN_URL = 'https://api.wiro.ai/v1/Run/xai/grok-4-1-fast'
const WIRO_TASK_DETAIL_URL = 'https://api.wiro.ai/v1/Task/Detail'
const WIRO_TASK_CANCEL_URL = 'https://api.wiro.ai/v1/Task/Cancel'
const WIRO_TASK_KILL_URL = 'https://api.wiro.ai/v1/Task/Kill'
const MAX_INPUT_IMAGES = 20

const DEFAULT_RUN_OPTIONS = {
  reasoning: false,
  webSearch: false,
  maxOutputTokens: 65536,
  temperature: 1,
  topP: 1
}

const IMAGE_CONTENT_TYPES = new Map([
  ['.apng', 'image/apng'],
  ['.avif', 'image/avif'],
  ['.gif', 'image/gif'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp']
])

export class WiroGrokClient {
  constructor({ apiKey = process.env.WIRO_API_KEY } = {}) {
    this.apiKey = apiKey
  }

  async runText(prompt, options = {}) {
    return this.run({ prompt, options })
  }

  async runImage({ prompt, inputImages = [], options = {} }) {
    return this.run({ prompt, inputImages, options })
  }

  async run({ prompt, inputImages = [], options = {} }) {
    const normalizedPrompt = normalizePrompt(prompt)
    const normalizedImages = normalizeInputImages(inputImages)
    const formData = new FormData()

    for (const inputImage of normalizedImages) {
      await appendInputImage(formData, inputImage)
    }

    appendRunOptions(formData, normalizedPrompt, options)

    return this.postJson(WIRO_RUN_URL, {
      headers: this.getApiHeaders(),
      body: formData
    })
  }

  async getTaskDetail(taskReference) {
    return this.postJson(WIRO_TASK_DETAIL_URL, {
      headers: this.getJsonHeaders(),
      body: JSON.stringify(normalizeTaskReference(taskReference))
    })
  }

  async cancelTask(taskReference) {
    return this.postJson(WIRO_TASK_CANCEL_URL, {
      headers: this.getJsonHeaders(),
      body: JSON.stringify(normalizeTaskReference(taskReference))
    })
  }

  async killTask(taskReference) {
    return this.postJson(WIRO_TASK_KILL_URL, {
      headers: this.getJsonHeaders(),
      body: JSON.stringify(normalizeTaskReference(taskReference))
    })
  }

  getApiHeaders() {
    return {
      'x-api-key': this.getApiKey()
    }
  }

  getJsonHeaders() {
    return {
      ...this.getApiHeaders(),
      'Content-Type': 'application/json'
    }
  }

  getApiKey() {
    if (!this.apiKey) {
      throw new Error('WIRO_API_KEY is not configured.')
    }

    return this.apiKey
  }

  async postJson(url, init) {
    const response = await fetch(url, {
      method: 'POST',
      ...init
    })
    const responseText = await response.text()
    const data = responseText ? parseJsonResponse(responseText) : null

    if (!response.ok) {
      const message = data?.errors?.length ? data.errors.join(', ') : response.statusText

      throw new Error(`WIRO request failed (${response.status}): ${message}`)
    }

    return data
  }
}

function normalizePrompt(prompt) {
  const normalizedPrompt = String(prompt ?? '').trim()

  if (!normalizedPrompt) {
    throw new Error('A prompt is required.')
  }

  return normalizedPrompt
}

function normalizeInputImages(inputImages) {
  const normalizedImages = Array.isArray(inputImages) ? inputImages : [inputImages]
  const compactImages = normalizedImages.filter(Boolean)

  if (compactImages.length > MAX_INPUT_IMAGES) {
    throw new Error(`WIRO accepts up to ${MAX_INPUT_IMAGES} inputImage entries.`)
  }

  return compactImages.map((inputImage) => {
    if (typeof inputImage === 'string') {
      return isHttpUrl(inputImage) ? { url: inputImage } : { filePath: inputImage }
    }

    if (typeof inputImage === 'object') {
      if (inputImage.url) {
        return { url: String(inputImage.url) }
      }

      if (inputImage.path || inputImage.filePath) {
        return { filePath: String(inputImage.path ?? inputImage.filePath) }
      }
    }

    throw new Error('Each input image must be a file path, URL, or object with url/path.')
  })
}

async function appendInputImage(formData, inputImage) {
  if (inputImage.url) {
    formData.append('inputImage', inputImage.url)
    return
  }

  const filePath = path.resolve(inputImage.filePath)
  const bytes = await readFile(filePath)
  const contentType = IMAGE_CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream'

  formData.append('inputImage', new Blob([bytes], { type: contentType }), path.basename(filePath))
}

function appendRunOptions(formData, prompt, options) {
  const runOptions = {
    ...DEFAULT_RUN_OPTIONS,
    ...options
  }

  formData.append('prompt', prompt)
  formData.append('reasoning', String(Boolean(runOptions.reasoning)))
  formData.append('webSearch', String(Boolean(runOptions.webSearch)))
  formData.append('maxOutputTokens', String(runOptions.maxOutputTokens))
  formData.append('temperature', String(runOptions.temperature))
  formData.append('topP', String(runOptions.topP))

  if (runOptions.callbackUrl) {
    formData.append('callbackUrl', String(runOptions.callbackUrl))
  }
}

function normalizeTaskReference(taskReference) {
  if (typeof taskReference === 'string' || typeof taskReference === 'number') {
    return { taskid: String(taskReference) }
  }

  if (!taskReference || typeof taskReference !== 'object') {
    throw new Error('A taskid, tasktoken, or socketaccesstoken is required.')
  }

  if (taskReference.taskid) {
    return { taskid: String(taskReference.taskid) }
  }

  if (taskReference.tasktoken) {
    return { tasktoken: String(taskReference.tasktoken) }
  }

  if (taskReference.socketaccesstoken) {
    return { socketaccesstoken: String(taskReference.socketaccesstoken) }
  }

  throw new Error('A taskid, tasktoken, or socketaccesstoken is required.')
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value)
}

function parseJsonResponse(responseText) {
  try {
    return JSON.parse(responseText)
  } catch {
    throw new Error(`WIRO returned a non-JSON response: ${responseText.slice(0, 200)}`)
  }
}
