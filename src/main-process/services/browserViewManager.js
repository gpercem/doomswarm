import { BrowserView, session } from 'electron'
import { MOBILE_USER_AGENT, PLATFORM_ORDER, PLATFORMS, getPlatform } from '../config/platforms.js'
import { getLoginViewBounds, getScreenViewBounds } from '../view/layout.js'
import { getPlatformKeyFromInput } from './shortcuts.js'
import { getVideoDataExtractorScript } from './videoDataExtractors.js'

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

      this.swipeToNextItem(view)
    }
  }

  async grabVideoData() {
    const capturedAt = new Date().toISOString()
    const screens = await Promise.all(
      this.screenViews.map(async ({ platformKey, view }, index) => {
        const { webContents } = view

        if (webContents.isDestroyed()) {
          return {
            index,
            platformKey,
            capturedAt,
            error: 'The screen is no longer available.'
          }
        }

        try {
          return {
            index,
            platformKey,
            capturedAt,
            data: await webContents.executeJavaScript(getVideoDataExtractorScript(platformKey), true)
          }
        } catch (error) {
          return {
            index,
            platformKey,
            capturedAt,
            error: error.message
          }
        }
      })
    )

    return {
      capturedAt,
      totalScreens: screens.length,
      screens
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

  swipeToNextItem(view) {
    const { webContents } = view
    const { width, height } = view.getBounds()
    const x = Math.max(12, Math.round(width / 2))
    const startY = Math.max(20, Math.round(height * 0.76))
    const endY = Math.max(10, Math.round(height * 0.24))
    const steps = 6

    try {
      webContents.sendInputEvent({ type: 'gestureScrollBegin', x, y: startY })

      for (let step = 1; step <= steps; step += 1) {
        const progress = step / steps
        const y = Math.round(startY + (endY - startY) * progress)

        webContents.sendInputEvent({
          type: 'gestureScrollUpdate',
          x,
          y,
          deltaY: Math.round((height / steps) * 0.52),
          hasPreciseScrollingDeltas: true,
          canScroll: true
        })
      }

      webContents.sendInputEvent({ type: 'gestureScrollEnd', x, y: endY })
    } catch (error) {
      console.warn('Swipe gesture input failed; falling back to wheel input:', error)
    }

    webContents.sendInputEvent({
      type: 'mouseWheel',
      x,
      y: endY,
      deltaY: Math.max(650, Math.round(height * 0.9)),
      hasPreciseScrollingDeltas: true,
      canScroll: true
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
