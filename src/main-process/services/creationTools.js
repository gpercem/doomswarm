const TASK_POLL_INTERVAL_MS = 2_000
const TASK_TIMEOUT_MS = 300_000
const MEDIA_TASK_TIMEOUT_MS = 900_000
const MAX_PROMPT_MEMORIES = 12
const FACELESS_VIDEO_DEFAULTS = {
  videoModel: 'Wan2.2',
  totalVideoSeconds: '30',
  videoQuality: '1080p',
  captionEffect: 'wordbyword',
  ttsVoice: 'am_liam',
  revealFullSentence: 'false',
  speechSpeed: '1.3',
  talkingHeadDisplay: 'false',
  captionPosition: 'bottom',
  captionFontFamily: 'Poppins-Medium',
  captionFontColor: '#FFFFFF',
  captionBoxColor: '#000000',
  captionBoxOpacity: '0.0',
  coverEffect: 'static',
  coverAnimationSpeed: '1.0',
  coverFontFamily: 'Poppins-Medium',
  coverFontColor: '#FFFFFF',
  coverBoxColor: '#000000',
  coverBoxOpacity: '0.0'
}
const FACELESS_VIDEO_FIELDS = new Set([...Object.keys(FACELESS_VIDEO_DEFAULTS), 'prompt', 'seed', 'callbackUrl'])

export async function runCreationTool({ toolKey, memoryId, memories, userNiche, wiroGrokClient }) {
  if (!wiroGrokClient) {
    throw new Error('Wiro creation tools are not available.')
  }

  const normalizedToolKey = String(toolKey || '').trim()
  const allMemories = Array.isArray(memories) ? memories : []
  const selectedMemories = selectMemoriesForTool(normalizedToolKey, allMemories, memoryId)

  if (selectedMemories.length === 0) {
    throw new Error('No analyzed memories are available for this creation tool yet.')
  }

  if (normalizedToolKey === 'faceless_video') {
    return runFacelessVideoCreationTool({
      toolKey: normalizedToolKey,
      memory: selectedMemories[0],
      userNiche,
      wiroGrokClient
    })
  }

  const prompt = createCreationPrompt({
    toolKey: normalizedToolKey,
    memories: selectedMemories,
    userNiche
  })
  const runResponse = await wiroGrokClient.runText(prompt, {
    temperature: 0.55,
    topP: 0.9,
    maxOutputTokens: 4096,
    reasoning: false,
    webSearch: false
  })
  const taskDetail = await resolveTaskIfNeeded(runResponse, wiroGrokClient)
  const responseForParsing = taskDetail ?? runResponse
  const text =
    extractModelText(responseForParsing) ??
    (taskDetail ? await fetchTextOutput(taskDetail) : null) ??
    extractModelText(runResponse)
  const output = parseStructuredJson(text) ?? findFirstJsonObject(responseForParsing)

  if (!output && !text) {
    throw new Error('Wiro returned no readable creation output.')
  }

  return {
    toolKey: normalizedToolKey,
    output,
    text,
    sourceMemories: selectedMemories.map(compactMemoryForResponse),
    providerResponse: {
      runResponse,
      taskDetail
    }
  }
}

function selectMemoriesForTool(toolKey, memories, memoryId) {
  const analyzed = memories.filter((memory) => memory.status === 'complete' && memory.commentary)

  if (toolKey === 'apply_to_niche') {
    const id = Number(memoryId)
    const selected = memories.find((memory) => Number(memory.id) === id)

    return selected ? [selected] : []
  }

  if (toolKey === 'faceless_video') {
    const id = Number(memoryId)
    const selected = analyzed.find((memory) => Number(memory.id) === id)

    return selected ? [selected] : []
  }

  if (toolKey === 'newest_trends') {
    return [...analyzed]
      .map((memory) => ({ memory, score: getMetricValue(memory, 'trend_alignment') }))
      .filter((item) => item.score !== null)
      .sort((a, b) => b.score - a.score || getMemoryTime(b.memory) - getMemoryTime(a.memory))
      .slice(0, MAX_PROMPT_MEMORIES)
      .map((item) => item.memory)
  }

  if (toolKey === 'new_ideas') {
    return [...analyzed]
      .map((memory) => ({ memory, score: getOverallScore(memory) }))
      .filter((item) => item.score !== null)
      .sort((a, b) => b.score - a.score || getMemoryTime(b.memory) - getMemoryTime(a.memory))
      .slice(0, MAX_PROMPT_MEMORIES)
      .map((item) => item.memory)
  }

  throw new Error(`Unknown creation tool: ${toolKey}`)
}

function createCreationPrompt({ toolKey, memories, userNiche }) {
  const niche = normalizeUserNiche(userNiche)
  const compactMemories = memories.map(compactMemoryForPrompt)

  if (toolKey === 'newest_trends') {
    return [
      'You are a short-form content strategist reading a database of watched Shorts/Reels analyses.',
      'Use only the provided memory data. Do not invent platform statistics or external trends.',
      'The selected memories are the database videos with the highest trend_alignment scores.',
      'Return only valid JSON. Do not wrap it in Markdown.',
      'Use this exact top-level shape:',
      JSON.stringify(
        {
          type: 'newest_trends',
          title: 'Newest Trends',
          summary: 'One concise paragraph on what people are posting nowadays.',
          sourceMemoryIds: [0],
          trendInsights: [
            {
              trend: 'Name of repeated format, hook, edit, sound, visual device, or premise.',
              evidence: 'Specific evidence from the watched videos.',
              whyItWorks: 'Why this is likely performing in short-form feeds.',
              trendStrength: 0,
              exampleMemoryIds: [0],
              creatorMove: 'Concrete way to use this trend without copying a video outright.'
            }
          ],
          warnings: ['Trend risks, saturation, or weak evidence.']
        },
        null,
        2
      ),
      'trendStrength must be a number from 0 to 10.',
      'Watched video memories:',
      JSON.stringify(compactMemories, null, 2)
    ].join('\n\n')
  }

  if (toolKey === 'new_ideas') {
    return [
      'You are a direct, practical short-form ideation partner.',
      'Use the best overall watched videos as inspiration, then adapt the pattern to the stored user niche.',
      'Do not copy names, protected material, or exact scripts. Derive formats, hooks, pacing, and angles.',
      'Return only valid JSON. Do not wrap it in Markdown.',
      'Use this exact top-level shape:',
      JSON.stringify(
        {
          type: 'new_ideas',
          title: 'New Ideas',
          niche: 'Stored user niche.',
          sourceMemoryIds: [0],
          ideas: [
            {
              title: 'Short punchy idea title.',
              premise: 'What the video is about.',
              openingHook: 'First spoken or on-screen hook.',
              format: 'Editing/content format to use.',
              timelineBeatSheet: ['0-3s hook', '3-8s setup', '8-18s payoff'],
              derivedFrom: 'Which source pattern inspired it.',
              nicheFit: 'Why it fits the stored user niche.',
              difficulty: 'easy, medium, or hard'
            }
          ]
        },
        null,
        2
      ),
      'Stored user niche:',
      niche || 'No stored user niche has been set. Still produce broadly useful ideas and mark nicheFit honestly.',
      'Watched video memories:',
      JSON.stringify(compactMemories, null, 2)
    ].join('\n\n')
  }

  if (toolKey === 'apply_to_niche') {
    return [
      'You are adapting one watched short-form video into a teleprompter-ready plan for the user niche.',
      'Use the source video summary, hook, transcript if available, and reusable idea. Combine that with the stored user niche.',
      'Return only valid JSON. Do not wrap it in Markdown.',
      'Use this exact top-level shape:',
      JSON.stringify(
        {
          type: 'teleprompter_timeline',
          title: 'Adapted timeline title.',
          sourceMemoryId: 0,
          niche: 'Stored user niche.',
          totalDurationSeconds: 30,
          teleprompter: {
            wordsPerMinute: 145,
            deliveryStyle: 'Clear description of delivery.'
          },
          scenes: [
            {
              id: 'scene-1',
              startSeconds: 0,
              endSeconds: 3,
              onScreenText: 'Large visible teleprompter text.',
              spokenLine: 'Exact line to say during this beat.',
              visualDirection: 'What should be shown or done.',
              pacingNote: 'How fast or emphatic this beat should feel.'
            }
          ],
          caption: 'Suggested post caption.',
          productionNotes: ['Concrete filming/editing notes.']
        },
        null,
        2
      ),
      'Rules for scenes:',
      '- startSeconds must begin at 0.',
      '- endSeconds must be greater than startSeconds.',
      '- scenes must cover the full totalDurationSeconds with no major gaps.',
      '- onScreenText should be readable as a teleprompter cue, not a long paragraph.',
      '- spokenLine can be longer than onScreenText, but should fit inside the scene duration.',
      'Stored user niche:',
      niche || 'No stored user niche has been set. Be explicit that this is a generic adaptation.',
      'Selected watched video memory:',
      JSON.stringify(compactMemories[0], null, 2)
    ].join('\n\n')
  }

  if (toolKey === 'faceless_video') {
    return [
      'You are a short-form faceless video producer preparing a Wiro faceless video generator request.',
      'Use the selected watched video as inspiration for format, pacing, hook shape, visual rhythm, and retention devices.',
      'Adapt the concept to the stored user niche. Do not copy the source creator, exact script, brands, protected characters, or exact claims unless they are generic factual concepts.',
      'Return only valid JSON. Do not wrap it in Markdown.',
      'Use this exact top-level shape:',
      JSON.stringify(
        {
          type: 'faceless_video_request',
          title: 'Short production title.',
          sourceMemoryId: 0,
          niche: 'Stored user niche.',
          strategy: 'One sentence explaining how the source pattern was adapted.',
          facelessVideoRequest: {
            prompt:
              'A production-ready prompt for the faceless video generator. Include the hook, narration arc, visual beats, caption style, and ending.',
            videoModel: 'Wan2.2',
            totalVideoSeconds: '30',
            videoQuality: '1080p',
            captionEffect: 'wordbyword',
            ttsVoice: 'am_liam',
            revealFullSentence: 'false',
            speechSpeed: '1.3',
            talkingHeadDisplay: 'false',
            captionPosition: 'bottom',
            captionFontFamily: 'Poppins-Medium',
            captionFontColor: '#FFFFFF',
            captionBoxColor: '#000000',
            captionBoxOpacity: '0.0',
            coverEffect: 'static',
            coverAnimationSpeed: '1.0',
            coverFontFamily: 'Poppins-Medium',
            coverFontColor: '#FFFFFF',
            coverBoxColor: '#000000',
            coverBoxOpacity: '0.0',
            seed: '2625841'
          }
        },
        null,
        2
      ),
      'Generator request rules:',
      '- facelessVideoRequest.prompt should be specific enough to generate the complete video without additional context.',
      '- facelessVideoRequest.prompt must be written strictly in English. Do not include any words, phrases, captions, narration lines, on-screen text, or examples in any other language. If the source video, niche, or memory contains non-English content, translate it to English before using it.',
      '- Every other string field in facelessVideoRequest (including title, strategy, captions, narration, hooks, and any examples) must also be in English only.',
      '- Keep totalVideoSeconds between 20 and 45 unless the source video strongly implies a shorter format.',
      '- Prefer clear, high-retention educational or story-driven structure over generic hype.',
      '- All facelessVideoRequest values must be strings.',
      'Stored user niche:',
      niche || 'No stored user niche has been set. Make a broadly useful adaptation and mention that the niche is generic.',
      'Selected watched video memory:',
      JSON.stringify(compactMemories[0], null, 2)
    ].join('\n\n')
  }

  throw new Error(`Unknown creation tool: ${toolKey}`)
}

async function runFacelessVideoCreationTool({ toolKey, memory, userNiche, wiroGrokClient }) {
  if (typeof wiroGrokClient.runFacelessVideo !== 'function') {
    throw new Error('Faceless video generation is not available.')
  }

  const prompt = createCreationPrompt({
    toolKey,
    memories: [memory],
    userNiche
  })
  const planRunResponse = await wiroGrokClient.runText(prompt, {
    temperature: 0.45,
    topP: 0.9,
    maxOutputTokens: 4096,
    reasoning: false,
    webSearch: false
  })
  const planTaskDetail = await resolveTaskIfNeeded(planRunResponse, wiroGrokClient)
  const responseForParsing = planTaskDetail ?? planRunResponse
  const text =
    extractModelText(responseForParsing) ??
    (planTaskDetail ? await fetchTextOutput(planTaskDetail) : null) ??
    extractModelText(planRunResponse)
  const plan = parseStructuredJson(text) ?? findFirstJsonObject(responseForParsing)

  if (!plan) {
    throw new Error('Wiro returned no readable faceless video plan.')
  }

  const generatorRequest = createFacelessVideoGeneratorRequest({ plan, memory, userNiche })
  const generatorRunResponse = await wiroGrokClient.runFacelessVideo(generatorRequest)
  const generatorTaskReference = getTaskReference(generatorRunResponse)
  const generatorTaskDetail = generatorTaskReference
    ? await resolveMediaTaskIfNeeded(generatorRunResponse, wiroGrokClient)
    : null
  const outputs = collectOutputFiles(generatorTaskDetail ?? generatorRunResponse)

  return {
    toolKey,
    output: {
      type: 'faceless_video',
      title: plan.title || 'Faceless Video',
      sourceMemoryId: memory.id,
      niche: normalizeUserNiche(userNiche),
      strategy: plan.strategy || '',
      prompt: generatorRequest.prompt,
      generatorRequest,
      taskReference: generatorTaskReference,
      taskStatus: String(findFirstValue(generatorTaskDetail, ['status', 'state']) ?? ''),
      outputs
    },
    text,
    sourceMemories: [compactMemoryForResponse(memory)],
    providerResponse: {
      planRunResponse,
      planTaskDetail,
      generatorRunResponse,
      generatorTaskDetail
    }
  }
}

function createFacelessVideoGeneratorRequest({ plan, memory, userNiche }) {
  const request = plan?.facelessVideoRequest && typeof plan.facelessVideoRequest === 'object'
    ? plan.facelessVideoRequest
    : plan
  const prompt = String(request?.prompt || '').trim() || createFallbackFacelessVideoPrompt({ memory, userNiche })
  const seed = String(request?.seed || Math.floor(100000 + Math.random() * 9000000))

  return sanitizeFacelessVideoRequest({
    ...FACELESS_VIDEO_DEFAULTS,
    ...request,
    prompt,
    seed
  })
}

function sanitizeFacelessVideoRequest(request) {
  return Object.fromEntries(
    Object.entries(request)
      .filter(([key]) => FACELESS_VIDEO_FIELDS.has(key))
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => [key, String(value)])
  )
}

function createFallbackFacelessVideoPrompt({ memory, userNiche }) {
  const niche = normalizeUserNiche(userNiche) || 'the user niche'

  return [
    `Create a 30 second faceless short-form video for ${niche}.`,
    `Mimic the format of this source video without copying it: ${getMemoryTitle(memory)} by ${getCreator(memory)}.`,
    `Source summary: ${memory.commentary?.video_metadata?.summary || memory.commentaryText || 'No summary available.'}`,
    `Reusable idea: ${memory.commentary?.viral_intelligence?.replication_idea || 'Use a clear hook, fast visual beats, and a concise payoff.'}`,
    'Use dynamic B-roll, word-by-word captions, a clear voiceover, and a strong final takeaway.'
  ].join(' ')
}

function compactMemoryForPrompt(memory) {
  return {
    id: memory.id,
    platform: memory.platformLabel || memory.platformKey,
    title: getMemoryTitle(memory),
    creator: getCreator(memory),
    durationSeconds: memory.videoDurationSeconds,
    createdAt: memory.createdAt,
    summary: memory.commentary?.video_metadata?.summary || memory.commentaryText || '',
    niche: memory.commentary?.video_metadata?.niche || '',
    tone: memory.commentary?.video_metadata?.tone || '',
    transcript: memory.commentary?.video_metadata?.audio_transcript?.text || '',
    rankingMetrics: memory.commentary?.ranking_metrics || null,
    viralIntelligence: memory.commentary?.viral_intelligence || null,
    nicheSimilarity: memory.commentary?.niche_similarity || null,
    metadata: compactVideoData(memory.videoData)
  }
}

function compactMemoryForResponse(memory) {
  return {
    id: memory.id,
    platformKey: memory.platformKey,
    platformLabel: memory.platformLabel,
    videoTitle: getMemoryTitle(memory),
    videoUsername: getCreator(memory),
    videoDurationSeconds: memory.videoDurationSeconds,
    createdAt: memory.createdAt,
    summary: memory.commentary?.video_metadata?.summary || memory.commentaryText || '',
    overallScore: getOverallScore(memory),
    trendAlignment: getMetricValue(memory, 'trend_alignment')
  }
}

function compactVideoData(videoData) {
  if (!videoData || typeof videoData !== 'object') {
    return videoData ?? null
  }

  return {
    pageUrl: videoData.pageUrl,
    platform: videoData.platform,
    username: videoData.username,
    title: videoData.title,
    caption: trimString(videoData.caption, 600),
    link: videoData.link,
    durationSeconds: videoData.durationSeconds,
    counts: videoData.counts,
    countText: videoData.countText
  }
}

async function resolveTaskIfNeeded(runResponse, wiroGrokClient) {
  const taskReference = getTaskReference(runResponse)

  if (!taskReference || hasModelOutput(runResponse)) {
    return null
  }

  const startedAt = Date.now()
  let latestDetail = null

  while (Date.now() - startedAt < TASK_TIMEOUT_MS) {
    await delay(TASK_POLL_INTERVAL_MS)
    latestDetail = await wiroGrokClient.getTaskDetail(taskReference)

    if (isFailedTask(latestDetail)) {
      throw new Error(extractModelText(latestDetail) ?? 'The creation task failed.')
    }

    if (isCompletedTask(latestDetail)) {
      if (hasModelOutput(latestDetail) || findFirstTextOutputFile(latestDetail)) {
        return latestDetail
      }

      throw new Error('The creation task finished without readable output.')
    }

    if (!hasRunningTaskStatus(latestDetail) && hasModelOutput(latestDetail)) {
      return latestDetail
    }
  }

  throw new Error('Timed out waiting for the creation task.')
}

async function resolveMediaTaskIfNeeded(runResponse, wiroGrokClient) {
  const taskReference = getTaskReference(runResponse)

  if (!taskReference) {
    return null
  }

  const startedAt = Date.now()
  let latestDetail = null

  while (Date.now() - startedAt < MEDIA_TASK_TIMEOUT_MS) {
    await delay(TASK_POLL_INTERVAL_MS)
    latestDetail = await wiroGrokClient.getTaskDetail(taskReference)

    if (isFailedTask(latestDetail)) {
      throw new Error(extractModelText(latestDetail) ?? 'The video creation task failed.')
    }

    const outputs = collectOutputFiles(latestDetail)

    if (outputs.length > 0) {
      return latestDetail
    }

    if (isCompletedTask(latestDetail)) {
      throw new Error('The video creation task finished without output files.')
    }
  }

  throw new Error('Timed out waiting for the video creation task.')
}

function getMemoryTitle(memory) {
  return memory.videoTitle || memory.videoData?.title || memory.videoData?.caption || memory.videoLink || 'Untitled video'
}

function getCreator(memory) {
  return memory.videoUsername || memory.videoData?.username || memory.videoData?.author || 'Unknown creator'
}

function getOverallScore(memory) {
  const values = ['hook_efficiency', 'retention_potential', 'creativity', 'production_quality', 'trend_alignment']
    .map((key) => getMetricValue(memory, key))
    .filter((value) => value !== null)

  if (values.length === 0) {
    return null
  }

  return values.reduce((total, value) => total + value, 0) / values.length
}

function getMetricValue(memory, key) {
  const value = Number(memory.commentary?.ranking_metrics?.[key])

  return Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : null
}

function getMemoryTime(memory) {
  const time = new Date(memory.createdAt).getTime()

  return Number.isFinite(time) ? time : 0
}

function normalizeUserNiche(userNiche) {
  if (typeof userNiche === 'string') {
    return userNiche.trim()
  }

  return String(userNiche?.output ?? '').trim()
}

function trimString(value, maxLength) {
  if (typeof value !== 'string') {
    return value
  }

  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value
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
  const text = extractModelText(value)

  return Boolean((text && parseStructuredJson(text)) || findFirstJsonObject(value))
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

  for (const key of ['debugoutput', 'answer', 'raw', 'text', 'output', 'response', 'message', 'generatedText']) {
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

function findFirstJsonObject(value, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  if (
    typeof value.type === 'string' &&
    ['newest_trends', 'new_ideas', 'teleprompter_timeline', 'faceless_video_request'].includes(value.type)
  ) {
    return value
  }

  for (const [key, child] of Object.entries(value)) {
    if (MODEL_TEXT_IGNORED_KEYS.has(key.toLowerCase())) {
      continue
    }

    const found = findFirstJsonObject(child, visited)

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

function collectOutputFiles(value, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return []
  }

  if (visited.has(value)) {
    return []
  }

  visited.add(value)

  const ownOutput =
    typeof value.url === 'string'
      ? [
          {
            name: value.name || value.url.split('/').pop() || 'output',
            contenttype: value.contenttype ?? value.contentType ?? '',
            url: value.url,
            size: value.size ?? null
          }
        ]
      : []
  const childOutputs = Object.values(value).flatMap((child) => collectOutputFiles(child, visited))

  return [...ownOutput, ...childOutputs]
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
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
