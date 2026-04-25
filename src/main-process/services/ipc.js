export function registerIpcHandlers(ipcMain, browserViewManager) {
  ipcMain.handle('get-app-state', () => browserViewManager.getAppState())
  ipcMain.handle('start-login', (_event, platformKey) => browserViewManager.startLogin(platformKey))
  ipcMain.handle('confirm-login', (_event, platformKey) => browserViewManager.confirmLogin(platformKey))
  ipcMain.handle('add-view', (_event, platformKey) => browserViewManager.addPlatformView(platformKey))
}
