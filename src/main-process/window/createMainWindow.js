import { BrowserWindow } from 'electron'
import { MAIN_WINDOW_OPTIONS } from '../config/ui.js'
import { getPreloadPath, getRendererPath } from './paths.js'
import { getPlatformKeyFromInput } from '../services/shortcuts.js'

export async function createMainWindow({ mainDir, isDev, onResize, onClosed, onPlatformShortcut }) {
  const mainWindow = new BrowserWindow({
    ...MAIN_WINDOW_OPTIONS,
    webPreferences: {
      preload: getPreloadPath(mainDir),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const platformKey = getPlatformKeyFromInput(input)

    if (!platformKey) {
      return
    }

    event.preventDefault()
    onPlatformShortcut(platformKey)
  })

  mainWindow.on('resize', onResize)
  mainWindow.on('closed', onClosed)

  if (isDev) {
    await mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    await mainWindow.loadFile(getRendererPath(mainDir))
  }

  return mainWindow
}
