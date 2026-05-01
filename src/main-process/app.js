import { app, BrowserWindow, globalShortcut, ipcMain } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { PLATFORMS } from './config/platforms.js'
import { AgentMemoryStore } from './services/agentMemoryStore.js'
import { AiDebugStore } from './services/aiDebugStore.js'
import { createAppMenu } from './services/appMenu.js'
import { BrowserViewManager } from './services/browserViewManager.js'
import { registerIpcHandlers } from './services/ipc.js'
import { NicheStore } from './services/nicheStore.js'
import { PlatformStateStore } from './services/platformStateStore.js'
import { registerGlobalPlatformShortcuts } from './services/shortcuts.js'
import { AiProviderRegistry } from './providers/registry.js'
import { AiSecretStore } from './providers/secretStore.js'
import { ProviderSettingsStore } from './providers/providerSettingsStore.js'
import { createMainWindow } from './window/createMainWindow.js'

const mainDir = path.dirname(fileURLToPath(import.meta.url))
const isDev = Boolean(process.env.ELECTRON_RENDERER_URL)

export async function startApp() {
  let mainWindow = null

  const platformStateStore = new PlatformStateStore({ app, platforms: PLATFORMS })
  const memoryStore = new AgentMemoryStore({ app })
  const aiDebugStore = new AiDebugStore()
  const providerSettingsStore = new ProviderSettingsStore({ app })
  const aiSecretStore = new AiSecretStore({ app })
  const nicheStore = new NicheStore({ app })
  const aiProviders = new AiProviderRegistry({
    settingsStore: providerSettingsStore,
    secretStore: aiSecretStore,
    debugStore: aiDebugStore
  })
  const browserViewManager = new BrowserViewManager({
    getMainWindow: () => mainWindow,
    platformStateStore,
    memoryStore,
    aiProviders,
    aiDebugStore,
    providerSettingsStore,
    nicheStore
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
  providerSettingsStore.load()
  aiSecretStore.load()
  nicheStore.load()
  createAppMenu(browserViewManager)
  registerIpcHandlers(ipcMain, browserViewManager, aiProviders, aiDebugStore)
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
