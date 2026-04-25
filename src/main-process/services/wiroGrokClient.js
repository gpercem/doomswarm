import path from 'node:path'
import { Blob } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import { DEFAULT_WIRO_MODEL_KEY, getWiroModel } from '../config/wiroModels.js'

const WIRO_API_URL = 'https://api.wiro.ai/v1'
const WIRO_TASK_DETAIL_URL = 'https://api.wiro.ai/v1/Task/Detail'
const WIRO_TASK_CANCEL_URL = 'https://api.wiro.ai/v1/Task/Cancel'
const WIRO_TASK_KILL_URL = 'https://api.wiro.ai/v1/Task/Kill'
const WIRO_FACELESS_VIDEO_URL = 'https://api.wiro.ai/v1/Run/wiro/faceless-video-generator'
const MAX_INPUT_IMAGES = 20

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
  constructor({ apiKey = process.env.WIRO_API_KEY, debugStore = null, modelStore = null } = {}) {
    this.apiKey = apiKey
    this.debugStore = debugStore
    this.modelStore = modelStore
    this.taskDebugRequestIds = new Map()
  }

  async runText(prompt, options = {}) {
    return this.run({ prompt, options })
  }

  async runImage({ prompt, inputImages = [], options = {} }) {
    return this.run({ prompt, inputImages, options })
  }

  async runFacelessVideo(request) {
    const normalizedRequest = normalizeFacelessVideoRequest(request)
    const debugRequestId = this.debugStore?.beginRequest({
      provider: 'wiro:faceless-video-generator',
      kind: 'video',
      prompt: normalizedRequest.prompt,
      inputImages: [],
      options: normalizedRequest
    })

    try {
      const data = await this.postJson(WIRO_FACELESS_VIDEO_URL, {
        headers: this.getJsonHeaders(),
        body: JSON.stringify(normalizedRequest)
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

  async run({ prompt, inputImages = [], options = {} }) {
    const normalizedPrompt = normalizePrompt(prompt)
    const normalizedImages = normalizeInputImages(inputImages)
    const model = this.getModel(options.modelKey)
    const runOptions = getRunOptions(model, options)
    const debugRequestId = this.debugStore?.beginRequest({
      provider: model.providerKey,
      kind: normalizedImages.length ? 'image' : 'text',
      prompt: normalizedPrompt,
      inputImages: normalizedImages,
      options: {
        ...runOptions,
        modelKey: model.key
      }
    })
    const formData = new FormData()

    try {
      for (const inputImage of normalizedImages) {
        await appendInputImage(formData, inputImage, model.inputFileField)
      }

      appendRunOptions(formData, normalizedPrompt, runOptions, model)

      const data = await this.postJson(getRunUrl(model), {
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
    const normalizedTaskReference = normalizeTaskDetailReference(taskReference)
    const debugRequestId = this.getTaskDebugRequestId(normalizedTaskReference)

    return this.postJson(WIRO_TASK_DETAIL_URL, {
      headers: this.getJsonHeaders(),
      body: JSON.stringify(normalizedTaskReference)
    }).then((data) => {
      if (debugRequestId) {
        this.debugStore?.appendTaskDetail(debugRequestId, data)
        attachDebugRequestId(data, debugRequestId)
      }

      return data
    }).catch((error) => {
      if (debugRequestId) {
        this.debugStore?.failRequest(debugRequestId, error)
      }

      throw error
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

  getSelectedModelKey() {
    return this.modelStore?.getSelectedModelKey() ?? DEFAULT_WIRO_MODEL_KEY
  }

  getModel(modelKey) {
    return getWiroModel(modelKey ?? this.getSelectedModelKey())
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

function normalizePrompt(prompt) {
  const normalizedPrompt = String(prompt ?? '').trim()

  if (!normalizedPrompt) {
    throw new Error('A prompt is required.')
  }

  return normalizedPrompt
}

function normalizeFacelessVideoRequest(request) {
  if (!request || typeof request !== 'object' || Array.isArray(request)) {
    throw new Error('A faceless video request object is required.')
  }

  const normalizedRequest = Object.fromEntries(
    Object.entries(request)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => [key, String(value)])
  )

  if (!normalizedRequest.prompt?.trim()) {
    throw new Error('A faceless video prompt is required.')
  }

  return normalizedRequest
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

async function appendInputImage(formData, inputImage, inputFileField) {
  if (inputImage.url) {
    formData.append(inputFileField, inputImage.url)
    return
  }

  const filePath = path.resolve(inputImage.filePath)
  const bytes = await readFile(filePath)
  const contentType = IMAGE_CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream'

  formData.append(inputFileField, new Blob([bytes], { type: contentType }), path.basename(filePath))
}

function getRunOptions(model, options) {
  const { modelKey, ...customOptions } = options

  return {
    ...model.defaultOptions,
    ...customOptions
  }
}

function appendRunOptions(formData, prompt, runOptions, model) {
  formData.append('prompt', prompt)

  for (const optionField of model.optionFields) {
    if (!shouldAppendOption(runOptions[optionField])) {
      continue
    }

    formData.append(optionField, serializeRunOption(runOptions[optionField]))
  }
}

function getRunUrl(model) {
  return `${WIRO_API_URL}${model.runPath}`
}

function shouldAppendOption(value) {
  return value !== undefined && value !== null && value !== ''
}

function serializeRunOption(value) {
  if (typeof value === 'boolean') {
    return String(value)
  }

  return String(value)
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

function normalizeTaskDetailReference(taskReference) {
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
    throw new Error(`WIRO returned a non-JSON response: ${responseText.slice(0, 200)}`)
  }
}
