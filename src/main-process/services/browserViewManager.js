import { BrowserView, BrowserWindow, session } from 'electron'
import { MOBILE_USER_AGENT, PLATFORM_ORDER, PLATFORMS, getPlatform } from '../config/platforms.js'
import { AUTO_SCROLL_INTERVAL_MS, WARMUP_VISIBLE_MS } from '../config/ui.js'
import { getLoginViewBounds, getScreenLayoutItems } from '../view/layout.js'
import { getPlatformKeyFromInput } from './shortcuts.js'
import { getVideoDataExtractorScript } from './videoDataExtractors.js'

export class BrowserViewManager {
  constructor({ getMainWindow, platformStateStore }) {
    this.getMainWindow = getMainWindow
    this.platformStateStore = platformStateStore
    this.activeLoginPlatform = null
    this.loginView = null
    this.screenViews = []
    this.nextScreenId = 1
    this.focusedScreenId = null
    this.focusedScreenBounds = null
  }

  getAppState() {
    const savedState = this.platformStateStore.getSnapshot()

    return {
      activeLoginPlatform: this.activeLoginPlatform,
      focusedScreenId: this.focusedScreenId,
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
      screens: this.screenViews.map((screenView, index) => ({
        id: screenView.id,
        index,
        platformKey: screenView.platformKey,
        label: PLATFORMS[screenView.platformKey].label,
        screenLabel: PLATFORMS[screenView.platformKey].screenLabel,
        createdAt: screenView.createdAt,
        lastScrolledAt: screenView.lastScrolledAt,
        nextScrollAt: screenView.nextScrollAt,
        scrollCount: screenView.scrollCount,
        dataBounds: screenView.dataBounds,
        videoData: screenView.videoData ?? null,
        videoDataError: screenView.videoDataError ?? null
      })),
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
    const screenView = {
      id: this.nextScreenId,
      platformKey,
      view,
      dataBounds: null,
      videoData: null,
      videoDataError: null,
      warmingUp: true,
      warmupWindow: null,
      createdAt: Date.now(),
      lastScrolledAt: null,
      nextScrollAt: Date.now() + AUTO_SCROLL_INTERVAL_MS,
      scrollCount: 0,
      scrollTimer: null
    }

    this.nextScreenId += 1
    this.attachPlatformShortcuts(view)
    this.attachVideoDataRefresh(screenView)
    this.screenViews.push(screenView)
    this.scheduleNextScroll(screenView, AUTO_SCROLL_INTERVAL_MS)

    screenView.warmupWindow = this.createWarmupWindow(mainWindow)
    screenView.warmupWindow.addBrowserView(view)
    view.setAutoResize({ width: false, height: false })
    view.setBounds({ x: 0, y: 0, width: WARMUP_WINDOW_WIDTH, height: WARMUP_WINDOW_HEIGHT })
    screenView.warmupWindow.showInactive()
    this.bringMainWindowForward(mainWindow)
    this.broadcastState()

    try {
      await view.webContents.loadURL(platform.viewUrl)
    } catch (error) {
      console.error(`Failed to load ${platform.label}:`, error)
    }

    setTimeout(() => {
      this.closeWarmupWindow(screenView)

      screenView.warmingUp = false
      if (!mainWindow.isDestroyed() && !view.webContents.isDestroyed()) {
        const [windowWidth, windowHeight] = mainWindow.getContentSize()
        const layoutItems = getScreenLayoutItems(this.screenViews.length, windowWidth, windowHeight)
        const screenIndex = Math.max(0, this.screenViews.indexOf(screenView))

        view.setBounds(this.getParkedBoundsFor(layoutItems[screenIndex]?.viewBounds, windowWidth, windowHeight))
        mainWindow.addBrowserView(view)
      }

      this.tileViews()
      this.refreshVideoDataForScreen(screenView)
    }, WARMUP_VISIBLE_MS)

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
    for (const screenView of this.screenViews) {
      this.scrollScreenView(screenView)
    }

    setTimeout(() => {
      this.refreshVideoData()
    }, 3_500)
  }

  scrollScreenView(screenView) {
    const { platformKey, view } = screenView
    const { webContents } = view

    if (webContents.isDestroyed() || screenView.warmingUp) {
      return false
    }

    screenView.scrollCount += 1
    screenView.lastScrolledAt = Date.now()
    this.emitAgentScrolled(screenView)
    this.keepViewActive(view)
    this.swipeToNextItem(view, platformKey).catch((error) => {
      console.warn('Swipe input failed:', error)
    })
    this.broadcastState()

    setTimeout(() => {
      this.refreshVideoDataForScreen(screenView)
    }, 3_500)

    return true
  }

  scheduleNextScroll(screenView, delayMs = AUTO_SCROLL_INTERVAL_MS) {
    this.clearScreenScrollTimer(screenView)

    if (!this.screenViews.includes(screenView) || screenView.view.webContents.isDestroyed()) {
      return
    }

    const delay = Math.max(1_000, Math.round(delayMs))

    screenView.nextScrollAt = Date.now() + delay
    screenView.scrollTimer = setTimeout(() => {
      this.scrollScreenView(screenView)
      this.scheduleNextScroll(screenView, AUTO_SCROLL_INTERVAL_MS)
    }, delay)
  }

  clearScreenScrollTimer(screenView) {
    if (screenView.scrollTimer) {
      clearTimeout(screenView.scrollTimer)
      screenView.scrollTimer = null
    }
  }

  emitAgentScrolled(screenView) {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    mainWindow.webContents.send('agent-scrolled', {
      screenId: screenView.id,
      at: screenView.lastScrolledAt,
      scrollCount: screenView.scrollCount
    })
  }

  async grabVideoData() {
    const capturedAt = new Date().toISOString()
    const screens = await Promise.all(
      this.screenViews.map(async (screenView, index) => {
        const { platformKey, view } = screenView
        const { webContents } = view

        if (webContents.isDestroyed()) {
          screenView.videoDataError = 'The screen is no longer available.'

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            error: screenView.videoDataError
          }
        }

        try {
          const data = await webContents.executeJavaScript(getVideoDataExtractorScript(platformKey), true)
          screenView.videoData = data
          screenView.videoDataError = data?.error ?? null

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            data,
            error: data?.error ?? null
          }
        } catch (error) {
          screenView.videoDataError = error.message

          return {
            index,
            id: screenView.id,
            platformKey,
            capturedAt,
            error: error.message
          }
        }
      })
    )

    const result = {
      capturedAt,
      totalScreens: screens.length,
      screens
    }

    this.broadcastState()

    return result
  }

  setFocusedScreen({ screenId, bounds } = {}) {
    const exists = screenId != null && this.screenViews.some((screenView) => screenView.id === screenId)

    this.focusedScreenId = exists ? screenId : null
    this.focusedScreenBounds = exists && bounds ? sanitizeBounds(bounds) : null
    this.tileViews()
    this.broadcastState()

    return this.getAppState()
  }

  getParkedBoundsFor(visibleBounds, windowWidth, windowHeight) {
    const width = Math.max(1, Math.round(visibleBounds?.width ?? 360))
    const height = Math.max(1, Math.round(visibleBounds?.height ?? 640))
    const keepAliveEdgeWidth = 1
    const loginBounds = getLoginViewBounds(windowWidth, windowHeight)

    return {
      x: Math.max(0, windowWidth - keepAliveEdgeWidth),
      y: loginBounds.y,
      width,
      height
    }
  }

  tileViews() {
    const mainWindow = this.getMainWindow()

    if (!mainWindow || mainWindow.isDestroyed()) {
      return
    }

    const [windowWidth, windowHeight] = mainWindow.getContentSize()

    if (this.loginView && !this.loginView.webContents.isDestroyed()) {
      const loginBounds = getLoginViewBounds(windowWidth, windowHeight)
      this.loginView.setBounds(loginBounds)
      this.loginView.setAutoResize({ width: true, height: true })
      return
    }

    if (this.screenViews.length === 0) {
      return
    }

    const layoutItems = getScreenLayoutItems(this.screenViews.length, windowWidth, windowHeight)

    let focusedView = null

    this.screenViews.forEach((screenView, index) => {
      const { view } = screenView

      if (view.webContents.isDestroyed()) {
        return
      }

      screenView.dataBounds = layoutItems[index].dataBounds
      view.setAutoResize({ width: false, height: false })

      if (screenView.warmingUp) {
        return
      }

      if (this.focusedScreenId === screenView.id && this.focusedScreenBounds) {
        view.setBounds(this.focusedScreenBounds)
        focusedView = view
      } else {
        view.setBounds(this.getParkedBoundsFor(layoutItems[index].viewBounds, windowWidth, windowHeight))
      }
    })

    if (focusedView) {
      mainWindow.setTopBrowserView(focusedView)
    }

    this.broadcastState()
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
      const screenView = this.screenViews.pop()
      this.clearScreenScrollTimer(screenView)
      this.closeWarmupWindow(screenView)
      this.removeBrowserView(screenView.view)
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

  attachVideoDataRefresh(screenView) {
    const scheduleRefresh = () => {
      setTimeout(() => {
        this.refreshVideoDataForScreen(screenView)
      }, 1_000)
    }

    screenView.view.webContents.on('did-finish-load', scheduleRefresh)
    screenView.view.webContents.on('did-navigate-in-page', scheduleRefresh)
  }

  async refreshVideoData() {
    await Promise.all(this.screenViews.map((screenView) => this.refreshVideoDataForScreen(screenView, false)))
    this.broadcastState()
  }

  async refreshVideoDataForScreen(screenView, shouldBroadcast = true) {
    const { platformKey, view } = screenView

    if (view.webContents.isDestroyed()) {
      return
    }

    try {
      const data = await view.webContents.executeJavaScript(getVideoDataExtractorScript(platformKey), true)

      screenView.videoData = data
      screenView.videoDataError = data?.error ?? null
    } catch (error) {
      screenView.videoDataError = error.message
    }

    if (shouldBroadcast) {
      this.broadcastState()
    }
  }

  async swipeToNextItem(view, platformKey) {
    const { webContents } = view
    const { width, height } = view.getBounds()
    const x = Math.max(12, Math.round(width * 0.45))
    const startY = Math.max(20, Math.round(height * 0.82))
    const endY = Math.max(10, Math.round(height * 0.18))
    const wheelDelta = Math.max(760, Math.round(height * 1.05))

    webContents.focus()
    await webContents.executeJavaScript(getSwipeVisualizerScript({ x, startY, endY }), true).catch(() => {})

    try {
      await this.dispatchNativeMouseSwipe(webContents, { x, startY, endY })
    } catch (error) {
      console.warn('Native mouse swipe failed; trying touch swipe fallback:', error)
    }

    if (platformKey === 'youtube') {
      webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Down' })
      webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Down' })
      webContents.sendInputEvent({
        type: 'mouseWheel',
        x,
        y: endY,
        deltaY: wheelDelta,
        wheelTicksY: Math.max(1, Math.round(wheelDelta / 120)),
        hasPreciseScrollingDeltas: true,
        canScroll: true
      })
    }

    if (platformKey === 'instagram') {
      await webContents.executeJavaScript(getSwipeToNextScript({ x, startY, endY, deltaY: wheelDelta }), true)
    }
  }

  async dispatchNativeMouseSwipe(webContents, { x, startY, endY }) {
    const steps = 26
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

    if (!webContents.debugger.isAttached()) {
      webContents.debugger.attach('1.3')
    }

    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y: startY,
      button: 'none'
    })
    await delay(90)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y: startY,
      button: 'left',
      buttons: 1,
      clickCount: 1
    })

    let previousY = startY

    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps
      const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
      const y = Math.round(startY + (endY - startY) * easedProgress)

      await delay(24)
      await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x,
        y,
        button: 'left',
        buttons: 1,
        movementY: y - previousY
      })
      previousY = y
    }

    await delay(120)
    await webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y: endY,
      button: 'left',
      buttons: 0,
      clickCount: 1
    })
  }

  async dispatchNativeTouchSwipe(webContents, { x, startY, endY }) {
    if (!webContents.debugger.isAttached()) {
      webContents.debugger.attach('1.3')
      await webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled', {
        enabled: true,
        maxTouchPoints: 1
      })
    }

    const steps = 26
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

    await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y: startY, radiusX: 8, radiusY: 8, force: 0.8 }]
    })

    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps
      const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
      const y = Math.round(startY + (endY - startY) * easedProgress)

      await delay(24)
      await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y, radiusX: 8, radiusY: 8, force: 0.8 }]
      })
    }

    await delay(120)
    await webContents.debugger.sendCommand('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: []
    })
  }

  createBrowserView(platform) {
    const view = new BrowserView({
      webPreferences: {
        session: session.fromPartition(platform.partition),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: false,
        backgroundThrottling: false,
        offscreen: false
      }
    })

    view.webContents.setUserAgent(MOBILE_USER_AGENT)
    view.webContents.setBackgroundThrottling(false)
    view.webContents.on('did-finish-load', () => this.keepViewActive(view))
    view.webContents.on('did-navigate-in-page', () => this.keepViewActive(view))

    return view
  }

  createWarmupWindow(parentWindow) {
    const parentBounds = parentWindow.getBounds()
    const x = parentBounds.x + Math.max(0, Math.round((parentBounds.width - WARMUP_WINDOW_WIDTH) / 2))
    const y = parentBounds.y + Math.max(0, Math.round((parentBounds.height - WARMUP_WINDOW_HEIGHT) / 2))

    return new BrowserWindow({
      show: false,
      frame: false,
      focusable: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      width: WARMUP_WINDOW_WIDTH,
      height: WARMUP_WINDOW_HEIGHT,
      x,
      y,
      title: 'Doomswarm Agent Warmup',
      backgroundColor: '#0A0A14'
    })
  }

  bringMainWindowForward(mainWindow) {
    if (mainWindow.isDestroyed()) {
      return
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }

    mainWindow.show()
    mainWindow.focus()
    mainWindow.moveTop()
  }

  closeWarmupWindow(screenView) {
    const { warmupWindow, view } = screenView

    if (!warmupWindow || warmupWindow.isDestroyed()) {
      screenView.warmupWindow = null
      return
    }

    if (!view.webContents.isDestroyed()) {
      try {
        warmupWindow.removeBrowserView(view)
      } catch (error) {
        // The view may already have been detached during shutdown.
      }
    }

    screenView.warmupWindow = null
    warmupWindow.destroy()
  }

  keepViewActive(view) {
    const { webContents } = view

    if (webContents.isDestroyed()) {
      return
    }

    webContents.executeJavaScript(KEEP_VISIBLE_SCRIPT, true).catch(() => {})

    try {
      if (!webContents.debugger.isAttached()) {
        webContents.debugger.attach('1.3')
      }

      webContents.debugger.sendCommand('Page.setWebLifecycleState', { state: 'active' }).catch(() => {})
    } catch (error) {
      // Some pages or debugger states reject lifecycle nudges; the visibility shim above still helps.
    }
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

const WARMUP_WINDOW_WIDTH = 360
const WARMUP_WINDOW_HEIGHT = 640

const KEEP_VISIBLE_SCRIPT = `(${(() => {
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    Object.defineProperty(document, 'webkitVisibilityState', { configurable: true, get: () => 'visible' })
    Object.defineProperty(document, 'webkitHidden', { configurable: true, get: () => false })
  } catch (error) { /* noop */ }

  document.addEventListener('visibilitychange', (event) => event.stopImmediatePropagation(), true)
  window.addEventListener('blur', (event) => event.stopImmediatePropagation(), true)
  window.addEventListener('focus', (event) => event.stopImmediatePropagation(), true)

  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('focus'))

  try {
    Object.defineProperty(document, 'hasFocus', { configurable: true, value: () => true })
  } catch (error) { /* noop */ }
}).toString()})()`

function sanitizeBounds(bounds) {
  return {
    x: Math.round(Number(bounds.x) || 0),
    y: Math.round(Number(bounds.y) || 0),
    width: Math.max(1, Math.round(Number(bounds.width) || 1)),
    height: Math.max(1, Math.round(Number(bounds.height) || 1))
  }
}

function getSwipeToNextScript({ x, startY, endY, deltaY }) {
  return `(${dispatchSwipeToNext.toString()})(${JSON.stringify({ x, startY, endY, deltaY })})`
}

function getSwipeVisualizerScript({ x, startY, endY }) {
  return `(${showSwipeVisualizer.toString()})(${JSON.stringify({ x, startY, endY })})`
}

function showSwipeVisualizer({ x, startY, endY }) {
  const previous = document.getElementById('__doomswarm_swipe_visualizer')

  if (previous) {
    previous.remove()
  }

  const layer = document.createElement('div')
  const thumb = document.createElement('div')

  layer.id = '__doomswarm_swipe_visualizer'
  layer.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'pointer-events:none'
  ].join(';')

  thumb.style.cssText = [
    'position:absolute',
    `left:${x - 24}px`,
    `top:${startY - 24}px`,
    'width:48px',
    'height:48px',
    'border-radius:999px',
    'background:rgba(255,255,255,.48)',
    'box-shadow:0 0 0 12px rgba(255,255,255,.14),0 16px 38px rgba(0,0,0,.22)',
    'backdrop-filter:blur(8px)',
    '-webkit-backdrop-filter:blur(8px)',
    'transition:transform 820ms cubic-bezier(.45,0,.2,1),opacity 180ms ease'
  ].join(';')

  layer.append(thumb)
  document.documentElement.append(layer)
  requestAnimationFrame(() => {
    thumb.style.transform = `translateY(${endY - startY}px)`
  })
  window.setTimeout(() => {
    layer.style.transition = 'opacity 180ms ease'
    layer.style.opacity = '0'
  }, 1_160)
  window.setTimeout(() => {
    layer.remove()
  }, 1_400)

  return true
}

function dispatchSwipeToNext({ x, startY, endY, deltaY }) {
  const target = document.elementFromPoint(x, startY) ?? document.body
  const steps = 18
  const touchId = Date.now()
  const scrollTargets = [
    target,
    target.closest?.('[style*="overflow"], main, section, article, div'),
    document.scrollingElement,
    document.documentElement,
    document.body,
    window
  ].filter(Boolean)

  function createTouch(y) {
    if (typeof Touch === 'function') {
      return new Touch({
        identifier: touchId,
        target,
        clientX: x,
        clientY: y,
        screenX: x,
        screenY: y,
        pageX: x + window.scrollX,
        pageY: y + window.scrollY,
        radiusX: 10,
        radiusY: 10,
        rotationAngle: 0,
        force: 0.6
      })
    }

    return null
  }

  function dispatchTouch(type, y) {
    if (typeof TouchEvent !== 'function') {
      return false
    }

    const touch = createTouch(y)
    if (!touch) {
      return false
    }

    const activeTouches = type === 'touchend' ? [] : [touch]

    target.dispatchEvent(
      new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        touches: activeTouches,
        targetTouches: activeTouches,
        changedTouches: [touch]
      })
    )

    return true
  }

  function dispatchPointer(type, y) {
    if (typeof PointerEvent !== 'function') {
      return false
    }

    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: touchId,
        pointerType: 'touch',
        isPrimary: true,
        buttons: type === 'pointerup' ? 0 : 1,
        clientX: x,
        clientY: y,
        screenX: x,
        screenY: y
      })
    )

    return true
  }

  dispatchPointer('pointerdown', startY)
  dispatchTouch('touchstart', startY)

  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps
    const easedProgress = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2
    const y = Math.round(startY + (endY - startY) * easedProgress)

    dispatchPointer('pointermove', y)
    dispatchTouch('touchmove', y)
  }

  dispatchTouch('touchend', endY)
  dispatchPointer('pointerup', endY)
  for (const scrollTarget of scrollTargets) {
    scrollTarget.dispatchEvent?.(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: endY,
        deltaY,
        deltaMode: WheelEvent.DOM_DELTA_PIXEL
      })
    )

    scrollTarget.scrollBy?.({ top: deltaY, left: 0, behavior: 'smooth' })
  }

  return true
}
