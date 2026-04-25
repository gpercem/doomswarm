import { BrowserView, session } from 'electron'
import { MOBILE_USER_AGENT, PLATFORM_ORDER, PLATFORMS, getPlatform } from '../config/platforms.js'
import { getLoginViewBounds, getScreenViewBounds } from '../view/layout.js'
import { getPlatformKeyFromInput } from './shortcuts.js'

export class BrowserViewManager {
  constructor({ getMainWindow, platformStateStore }) {
    this.getMainWindow = getMainWindow
    this.platformStateStore = platformStateStore
    this.activeLoginPlatform = null
    this.loginView = null
    this.screenViews = []
  }

  getAppState() {
    const savedState = this.platformStateStore.getSnapshot()

    return {
      activeLoginPlatform: this.activeLoginPlatform,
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
    this.attachPlatformShortcuts(view)
    this.screenViews.push({ platformKey, view })
    mainWindow.addBrowserView(view)
    this.tileViews()
    this.broadcastState()

    try {
      await view.webContents.loadURL(platform.viewUrl)
    } catch (error) {
      console.error(`Failed to load ${platform.label}:`, error)
    }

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
    for (const { view } of this.screenViews) {
      const { webContents } = view

      if (webContents.isDestroyed()) {
        continue
      }

      webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Down' })
      webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Down' })
      webContents.sendInputEvent({ type: 'mouseWheel', deltaY: 850, x: 10, y: 10 })
    }
  }

  tileViews() {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    const [windowWidth, windowHeight] = mainWindow.getContentSize()

    if (this.loginView && !this.loginView.webContents.isDestroyed()) {
      this.loginView.setBounds(getLoginViewBounds(windowWidth, windowHeight))
      this.loginView.setAutoResize({ width: true, height: true })
      return
    }

    if (this.screenViews.length === 0) {
      return
    }

    const viewBounds = getScreenViewBounds(this.screenViews.length, windowWidth, windowHeight)

    this.screenViews.forEach(({ view }, index) => {
      if (view.webContents.isDestroyed()) {
        return
      }

      view.setBounds(viewBounds[index])
      view.setAutoResize({ width: false, height: false })
    })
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
      const { view } = this.screenViews.pop()
      this.removeBrowserView(view)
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

  createBrowserView(platform) {
    const view = new BrowserView({
      webPreferences: {
        session: session.fromPartition(platform.partition),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: false
      }
    })

    view.webContents.setUserAgent(MOBILE_USER_AGENT)

    return view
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
