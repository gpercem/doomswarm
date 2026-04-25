const DEFAULT_PROVIDER_KEY = 'wiro-grok'
const TASK_POLL_INTERVAL_MS = 2_000
const TASK_TIMEOUT_MS = 180_000

export function createVideoAnalysisProvider({ providerKey = process.env.DOOMSWARM_LLM_PROVIDER, wiroGrokClient }) {
  const normalizedProviderKey = (providerKey || DEFAULT_PROVIDER_KEY).toLowerCase()

  if (normalizedProviderKey === 'wiro' || normalizedProviderKey === 'wiro-grok') {
    return new WiroVideoAnalysisProvider({ wiroGrokClient })
  }

  throw new Error(`Unknown video analysis provider: ${normalizedProviderKey}`)
}

class WiroVideoAnalysisProvider {
  constructor({ wiroGrokClient }) {
    this.wiroGrokClient = wiroGrokClient
  }

  get key() {
    return this.wiroGrokClient.getModel().providerKey
  }

  async analyzeVideo({ videoData, screenshotSheetPath, screenshotCount, userNiche }) {
    const prompt = createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche })
    const runResponse = await this.wiroGrokClient.runImage({
      prompt,
      inputImages: [screenshotSheetPath],
      options: {
        temperature: 0.2,
        topP: 0.9,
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
        runResponse,
        taskDetail
      }
    }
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

      if (isCompletedTask(latestDetail) || (!hasRunningTaskStatus(latestDetail) && hasModelOutput(latestDetail))) {
        return latestDetail
      }
    }

    throw new Error('Timed out waiting for the video analysis task.')
  }
}

function createVideoAnalysisPrompt({ videoData, screenshotCount, userNiche }) {
  const targetNiche = normalizeUserNiche(userNiche)

  return [
    'You are an unsentimental short-form video critic for a multi-agent watch history system.',
    `You are given a contact sheet made from ${screenshotCount} screenshots sampled while the agent watched the video, plus extracted platform metadata.`,
    'Your job is to give an honest, evidence-based review, not encouragement. Most short-form videos are average or weak.',
    'Score harshly against the best short-form videos on YouTube Shorts, Instagram Reels, and TikTok, not against casual personal posts.',
    'Do not inflate scores because the video is clear, complete, familiar, pleasant, or professionally shot. A polished but ordinary video should still score around 4 or 5.',
    'Return only valid JSON. Do not wrap it in Markdown.',
    'Use this exact top-level shape:',
    JSON.stringify(
      {
        video_metadata: {
          summary: 'One concise summary of the video.',
          niche: 'Primary niche/category.',
          tone: 'Tone and pacing.'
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
    '5 = average competent feed content. This is not a compliment. Use 5 only when the video has a real hook and basic execution but no standout edge.',
    '6 = clearly above average with at least one specific strength visible in the screenshots or metadata.',
    '7 = strong and memorable; multiple concrete strengths, likely to outperform normal feed content.',
    '8 = excellent; unusually strong hook, pacing, execution, and shareability. Rare.',
    '9 = near best-in-class. Reserve for videos with exceptional evidence across nearly every metric.',
    '10 = platform-defining outlier. Almost never use.',
    'Default low when uncertain: if screenshots or metadata do not show clear evidence for a metric, score that metric 0-4.',
    'Hard caps:',
    '- If the opening hook is unclear or missing, hook_efficiency must be 4 or lower and retention_potential must be 5 or lower.',
    '- If the concept is a common trend/template with no visible twist, creativity must be 4 or lower.',
    '- If production is merely clean but not visually distinctive, production_quality must be 5 or lower.',
    '- If the video has no obvious trend signal, trend_alignment must be 4 or lower.',
    '- If the video is difficult to reproduce from the observed material, replicability_score must be 4 or lower.',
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
    'When writing niche_similarity.rationale and useful_content_angle, cite specific evidence from the screenshots or metadata and explain the fit to the stored user niche.',
    'Before finalizing, mentally compare the five ranking_metrics. If most are 6 or higher, ask whether the video is truly strong enough to beat ordinary feed content; lower any score that lacks concrete evidence.',
    'Stored user niche:',
    targetNiche,
    'Extracted platform metadata:',
    JSON.stringify(videoData ?? null, null, 2)
  ].join('\n\n')
}

function normalizeUserNiche(userNiche) {
  if (typeof userNiche === 'string') {
    return userNiche.trim()
  }

  return String(userNiche?.output ?? '').trim()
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

  return [
    'task_queue',
    'task_accept',
    'task_assign',
    'task_preprocess_start',
    'task_preprocess_end',
    'task_start',
    'task_output'
  ].includes(status)
}

function isFailedTask(value) {
  const status = String(findFirstValue(value, ['status', 'state']) ?? '').toLowerCase()

  return ['fail', 'failed', 'error', 'cancel', 'killed'].some((token) => status.includes(token))
}

function extractModelText(value) {
  if (typeof value === 'string') {
    return value
  }

  if (!value || typeof value !== 'object') {
    return null
  }

  const direct = findFirstValue(value, [
    'text',
    'output',
    'response',
    'answer',
    'content',
    'message',
    'generatedText',
    'debugoutput'
  ])

  if (typeof direct === 'string') {
    return direct
  }

  if (direct && typeof direct === 'object') {
    const nested = extractModelText(direct)

    if (nested) {
      return nested
    }
  }

  return null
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
