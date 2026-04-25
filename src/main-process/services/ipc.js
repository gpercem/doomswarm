export function registerIpcHandlers(ipcMain, browserViewManager, wiroGrokClient) {
  ipcMain.handle('get-app-state', () => browserViewManager.getAppState())
  ipcMain.handle('start-login', (_event, platformKey) => browserViewManager.startLogin(platformKey))
  ipcMain.handle('confirm-login', (_event, platformKey) => browserViewManager.confirmLogin(platformKey))
  ipcMain.handle('add-view', (_event, platformKey) => browserViewManager.addPlatformView(platformKey))
  ipcMain.handle('set-focused-screen', (_event, payload) => browserViewManager.setFocusedScreen(payload))
  ipcMain.handle('grab-video-data', () => browserViewManager.grabVideoData())
  ipcMain.handle('wiro-run-text', (_event, prompt, options) => wiroGrokClient.runText(prompt, options))
  ipcMain.handle('wiro-run-image', (_event, request) => wiroGrokClient.runImage(request))
  ipcMain.handle('wiro-task-detail', (_event, taskReference) => wiroGrokClient.getTaskDetail(taskReference))
  ipcMain.handle('wiro-cancel-task', (_event, taskReference) => wiroGrokClient.cancelTask(taskReference))
  ipcMain.handle('wiro-kill-task', (_event, taskReference) => wiroGrokClient.killTask(taskReference))
}
