import path from 'node:path'
import { Blob } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import { WIRO_SPEECH_TO_TEXT } from './speechToText.js'

const WIRO_API_URL = 'https://api.wiro.ai/v1'
const WIRO_TASK_DETAIL_URL = 'https://api.wiro.ai/v1/Task/Detail'

const AUDIO_CONTENT_TYPES = new Map([
  ['.aac', 'audio/aac'],
  ['.flac', 'audio/flac'],
  ['.m4a', 'audio/mp4'],
  ['.mp3', 'audio/mpeg'],
  ['.ogg', 'audio/ogg'],
  ['.opus', 'audio/opus'],
  ['.wav', 'audio/wav'],
  ['.weba', 'audio/webm'],
  ['.webm', 'audio/webm']
])

export class WiroSpeechToTextClient {
  constructor({ apiKey = process.env.WIRO_API_KEY, apiKeyProvider = null, debugStore = null } = {}) {
    this.apiKey = apiKey
    this.apiKeyProvider = apiKeyProvider
    this.debugStore = debugStore
    this.taskDebugRequestIds = new Map()
  }

  async runSpeechToText({ inputAudio, inputAudioUrl, options = {} }) {
    const audioInput = normalizeAudioInput({ inputAudio, inputAudioUrl })
    const runOptions = {
      ...WIRO_SPEECH_TO_TEXT.defaultOptions,
      ...options
    }
    const debugRequestId = this.debugStore?.beginRequest({
      provider: WIRO_SPEECH_TO_TEXT.providerKey,
      kind: 'audio',
      prompt: audioInput.url ?? audioInput.filePath,
      inputImages: [],
      options: runOptions
    })
    const formData = new FormData()

    try {
      await appendInputAudio(formData, audioInput)

      formData.append(WIRO_SPEECH_TO_TEXT.inputAudioUrlField, audioInput.url ?? '')

      for (const optionField of WIRO_SPEECH_TO_TEXT.optionFields) {
        if (runOptions[optionField] !== undefined && runOptions[optionField] !== null) {
          formData.append(optionField, String(runOptions[optionField]))
        }
      }

      const data = await this.postJson(`${WIRO_API_URL}${WIRO_SPEECH_TO_TEXT.runPath}`, {
        headers: this.getApiHeaders(),
        body: formData
      })
      const taskReference = getTaskReference(data)

      if (debugRequestId) {
        if (taskReference) {
          this.rememberTaskDebugRequest(taskReference, debugRequestId)
        }

        this.debugStore.completeRequest(debugRequestId, { response: data, taskReference })
        attachDebugRequestId(data, debugRequestId)
      }

      return data
    } catch (error) {
      if (debugRequestId) {
        this.debugStore.failRequest(debugRequestId, error)
      }

      throw error
    }
  }

  async getTaskDetail(taskReference) {
    const normalizedTaskReference = normalizeTaskReference(taskReference)
    const debugRequestId = this.getTaskDebugRequestId(normalizedTaskReference)

    return this.postJson(WIRO_TASK_DETAIL_URL, {
      headers: this.getJsonHeaders(),
      body: JSON.stringify(normalizedTaskReference)
    })
      .then((data) => {
        if (debugRequestId) {
          this.debugStore?.appendTaskDetail(debugRequestId, data)
          attachDebugRequestId(data, debugRequestId)
        }

        return data
      })
      .catch((error) => {
        if (debugRequestId) {
          this.debugStore?.failRequest(debugRequestId, error)
        }

        throw error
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
    const apiKey = typeof this.apiKeyProvider === 'function' ? this.apiKeyProvider() : this.apiKey

    if (!apiKey) {
      throw new Error('WIRO_API_KEY is not configured.')
    }

    return apiKey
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

      throw new Error(`WIRO STT request failed (${response.status}): ${message}`)
    }

    return data
  }

  rememberTaskDebugRequest(taskReference, debugRequestId) {
    for (const key of getTaskReferenceKeys(taskReference)) {
      this.taskDebugRequestIds.set(key, debugRequestId)
    }
  }

  getTaskDebugRequestId(taskReference) {
    for (const key of getTaskReferenceKeys(taskReference)) {
      const debugRequestId = this.taskDebugRequestIds.get(key)

      if (debugRequestId) {
        return debugRequestId
      }
    }

    return null
  }
}

function normalizeAudioInput({ inputAudio, inputAudioUrl }) {
  if (inputAudioUrl) {
    return { url: String(inputAudioUrl) }
  }

  if (!inputAudio) {
    throw new Error('An inputAudio file or inputAudioUrl is required.')
  }

  if (typeof inputAudio === 'string') {
    return isHttpUrl(inputAudio) ? { url: inputAudio } : { filePath: inputAudio }
  }

  if (inputAudio?.url) {
    return { url: String(inputAudio.url) }
  }

  if (inputAudio?.path || inputAudio?.filePath) {
    return { filePath: String(inputAudio.path ?? inputAudio.filePath) }
  }

  throw new Error('inputAudio must be a file path, URL, or object with url/path.')
}

async function appendInputAudio(formData, audioInput) {
  if (audioInput.url) {
    formData.append(WIRO_SPEECH_TO_TEXT.inputAudioField, '')
    return
  }

  const filePath = path.resolve(audioInput.filePath)
  const bytes = await readFile(filePath)
  const contentType = AUDIO_CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream'

  formData.append(WIRO_SPEECH_TO_TEXT.inputAudioField, new Blob([bytes], { type: contentType }), path.basename(filePath))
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

function getTaskReference(value) {
  const found = findFirstObjectWithKey(value, ['taskid', 'tasktoken', 'socketaccesstoken'])

  if (!found) {
    return null
  }

  if (found.taskid) {
    return { taskid: String(found.taskid) }
  }

  if (found.tasktoken) {
    return { tasktoken: String(found.tasktoken) }
  }

  return { socketaccesstoken: String(found.socketaccesstoken) }
}

function getTaskReferenceKeys(taskReference) {
  if (!taskReference || typeof taskReference !== 'object') {
    return []
  }

  const keys = ['taskid', 'tasktoken', 'socketaccesstoken']
    .filter((key) => taskReference[key])
    .map((key) => `${key}:${String(taskReference[key])}`)

  if (taskReference.socketaccesstoken) {
    keys.push(`tasktoken:${String(taskReference.socketaccesstoken)}`)
  }

  return keys
}

function findFirstObjectWithKey(value, keys, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  if (keys.some((key) => Object.prototype.hasOwnProperty.call(value, key))) {
    return value
  }

  for (const child of Object.values(value)) {
    const found = findFirstObjectWithKey(child, keys, visited)

    if (found) {
      return found
    }
  }

  return null
}

function attachDebugRequestId(data, debugRequestId) {
  if (!data || typeof data !== 'object') {
    return
  }

  Object.defineProperty(data, '__doomswarmDebugRequestId', {
    value: debugRequestId,
    enumerable: false,
    configurable: true
  })
}

function isHttpUrl(value) {
  return /^https?:\/\//i.test(value)
}

function parseJsonResponse(responseText) {
  try {
    return JSON.parse(responseText)
  } catch {
    throw new Error(`WIRO STT returned a non-JSON response: ${responseText.slice(0, 200)}`)
  }
}
