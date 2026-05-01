import {
  createVideoAnalysisPrompt,
  extractModelText,
  findStructuredCommentary,
  parseStructuredJson
} from '../videoAnalysisShared.js'

const TASK_POLL_INTERVAL_MS = 2_000
const TASK_TIMEOUT_MS = 300_000

export class WiroVideoAnalysisProvider {
  constructor({ wiroGrokClient, wiroSpeechToTextClient = null }) {
    this.wiroGrokClient = wiroGrokClient
    this.wiroSpeechToTextClient = wiroSpeechToTextClient
  }

  get key() {
    return this.wiroGrokClient.getModel().providerKey
  }

  async analyzeVideo({ videoData, screenshotSheetPath, screenshotCount, userNiche, audioCapture, transcription, modelKey }) {
    const resolvedTranscription = transcription ?? (await this.transcribeAudioCapture(audioCapture))
    const prompt = createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche, transcription: resolvedTranscription })
    const runResponse = await this.wiroGrokClient.runImage({
      prompt,
      inputImages: [screenshotSheetPath],
      options: {
        temperature: 0.2,
        topP: 0.9,
        maxOutputTokens: 4096,
        reasoning: false,
        webSearch: false,
        modelKey
      }
    })
    const taskDetail = await this.resolveTaskIfNeeded(runResponse)
    const responseForParsing = taskDetail ?? runResponse
    const text =
      extractModelText(responseForParsing) ??
      (taskDetail ? await fetchTextOutput(taskDetail) : null) ??
      extractModelText(runResponse)
    const commentary = parseStructuredJson(text) ?? findStructuredCommentary(responseForParsing)

    if (!commentary && !text) {
      throw new Error('The video analysis provider returned no readable analysis.')
    }

    return {
      commentary,
      commentaryText: text,
      providerKey: this.key,
      providerResponse: {
        transcription: resolvedTranscription,
        runResponse,
        taskDetail
      }
    }
  }

  async transcribeAudioCapture(audioCapture) {
    if (!audioCapture?.path) {
      return audioCapture?.error
        ? {
            enabled: true,
            available: false,
            error: audioCapture.error
          }
        : null
    }

    if (!this.wiroSpeechToTextClient) {
      return {
        enabled: true,
        available: false,
        audioCapture,
        error: 'Speech-to-text client is not configured.'
      }
    }

    try {
      const runResponse = await this.wiroSpeechToTextClient.runSpeechToText({
        inputAudio: audioCapture.path
      })
      const taskDetail = await this.resolveSpeechTaskIfNeeded(runResponse)
      const responseForParsing = taskDetail ?? runResponse
      const rawText =
        extractTranscriptText(responseForParsing) ??
        (taskDetail ? await fetchTextOutput(taskDetail) : null) ??
        extractTranscriptText(runResponse)
      const text = normalizeTranscriptText(rawText)

      return {
        enabled: true,
        available: Boolean(text),
        text,
        rawText,
        audioCapture,
        runResponse,
        taskDetail,
        error: text ? null : 'The STT task finished without readable transcript text.'
      }
    } catch (error) {
      return {
        enabled: true,
        available: false,
        audioCapture,
        error: error.message
      }
    }
  }

  async resolveSpeechTaskIfNeeded(runResponse) {
    const taskReference = getTaskReference(runResponse)

    if (!taskReference || hasTranscriptOutput(runResponse)) {
      return null
    }

    const startedAt = Date.now()
    let latestDetail = null

    while (Date.now() - startedAt < TASK_TIMEOUT_MS) {
      await delay(TASK_POLL_INTERVAL_MS)
      latestDetail = await this.wiroSpeechToTextClient.getTaskDetail(taskReference)

      if (isFailedTask(latestDetail)) {
        throw new Error(extractTranscriptText(latestDetail) ?? 'The speech-to-text task failed.')
      }

      if (isCompletedTask(latestDetail)) {
        if (hasTranscriptOutput(latestDetail) || findFirstTextOutputFile(latestDetail)) {
          return latestDetail
        }

        throw new Error('The speech-to-text task finished without readable output.')
      }

      if (!hasRunningTaskStatus(latestDetail) && hasTranscriptOutput(latestDetail)) {
        return latestDetail
      }
    }

    throw new Error('Timed out waiting for the speech-to-text task.')
  }

  async resolveTaskIfNeeded(runResponse) {
    const taskReference = getTaskReference(runResponse)

    if (!taskReference || hasModelOutput(runResponse)) {
      return null
    }

    const startedAt = Date.now()
    let latestDetail = null

    while (Date.now() - startedAt < TASK_TIMEOUT_MS) {
      await delay(TASK_POLL_INTERVAL_MS)
      latestDetail = await this.wiroGrokClient.getTaskDetail(taskReference)

      if (isFailedTask(latestDetail)) {
        throw new Error(extractModelText(latestDetail) ?? 'The video analysis task failed.')
      }

      if (isCompletedTask(latestDetail)) {
        if (hasModelOutput(latestDetail) || findFirstTextOutputFile(latestDetail)) {
          return latestDetail
        }

        throw new Error('The video analysis task finished without readable output.')
      }

      if (!hasRunningTaskStatus(latestDetail) && hasModelOutput(latestDetail)) {
        return latestDetail
      }
    }

    throw new Error('Timed out waiting for the video analysis task.')
  }
}

function hasTranscriptOutput(value) {
  return Boolean(extractTranscriptText(value))
}

function normalizeTranscriptText(value) {
  if (!value || typeof value !== 'string') {
    return ''
  }

  const trimmed = value.trim()

  if (!trimmed) {
    return ''
  }

  const parsed = parseMaybeJson(trimmed)
  const parsedText = parsed ? extractTranscriptText(parsed) : null

  return String(parsedText || trimmed)
    .replace(/\s+/g, ' ')
    .trim()
}

function extractTranscriptText(value, visited = new WeakSet()) {
  if (typeof value === 'string') {
    const trimmed = value.trim()

    if (!trimmed) {
      return null
    }

    const parsed = parseMaybeJson(trimmed)

    return parsed ? extractTranscriptText(parsed, visited) ?? trimmed : trimmed
  }

  if (Array.isArray(value)) {
    const parts = value.map((item) => extractTranscriptText(item, visited)).filter(Boolean)

    return parts.length > 0 ? parts.join('\n') : null
  }

  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  for (const key of [
    'transcript',
    'transcription',
    'caption',
    'captions',
    'text',
    'words',
    'segments',
    'utterances',
    'debugoutput',
    'output',
    'response',
    'message',
    'raw'
  ]) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      continue
    }

    const nested = extractTranscriptText(value[key], visited)

    if (nested) {
      return nested
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (TRANSCRIPT_IGNORED_KEYS.has(key.toLowerCase())) {
      continue
    }

    if (!child || typeof child !== 'object') {
      continue
    }

    const nested = extractTranscriptText(child, visited)

    if (nested) {
      return nested
    }
  }

  return null
}

function parseMaybeJson(value) {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

const TRANSCRIPT_IGNORED_KEYS = new Set([
  'parameters',
  'inputaudio',
  'inputaudiourl',
  'prompt',
  'inputimage',
  'inputall',
  'inputimages',
  'systeminstructions',
  'user_id',
  'session_id',
  'taskreference',
  'socketaccesstoken',
  'media',
  'categories'
])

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

function hasModelOutput(value) {
  return Boolean(extractModelText(value) || findStructuredCommentary(value))
}

function isCompletedTask(value) {
  const status = String(findFirstValue(value, ['status', 'state']) ?? '').toLowerCase()

  return ['task_postprocess_end', 'complete', 'completed', 'done', 'success', 'succeeded', 'finished'].some((token) =>
    status.includes(token)
  )
}

function hasRunningTaskStatus(value) {
  const status = String(findFirstValue(value, ['status', 'state']) ?? '').toLowerCase()

  const runningStatuses = [
    'task_queue',
    'task_accept',
    'task_assign',
    'task_preprocess_start',
    'task_preprocess_end',
    'task_start',
    'task_output',
    'task_postprocess_start'
  ]

  return runningStatuses.includes(status) || status.includes('running') || status.includes('processing')
}

function isFailedTask(value) {
  const status = String(findFirstValue(value, ['status', 'state']) ?? '').toLowerCase()

  return ['fail', 'failed', 'error', 'cancel', 'killed'].some((token) => status.includes(token))
}

async function fetchTextOutput(value) {
  const output = findFirstTextOutputFile(value)

  if (!output?.url) {
    return null
  }

  try {
    const response = await fetch(output.url)

    if (!response.ok) {
      return null
    }

    return await response.text()
  } catch {
    return null
  }
}

function findFirstTextOutputFile(value, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  if (typeof value.url === 'string' && isLikelyTextOutput(value)) {
    return value
  }

  for (const child of Object.values(value)) {
    const found = findFirstTextOutputFile(child, visited)

    if (found) {
      return found
    }
  }

  return null
}

function isLikelyTextOutput(output) {
  const contentType = String(output.contenttype ?? output.contentType ?? '').toLowerCase()
  const name = String(output.name ?? '').toLowerCase()

  return (
    contentType.startsWith('text/') ||
    contentType.includes('json') ||
    name.endsWith('.txt') ||
    name.endsWith('.json') ||
    name.endsWith('.md')
  )
}

function findFirstValue(value, keys, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(value, key) && value[key] !== undefined && value[key] !== null) {
      return value[key]
    }
  }

  for (const child of Object.values(value)) {
    const found = findFirstValue(child, keys, visited)

    if (found !== null && found !== undefined) {
      return found
    }
  }

  return null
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
