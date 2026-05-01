import { BrowserView, BrowserWindow, nativeImage, session } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { createAgentIdentity } from '../config/agentIdentity.js'
import { AGENT_MEMORY, getDefaultScreenshotCount, getDefaultUseSoundRecording } from '../config/agentMemory.js'
import { MOBILE_USER_AGENT, PLATFORM_ORDER, PLATFORMS, getPlatform } from '../config/platforms.js'
import { AUTO_SCROLL_INTERVAL_MS, LIKE_BEFORE_SCROLL_DELAY_MS, WARMUP_VISIBLE_MS } from '../config/ui.js'
import { getLoginViewBounds, getScreenLayoutItems } from '../view/layout.js'
import { createScreenshotContactSheet } from './screenshotContactSheet.js'
import { getPlatformKeyFromInput } from './shortcuts.js'
import { getVideoDataExtractorScript } from './videoDataExtractors.js'

export class BrowserViewManager {
  constructor({
    getMainWindow,
    platformStateStore,
    memoryStore,
    aiProviders,
    aiDebugStore,
    providerSettingsStore,
    nicheStore
  }) {
    this.getMainWindow = getMainWindow
    this.platformStateStore = platformStateStore
    this.memoryStore = memoryStore
    this.aiProviders = aiProviders
    this.aiDebugStore = aiDebugStore
    this.providerSettingsStore = providerSettingsStore
    this.nicheStore = nicheStore
    this.likeSimilarVideosToNiche = false
    this.useSoundRecording = getDefaultUseSoundRecording()
    this.activeLoginPlatform = null
    this.loginView = null
    this.screenViews = []
    this.nextScreenId = 1
    this.focusedScreenId = null
    this.focusedScreenBounds = null
  }

  getAppState() {
    const savedState = this.platformStateStore.getSnapshot()

    return {
      activeLoginPlatform: this.activeLoginPlatform,
      focusedScreenId: this.focusedScreenId,
      platforms: Object.fromEntries(
        PLATFORM_ORDER.map((platformKey) => {
          const platform = PLATFORMS[platformKey]

          return [
            platformKey,
            {
              label: platform.label,
              screenLabel: platform.screenLabel,
              loggedIn: Boolean(savedState[platformKey]?.loggedIn),
              count: this.screenViews.filter((screenView) => screenView.platformKey === platformKey).length
            }
          ]
        })
      ),
      screens: this.screenViews.map((screenView, index) => ({
        id: screenView.id,
        index,
        agentName: screenView.agentName,
        agentNumber: screenView.agentNumber,
        agentHandle: screenView.agentHandle,
        platformKey: screenView.platformKey,
        label: PLATFORMS[screenView.platformKey].label,
        screenLabel: PLATFORMS[screenView.platformKey].screenLabel,
        createdAt: screenView.createdAt,
        lastScrolledAt: screenView.lastScrolledAt,
        nextScrollAt: screenView.nextScrollAt,
        scrollCount: screenView.scrollCount,
        isPaused: Boolean(screenView.isPaused),
        pausedAt: screenView.pausedAt,
        agentStatus: getAgentStatus(screenView),
        memoryStatus: screenView.memoryStatus,
        memoryError: screenView.memoryError,
        memoryCount: screenView.memoryCount,
        dataBounds: screenView.dataBounds,
        videoData: screenView.videoData ?? null,
        videoDataError: screenView.videoDataError ?? null
      })),
      memories: this.memoryStore ? this.memoryStore.listMemories({ limit: 200 }) : [],
      aiDebugRequests: this.aiDebugStore ? this.aiDebugStore.listRequests() : [],
      aiProviders: this.aiProviders?.getSnapshot() ?? null,
      userNiche: this.nicheStore?.getSnapshot() ?? null,
      automation: {
        likeSimilarVideosToNiche: this.likeSimilarVideosToNiche,
        useSoundRecording: this.useSoundRecording,
        nicheLikeSimilarityThreshold: NICHE_LIKE_SIMILARITY_THRESHOLD
      },
      totalScreens: this.screenViews.length
    }
  }

  broadcastState() {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    mainWindow.webContents.send('app-state-changed', this.getAppState())
  }

  async startLogin(platformKey) {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return this.getAppState()
    }

    const platform = getPlatform(platformKey)
    this.removeLoginView()

    this.loginView = this.createBrowserView(platform)
    this.activeLoginPlatform = platformKey
    mainWindow.addBrowserView(this.loginView)
    this.tileViews()
    this.broadcastState()

    try {
      await this.loginView.webContents.loadURL(platform.loginUrl)
    } catch (error) {
      console.error(`Failed to load ${platform.label} login:`, error)
    }

    return this.getAppState()
  }

  confirmLogin(platformKey) {
    getPlatform(platformKey)
    this.platformStateStore.markLoggedIn(platformKey)
    this.removeLoginView()
    this.tileViews()
    this.broadcastState()

    return this.getAppState()
  }

  async addPlatformView(platformKey) {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return this.getAppState()
    }

    const platform = getPlatform(platformKey)

    if (!this.platformStateStore.isLoggedIn(platformKey)) {
      return this.startLogin(platformKey)
    }

    this.removeLoginView()

    const view = this.createBrowserView(platform)
    const identity = createAgentIdentity(new Set(this.screenViews.map((screenView) => screenView.agentHandle)))
    const screenView = {
      id: this.nextScreenId,
      ...identity,
      platformKey,
      view,
      dataBounds: null,
      videoData: null,
      videoDataError: null,
      warmingUp: true,
      warmupWindow: null,
      createdAt: Date.now(),
      lastScrolledAt: null,
      nextScrollAt: Date.now() + AUTO_SCROLL_INTERVAL_MS,
      scrollCount: 0,
      isPaused: false,
      pausedAt: null,
      memoryStatus: 'warming',
      memoryError: null,
      memoryCount: 0,
      lastCapturedVideoKey: null,
      memoryCaptureRunning: false,
      scrollTimer: null
    }

    this.nextScreenId += 1
    this.attachPlatformShortcuts(view)
    this.attachVideoDataRefresh(screenView)
    this.screenViews.push(screenView)
    this.scheduleNextScroll(screenView, AUTO_SCROLL_INTERVAL_MS)

    screenView.warmupWindow = this.createWarmupWindow(mainWindow)
    screenView.warmupWindow.addBrowserView(view)
    view.setAutoResize({ width: false, height: false })
    view.setBounds({ x: 0, y: 0, width: WARMUP_WINDOW_WIDTH, height: WARMUP_WINDOW_HEIGHT })
    screenView.warmupWindow.showInactive()
    this.bringMainWindowForward(mainWindow)
    this.broadcastState()

    try {
      await view.webContents.loadURL(platform.viewUrl)
    } catch (error) {
      console.error(`Failed to load ${platform.label}:`, error)
    }

    setTimeout(() => {
      this.closeWarmupWindow(screenView)

      screenView.warmingUp = false
      screenView.memoryStatus = 'watching'
      if (!mainWindow.isDestroyed() && !view.webContents.isDestroyed()) {
        const [windowWidth, windowHeight] = mainWindow.getContentSize()
        const layoutItems = getScreenLayoutItems(this.screenViews.length, windowWidth, windowHeight)
        const screenIndex = Math.max(0, this.screenViews.indexOf(screenView))

        view.setBounds(this.getParkedBoundsFor(layoutItems[screenIndex]?.viewBounds, windowWidth, windowHeight))
        mainWindow.addBrowserView(view)
      }

      this.tileViews()
      this.refreshVideoDataForScreen(screenView)
      this.applyAgentPlaybackState(screenView)
    }, WARMUP_VISIBLE_MS)

    return this.getAppState()
  }

  reloadAllViews() {
    for (const { view } of this.screenViews) {
      if (!view.webContents.isDestroyed()) {
        view.webContents.reload()
      }
    }
  }

  scrollAllViews() {
    for (const screenView of this.screenViews) {
      this.advanceScreenView(screenView, { shouldLike: false }).catch((error) => {
        console.warn(`Failed to advance screen ${screenView.id}:`, error)
      })
    }

    setTimeout(() => {
      this.refreshVideoData()
    }, 3_500)
  }

  scrollScreenView(screenView) {
    const { platformKey, view } = screenView
    const { webContents } = view

    if (webContents.isDestroyed() || screenView.warmingUp || screenView.isPaused) {
      return false
    }

    screenView.scrollCount += 1
    screenView.lastScrolledAt = Date.now()
    this.emitAgentScrolled(screenView)
    this.keepViewActive(view)
    this.swipeToNextItem(view, platformKey).catch((error) => {
      console.warn('Swipe input failed:', error)
    })
    this.broadcastState()

    setTimeout(() => {
      this.refreshVideoDataForScreen(screenView)
    }, 3_500)

    return true
  }

  async advanceScreenView(screenView, { shouldLike = false } = {}) {
    if (!this.screenViews.includes(screenView) || screenView.view.webContents.isDestroyed()) {
      return false
    }

    if (screenView.warmingUp || screenView.isPaused) {
      return false
    }

    if (shouldLike) {
      await this.likeCurrentVideoForScreen(screenView).catch((error) => {
        console.warn(`Failed to like current video on screen ${screenView.id}:`, error)
      })
    }

    if (screenView.isPaused || screenView.view.webContents.isDestroyed()) {
      return false
    }

    if (shouldLike) {
      await delay(LIKE_BEFORE_SCROLL_DELAY_MS)
    }

    if (screenView.isPaused || screenView.view.webContents.isDestroyed()) {
      return false
    }

    return this.scrollScreenView(screenView)
  }

  scheduleNextScroll(screenView, delayMs = AUTO_SCROLL_INTERVAL_MS) {
    this.clearScreenScrollTimer(screenView)

    if (!this.screenViews.includes(screenView) || screenView.view.webContents.isDestroyed()) {
      return
    }

    if (screenView.isPaused) {
      screenView.nextScrollAt = null
      return
    }

    const delay = Math.max(1_000, Math.round(delayMs))

    screenView.nextScrollAt = Date.now() + delay
    screenView.scrollTimer = setTimeout(() => {
      this.runAgentWatchCycle(screenView)
        .catch((error) => {
          screenView.memoryStatus = 'error'
          screenView.memoryError = error.message
          console.warn('Agent watch cycle failed:', error)
        })
        .finally(() => {
          this.scheduleNextScroll(screenView, AUTO_SCROLL_INTERVAL_MS)
        })
    }, delay)
  }

  clearScreenScrollTimer(screenView) {
    if (screenView.scrollTimer) {
      clearTimeout(screenView.scrollTimer)
      screenView.scrollTimer = null
    }
  }

  emitAgentScrolled(screenView) {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    mainWindow.webContents.send('agent-scrolled', {
      screenId: screenView.id,
      at: screenView.lastScrolledAt,
      scrollCount: screenView.scrollCount
    })
  }

  async grabVideoData() {
    const capturedAt = new Date().toISOString()
    const screens = await Promise.all(
      this.screenViews.map(async (screenView, index) => {
        const { platformKey, view } = screenView
        const { webContents } = view

        if (webContents.isDestroyed()) {
          screenView.videoDataError = 'The screen is no longer available.'

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            error: screenView.videoDataError
          }
        }

        try {
          const data = await webContents.executeJavaScript(getVideoDataExtractorScript(platformKey), true)
          screenView.videoData = data
          screenView.videoDataError = data?.error ?? null

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            data,
            error: data?.error ?? null
          }
        } catch (error) {
          screenView.videoDataError = error.message

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            error: error.message
          }
        }
      })
    )

    const result = {
      capturedAt,
      totalScreens: screens.length,
      screens
    }

    this.broadcastState()

    return result
  }

  listMemories({ limit } = {}) {
    return this.memoryStore ? this.memoryStore.listMemories({ limit }) : []
  }

  async analyzeScreenMemory(screenId, options = {}) {
    const screenView = this.screenViews.find((candidate) => candidate.id === screenId)

    if (!screenView) {
      throw new Error(`Unknown screen: ${screenId}`)
    }

    return this.captureMemoryForScreen(screenView, options)
  }

  setAiFeatureProvider(featureKey, providerKey) {
    this.aiProviders?.setFeatureProvider(featureKey, providerKey)
    this.broadcastState()

    return this.getAppState()
  }

  setAiFeatureModel(featureKey, modelKey) {
    this.aiProviders?.setFeatureModel(featureKey, modelKey)
    this.broadcastState()

    return this.getAppState()
  }

  setAiProviderApiKey(providerKey, apiKey) {
    this.aiProviders?.setProviderApiKey(providerKey, apiKey)
    this.broadcastState()

    return this.getAppState()
  }

  clearAiProviderApiKey(providerKey) {
    this.aiProviders?.clearProviderApiKey(providerKey)
    this.broadcastState()

    return this.getAppState()
  }

  testAiFeature(featureKey) {
    return this.aiProviders.testFeature(featureKey)
  }

  setLikeSimilarVideosToNiche(enabled) {
    this.likeSimilarVideosToNiche = Boolean(enabled)
    this.broadcastState()

    return this.getAppState()
  }

  setUseSoundRecording(enabled) {
    this.useSoundRecording = Boolean(enabled)
    this.broadcastState()

    return this.getAppState()
  }

  async generateUserNiche(payload) {
    if (!this.aiProviders || !this.nicheStore) {
      throw new Error('Niche analysis is not available.')
    }

    const analysis = await this.aiProviders.analyzeNiche(payload)

    this.nicheStore.setAnalysis(analysis)
    this.broadcastState()

    return this.getAppState()
  }

  clearUserNiche() {
    this.nicheStore?.clear()
    this.broadcastState()

    return this.getAppState()
  }

  async runAgentWatchCycle(screenView) {
    if (!this.screenViews.includes(screenView) || screenView.view.webContents.isDestroyed()) {
      return false
    }

    if (screenView.warmingUp || screenView.isPaused) {
      return false
    }

    let memory = null

    memory = await this.captureMemoryForScreen(screenView, {
      awaitAnalysis: this.likeSimilarVideosToNiche
    }).catch((error) => {
      screenView.memoryStatus = 'error'
      screenView.memoryError = error.message
      this.broadcastState()
      console.warn(`Failed to capture memory for screen ${screenView.id}:`, error)

      return null
    })

    if (screenView.isPaused) {
      return false
    }

    return this.advanceScreenView(screenView, {
      shouldLike: this.shouldLikeMemory(memory)
    })
  }

  async captureMemoryForScreen(screenView, options = {}) {
    if (!this.memoryStore) {
      throw new Error('Agent memory store is not available.')
    }

    if (screenView.memoryCaptureRunning) {
      return null
    }

    const { view, platformKey } = screenView

    if (view.webContents.isDestroyed()) {
      throw new Error('The screen is no longer available.')
    }

    screenView.memoryCaptureRunning = true
    screenView.memoryStatus = 'capturing'
    screenView.memoryError = null
    screenView.nextScrollAt = null
    this.broadcastState()

    try {
      await this.refreshVideoDataForScreen(screenView, false)

      const videoData = screenView.videoData ?? { platform: platformKey }
      const memoryVideoData = limitVideoDataDescriptionsForMemory(videoData)
      const videoKey = getVideoMemoryKey({ platformKey, videoData })

      if (!options.force && screenView.lastCapturedVideoKey === videoKey) {
        screenView.memoryStatus = 'watching'
        return null
      }

      screenView.lastCapturedVideoKey = videoKey

      const screenshotCount = normalizeScreenshotCount(options.screenshotCount)
      const captureSound = this.useSoundRecording || Boolean(options.useSoundRecording)
      const thumbnail = await this.captureThumbnailSample(screenView).catch(() => null)
      const { screenshots, audioCapture } = await this.captureScreenshotsUntilMediaEnds(screenView, screenshotCount, {
        captureSound,
        audioOutputPath: captureSound
          ? this.memoryStore.createAudioCapturePath({
              screenId: screenView.id,
              videoKey
            })
          : null
      })
      const screenshotSheetPath = this.memoryStore.createScreenshotSheetPath({
        screenId: screenView.id,
        videoKey
      })
      const thumbnailPath = this.memoryStore.createThumbnailPath({
        screenId: screenView.id,
        videoKey
      })
      const thumbnailSource = thumbnail ?? screenshots[0] ?? null

      if (thumbnailSource) {
        await writePngDataUrl(thumbnailSource.dataUrl, thumbnailPath)
      }

      const contactSheet = await createScreenshotContactSheet({
        screenshots,
        outputPath: screenshotSheetPath,
        columns: AGENT_MEMORY.contactSheetColumns
      })
      const memory = this.memoryStore.insertMemory({
        screenId: screenView.id,
        agentIndex: this.screenViews.indexOf(screenView),
        agentName: screenView.agentName,
        agentNumber: screenView.agentNumber,
        agentHandle: screenView.agentHandle,
        agentTags: [
          screenView.agentHandle,
          PLATFORMS[platformKey]?.label ?? platformKey,
          PLATFORMS[platformKey]?.screenLabel ?? 'Feed'
        ].filter(Boolean),
        platformKey,
        platformLabel: PLATFORMS[platformKey]?.label ?? platformKey,
        videoKey,
        videoLink: memoryVideoData?.link ?? memoryVideoData?.canonicalUrl ?? memoryVideoData?.pageUrl ?? null,
        videoTitle: memoryVideoData?.title ?? memoryVideoData?.caption ?? memoryVideoData?.description ?? null,
        videoUsername: memoryVideoData?.username ?? null,
        videoDurationSeconds: Number.isFinite(memoryVideoData?.durationSeconds) ? memoryVideoData.durationSeconds : null,
        videoData: memoryVideoData,
        screenshotCount: screenshots.length,
        screenshotSheetPath,
        thumbnailPath: thumbnailSource ? thumbnailPath : null,
        providerKey: this.getVideoAnalysisProviderKey(),
        providerResponse: { contactSheet, thumbnail, audioCapture },
        status: this.aiProviders ? 'analyzing' : 'captured'
      })

      screenView.memoryCount += 1
      screenView.memoryStatus = this.aiProviders ? 'analyzing' : 'watching'
      this.broadcastState()

      if (this.aiProviders) {
        const analysisInput = {
          videoData,
          screenshotSheetPath,
          screenshotCount: screenshots.length,
          audioCapture,
          userNiche: this.nicheStore?.getSnapshot() ?? null
        }

        if (options.awaitAnalysis) {
          try {
            return await this.analyzeMemoryForScreen(screenView, memory, analysisInput)
          } catch (error) {
            this.memoryStore.updateMemory(memory.id, {
              status: 'analysis_failed',
              error: error.message
            })

            throw error
          }
        }

        this.analyzeMemoryInBackground(memory, analysisInput)
      }

      return memory
    } finally {
      screenView.memoryCaptureRunning = false

      if (screenView.memoryStatus === 'capturing') {
        screenView.memoryStatus = 'watching'
      }
    }
  }

  async analyzeMemoryForScreen(screenView, memory, analysisInput) {
    const analysis = await this.aiProviders.analyzeVideo(analysisInput)
    const updatedMemory = this.memoryStore.updateMemory(memory.id, {
      commentary: analysis.commentary,
      commentaryText: analysis.commentaryText,
      providerKey: analysis.providerKey,
      providerResponse: analysis.providerResponse,
      status: 'complete',
      error: null
    })

    if (screenView?.memoryStatus === 'analyzing') {
      screenView.memoryStatus = 'watching'
    }

    this.broadcastState()

    return updatedMemory
  }

  getVideoAnalysisProviderKey() {
    try {
      return this.aiProviders?.getVideoAnalysisProviderKey() ?? null
    } catch {
      return null
    }
  }

  async analyzeMemoryInBackground(memory, analysisInput) {
    try {
      const screenView = this.screenViews.find((candidate) => candidate.id === memory.screenId)

      await this.analyzeMemoryForScreen(screenView, memory, analysisInput)
    } catch (error) {
      this.memoryStore.updateMemory(memory.id, {
        status: 'analysis_failed',
        error: error.message
      })
      console.warn(`Video analysis failed for memory ${memory.id}:`, error)
    } finally {
      const screenView = this.screenViews.find((candidate) => candidate.id === memory.screenId)

      if (screenView?.memoryStatus === 'analyzing') {
        screenView.memoryStatus = 'watching'
      }

      this.broadcastState()
    }
  }

  shouldLikeMemory(memory) {
    if (!this.likeSimilarVideosToNiche || !memory) {
      return false
    }

    const score = Number(memory.commentary?.niche_similarity?.score ?? memory.commentary?.nicheSimilarity?.score)

    return Number.isFinite(score) && score >= NICHE_LIKE_SIMILARITY_THRESHOLD
  }

  async captureScreenshotsUntilMediaEnds(screenView, screenshotCount, { captureSound = false, audioOutputPath = null } = {}) {
    const screenshots = []
    const firstState = await this.getPlaybackState(screenView)
    const watchMs = getCaptureWatchMs(firstState)
    const delayMs =
      screenshotCount <= 1
        ? 0
        : Math.max(AGENT_MEMORY.minCaptureDelayMs, Math.round(watchMs / Math.max(1, screenshotCount - 1)))
    let previousTime = Number.isFinite(firstState?.currentTime) ? firstState.currentTime : null
    const audioRecording = captureSound ? await this.startAudioRecording(screenView) : null

    try {
      for (let index = 0; index < screenshotCount; index += 1) {
        screenshots.push(await this.captureScreenshotSample(screenView))

        if (index === screenshotCount - 1) {
          break
        }

        await delay(delayMs)

        const state = await this.getPlaybackState(screenView)
        const currentTime = Number.isFinite(state?.currentTime) ? state.currentTime : null
        const wrappedToStart = previousTime !== null && currentTime !== null && currentTime + 0.75 < previousTime

        if (state?.ended || wrappedToStart) {
          break
        }

        previousTime = currentTime
      }

      return {
        screenshots,
        audioCapture: await this.stopAudioRecording(screenView, audioRecording, audioOutputPath)
      }
    } catch (error) {
      await this.stopAudioRecording(screenView, audioRecording, audioOutputPath).catch(() => null)
      throw error
    }
  }

  async captureScreenshotSample(screenView) {
    const image = await screenView.view.webContents.capturePage()
    const size = image.getSize()
    const shouldResize = size.width > AGENT_MEMORY.screenshotMaxWidth
    const normalizedImage = shouldResize ? image.resize({ width: AGENT_MEMORY.screenshotMaxWidth }) : image
    const normalizedSize = normalizedImage.getSize()

    return {
      dataUrl: normalizedImage.toDataURL(),
      width: normalizedSize.width,
      height: normalizedSize.height
    }
  }

  async captureThumbnailSample(screenView) {
    const token = `thumbnail-${screenView.id}-${Date.now()}`
    let prepared = null

    try {
      prepared = await screenView.view.webContents.executeJavaScript(getPrepareThumbnailScript({ token }), true)
      return await this.captureScreenshotSample(screenView)
    } finally {
      if (prepared?.restoreToken) {
        await screenView.view.webContents.executeJavaScript(getRestoreThumbnailScript({ token: prepared.restoreToken }), true)
          .catch(() => null)
      }
    }
  }

  async getMemoryThumbnailDataUrl(memoryId) {
    if (!this.memoryStore) {
      return null
    }

    const id = Number(memoryId)

    if (!Number.isInteger(id) || id <= 0) {
      return null
    }

    const memory = this.memoryStore.getMemory(id)

    if (!memory) {
      return null
    }

    const thumbnailPath = memory.thumbnailPath || (await this.createThumbnailFromContactSheet(memory).catch(() => null))

    if (!thumbnailPath || !this.memoryStore.isAssetPath(thumbnailPath)) {
      return null
    }

    const buffer = await readFile(thumbnailPath)

    return `data:image/png;base64,${buffer.toString('base64')}`
  }

  async createThumbnailFromContactSheet(memory) {
    if (!memory?.screenshotSheetPath || !this.memoryStore?.isAssetPath(memory.screenshotSheetPath)) {
      return null
    }

    const sheet = nativeImage.createFromPath(memory.screenshotSheetPath)

    if (sheet.isEmpty()) {
      return null
    }

    const size = sheet.getSize()
    const columns = Math.max(1, Number(memory.providerResponse?.contactSheet?.columns) || AGENT_MEMORY.contactSheetColumns)
    const rows = Math.max(1, Number(memory.providerResponse?.contactSheet?.rows) || Math.ceil((memory.screenshotCount || 1) / columns))
    const gap = 10
    const width = Math.max(1, Math.floor((size.width - (columns + 1) * gap) / columns))
    const height = Math.max(1, Math.floor((size.height - (rows + 1) * gap) / rows))
    const x = Math.min(gap, Math.max(0, size.width - 1))
    const y = Math.min(gap, Math.max(0, size.height - 1))
    const thumbnail = sheet.crop({
      x,
      y,
      width: Math.min(width, size.width - x),
      height: Math.min(height, size.height - y)
    })

    if (thumbnail.isEmpty()) {
      return null
    }

    const thumbnailPath = this.memoryStore.createThumbnailPath({
      screenId: memory.screenId,
      videoKey: memory.videoKey
    })

    await writeFile(thumbnailPath, thumbnail.toPNG())
    this.memoryStore.updateMemory(memory.id, { thumbnailPath })

    return thumbnailPath
  }

  async getPlaybackState(screenView) {
    if (screenView.view.webContents.isDestroyed()) {
      return null
    }

    return screenView.view.webContents.executeJavaScript(GET_PLAYBACK_STATE_SCRIPT, true).catch(() => null)
  }

  async startAudioRecording(screenView) {
    if (screenView.view.webContents.isDestroyed()) {
      return {
        started: false,
        error: 'The screen is no longer available.'
      }
    }

    const recordingId = `memory-${screenView.id}-${Date.now()}`

    return screenView.view.webContents
      .executeJavaScript(getStartAudioRecordingScript({ recordingId }), true)
      .catch((error) => ({
        started: false,
        error: error.message
      }))
  }

  async stopAudioRecording(screenView, audioRecording, audioOutputPath) {
    if (!audioRecording?.started || !audioRecording.recordingId) {
      return audioRecording?.error
        ? {
            enabled: true,
            available: false,
            error: audioRecording.error
          }
        : null
    }

    if (screenView.view.webContents.isDestroyed()) {
      return {
        enabled: true,
        available: false,
        recordingId: audioRecording.recordingId,
        error: 'The screen was closed before audio recording stopped.'
      }
    }

    const result = await screenView.view.webContents
      .executeJavaScript(getStopAudioRecordingScript({ recordingId: audioRecording.recordingId }), true)
      .catch((error) => ({
        ok: false,
        error: error.message
      }))

    if (!result?.ok || !result.dataUrl) {
      return {
        enabled: true,
        available: false,
        recordingId: audioRecording.recordingId,
        mimeType: result?.mimeType ?? audioRecording.mimeType ?? null,
        durationMs: result?.durationMs ?? null,
        error: result?.error ?? 'Audio recording produced no data.'
      }
    }

    const audioPath = audioOutputPath || this.memoryStore.createAudioCapturePath({ screenId: screenView.id })
    const base64 = String(result.dataUrl).split(',')[1]

    if (!base64) {
      return {
        enabled: true,
        available: false,
        recordingId: audioRecording.recordingId,
        mimeType: result.mimeType ?? audioRecording.mimeType ?? null,
        durationMs: result.durationMs ?? null,
        error: 'Audio recording data was not base64 encoded.'
      }
    }

    await writeFile(audioPath, Buffer.from(base64, 'base64'))

    return {
      enabled: true,
      available: true,
      recordingId: audioRecording.recordingId,
      path: audioPath,
      mimeType: result.mimeType ?? audioRecording.mimeType ?? 'audio/webm',
      size: result.size ?? null,
      durationMs: result.durationMs ?? null,
      capturedAt: new Date().toISOString()
    }
  }

  setFocusedScreen({ screenId, bounds } = {}) {
    const exists = screenId != null && this.screenViews.some((screenView) => screenView.id === screenId)

    this.focusedScreenId = exists ? screenId : null
    this.focusedScreenBounds = exists && bounds ? sanitizeBounds(bounds) : null
    this.tileViews()
    this.broadcastState()

    return this.getAppState()
  }

  pauseAgent(screenId) {
    const screenView = this.findScreenView(screenId)

    if (!screenView || screenView.isPaused) {
      return this.getAppState()
    }

    screenView.isPaused = true
    screenView.pausedAt = Date.now()
    screenView.nextScrollAt = null
    this.clearScreenScrollTimer(screenView)
    this.applyAgentPlaybackState(screenView)
    this.broadcastState()

    return this.getAppState()
  }

  resumeAgent(screenId) {
    const screenView = this.findScreenView(screenId)

    if (!screenView || !screenView.isPaused) {
      return this.getAppState()
    }

    screenView.isPaused = false
    screenView.pausedAt = null
    this.applyAgentPlaybackState(screenView)
    this.scheduleNextScroll(screenView, AUTO_SCROLL_INTERVAL_MS)
    this.broadcastState()

    return this.getAppState()
  }

  retireAgent(screenId) {
    const screenView = this.findScreenView(screenId)

    if (!screenView) {
      return this.getAppState()
    }

    this.clearScreenScrollTimer(screenView)
    this.closeWarmupWindow(screenView)
    this.removeBrowserView(screenView.view)
    this.screenViews = this.screenViews.filter((candidate) => candidate !== screenView)

    if (this.focusedScreenId === screenView.id) {
      this.focusedScreenId = null
      this.focusedScreenBounds = null
    }

    this.tileViews()
    this.broadcastState()

    return this.getAppState()
  }

  findScreenView(screenId) {
    const numericScreenId = Number(screenId)

    return this.screenViews.find((screenView) => screenView.id === numericScreenId)
  }

  getParkedBoundsFor(visibleBounds, windowWidth, windowHeight) {
    const width = Math.max(1, Math.round(visibleBounds?.width ?? 360))
    const height = Math.max(1, Math.round(visibleBounds?.height ?? 640))
    const keepAliveEdgeWidth = 1
    const loginBounds = getLoginViewBounds(windowWidth, windowHeight)

    return {
      x: Math.max(0, windowWidth - keepAliveEdgeWidth),
      y: loginBounds.y,
      width,
      height
    }
  }

  tileViews() {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    const [windowWidth, windowHeight] = mainWindow.getContentSize()

    if (this.loginView && !this.loginView.webContents.isDestroyed()) {
      const loginBounds = getLoginViewBounds(windowWidth, windowHeight)
      this.loginView.setBounds(loginBounds)
      this.loginView.setAutoResize({ width: true, height: true })
      return
    }

    if (this.screenViews.length === 0) {
      return
    }

    const layoutItems = getScreenLayoutItems(this.screenViews.length, windowWidth, windowHeight)

    let focusedView = null

    this.screenViews.forEach((screenView, index) => {
      const { view } = screenView

      if (view.webContents.isDestroyed()) {
        return
      }

      screenView.dataBounds = layoutItems[index].dataBounds
      view.setAutoResize({ width: false, height: false })

      if (screenView.warmingUp) {
        return
      }

      if (this.focusedScreenId === screenView.id && this.focusedScreenBounds) {
        view.setBounds(this.focusedScreenBounds)
        focusedView = view
      } else {
        view.setBounds(this.getParkedBoundsFor(layoutItems[index].viewBounds, windowWidth, windowHeight))
      }
    })

    if (focusedView) {
      mainWindow.setTopBrowserView(focusedView)
    }

    this.broadcastState()
  }

  removeLoginView() {
    if (!this.loginView) {
      this.activeLoginPlatform = null
      return
    }

    this.removeBrowserView(this.loginView)
    this.loginView = null
    this.activeLoginPlatform = null
  }

  removeAllViews() {
    this.removeLoginView()

    while (this.screenViews.length > 0) {
      const screenView = this.screenViews.pop()
      this.clearScreenScrollTimer(screenView)
      this.closeWarmupWindow(screenView)
      this.removeBrowserView(screenView.view)
    }
  }

  attachPlatformShortcuts(view) {
    view.webContents.on('before-input-event', (event, input) => {
      const platformKey = getPlatformKeyFromInput(input)

      if (!platformKey) {
        return
      }

      event.preventDefault()
      this.addPlatformView(platformKey)
    })
  }

  attachVideoDataRefresh(screenView) {
    const scheduleRefresh = () => {
      setTimeout(() => {
        this.refreshVideoDataForScreen(screenView)
        this.applyAgentPlaybackState(screenView)
      }, 1_000)
    }

    screenView.view.webContents.on('did-finish-load', scheduleRefresh)
    screenView.view.webContents.on('did-navigate-in-page', scheduleRefresh)
  }

  async refreshVideoData() {
    await Promise.all(this.screenViews.map((screenView) => this.refreshVideoDataForScreen(screenView, false)))
    this.broadcastState()
  }

  async refreshVideoDataForScreen(screenView, shouldBroadcast = true) {
    const { platformKey, view } = screenView

    if (view.webContents.isDestroyed()) {
      return
    }

    try {
      const data = await view.webContents.executeJavaScript(getVideoDataExtractorScript(platformKey), true)

      screenView.videoData = data
      screenView.videoDataError = data?.error ?? null
    } catch (error) {
      screenView.videoDataError = error.message
    }

    if (shouldBroadcast) {
      this.broadcastState()
    }
  }

  async swipeToNextItem(view, platformKey) {
    const { webContents } = view
    const { width, height } = view.getBounds()
    const x = Math.max(12, Math.round(width * 0.45))
    const startY = Math.max(20, Math.round(height * 0.82))
    const endY = Math.max(10, Math.round(height * 0.18))
    const wheelDelta = Math.max(760, Math.round(height * 1.05))

    webContents.focus()
    await webContents.executeJavaScript(getSwipeVisualizerScript({ x, startY, endY }), true).catch(() => {})

    try {
      await this.dispatchNativeMouseSwipe(webContents, { x, startY, endY })
    } catch (error) {
      console.warn('Native mouse swipe failed; trying touch swipe fallback:', error)
    }

    if (platformKey === 'youtube') {
      webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Down' })
      webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Down' })
      webContents.sendInputEvent({
        type: 'mouseWheel',
        x,
        y: endY,
        deltaY: wheelDelta,
        wheelTicksY: Math.max(1, Math.round(wheelDelta / 120)),
        hasPreciseScrollingDeltas: true,
        canScroll: true
      })
    }

    if (platformKey === 'instagram') {
      await webContents.executeJavaScript(getSwipeToNextScript({ x, startY, endY, deltaY: wheelDelta }), true)
    }
  }

  async likeCurrentVideoForScreen(screenView) {
    const { platformKey, view } = screenView
    const { webContents } = view

    if (webContents.isDestroyed()) {
      return { found: false, liked: false, reason: 'destroyed' }
    }

    this.keepViewActive(view)
    webContents.focus()

    const target = await webContents.executeJavaScript(getLikeButtonLocatorScript(platformKey), true)

    if (!target?.found || target.alreadyLiked) {
      return target
    }

    await this.dispatchNativeMouseClick(webContents, { x: target.x, y: target.y })
    await delay(350)

    let verification = await webContents
      .executeJavaScript(getLikeButtonLocatorScript(platformKey), true)
      .catch((error) => ({ found: false, error: error.message }))

    if (platformKey === 'youtube' && !verification?.alreadyLiked) {
      webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' })
      webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' })
      await delay(350)

      verification = await webContents
        .executeJavaScript(getLikeButtonLocatorScript(platformKey), true)
        .catch((error) => ({ found: false, error: error.message }))
    }

    if (!verification?.alreadyLiked) {
      await webContents.executeJavaScript(getLikeButtonActivatorScript(platformKey), true).catch(() => null)
      await delay(350)

      verification = await webContents
        .executeJavaScript(getLikeButtonLocatorScript(platformKey), true)
        .catch((error) => ({ found: false, error: error.message }))
    }

    return {
      ...target,
      clicked: true,
      verifiedLiked: Boolean(verification?.alreadyLiked),
      verification
    }
  }

  async dispatchNativeMouseClick(webContents, { x, y }) {
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

    if (!webContents.debugger.isAttached()) {
      webContents.debugger.attach('1.3')
    }

    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y,
      button: 'none'
    })
    await delay(60)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      buttons: 1,
      clickCount: 1
    })
    await delay(90)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      buttons: 0,
      clickCount: 1
    })
  }

  async dispatchNativeMouseSwipe(webContents, { x, startY, endY }) {
    const steps = 26
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

    if (!webContents.debugger.isAttached()) {
      webContents.debugger.attach('1.3')
    }

    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y: startY,
      button: 'none'
    })
    await delay(90)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y: startY,
      button: 'left',
      buttons: 1,
      clickCount: 1
    })

    let previousY = startY

    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps
      const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
      const y = Math.round(startY + (endY - startY) * easedProgress)

      await delay(24)
      await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x,
        y,
        button: 'left',
        buttons: 1,
        movementY: y - previousY
      })
      previousY = y
    }

    await delay(120)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y: endY,
      button: 'left',
      buttons: 0,
      clickCount: 1
    })
  }

  async dispatchNativeTouchSwipe(webContents, { x, startY, endY }) {
    if (!webContents.debugger.isAttached()) {
      webContents.debugger.attach('1.3')
      await webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled', {
        enabled: true,
        maxTouchPoints: 1
      })
    }

    const steps = 26
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

    await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: startY, radiusX: 8, radiusY: 8, force: 0.8 }]
    })

    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps
      const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
      const y = Math.round(startY + (endY - startY) * easedProgress)

      await delay(24)
      await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y, radiusX: 8, radiusY: 8, force: 0.8 }]
      })
    }

    await delay(120)
    await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    })
  }

  createBrowserView(platform) {
    const view = new BrowserView({
      webPreferences: {
        session: session.fromPartition(platform.partition),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: false,
        backgroundThrottling: false,
        offscreen: false
      }
    })

    view.webContents.setUserAgent(MOBILE_USER_AGENT)
    view.webContents.setBackgroundThrottling(false)
    view.webContents.on('did-finish-load', () => this.keepViewActive(view))
    view.webContents.on('did-navigate-in-page', () => this.keepViewActive(view))

    return view
  }

  createWarmupWindow(parentWindow) {
    const parentBounds = parentWindow.getBounds()
    const x = parentBounds.x + Math.max(0, Math.round((parentBounds.width - WARMUP_WINDOW_WIDTH) / 2))
    const y = parentBounds.y + Math.max(0, Math.round((parentBounds.height - WARMUP_WINDOW_HEIGHT) / 2))

    return new BrowserWindow({
      show: false,
      frame: false,
      focusable: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      width: WARMUP_WINDOW_WIDTH,
      height: WARMUP_WINDOW_HEIGHT,
      x,
      y,
      title: 'Doomswarm Agent Warmup',
      backgroundColor: '#0A0A14'
    })
  }

  bringMainWindowForward(mainWindow) {
    if (mainWindow.isDestroyed()) {
      return
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }

    mainWindow.show()
    mainWindow.focus()
    mainWindow.moveTop()
  }

  closeWarmupWindow(screenView) {
    const { warmupWindow, view } = screenView

    if (!warmupWindow || warmupWindow.isDestroyed()) {
      screenView.warmupWindow = null
      return
    }

    if (!view.webContents.isDestroyed()) {
      try {
        warmupWindow.removeBrowserView(view)
      } catch (error) {
        // The view may already have been detached during shutdown.
      }
    }

    screenView.warmupWindow = null
    warmupWindow.destroy()
  }

  async openVideoWindow({ url, platformKey } = {}) {
    const normalizedUrl = normalizeVideoUrl(url)
    const platform = platformKey ? getPlatform(platformKey) : null
    const parentWindow = this.getMainWindow()
    const videoWindow = new BrowserWindow({
      width: 430,
      height: 760,
      minWidth: 360,
      minHeight: 560,
      title: 'Doomswarm Video',
      parent: parentWindow && !parentWindow.isDestroyed() ? parentWindow : undefined,
      backgroundColor: '#0A0A14',
      webPreferences: {
        session: platform ? session.fromPartition(platform.partition) : session.defaultSession,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: false
      }
    })

    videoWindow.webContents.setUserAgent(MOBILE_USER_AGENT)
    videoWindow.webContents.setWindowOpenHandler(({ url: nextUrl }) => {
      try {
        videoWindow.loadURL(normalizeVideoUrl(nextUrl))
      } catch (_error) {
        return { action: 'deny' }
      }

      return { action: 'deny' }
    })

    await videoWindow.loadURL(normalizedUrl)

    return { ok: true }
  }

  keepViewActive(view) {
    const { webContents } = view

    if (webContents.isDestroyed()) {
      return
    }

    webContents.executeJavaScript(KEEP_VISIBLE_SCRIPT, true).catch(() => {})

    try {
      if (!webContents.debugger.isAttached()) {
        webContents.debugger.attach('1.3')
      }

      webContents.debugger.sendCommand('Page.setWebLifecycleState', { state: 'active' }).catch(() => {})
    } catch (error) {
      // Some pages or debugger states reject lifecycle nudges; the visibility shim above still helps.
    }
  }

  applyAgentPlaybackState(screenView) {
    const { view } = screenView

    if (view.webContents.isDestroyed()) {
      return
    }

    view.webContents
      .executeJavaScript(getAgentPlaybackScript({ paused: Boolean(screenView.isPaused) }), true)
      .catch(() => {})
  }

  removeBrowserView(view) {
    const mainWindow = this.getMainWindow()

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.removeBrowserView(view)
    }

    if (!view.webContents.isDestroyed()) {
      view.webContents.destroy()
    }
  }
}

const WARMUP_WINDOW_WIDTH = 360
const WARMUP_WINDOW_HEIGHT = 640
const NICHE_LIKE_SIMILARITY_THRESHOLD = 6
const MEMORY_VIDEO_DESCRIPTION_CHAR_LIMIT = 128

const KEEP_VISIBLE_SCRIPT = `(${(() => {
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    Object.defineProperty(document, 'webkitVisibilityState', { configurable: true, get: () => 'visible' })
    Object.defineProperty(document, 'webkitHidden', { configurable: true, get: () => false })
  } catch (error) { /* noop */ }

  document.addEventListener('visibilitychange', (event) => event.stopImmediatePropagation(), true)
  window.addEventListener('blur', (event) => event.stopImmediatePropagation(), true)
  window.addEventListener('focus', (event) => event.stopImmediatePropagation(), true)

  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))

  try {
    Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => true })
  } catch (error) { /* noop */ }
}).toString()})()`

const GET_PLAYBACK_STATE_SCRIPT = `(${(() => {
  function visibleScore(element) {
    if (!element) {
      return 0
    }

    const rect = element.getBoundingClientRect()
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))

    return width * height
  }

  const video = [...document.querySelectorAll('video')]
    .map((candidate) => ({ video: candidate, score: visibleScore(candidate) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)[0]?.video ?? document.querySelector('video')

  if (!video) {
    return {
      found: false,
      capturedAt: new Date().toISOString(),
      pageUrl: window.location.href
    }
  }

  return {
    found: true,
    capturedAt: new Date().toISOString(),
    pageUrl: window.location.href,
    currentTime: Number.isFinite(video.currentTime) ? video.currentTime : null,
    duration: Number.isFinite(video.duration) ? video.duration : null,
    ended: Boolean(video.ended),
    paused: Boolean(video.paused),
    playbackRate: Number.isFinite(video.playbackRate) ? video.playbackRate : null,
    readyState: video.readyState,
    currentSrc: video.currentSrc || video.src || null
  }
}).toString()})()`

function sanitizeBounds(bounds) {
  return {
    x: Math.round(Number(bounds.x) || 0),
    y: Math.round(Number(bounds.y) || 0),
    width: Math.max(1, Math.round(Number(bounds.width) || 1)),
    height: Math.max(1, Math.round(Number(bounds.height) || 1))
  }
}

function normalizeScreenshotCount(value) {
  const parsed = Number.parseInt(value ?? getDefaultScreenshotCount(), 10)

  if (!Number.isFinite(parsed)) {
    return getDefaultScreenshotCount()
  }

  return Math.min(AGENT_MEMORY.maxScreenshotCount, Math.max(AGENT_MEMORY.minScreenshotCount, parsed))
}

function limitVideoDataDescriptionsForMemory(videoData) {
  if (!videoData || typeof videoData !== 'object') {
    return videoData
  }

  const limitedVideoData = { ...videoData }

  for (const field of ['caption', 'description', 'title']) {
    if (Object.prototype.hasOwnProperty.call(limitedVideoData, field)) {
      limitedVideoData[field] = limitMemoryVideoDescription(limitedVideoData[field])
    }
  }

  return limitedVideoData
}

function limitMemoryVideoDescription(value) {
  if (typeof value !== 'string') {
    return value
  }

  return value.length > MEMORY_VIDEO_DESCRIPTION_CHAR_LIMIT
    ? value.slice(0, MEMORY_VIDEO_DESCRIPTION_CHAR_LIMIT)
    : value
}

function getCaptureWatchMs(playbackState) {
  const duration = Number(playbackState?.duration)
  const currentTime = Number(playbackState?.currentTime)
  const playbackRate = Math.max(0.25, Math.abs(Number(playbackState?.playbackRate) || 1))

  if (Number.isFinite(duration) && duration > 0) {
    const remainingSeconds = Number.isFinite(currentTime) ? Math.max(0.5, duration - currentTime) : duration

    return Math.min(AGENT_MEMORY.maxWatchMs, Math.max(AGENT_MEMORY.minCaptureDelayMs, (remainingSeconds * 1_000) / playbackRate))
  }

  return AGENT_MEMORY.fallbackWatchMs
}

function getVideoMemoryKey({ platformKey, videoData }) {
  const stablePart =
    videoData?.videoId ??
    videoData?.shortcode ??
    videoData?.link ??
    videoData?.canonicalUrl ??
    videoData?.media?.currentSrc ??
    videoData?.pageUrl ??
    'unknown-video'

  return `${platformKey}:${stablePart}`
}

function writePngDataUrl(dataUrl, outputPath) {
  const base64 = String(dataUrl || '').replace(/^data:image\/png;base64,/, '')

  return writeFile(outputPath, Buffer.from(base64, 'base64'))
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function normalizeVideoUrl(url) {
  const parsedUrl = new URL(String(url || ''))

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    throw new Error('Video URL must be an HTTP or HTTPS URL.')
  }

  return parsedUrl.toString()
}

function getSwipeToNextScript({ x, startY, endY, deltaY }) {
  return `(${dispatchSwipeToNext.toString()})(${JSON.stringify({ x, startY, endY, deltaY })})`
}

function getSwipeVisualizerScript({ x, startY, endY }) {
  return `(${showSwipeVisualizer.toString()})(${JSON.stringify({ x, startY, endY })})`
}

function getLikeButtonLocatorScript(platformKey) {
  return `(${findCurrentLikeButton.toString()})(${JSON.stringify({ platformKey })})`
}

function getLikeButtonActivatorScript(platformKey) {
  return `(() => {
    const findCurrentLikeButton = ${findCurrentLikeButton.toString()}

    return (${activateCurrentLikeButton.toString()})(${JSON.stringify({ platformKey })})
  })()`
}

function getAgentPlaybackScript({ paused }) {
  return `(${setAgentPlaybackState.toString()})(${JSON.stringify({ paused })})`
}

function getPrepareThumbnailScript({ token }) {
  return `(${prepareThumbnailInPage.toString()})(${JSON.stringify({ token })})`
}

function getRestoreThumbnailScript({ token }) {
  return `(${restoreThumbnailInPage.toString()})(${JSON.stringify({ token })})`
}

function getStartAudioRecordingScript({ recordingId }) {
  return `(${startAudioRecordingInPage.toString()})(${JSON.stringify({ recordingId })})`
}

function getStopAudioRecordingScript({ recordingId }) {
  return `(${stopAudioRecordingInPage.toString()})(${JSON.stringify({ recordingId })})`
}

function getAgentStatus(screenView) {
  if (screenView.isPaused) {
    return 'paused'
  }

  if (screenView.warmingUp) {
    return 'warming'
  }

  return 'running'
}

function setAgentPlaybackState({ paused }) {
  const layerId = '__doomswarm_agent_pause_overlay'
  const existingLayer = document.getElementById(layerId)
  const videos = [...document.querySelectorAll('video')]

  if (!paused) {
    existingLayer?.remove()

    const visibleVideo = videos
      .map((video) => {
        const rect = video.getBoundingClientRect()
        const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
        const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))

        return { video, score: width * height }
      })
      .sort((a, b) => b.score - a.score)[0]?.video

    visibleVideo?.play?.().catch?.(() => {})

    return true
  }

  for (const video of videos) {
    video.pause?.()
  }

  if (!existingLayer) {
    const layer = document.createElement('div')

    layer.id = layerId
    layer.textContent = 'PAUSED'
    layer.style.cssText = [
      'position:fixed',
      'left:50%',
      'top:18px',
      'transform:translateX(-50%)',
      'z-index:2147483647',
      'padding:8px 14px',
      'border-radius:999px',
      'background:rgba(10,10,20,.86)',
      'color:#fff',
      'font:700 12px/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'letter-spacing:.08em',
      'box-shadow:0 10px 28px rgba(0,0,0,.28)',
      'pointer-events:none'
    ].join(';')

    document.documentElement.append(layer)
  }

  return true
}

async function prepareThumbnailInPage({ token }) {
  function visibleScore(element) {
    if (!element) {
      return 0
    }

    const rect = element.getBoundingClientRect()
    const style = window.getComputedStyle(element)
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))

    if (style.visibility === 'hidden' || style.display === 'none') {
      return 0
    }

    return width * height
  }

  function waitForEvent(target, eventName, timeoutMs) {
    return new Promise((resolve) => {
      let settled = false
      const timeout = window.setTimeout(finish, timeoutMs)

      function finish() {
        if (settled) {
          return
        }

        settled = true
        target.removeEventListener(eventName, finish)
        window.clearTimeout(timeout)
        resolve()
      }

      target.addEventListener(eventName, finish, { once: true })
    })
  }

  const video = [...document.querySelectorAll('video')]
    .map((candidate) => ({ video: candidate, score: visibleScore(candidate) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)[0]?.video ?? document.querySelector('video')

  if (!video) {
    return { prepared: false, error: 'No visible video element.' }
  }

  window.__doomswarmThumbnailRestores = window.__doomswarmThumbnailRestores || new Map()
  window.__doomswarmThumbnailRestores.set(token, {
    video,
    currentTime: Number.isFinite(video.currentTime) ? video.currentTime : null,
    paused: video.paused,
    playbackRate: video.playbackRate
  })

  video.pause()

  if (video.readyState < 1) {
    await waitForEvent(video, 'loadedmetadata', 800)
  }

  const canSeek = video.seekable && video.seekable.length > 0

  if (canSeek && Number.isFinite(video.duration) && video.currentTime > 0.05) {
    video.currentTime = 0
    await Promise.race([waitForEvent(video, 'seeked', 900), waitForEvent(video, 'timeupdate', 900)])
  }

  await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)))

  return {
    prepared: true,
    restoreToken: token,
    currentTime: Number.isFinite(video.currentTime) ? video.currentTime : null
  }
}

async function restoreThumbnailInPage({ token }) {
  const restores = window.__doomswarmThumbnailRestores
  const entry = restores?.get(token)

  if (!entry?.video) {
    return false
  }

  restores.delete(token)

  const { video, currentTime, paused, playbackRate } = entry

  if (Number.isFinite(playbackRate)) {
    video.playbackRate = playbackRate
  }

  if (Number.isFinite(currentTime) && video.seekable && video.seekable.length > 0) {
    try {
      video.currentTime = currentTime
    } catch {
      // Some platform wrappers reject programmatic seeks; resuming is still useful.
    }
  }

  if (!paused) {
    await video.play().catch(() => null)
  }

  return true
}

function startAudioRecordingInPage({ recordingId }) {
  function visibleScore(element) {
    if (!element) {
      return 0
    }

    const rect = element.getBoundingClientRect()
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))

    return width * height
  }

  try {
    const video = [...document.querySelectorAll('video')]
      .map((candidate) => ({ video: candidate, score: visibleScore(candidate) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)[0]?.video ?? document.querySelector('video')

    if (!video) {
      return {
        started: false,
        recordingId,
        error: 'No video element was found for sound recording.'
      }
    }

    const captureStream = video.captureStream || video.mozCaptureStream

    if (typeof captureStream !== 'function') {
      return {
        started: false,
        recordingId,
        error: 'This video element does not expose captureStream().'
      }
    }

    const sourceStream = captureStream.call(video)
    const audioTracks = sourceStream.getAudioTracks()

    if (!audioTracks.length) {
      sourceStream.getTracks().forEach((track) => track.stop())

      return {
        started: false,
        recordingId,
        error: 'The current video stream has no audio track.'
      }
    }

    const mimeTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'video/webm;codecs=opus',
      'video/webm'
    ]
    const mimeType = mimeTypes.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || ''
    const audioStream = new MediaStream(audioTracks)
    const recorder = new MediaRecorder(audioStream, mimeType ? { mimeType } : undefined)
    const chunks = []
    const previousMuted = video.muted
    const previousVolume = video.volume

    window.__doomswarmAudioRecorders = window.__doomswarmAudioRecorders || new Map()
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data?.size) {
        chunks.push(event.data)
      }
    })

    video.muted = false
    video.volume = 1
    video.play?.().catch?.(() => {})
    recorder.start(1_000)
    window.__doomswarmAudioRecorders.set(recordingId, {
      recorder,
      chunks,
      stream: audioStream,
      sourceStream,
      startedAt: Date.now(),
      previousMuted,
      previousVolume,
      video
    })

    return {
      started: true,
      recordingId,
      mimeType: recorder.mimeType || mimeType || 'audio/webm',
      trackCount: audioTracks.length
    }
  } catch (error) {
    return {
      started: false,
      recordingId,
      error: error.message
    }
  }
}

function stopAudioRecordingInPage({ recordingId }) {
  const recordings = window.__doomswarmAudioRecorders
  const entry = recordings?.get?.(recordingId)

  if (!entry) {
    return Promise.resolve({
      ok: false,
      recordingId,
      error: 'No active sound recording was found.'
    })
  }

  function cleanup() {
    recordings.delete(recordingId)
    entry.stream?.getTracks?.().forEach((track) => track.stop())
    entry.sourceStream?.getTracks?.().forEach((track) => track.stop())

    try {
      if (entry.video) {
        entry.video.muted = entry.previousMuted
        entry.video.volume = entry.previousVolume
      }
    } catch (error) {
      // Restoring playback state is best effort.
    }
  }

  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) {
        return
      }

      settled = true

      const mimeType = entry.recorder.mimeType || 'audio/webm'
      const blob = new Blob(entry.chunks, { type: mimeType })
      const reader = new FileReader()

      reader.addEventListener('loadend', () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : null

        cleanup()
        resolve({
          ok: Boolean(dataUrl && blob.size > 0),
          recordingId,
          mimeType,
          size: blob.size,
          durationMs: Date.now() - entry.startedAt,
          dataUrl,
          error: blob.size > 0 ? null : 'Sound recording was empty.'
        })
      })
      reader.addEventListener('error', () => {
        cleanup()
        resolve({
          ok: false,
          recordingId,
          mimeType,
          durationMs: Date.now() - entry.startedAt,
          error: 'Failed to read the sound recording.'
        })
      })
      reader.readAsDataURL(blob)
    }

    const recorder = entry.recorder
    const stopIfActive = () => {
      if (recorder.state === 'inactive') {
        finish()
        return
      }

      recorder.addEventListener('stop', finish, { once: true })

      try {
        recorder.requestData()
      } catch (error) {
        if (recorder.state === 'inactive') {
          finish()
          return
        }

        throw error
      }

      if (recorder.state === 'inactive') {
        finish()
        return
      }

      try {
        recorder.stop()
      } catch (error) {
        if (recorder.state === 'inactive') {
          finish()
          return
        }

        throw error
      }
    }

    try {
      stopIfActive()
    } catch (error) {
      cleanup()
      resolve({
        ok: false,
        recordingId,
        durationMs: Date.now() - entry.startedAt,
        error: error.message
      })
    }

    window.setTimeout(finish, 5_000)
  })
}

function showSwipeVisualizer({ x, startY, endY }) {
  const previous = document.getElementById('__doomswarm_swipe_visualizer')

  if (previous) {
    previous.remove()
  }

  const layer = document.createElement('div')
  const thumb = document.createElement('div')

  layer.id = '__doomswarm_swipe_visualizer'
  layer.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'pointer-events:none'
  ].join(';')

  thumb.style.cssText = [
    'position:absolute',
    `left:${x - 24}px`,
    `top:${startY - 24}px`,
    'width:48px',
    'height:48px',
    'border-radius:999px',
    'background:rgba(255,255,255,.48)',
    'box-shadow:0 0 0 12px rgba(255,255,255,.14),0 16px 38px rgba(0,0,0,.22)',
    'backdrop-filter:blur(8px)',
    '-webkit-backdrop-filter:blur(8px)',
    'transition:transform 820ms cubic-bezier(.45,0,.2,1),opacity 180ms ease'
  ].join(';')

  layer.append(thumb)
  document.documentElement.append(layer)
  requestAnimationFrame(() => {
    thumb.style.transform = `translateY(${endY - startY}px)`
  })
  window.setTimeout(() => {
    layer.style.transition = 'opacity 180ms ease'
    layer.style.opacity = '0'
  }, 1_160)
  window.setTimeout(() => {
    layer.remove()
  }, 1_400)

  return true
}

function findCurrentLikeButton({ platformKey }) {
  function cleanText(value) {
    return String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function visibleRect(element) {
    if (!element?.getBoundingClientRect) {
      return null
    }

    const rect = element.getBoundingClientRect()
    const left = Math.max(0, rect.left)
    const right = Math.min(window.innerWidth, rect.right)
    const top = Math.max(0, rect.top)
    const bottom = Math.min(window.innerHeight, rect.bottom)
    const width = Math.max(0, right - left)
    const height = Math.max(0, bottom - top)

    if (width <= 0 || height <= 0) {
      return null
    }

    return {
      left,
      top,
      right,
      bottom,
      width,
      height,
      area: width * height,
      x: Math.round(left + width / 2),
      y: Math.round(top + height / 2)
    }
  }

  function visibleScore(element) {
    return visibleRect(element)?.area ?? 0
  }

  function getVisibleVideo() {
    return [...document.querySelectorAll('video')]
      .map((video) => ({ video, score: visibleScore(video) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)[0]?.video ?? document.querySelector('video')
  }

  function getCurrentContainer() {
    const video = getVisibleVideo()

    if (platformKey === 'youtube') {
      return (
        video?.closest('ytd-reel-video-renderer, ytd-shorts, ytd-watch-flexy') ??
        [...document.querySelectorAll('ytd-reel-video-renderer')]
          .map((element) => ({ element, score: visibleScore(element) }))
          .sort((a, b) => b.score - a.score)[0]?.element ??
        document.querySelector('ytd-reel-video-renderer[is-active]') ??
        document
      )
    }

    if (platformKey === 'instagram') {
      return video?.closest('article, main, section') ?? document.querySelector('article, main') ?? document
    }

    return video?.parentElement ?? document
  }

  function getElementLabel(element) {
    const labelledChildren = element.querySelectorAll ? [...element.querySelectorAll('[aria-label], [title]')] : []
    const values = [
      element.getAttribute?.('aria-label'),
      element.getAttribute?.('title'),
      element.getAttribute?.('aria-pressed'),
      element.textContent,
      ...labelledChildren.map((child) =>
        `${child.getAttribute('aria-label') ?? ''} ${child.getAttribute('title') ?? ''}`
      )
    ]

    return cleanText(values.filter(Boolean).join(' '))
  }

  function getClickableElement(element) {
    return (
      element.closest?.('button, [role="button"]') ??
      element.querySelector?.('button, [role="button"]') ??
      element.closest?.('yt-button-shape, ytd-toggle-button-renderer, like-button-view-model') ??
      element
    )
  }

  function getCandidates(root) {
    const candidates = new Set()
    const scopes = [root, document].filter(Boolean)

    for (const scope of scopes) {
      const elements = scope.querySelectorAll?.(
        [
          'button',
          '[role="button"]',
          'yt-button-shape',
          'ytd-toggle-button-renderer',
          'like-button-view-model',
          '[aria-label*="Like" i]',
          '[aria-label*="Unlike" i]',
          'svg[aria-label*="Like" i]',
          'svg[aria-label*="Unlike" i]'
        ].join(',')
      )

      for (const element of elements ?? []) {
        candidates.add(getClickableElement(element))
      }
    }

    return [...candidates]
      .map((element) => ({ element, rect: visibleRect(element), label: getElementLabel(element) }))
      .filter(({ rect, label }) => rect && label)
      .sort((a, b) => b.rect.area - a.rect.area)
  }

  function classifyCandidate(element, label) {
    const normalized = label.toLowerCase()
    const ariaPressed = cleanText(element.getAttribute?.('aria-pressed')).toLowerCase()
    const descendantLikeIcon = element.querySelector?.('svg[aria-label="Like"], [aria-label="Like"]')
    const descendantUnlikeIcon = element.querySelector?.('svg[aria-label="Unlike"], [aria-label="Unlike"]')
    const mentionsDislike = /\bdislike\b/.test(normalized)
    const mentionsUnlike = /\bunlike\b/.test(normalized)
    const mentionsLiked = /\bliked\b/.test(normalized)
    const mentionsLike = /\blikes?\b/.test(normalized) || mentionsLiked || Boolean(descendantLikeIcon || descendantUnlikeIcon)

    if (!mentionsLike || mentionsDislike) {
      return null
    }

    if (mentionsUnlike || mentionsLiked || ariaPressed === 'true' || descendantUnlikeIcon) {
      return 'alreadyLiked'
    }

    return 'like'
  }

  const container = getCurrentContainer()
  const candidates = getCandidates(container)

  for (const { element, rect, label } of candidates) {
    const state = classifyCandidate(element, label)

    if (!state) {
      continue
    }

    return {
      found: true,
      alreadyLiked: state === 'alreadyLiked',
      platformKey,
      label,
      x: rect.x,
      y: rect.y,
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    }
  }

  return {
    found: false,
    alreadyLiked: false,
    platformKey,
    container: container === document ? 'document' : cleanText(container.tagName || container.nodeName),
    labels: candidates.slice(0, 12).map(({ label }) => label)
  }
}

function activateCurrentLikeButton({ platformKey }) {
  const target = findCurrentLikeButton({ platformKey })

  if (!target?.found || target.alreadyLiked) {
    return target
  }

  const element = document.elementFromPoint(target.x, target.y)
  const clickable =
    element?.closest?.('button, [role="button"]') ??
    element?.querySelector?.('button, [role="button"]') ??
    element?.closest?.('yt-button-shape, ytd-toggle-button-renderer, like-button-view-model') ??
    element

  if (!clickable) {
    return { ...target, activated: false, reason: 'No clickable element at like coordinates.' }
  }

  if (typeof PointerEvent === 'function') {
    clickable.dispatchEvent?.(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: Date.now(),
        pointerType: 'mouse',
        isPrimary: true,
        buttons: 1,
        clientX: target.x,
        clientY: target.y
      })
    )
  }
  clickable.dispatchEvent?.(
    new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      composed: true,
      buttons: 1,
      clientX: target.x,
      clientY: target.y
    })
  )
  if (typeof PointerEvent === 'function') {
    clickable.dispatchEvent?.(
      new PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: Date.now(),
        pointerType: 'mouse',
        isPrimary: true,
        buttons: 0,
        clientX: target.x,
        clientY: target.y
      })
    )
  }
  clickable.dispatchEvent?.(
    new MouseEvent('mouseup', {
      bubbles: true,
      cancelable: true,
      composed: true,
      buttons: 0,
      clientX: target.x,
      clientY: target.y
    })
  )
  clickable.click?.()

  return { ...target, activated: true }
}

function dispatchSwipeToNext({ x, startY, endY, deltaY }) {
  const target = document.elementFromPoint(x, startY) ?? document.body
  const steps = 18
  const touchId = Date.now()
  const scrollTargets = [
    target,
    target.closest?.('[style*="overflow"], main, section, article, div'),
    document.scrollingElement,
    document.documentElement,
    document.body,
    window
  ].filter(Boolean)

  function createTouch(y) {
    if (typeof Touch === 'function') {
      return new Touch({
        identifier: touchId,
        target,
        clientX: x,
        clientY: y,
        screenX: x,
        screenY: y,
        pageX: x + window.scrollX,
        pageY: y + window.scrollY,
        radiusX: 10,
        radiusY: 10,
        rotationAngle: 0,
        force: 0.6
      })
    }

    return null
  }

  function dispatchTouch(type, y) {
    if (typeof TouchEvent !== 'function') {
      return false
    }

    const touch = createTouch(y)
    if (!touch) {
      return false
    }

    const activeTouches = type === 'touchend' ? [] : [touch]

    target.dispatchEvent(
      new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        touches: activeTouches,
        targetTouches: activeTouches,
        changedTouches: [touch]
      })
    )

    return true
  }

  function dispatchPointer(type, y) {
    if (typeof PointerEvent !== 'function') {
      return false
    }

    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: touchId,
        pointerType: 'touch',
        isPrimary: true,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: x,
        clientY: y,
        screenX: x,
        screenY: y
      })
    )

    return true
  }

  dispatchPointer('pointerdown', startY)
  dispatchTouch('touchstart', startY)

  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps
    const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
    const y = Math.round(startY + (endY - startY) * easedProgress)

    dispatchPointer('pointermove', y)
    dispatchTouch('touchmove', y)
  }

  dispatchTouch('touchend', endY)
  dispatchPointer('pointerup', endY)
  for (const scrollTarget of scrollTargets) {
    scrollTarget.dispatchEvent?.(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: endY,
        deltaY,
        deltaMode: WheelEvent.DOM_DELTA_PIXEL
      })
    )

    scrollTarget.scrollBy?.({ top: deltaY, left: 0, behavior: 'smooth' })
  }

  return true
}
