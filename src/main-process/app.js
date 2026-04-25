import { app, BrowserWindow, globalShortcut, ipcMain } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { PLATFORMS } from './config/platforms.js'
import { AUTO_SCROLL_INTERVAL_MS } from './config/ui.js'
import { createAppMenu } from './services/appMenu.js'
import { BrowserViewManager } from './services/browserViewManager.js'
import { registerIpcHandlers } from './services/ipc.js'
import { PlatformStateStore } from './services/platformStateStore.js'
import { registerGlobalPlatformShortcuts } from './services/shortcuts.js'
import { WiroGrokClient } from './services/wiroGrokClient.js'
import { createMainWindow } from './window/createMainWindow.js'

const mainDir = path.dirname(fileURLToPath(import.meta.url))
const isDev = Boolean(process.env.ELECTRON_RENDERER_URL)

export async function startApp() {
  let mainWindow = null
  let scrollTimer = null

  const platformStateStore = new PlatformStateStore({ app, platforms: PLATFORMS })
  const wiroGrokClient = new WiroGrokClient()
  const browserViewManager = new BrowserViewManager({
    getMainWindow: () => mainWindow,
    platformStateStore
  })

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
  createAppMenu(browserViewManager)
  registerIpcHandlers(ipcMain, browserViewManager, wiroGrokClient)
  await openMainWindow()
  registerGlobalPlatformShortcuts(globalShortcut, browserViewManager)

  scrollTimer = setInterval(() => {
    browserViewManager.scrollAllViews()
  }, AUTO_SCROLL_INTERVAL_MS)

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await openMainWindow()
    }
  })

  app.on('before-quit', () => {
    globalShortcut.unregisterAll()

    if (scrollTimer) {
      clearInterval(scrollTimer)
      scrollTimer = null
    }

    browserViewManager.removeAllViews()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })
}
