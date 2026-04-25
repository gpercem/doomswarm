import { app, BrowserWindow, globalShortcut, ipcMain } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { PLATFORMS } from './config/platforms.js'
import { AgentMemoryStore } from './services/agentMemoryStore.js'
import { AiDebugStore } from './services/aiDebugStore.js'
import { createAppMenu } from './services/appMenu.js'
import { BrowserViewManager } from './services/browserViewManager.js'
import { CreationQueue } from './services/creationQueue.js'
import { runCreationTool } from './services/creationTools.js'
import { GeminiNicheClient } from './services/geminiNicheClient.js'
import { registerIpcHandlers } from './services/ipc.js'
import { LlmModelStore } from './services/llmModelStore.js'
import { NicheStore } from './services/nicheStore.js'
import { PlatformStateStore } from './services/platformStateStore.js'
import { registerGlobalPlatformShortcuts } from './services/shortcuts.js'
import { createVideoAnalysisProvider } from './services/videoAnalysisProvider.js'
import { WiroGrokClient } from './services/wiroGrokClient.js'
import { WiroSpeechToTextClient } from './services/wiroSpeechToTextClient.js'
import { createMainWindow } from './window/createMainWindow.js'

const mainDir = path.dirname(fileURLToPath(import.meta.url))
const isDev = Boolean(process.env.ELECTRON_RENDERER_URL)

export async function startApp() {
  let mainWindow = null

  const platformStateStore = new PlatformStateStore({ app, platforms: PLATFORMS })
  const memoryStore = new AgentMemoryStore({ app })
  const aiDebugStore = new AiDebugStore()
  const llmModelStore = new LlmModelStore({ app })
  const nicheStore = new NicheStore({ app })
  const geminiNicheClient = new GeminiNicheClient()
  const wiroGrokClient = new WiroGrokClient({ debugStore: aiDebugStore, modelStore: llmModelStore })
  const wiroSpeechToTextClient = new WiroSpeechToTextClient({ debugStore: aiDebugStore })
  const videoAnalysisProvider = createVideoAnalysisProvider({ wiroGrokClient, wiroSpeechToTextClient })
  const browserViewManager = new BrowserViewManager({
    getMainWindow: () => mainWindow,
    platformStateStore,
    memoryStore,
    videoAnalysisProvider,
    aiDebugStore,
    llmModelStore,
    nicheStore,
    geminiNicheClient
  })
  const creationQueue = new CreationQueue({
    runJob: (payload) =>
      runCreationTool({
        ...payload,
        memories: browserViewManager.listMemories({ limit: 500 }),
        userNiche: browserViewManager.getAppState().userNiche,
        wiroGrokClient
      }),
    onChange: (jobs) => {
      mainWindow?.webContents.send('creation-queue-changed', jobs)
    }
  })
  aiDebugStore.setOnChange(() => browserViewManager.broadcastState())

  async function openMainWindow() {
    mainWindow = await createMainWindow({
      mainDir,
      isDev,
      onResize: () => browserViewManager.tileViews(),
      onClosed: () => {
        browserViewManager.removeAllViews()
        mainWindow = null
      },
      onPlatformShortcut: (platformKey) => browserViewManager.addPlatformView(platformKey)
    })

    browserViewManager.broadcastState()
  }

  await app.whenReady()
  platformStateStore.load()
  memoryStore.load()
  llmModelStore.load()
  nicheStore.load()
  createAppMenu(browserViewManager)
  registerIpcHandlers(ipcMain, browserViewManager, wiroGrokClient, aiDebugStore, creationQueue)
  await openMainWindow()
  registerGlobalPlatformShortcuts(globalShortcut, browserViewManager)

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await openMainWindow()
    }
  })

  app.on('before-quit', () => {
    globalShortcut.unregisterAll()

    browserViewManager.removeAllViews()
    memoryStore.close()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
