import { runCreationTool } from './creationTools.js'

export function registerIpcHandlers(ipcMain, browserViewManager, wiroGrokClient, aiDebugStore, creationQueue) {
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
  ipcMain.handle('set-llm-model', (_event, modelKey) => browserViewManager.setLlmModel(modelKey))
  ipcMain.handle('set-like-similar-videos-to-niche', (_event, enabled) =>
    browserViewManager.setLikeSimilarVideosToNiche(enabled)
  )
  ipcMain.handle('set-use-sound-recording', (_event, enabled) => browserViewManager.setUseSoundRecording(enabled))
  ipcMain.handle('generate-user-niche', (_event, payload) => browserViewManager.generateUserNiche(payload))
  ipcMain.handle('clear-user-niche', () => browserViewManager.clearUserNiche())
  ipcMain.handle('run-creation-tool', (_event, payload) =>
    runCreationTool({
      ...payload,
      memories: browserViewManager.listMemories({ limit: 500 }),
      userNiche: browserViewManager.getAppState().userNiche,
      wiroGrokClient
    })
  )
  ipcMain.handle('enqueue-creation-tool', (_event, payload) => creationQueue.enqueue(payload))
  ipcMain.handle('list-creation-jobs', () => creationQueue.list())
  ipcMain.handle('clear-creation-jobs', () => creationQueue.clear())
  ipcMain.handle('wiro-run-text', (_event, prompt, options) => wiroGrokClient.runText(prompt, options))
  ipcMain.handle('wiro-run-image', (_event, request) => wiroGrokClient.runImage(request))
  ipcMain.handle('wiro-task-detail', (_event, taskReference) => wiroGrokClient.getTaskDetail(taskReference))
  ipcMain.handle('wiro-cancel-task', (_event, taskReference) => wiroGrokClient.cancelTask(taskReference))
  ipcMain.handle('wiro-kill-task', (_event, taskReference) => wiroGrokClient.killTask(taskReference))
  ipcMain.handle('ai-debug-image-data-url', (_event, requestId, imageId) =>
    aiDebugStore.getImageDataUrl(requestId, imageId)
  )
}
