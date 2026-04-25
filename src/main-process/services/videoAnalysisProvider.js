const DEFAULT_PROVIDER_KEY = 'wiro-grok'
const TASK_POLL_INTERVAL_MS = 2_000
const TASK_TIMEOUT_MS = 300_000

export function createVideoAnalysisProvider({
  providerKey = process.env.DOOMSWARM_LLM_PROVIDER,
  wiroGrokClient,
  wiroSpeechToTextClient
}) {
  const normalizedProviderKey = (providerKey || DEFAULT_PROVIDER_KEY).toLowerCase()

  if (normalizedProviderKey === 'wiro' || normalizedProviderKey === 'wiro-grok') {
    return new WiroVideoAnalysisProvider({ wiroGrokClient, wiroSpeechToTextClient })
  }

  throw new Error(`Unknown video analysis provider: ${normalizedProviderKey}`)
}

class WiroVideoAnalysisProvider {
  constructor({ wiroGrokClient, wiroSpeechToTextClient = null }) {
    this.wiroGrokClient = wiroGrokClient
    this.wiroSpeechToTextClient = wiroSpeechToTextClient
  }

  get key() {
    return this.wiroGrokClient.getModel().providerKey
  }

  async analyzeVideo({ videoData, screenshotSheetPath, screenshotCount, userNiche, audioCapture }) {
    const transcription = await this.transcribeAudioCapture(audioCapture)
    const prompt = createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche, transcription })
    const runResponse = await this.wiroGrokClient.runImage({
      prompt,
      inputImages: [screenshotSheetPath],
      options: {
        temperature: 0.2,
        topP: 0.9,
        maxOutputTokens: 4096,
        reasoning: false,
        webSearch: false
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
        transcription,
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

function createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche, transcription }) {
  const targetNiche = normalizeUserNiche(userNiche)
  const promptVideoData = compactVideoDataForPrompt(videoData)
  const transcriptText = normalizeTranscriptText(transcription?.text ?? transcription?.rawText)
  const transcriptStatus = getTranscriptStatusForPrompt(transcription, transcriptText)

  return [
    'You are an unsentimental short-form video critic for a multi-agent watch history system.',
    `You are given a contact sheet made from ${screenshotCount} screenshots sampled while the agent watched the video, extracted platform metadata, and optionally a speech-to-text transcript from the same capture window.`,
    'Your job is to give an honest, evidence-based review, not encouragement. Most short-form videos are average or weak, but the scoring should still use the full 0-10 range when the evidence earns it.',
    'Score against competitive public short-form videos on YouTube Shorts, Instagram Reels, and TikTok. Use best-in-class videos as the benchmark only for scores of 8 or higher.',
    'Do not inflate scores because the video is clear, complete, familiar, pleasant, or professionally shot. A polished but ordinary video should still score around 5, while a video with a clear hook and one standout strength can score 6.',
    'Return only valid JSON. Do not wrap it in Markdown.',
    'Use this exact top-level shape:',
    JSON.stringify(
      {
        video_metadata: {
          summary: 'One concise summary of the video.',
          niche: 'Primary niche/category.',
          tone: 'Tone and pacing.',
          audio_transcript: {
            available: false,
            text: 'Transcript text if speech-to-text captured readable speech, otherwise empty string.',
            status: 'available, unavailable, disabled, or failed.'
          }
        },
        ranking_metrics: {
          creativity: 0,
          production_quality: 0,
          hook_efficiency: 0,
          retention_potential: 0,
          trend_alignment: 0
        },
        viral_intelligence: {
          primary_hook: 'What the opening hook is.',
          pattern_interrupts: ['Notable attention resets with timestamps if visible.'],
          replicability_score: 0,
          replication_idea: 'A concrete reusable idea.'
        },
        niche_similarity: {
          target_niche: 'The stored user niche being compared against, or empty string if none exists.',
          score: 0,
          rationale: 'One concise reason for the similarity score.',
          useful_content_angle: 'How this video could or could not inform content for the target niche.'
        }
      },
      null,
      2
    ),
    'All numeric scores, including replicability_score and niche_similarity.score, must be numbers from 0 to 10.',
    'Use this score calibration:',
    '0 = broken, unreadable, empty, or impossible to evaluate.',
    '1-2 = very weak; no clear hook, little originality, confusing execution, or almost no retention value.',
    '3-4 = below average; understandable but generic, slow, derivative, or unlikely to hold attention.',
    '5 = average competent feed content. This is not a compliment, but it is fair for ordinary videos with basic execution.',
    '6 = above average; one clear strength such as a strong hook, distinctive visual idea, useful trend fit, or unusually crisp execution.',
    '7 = strong; multiple concrete strengths and a good chance to outperform normal feed content. Use when the evidence is specific, not perfect.',
    '8 = excellent; unusually strong hook, pacing, execution, and shareability. Rare.',
    '9 = near best-in-class. Reserve for videos with exceptional evidence across nearly every metric.',
    '10 = platform-defining outlier. Almost never use.',
    'Default cautious when uncertain: if screenshots or metadata do not show clear evidence for a metric, score that metric 2-5 depending on how complete and coherent the observed video appears.',
    'Hard caps:',
    '- If the opening hook is unclear or missing, hook_efficiency must be 4 or lower and retention_potential must be 5 or lower.',
    '- If the concept is a common trend/template with no visible twist, creativity must be 5 or lower.',
    '- If production is merely clean but not visually distinctive, production_quality must be 6 or lower.',
    '- If the video has no obvious trend signal, trend_alignment must be 5 or lower.',
    '- If the video is difficult to reproduce from the observed material, replicability_score must be 5 or lower.',
    'Niche similarity scoring:',
    '- Compare the observed video content against the stored user niche below, not just broad category labels.',
    '- 0 means no stored user niche or no meaningful overlap.',
    '- 1-2 means only generic feed/content overlap.',
    '- 3-4 means adjacent audience or format, but weak topic fit.',
    '- 5 means a plausible but not especially targeted fit.',
    '- 6-7 means clear audience, topic, or format overlap with some reusable ideas.',
    '- 8-9 means very strong fit for the user niche and content strategy.',
    '- 10 means almost perfectly aligned with the niche, audience, and repeatable content needs. Use rarely.',
    '- If no stored user niche is provided, set niche_similarity.score to 0, target_niche to an empty string, and explain that no user niche has been set.',
    'When writing summary, primary_hook, pattern_interrupts, and replication_idea, name specific visible evidence from the screenshots or metadata. If evidence is missing, say so plainly.',
    'Use the transcript as first-class evidence when it is available: cite spoken claims, captions, hooks, or voiceover details that are not visible in the screenshots. If transcript is disabled, unavailable, failed, or empty, do not invent spoken content.',
    'Set video_metadata.audio_transcript.available to true only when readable transcript text is provided. Copy the transcript text into video_metadata.audio_transcript.text, trimming only obvious boilerplate or repeated fragments.',
    'When writing niche_similarity.rationale and useful_content_angle, cite specific evidence from the screenshots or metadata and explain the fit to the stored user niche.',
    'Before finalizing, mentally compare the five ranking_metrics. If most are 6 or higher, make sure each 6 or 7 has concrete evidence. Lower only scores that lack evidence; do not compress every competent video back to 5. Treat 8 or higher as rare and requiring unusually strong evidence.',
    'Stored user niche:',
    targetNiche,
    'Speech-to-text transcript status:',
    transcriptStatus,
    'Speech-to-text transcript:',
    transcriptText || '',
    'Extracted platform metadata:',
    JSON.stringify(promptVideoData, null, 2)
  ].join('\n\n')
}

function normalizeUserNiche(userNiche) {
  if (typeof userNiche === 'string') {
    return userNiche.trim()
  }

  return String(userNiche?.output ?? '').trim()
}

function getTranscriptStatusForPrompt(transcription, transcriptText) {
  if (!transcription) {
    return 'disabled'
  }

  if (transcription.error) {
    return `failed: ${transcription.error}`
  }

  return transcriptText ? 'available' : 'unavailable'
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

function extractModelText(value, visited = new WeakSet()) {
  if (typeof value === 'string') {
    const trimmed = value.trim()

    return trimmed ? trimmed : null
  }

  if (Array.isArray(value)) {
    const parts = value.map((item) => extractModelText(item, visited)).filter(Boolean)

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
    'debugoutput',
    'answer',
    'raw',
    'text',
    'output',
    'response',
    'message',
    'generatedText'
  ]) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      continue
    }

    const nested = extractModelText(value[key], visited)

    if (nested) {
      return nested
    }
  }

  if (Object.prototype.hasOwnProperty.call(value, 'content')) {
    const nested = extractModelText(value.content, visited)

    if (nested) {
      return nested
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (MODEL_TEXT_IGNORED_KEYS.has(key.toLowerCase())) {
      continue
    }

    if (!child || typeof child !== 'object') {
      continue
    }

    const nested = extractModelText(child, visited)

    if (nested) {
      return nested
    }
  }

  return null
}

const MODEL_TEXT_IGNORED_KEYS = new Set([
  'parameters',
  'prompt',
  'inputimage',
  'inputall',
  'inputimages',
  'systeminstructions',
  'user_id',
  'session_id',
  'taskreference',
  'socketaccesstoken',
  'media'
])

function compactVideoDataForPrompt(videoData) {
  if (!videoData || typeof videoData !== 'object') {
    return videoData ?? null
  }

  return compactValue(
    {
      capturedAt: videoData.capturedAt,
      pageUrl: videoData.pageUrl,
      platform: videoData.platform,
      shortcode: videoData.shortcode,
      videoId: videoData.videoId,
      username: videoData.username,
      title: videoData.title,
      caption: videoData.caption,
      link: videoData.link,
      canonicalUrl: videoData.canonicalUrl,
      durationSeconds: videoData.durationSeconds,
      counts: videoData.counts,
      countText: videoData.countText,
      error: videoData.error
    },
    { maxStringLength: 500 }
  )
}

function compactValue(value, { maxStringLength }) {
  if (typeof value === 'string') {
    return value.length > maxStringLength ? `${value.slice(0, maxStringLength)}...` : value
  }

  if (Array.isArray(value)) {
    return value.map((item) => compactValue(item, { maxStringLength }))
  }

  if (!value || typeof value !== 'object') {
    return value
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, child]) => child !== undefined)
      .map(([key, child]) => [key, compactValue(child, { maxStringLength })])
  )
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

function findStructuredCommentary(value, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  if (
    Object.prototype.hasOwnProperty.call(value, 'video_metadata') &&
    Object.prototype.hasOwnProperty.call(value, 'ranking_metrics') &&
    Object.prototype.hasOwnProperty.call(value, 'viral_intelligence')
  ) {
    return value
  }

  for (const child of Object.values(value)) {
    const found = findStructuredCommentary(child, visited)

    if (found) {
      return found
    }
  }

  return null
}

function parseStructuredJson(text) {
  if (!text || typeof text !== 'string') {
    return null
  }

  const trimmed = text.trim()
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '')

  for (const candidate of [unfenced, extractJsonObject(unfenced)]) {
    if (!candidate) {
      continue
    }

    try {
      return JSON.parse(candidate)
    } catch {
      // Try the next candidate.
    }
  }

  return null
}

function extractJsonObject(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')

  if (start === -1 || end === -1 || end <= start) {
    return null
  }

  return text.slice(start, end + 1)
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
