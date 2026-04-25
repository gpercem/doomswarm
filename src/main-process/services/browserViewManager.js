import { BrowserView, session } from 'electron'
import { MOBILE_USER_AGENT, PLATFORM_ORDER, PLATFORMS, getPlatform } from '../config/platforms.js'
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
      screens: this.screenViews.map((screenView, index) => ({
        id: screenView.id,
        index,
        platformKey: screenView.platformKey,
        label: PLATFORMS[screenView.platformKey].label,
        screenLabel: PLATFORMS[screenView.platformKey].screenLabel,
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
      videoDataError: null
    }

    this.nextScreenId += 1
    this.attachPlatformShortcuts(view)
    this.attachVideoDataRefresh(screenView)
    this.screenViews.push(screenView)
    mainWindow.addBrowserView(view)
    this.tileViews()
    this.broadcastState()

    try {
      await view.webContents.loadURL(platform.viewUrl)
      this.refreshVideoDataForScreen(screenView)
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
    for (const { platformKey, view } of this.screenViews) {
      const { webContents } = view

      if (webContents.isDestroyed()) {
        continue
      }

      this.swipeToNextItem(view, platformKey).catch((error) => {
        console.warn('Swipe input failed:', error)
      })
    }

    setTimeout(() => {
      this.refreshVideoData()
    }, 3_500)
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

    const layoutItems = getScreenLayoutItems(this.screenViews.length, windowWidth, windowHeight)

    this.screenViews.forEach(({ view }, index) => {
      if (view.webContents.isDestroyed()) {
        return
      }

      this.screenViews[index].dataBounds = layoutItems[index].dataBounds
      view.setBounds(layoutItems[index].viewBounds)
      view.setAutoResize({ width: false, height: false })
    })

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
  const glow = document.createElement('div')
  const line = document.createElement('div')
  const dot = document.createElement('div')
  const arrow = document.createElement('div')
  const label = document.createElement('div')
  const distance = Math.abs(startY - endY)
  const top = Math.min(startY, endY)
  const direction = endY < startY ? 'up' : 'down'

  layer.id = '__doomswarm_swipe_visualizer'
  layer.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'pointer-events:none',
    'font:700 11px/1.2 system-ui,-apple-system,BlinkMacSystemFont,sans-serif',
    'color:rgba(255,255,255,.88)'
  ].join(';')

  glow.style.cssText = [
    'position:absolute',
    `left:${x - 44}px`,
    `top:${top - 18}px`,
    'width:88px',
    `height:${distance + 36}px`,
    'border-radius:999px',
    'background:radial-gradient(ellipse at center,rgba(255,255,255,.24),rgba(255,255,255,.06) 48%,rgba(255,255,255,0) 72%)',
    'filter:blur(1px)',
    'opacity:.85'
  ].join(';')

  line.style.cssText = [
    'position:absolute',
    `left:${x - 3}px`,
    `top:${top}px`,
    'width:6px',
    `height:${distance}px`,
    'border-radius:999px',
    'background:linear-gradient(180deg,rgba(255,255,255,.18),rgba(255,255,255,.62),rgba(255,255,255,.18))',
    'box-shadow:0 0 18px rgba(255,255,255,.45),0 6px 20px rgba(0,0,0,.22)',
    'overflow:hidden'
  ].join(';')

  dot.style.cssText = [
    'position:absolute',
    `left:${x - 18}px`,
    `top:${startY - 18}px`,
    'width:36px',
    'height:36px',
    'border-radius:999px',
    'background:rgba(255,255,255,.48)',
    'border:1px solid rgba(255,255,255,.72)',
    'backdrop-filter:blur(10px) saturate(140%)',
    '-webkit-backdrop-filter:blur(10px) saturate(140%)',
    'box-shadow:0 0 0 8px rgba(255,255,255,.12),0 14px 34px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.7)',
    'transition:transform 820ms cubic-bezier(.45,0,.2,1),opacity 240ms ease'
  ].join(';')

  arrow.textContent = direction === 'up' ? '↑' : '↓'
  arrow.style.cssText = [
    'position:absolute',
    'inset:0',
    'display:grid',
    'place-items:center',
    'font:800 20px/1 system-ui,-apple-system,BlinkMacSystemFont,sans-serif',
    'color:rgba(255,255,255,.94)',
    'text-shadow:0 1px 8px rgba(0,0,0,.28)'
  ].join(';')

  label.textContent = `Swipe ${Math.round(distance)}px`
  label.style.cssText = [
    'position:absolute',
    `left:${Math.min(window.innerWidth - 128, x + 24)}px`,
    `top:${Math.max(8, endY)}px`,
    'padding:7px 10px',
    'border:1px solid rgba(255,255,255,.42)',
    'border-radius:999px',
    'background:rgba(255,255,255,.22)',
    'backdrop-filter:blur(12px) saturate(140%)',
    '-webkit-backdrop-filter:blur(12px) saturate(140%)',
    'box-shadow:0 10px 28px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.5)',
    'white-space:nowrap',
    'text-transform:uppercase',
    'letter-spacing:.5px',
    'opacity:.92'
  ].join(';')

  dot.append(arrow)
  layer.append(glow, line, dot, label)
  document.documentElement.append(layer)
  requestAnimationFrame(() => {
    dot.style.transform = `translateY(${endY - startY}px)`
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
