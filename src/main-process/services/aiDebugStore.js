import fs from 'node:fs/promises'
import path from 'node:path'

const IMAGE_CONTENT_TYPES = new Map([
  ['.apng', 'image/apng'],
  ['.avif', 'image/avif'],
  ['.gif', 'image/gif'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp']
])

export class AiDebugStore {
  constructor({ maxEntries = 100 } = {}) {
    this.maxEntries = maxEntries
    this.entries = []
    this.nextId = 1
    this.onChange = null
  }

  setOnChange(callback) {
    this.onChange = callback
  }

  beginRequest({ provider, kind, prompt, inputImages = [], options = {} }) {
    const id = this.nextId
    const now = new Date().toISOString()
    const entry = {
      id,
      provider,
      kind,
      status: 'pending',
      prompt,
      inputImages: inputImages.map((inputImage, index) => normalizeInputImageForDebug(inputImage, id, index)),
      options,
      taskReference: null,
      response: null,
      taskDetails: [],
      error: null,
      createdAt: now,
      updatedAt: now
    }

    this.nextId += 1
    this.entries.unshift(entry)
    this.entries = this.entries.slice(0, this.maxEntries)
    this.notify()

    return id
  }

  completeRequest(id, { response, taskReference } = {}) {
    this.patchRequest(id, {
      status: 'received',
      response,
      taskReference: taskReference ?? null,
      error: null
    })
  }

  failRequest(id, error) {
    this.patchRequest(id, {
      status: 'failed',
      error: serializeError(error)
    })
  }

  appendTaskDetail(id, detail) {
    const entry = this.findEntry(id)

    if (!entry) {
      return
    }

    entry.taskDetails = [
      {
        receivedAt: new Date().toISOString(),
        detail
      },
      ...entry.taskDetails
    ].slice(0, 25)
    entry.status = 'received'
    entry.updatedAt = new Date().toISOString()
    this.notify()
  }

  patchRequest(id, patch) {
    const entry = this.findEntry(id)

    if (!entry) {
      return
    }

    Object.assign(entry, patch, { updatedAt: new Date().toISOString() })
    this.notify()
  }

  listRequests() {
    return this.entries.map((entry) => ({
      ...entry,
      inputImages: entry.inputImages.map((inputImage) => ({ ...inputImage })),
      taskDetails: entry.taskDetails.map((taskDetail) => ({ ...taskDetail }))
    }))
  }

  async getImageDataUrl(requestId, imageId) {
    const entry = this.findEntry(requestId)
    const image = entry?.inputImages.find((candidate) => candidate.id === imageId)

    if (!image) {
      throw new Error('Unknown debug image.')
    }

    if (image.type === 'url') {
      return image.url
    }

    if (!image.path) {
      throw new Error('Debug image has no local path.')
    }

    const filePath = path.resolve(image.path)
    const bytes = await fs.readFile(filePath)
    const contentType = IMAGE_CONTENT_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream'

    return `data:${contentType};base64,${bytes.toString('base64')}`
  }

  findEntry(id) {
    return this.entries.find((entry) => entry.id === Number(id))
  }

  notify() {
    this.onChange?.()
  }
}

function normalizeInputImageForDebug(inputImage, requestId, index) {
  const id = `${requestId}-${index}`

  if (typeof inputImage === 'string') {
    if (/^https?:\/\//i.test(inputImage)) {
      return {
        id,
        type: 'url',
        url: inputImage,
        label: inputImage
      }
    }

    return {
      id,
      type: 'file',
      path: inputImage,
      label: path.basename(inputImage)
    }
  }

  if (inputImage?.url) {
    const url = String(inputImage.url)

    return {
      id,
      type: 'url',
      url,
      label: url
    }
  }

  const filePath = inputImage?.path ?? inputImage?.filePath

  return {
    id,
    type: 'file',
    path: filePath ? String(filePath) : null,
    label: filePath ? path.basename(String(filePath)) : `Image ${index + 1}`
  }
}

function serializeError(error) {
  return {
    message: error?.message ?? String(error),
    stack: error?.stack ?? null
  }
}
