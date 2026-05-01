import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pickAvatarUrl } from '../utils/avatars.js'
import { getCanvasSize, getSlotForIndex } from '../utils/roomLayout.js'
const JUMP_DURATION_MS = 700
const MESSAGE_FADE_MS = 260
const MIN_ZOOM = 0.55
const MAX_ZOOM = 1.45
const ZOOM_STEP = 0.1
const STATUS_WINDOW_WIDTH = 224
const STATUS_WINDOW_HEIGHT = 360
const STATUS_WINDOW_GAP = 26
const AGENT_MESSAGES = [
  'Swiping!',
  'Scroll!',
  'Haha!',
  'Next one!',
  'Zooming!',
  'Again!',
  'Fresh reel!',
  'Found it!',
  'Whee!',
  'More!'
]

function pickRandomMessage(previousMessage) {
  if (AGENT_MESSAGES.length <= 1) {
    return AGENT_MESSAGES[0]
  }

  let nextMessage = AGENT_MESSAGES[Math.floor(Math.random() * AGENT_MESSAGES.length)]

  if (nextMessage === previousMessage) {
    nextMessage = AGENT_MESSAGES[(AGENT_MESSAGES.indexOf(nextMessage) + 1) % AGENT_MESSAGES.length]
  }

  return nextMessage
}

function getAgentStatusLabel(screen) {
  if (screen.agentStatus === 'paused' || screen.isPaused) {
    return 'Paused'
  }

  if (screen.agentStatus === 'warming') {
    return 'Warming'
  }

  return 'Running'
}

function clampZoom(value) {
  const number = Number(value)

  if (!Number.isFinite(number)) {
    return 1
  }

  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, number))
}

export default function IsometricRoom({ screens, focusedScreenId, onSelect, onDeselect }) {
  const [jumpKeys, setJumpKeys] = useState({})
  const [isDragging, setIsDragging] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [viewport, setViewport] = useState({ x: 0, y: 0 })
  const [messageByScreenId, setMessageByScreenId] = useState({})
  const [leavingMessageByScreenId, setLeavingMessageByScreenId] = useState({})
  const [statusScreenId, setStatusScreenId] = useState(null)
  const [busyScreenAction, setBusyScreenAction] = useState(null)
  const roomRef = useRef(null)
  const dragStateRef = useRef(null)
  const dragMovedRef = useRef(false)
  const hasPositionedRoomRef = useRef(false)
  const previousCanvasSizeRef = useRef(null)
  const previousFocusedScreenIdRef = useRef(null)
  const previousScreenIdsRef = useRef(new Set())
  const viewportRef = useRef(viewport)
  const zoomRef = useRef(zoom)
  const viewportFrameRef = useRef(null)
  const pendingViewportRef = useRef(null)
  const viewportAnimationRef = useRef(null)

  useEffect(() => {
    viewportRef.current = viewport
  }, [viewport])

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  useEffect(
    () => () => {
      if (viewportFrameRef.current) {
        cancelAnimationFrame(viewportFrameRef.current)
      }

      if (viewportAnimationRef.current) {
        cancelAnimationFrame(viewportAnimationRef.current)
      }
    },
    []
  )

  useEffect(() => {
    if (!window.electronAPI?.onAgentScrolled) {
      return undefined
    }

    const timers = new Map()
    const messageTimers = new Map()

    const unsubscribe = window.electronAPI.onAgentScrolled(({ screenId }) => {
      setJumpKeys((prev) => ({ ...prev, [screenId]: (prev[screenId] ?? 0) + 1 }))
      setMessageByScreenId((prev) => ({ ...prev, [screenId]: pickRandomMessage(prev[screenId]) }))
      setLeavingMessageByScreenId((prev) => {
        if (!prev[screenId]) {
          return prev
        }

        const next = { ...prev }
        delete next[screenId]
        return next
      })

      const previousTimer = timers.get(screenId)
      if (previousTimer) {
        clearTimeout(previousTimer)
      }

      timers.set(
        screenId,
        setTimeout(() => {
          timers.delete(screenId)
        }, JUMP_DURATION_MS)
      )

      const previousMessageTimer = messageTimers.get(screenId)
      if (previousMessageTimer) {
        clearTimeout(previousMessageTimer)
      }

      messageTimers.set(
        screenId,
        setTimeout(() => {
          messageTimers.delete(screenId)
          setMessageByScreenId((prev) => {
            const message = prev[screenId]
            if (message) {
              setLeavingMessageByScreenId((leavingPrev) => ({ ...leavingPrev, [screenId]: message }))
              setTimeout(() => {
                setLeavingMessageByScreenId((leavingPrev) => {
                  const nextLeaving = { ...leavingPrev }
                  delete nextLeaving[screenId]
                  return nextLeaving
                })
              }, MESSAGE_FADE_MS)
            }

            const next = { ...prev }
            delete next[screenId]
            return next
          })
        }, 1_000 + Math.round(Math.random() * 1_000))
      )
    })

    return () => {
      unsubscribe?.()
      for (const timer of timers.values()) {
        clearTimeout(timer)
      }
      for (const timer of messageTimers.values()) {
        clearTimeout(timer)
      }
    }
  }, [])

  const canvasSize = useMemo(() => getCanvasSize(screens.length), [screens.length])

  useEffect(() => {
    if (statusScreenId && !screens.some((screen) => screen.id === statusScreenId)) {
      setStatusScreenId(null)
    }
  }, [screens, statusScreenId])

  function setViewportNow(nextViewport) {
    viewportRef.current = nextViewport
    pendingViewportRef.current = null

    if (viewportFrameRef.current) {
      cancelAnimationFrame(viewportFrameRef.current)
      viewportFrameRef.current = null
    }

    setViewport(nextViewport)
  }

  function setViewportSmooth(nextViewport) {
    viewportRef.current = nextViewport
    pendingViewportRef.current = nextViewport

    if (viewportFrameRef.current) {
      return
    }

    viewportFrameRef.current = requestAnimationFrame(() => {
      viewportFrameRef.current = null

      if (pendingViewportRef.current) {
        setViewport(pendingViewportRef.current)
        pendingViewportRef.current = null
      }
    })
  }

  function cancelViewportAnimation() {
    if (viewportAnimationRef.current) {
      cancelAnimationFrame(viewportAnimationRef.current)
      viewportAnimationRef.current = null
    }
  }

  function scrollToScreen(screenId, behavior = 'smooth') {
    const room = roomRef.current
    const screenIndex = screens.findIndex((screen) => screen.id === screenId)
    const screen = screens[screenIndex]

    if (!room || screenIndex < 0 || !screen) {
      return
    }

    const slot = getSlotForIndex(screenIndex, canvasSize, screen.id)
    const nextViewport = {
      x: room.clientWidth / 2 - slot.left * zoom,
      y: room.clientHeight / 2 - slot.top * zoom
    }

    if (behavior === 'auto') {
      cancelViewportAnimation()
      setViewportNow(nextViewport)
      return
    }

    animateViewportTo(nextViewport)
  }

  function updateZoom(nextZoomInput, anchor = null) {
    const room = roomRef.current
    const previousZoom = zoomRef.current
    const nextZoom = clampZoom(nextZoomInput)

    if (nextZoom === previousZoom) {
      return
    }

    if (!room) {
      setZoom(nextZoom)
      return
    }

    const rect = room.getBoundingClientRect()
    const anchorX = anchor ? anchor.clientX - rect.left : room.clientWidth / 2
    const anchorY = anchor ? anchor.clientY - rect.top : room.clientHeight / 2
    const currentViewport = viewportRef.current
    const contentX = (anchorX - currentViewport.x) / previousZoom
    const contentY = (anchorY - currentViewport.y) / previousZoom

    cancelViewportAnimation()
    zoomRef.current = nextZoom
    setZoom(nextZoom)
    setViewportSmooth({
      x: anchorX - contentX * nextZoom,
      y: anchorY - contentY * nextZoom
    })
  }

  function animateViewportTo(targetViewport) {
    cancelViewportAnimation()

    const startViewport = viewportRef.current
    const startedAt = performance.now()
    const durationMs = 420

    function tick(now) {
      const progress = Math.min(1, (now - startedAt) / durationMs)
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
      const nextViewport = {
        x: startViewport.x + (targetViewport.x - startViewport.x) * eased,
        y: startViewport.y + (targetViewport.y - startViewport.y) * eased
      }

      setViewportNow(nextViewport)

      if (progress < 1) {
        viewportAnimationRef.current = requestAnimationFrame(tick)
      } else {
        viewportAnimationRef.current = null
        setViewportNow(targetViewport)
      }
    }

    viewportAnimationRef.current = requestAnimationFrame(tick)
  }

  useLayoutEffect(() => {
    const room = roomRef.current

    if (!room) {
      return
    }

    const previousCanvasSize = previousCanvasSizeRef.current
    const previousScreenIds = previousScreenIdsRef.current
    const addedScreen = screens.find((screen) => !previousScreenIds.has(screen.id))
    const focusedScreenChanged = focusedScreenId && previousFocusedScreenIdRef.current !== focusedScreenId

    if (!hasPositionedRoomRef.current) {
      setViewportNow({
        x: room.clientWidth / 2 - (canvasSize.width * zoom) / 2,
        y: room.clientHeight / 2 - (canvasSize.height * zoom) / 2
      })
      hasPositionedRoomRef.current = true
    } else if (previousCanvasSize) {
      const current = viewportRef.current
      setViewportNow({
        x: current.x - ((canvasSize.width - previousCanvasSize.width) / 2) * zoom,
        y: current.y - ((canvasSize.height - previousCanvasSize.height) / 2) * zoom
      })
    }

    previousCanvasSizeRef.current = canvasSize
    previousScreenIdsRef.current = new Set(screens.map((screen) => screen.id))
    previousFocusedScreenIdRef.current = focusedScreenId

    if (addedScreen) {
      scrollToScreen(addedScreen.id)
    } else if (focusedScreenChanged) {
      scrollToScreen(focusedScreenId)
    }
  }, [canvasSize, focusedScreenId, screens, zoom])

  function handlePointerDown(event) {
    if (event.button !== 0 || event.target.closest?.('.agent-avatar, .agent-status-window, .iso-room-controls')) {
      return
    }

    const room = roomRef.current
    if (!room) {
      return
    }

    dragMovedRef.current = false
    cancelViewportAnimation()
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      viewport: viewportRef.current
    }

    room.setPointerCapture?.(event.pointerId)
    setIsDragging(true)
  }

  function handlePointerMove(event) {
    const dragState = dragStateRef.current
    const room = roomRef.current

    if (!dragState || !room || dragState.pointerId !== event.pointerId) {
      return
    }

    const deltaX = event.clientX - dragState.startX
    const deltaY = event.clientY - dragState.startY

    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      dragMovedRef.current = true
    }

    setViewportSmooth({
      x: dragState.viewport.x + deltaX,
      y: dragState.viewport.y + deltaY
    })
    event.preventDefault()
  }

  function stopDragging(event) {
    const dragState = dragStateRef.current

    if (!dragState || dragState.pointerId !== event.pointerId) {
      return
    }

    roomRef.current?.releasePointerCapture?.(event.pointerId)
    dragStateRef.current = null
    setIsDragging(false)
  }

  function handleRoomClick(event) {
    if (dragMovedRef.current) {
      dragMovedRef.current = false
      return
    }

    if (!event.target.closest?.('.agent-avatar, .agent-status-window, .iso-room-controls')) {
      setStatusScreenId(null)
      onDeselect?.()
    }
  }

  function handleWheel(event) {
    event.preventDefault()

    if (event.shiftKey) {
      cancelViewportAnimation()
      setViewportSmooth({
        ...viewportRef.current,
        x: viewportRef.current.x - event.deltaY
      })
      return
    }

    const zoomIntensity = Math.min(2.2, Math.max(0.35, Math.abs(event.deltaY) / 120))
    const zoomFactor = Math.exp(-Math.sign(event.deltaY) * ZOOM_STEP * zoomIntensity)
    updateZoom(zoomRef.current * zoomFactor, event)
  }

  function handleAgentClick(screenId) {
    setStatusScreenId(screenId)
    scrollToScreen(screenId)
    onSelect(screenId)
  }

  async function runScreenAction(actionKey, screenId, action) {
    if (!window.electronAPI || busyScreenAction) {
      return
    }

    setBusyScreenAction(`${actionKey}:${screenId}`)

    try {
      await action(screenId)
    } finally {
      setBusyScreenAction(null)
    }
  }

  function getScreenPoint(slot) {
    return {
      x: viewport.x + slot.left * zoom,
      y: viewport.y + slot.top * zoom
    }
  }

  function getStatusWindowPlacement(slot) {
    const room = roomRef.current
    const point = getScreenPoint(slot)
    const roomWidth = room?.clientWidth ?? 0
    const roomHeight = room?.clientHeight ?? 0
    const shouldOpenLeft = roomWidth > 0 && point.x + STATUS_WINDOW_GAP + STATUS_WINDOW_WIDTH > roomWidth - 12
    const side = shouldOpenLeft ? 'left' : 'right'
    const rawLeft = side === 'left' ? point.x - STATUS_WINDOW_WIDTH - STATUS_WINDOW_GAP : point.x + STATUS_WINDOW_GAP
    const rawTop = point.y - STATUS_WINDOW_HEIGHT + 82
    const maxLeft = Math.max(12, roomWidth - STATUS_WINDOW_WIDTH - 12)
    const maxTop = Math.max(12, roomHeight - STATUS_WINDOW_HEIGHT - 12)

    return {
      side,
      style: {
        left: Math.min(Math.max(12, rawLeft), maxLeft),
        top: Math.min(Math.max(12, rawTop), maxTop)
      }
    }
  }

  const statusScreenIndex = statusScreenId ? screens.findIndex((screen) => screen.id === statusScreenId) : -1
  const statusScreen = statusScreenIndex >= 0 ? screens[statusScreenIndex] : null
  const statusSlot = statusScreen ? getSlotForIndex(statusScreenIndex, canvasSize, statusScreen.id) : null
  const statusPlacement = statusSlot ? getStatusWindowPlacement(statusSlot) : null
  const statusAgentHandle = statusScreen ? statusScreen.agentHandle ?? `Agent #${statusScreen.index + 1}` : ''
  const statusAgentName = statusScreen ? statusScreen.agentName ?? 'Agent' : ''
  const statusIsPaused = Boolean(statusScreen?.isPaused || statusScreen?.agentStatus === 'paused')
  const statusLabel = statusScreen ? getAgentStatusLabel(statusScreen) : ''
  const statusIsPauseBusy = statusScreen ? busyScreenAction === `pause:${statusScreen.id}` : false
  const statusIsPlayBusy = statusScreen ? busyScreenAction === `play:${statusScreen.id}` : false
  const statusIsRetireBusy = statusScreen ? busyScreenAction === `retire:${statusScreen.id}` : false

  return (
    <div
      className={`iso-room${isDragging ? ' dragging' : ''}`}
      ref={roomRef}
      onClick={handleRoomClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={stopDragging}
      onPointerCancel={stopDragging}
      onPointerLeave={stopDragging}
      onWheel={handleWheel}
    >
      <div className="iso-room-controls" aria-label="Bedroom zoom controls">
        <button type="button" aria-label="Zoom out" onClick={() => updateZoom(zoom - ZOOM_STEP)}>
          -
        </button>
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.05}
          value={zoom}
          aria-label="Bedroom zoom"
          onChange={(event) => updateZoom(Number(event.target.value))}
        />
        <button type="button" aria-label="Zoom in" onClick={() => updateZoom(zoom + ZOOM_STEP)}>
          +
        </button>
        <button type="button" className="iso-room-zoom-reset" onClick={() => updateZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
      </div>
      <div className="iso-room-stage" onClick={handleRoomClick}>
        <div
          className="iso-room-content"
          style={{
            width: canvasSize.width,
            height: canvasSize.height,
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${zoom})`
          }}
        >
          {screens.length === 0 ? (
            <div className="iso-empty-hint">No agents yet - add one from the toolbar</div>
          ) : (
            screens.map((screen, index) => {
            const slot = getSlotForIndex(index, canvasSize, screen.id)
            const avatarUrl = pickAvatarUrl(screen.id)
            const isSelected = focusedScreenId === screen.id
            const jumpKey = jumpKeys[screen.id] ?? 0
            const agentHandle = screen.agentHandle ?? `Agent #${screen.index + 1}`
            const agentName = screen.agentName ?? 'Agent'
            const isPaused = Boolean(screen.isPaused || screen.agentStatus === 'paused')

            return (
                <button
                  key={screen.id}
                  type="button"
                  className={`agent-avatar agent-avatar-${screen.platformKey}${isSelected ? ' selected' : ''}${
                    isPaused ? ' paused' : ''
                  }`}
                  style={{ left: slot.left, top: slot.top }}
                  onClick={() => handleAgentClick(screen.id)}
                >
                  {messageByScreenId[screen.id] || leavingMessageByScreenId[screen.id] ? (
                    <span
                      className={`agent-message-bubble${messageByScreenId[screen.id] ? '' : ' leaving'}`}
                      aria-hidden={!messageByScreenId[screen.id]}
                    >
                      {messageByScreenId[screen.id] ?? leavingMessageByScreenId[screen.id]}
                    </span>
                  ) : null}
                  <div className="agent-avatar-figure">
                    <span className="agent-avatar-shadow" aria-hidden="true" />
                    <div className="agent-avatar-bounce" key={jumpKey} data-jumping={jumpKey > 0 || undefined}>
                      <div className="agent-avatar-portrait">
                        {avatarUrl ? (
                          <img src={avatarUrl} alt="" draggable={false} />
                        ) : (
                          <span className="agent-avatar-initial">{agentName[0] ?? '?'}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="agent-avatar-tag">
                    <span className="agent-avatar-name">{agentHandle}</span>
                    {isPaused ? (
                      <span className="agent-avatar-activity paused">PAUSED</span>
                    ) : (
                      <span className="agent-avatar-activity" aria-label="Doomscrolling">
                        DOOMSCROLLING
                        <span className="agent-avatar-activity-dots" aria-hidden="true">
                          <span>.</span>
                          <span>.</span>
                          <span>.</span>
                        </span>
                      </span>
                    )}
                  </div>
                </button>
            )
            })
          )}
        </div>
        {statusScreen && statusPlacement ? (
          <div
            className={`agent-status-window agent-status-window-${statusPlacement.side}`}
            style={statusPlacement.style}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="agent-status-header">
              <div>
                <div className="agent-status-kicker">Agent</div>
                <div className="agent-status-title">{statusAgentHandle}</div>
              </div>
              <button
                type="button"
                className="agent-status-close"
                aria-label={`Close ${statusAgentHandle} info`}
                onClick={() => setStatusScreenId(null)}
              >
                x
              </button>
            </div>
            <div className="agent-status-actions">
              <button
                type="button"
                className="agent-status-action"
                aria-label={`Pause ${statusAgentHandle}`}
                disabled={statusIsPaused || statusIsPauseBusy || statusIsRetireBusy}
                onClick={() => runScreenAction('pause', statusScreen.id, window.electronAPI.pauseAgent)}
              >
                Pause
              </button>
              <button
                type="button"
                className="agent-status-action"
                aria-label={`Play ${statusAgentHandle}`}
                disabled={!statusIsPaused || statusIsPlayBusy || statusIsRetireBusy}
                onClick={() => runScreenAction('play', statusScreen.id, window.electronAPI.resumeAgent)}
              >
                Play
              </button>
              <button
                type="button"
                className="agent-status-action danger"
                aria-label={`Retire ${statusAgentHandle}`}
                disabled={statusIsRetireBusy}
                onClick={() => runScreenAction('retire', statusScreen.id, window.electronAPI.retireAgent)}
              >
                Retire
              </button>
            </div>
            <div className="agent-status-grid">
              <div className={`agent-status-row agent-status-row-${statusScreen.agentStatus ?? 'running'}`}>
                <span className="agent-status-label">Status</span>
                <span className="agent-status-value">{statusLabel}</span>
              </div>
              <div className="agent-status-row">
                <span className="agent-status-label">Name</span>
                <span className="agent-status-value">{statusAgentName}</span>
              </div>
              <div className="agent-status-row">
                <span className="agent-status-label">Platform</span>
                <span className="agent-status-value">{statusScreen.label}</span>
              </div>
              <div className="agent-status-row">
                <span className="agent-status-label">Feed</span>
                <span className="agent-status-value">{statusScreen.screenLabel}</span>
              </div>
              <div className="agent-status-row">
                <span className="agent-status-label">Scrolled</span>
                <span className="agent-status-value">{statusScreen.scrollCount ?? 0}</span>
              </div>
              {statusScreen.memoryStatus ? (
                <div className="agent-status-row">
                  <span className="agent-status-label">Memory</span>
                  <span className="agent-status-value">{statusScreen.memoryStatus}</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
