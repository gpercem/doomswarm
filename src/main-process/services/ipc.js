export function registerIpcHandlers(ipcMain, browserViewManager, aiProviders, aiDebugStore) {
  ipcMain.handle('get-app-state', () => browserViewManager.getAppState())
  ipcMain.handle('start-login', (_event, platformKey) => browserViewManager.startLogin(platformKey))
  ipcMain.handle('confirm-login', (_event, platformKey) => browserViewManager.confirmLogin(platformKey))
  ipcMain.handle('add-view', (_event, platformKey) => browserViewManager.addPlatformView(platformKey))
  ipcMain.handle('set-focused-screen', (_event, payload) => browserViewManager.setFocusedScreen(payload))
  ipcMain.handle('pause-agent', (_event, screenId) => browserViewManager.pauseAgent(screenId))
  ipcMain.handle('resume-agent', (_event, screenId) => browserViewManager.resumeAgent(screenId))
  ipcMain.handle('retire-agent', (_event, screenId) => browserViewManager.retireAgent(screenId))
  ipcMain.handle('grab-video-data', () => browserViewManager.grabVideoData())
  ipcMain.handle('open-video-window', (_event, payload) => browserViewManager.openVideoWindow(payload))
  ipcMain.handle('list-agent-memories', (_event, options) => browserViewManager.listMemories(options))
  ipcMain.handle('get-agent-memory-thumbnail', (_event, memoryId) =>
    browserViewManager.getMemoryThumbnailDataUrl(memoryId)
  )
  ipcMain.handle('analyze-screen-memory', (_event, screenId, options) =>
    browserViewManager.analyzeScreenMemory(screenId, options)
  )
  ipcMain.handle('set-ai-feature-provider', (_event, featureKey, providerKey) =>
    browserViewManager.setAiFeatureProvider(featureKey, providerKey)
  )
  ipcMain.handle('set-ai-feature-model', (_event, featureKey, modelKey) =>
    browserViewManager.setAiFeatureModel(featureKey, modelKey)
  )
  ipcMain.handle('set-ai-provider-api-key', (_event, providerKey, apiKey) =>
    browserViewManager.setAiProviderApiKey(providerKey, apiKey)
  )
  ipcMain.handle('clear-ai-provider-api-key', (_event, providerKey) =>
    browserViewManager.clearAiProviderApiKey(providerKey)
  )
  ipcMain.handle('test-ai-feature', (_event, featureKey) => browserViewManager.testAiFeature(featureKey))
  ipcMain.handle('set-like-similar-videos-to-niche', (_event, enabled) =>
    browserViewManager.setLikeSimilarVideosToNiche(enabled)
  )
  ipcMain.handle('set-use-sound-recording', (_event, enabled) => browserViewManager.setUseSoundRecording(enabled))
  ipcMain.handle('generate-user-niche', (_event, payload) => browserViewManager.generateUserNiche(payload))
  ipcMain.handle('clear-user-niche', () => browserViewManager.clearUserNiche())
  ipcMain.handle('ai-task-detail', (_event, providerKey, taskReference) =>
    aiProviders.getProvider(providerKey).getTaskDetail(taskReference)
  )
  ipcMain.handle('ai-cancel-task', (_event, providerKey, taskReference) =>
    aiProviders.getProvider(providerKey).cancelTask(taskReference)
  )
  ipcMain.handle('ai-kill-task', (_event, providerKey, taskReference) =>
    aiProviders.getProvider(providerKey).killTask(taskReference)
  )
  ipcMain.handle('ai-debug-image-data-url', (_event, requestId, imageId) =>
    aiDebugStore.getImageDataUrl(requestId, imageId)
  )
}
