import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pickAvatarUrl } from '../utils/avatars.js'
import { getCanvasSize, getScrollTargetForSlot, getSlotForIndex } from '../utils/roomLayout.js'
const JUMP_DURATION_MS = 700
const MESSAGE_FADE_MS = 260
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

export default function IsometricRoom({ screens, focusedScreenId, onSelect, onDeselect }) {
  const [jumpKeys, setJumpKeys] = useState({})
  const [isDragging, setIsDragging] = useState(false)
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

  function scrollToScreen(screenId, behavior = 'smooth') {
    const room = roomRef.current
    const screenIndex = screens.findIndex((screen) => screen.id === screenId)
    const screen = screens[screenIndex]

    if (!room || screenIndex < 0 || !screen) {
      return
    }

    const slot = getSlotForIndex(screenIndex, canvasSize, screen.id)
    room.scrollTo({
      ...getScrollTargetForSlot(slot, room),
      behavior
    })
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
      room.scrollLeft = Math.max(0, (room.scrollWidth - room.clientWidth) / 2)
      room.scrollTop = Math.max(0, (room.scrollHeight - room.clientHeight) / 2)
      hasPositionedRoomRef.current = true
    } else if (previousCanvasSize) {
      room.scrollLeft += (canvasSize.width - previousCanvasSize.width) / 2
      room.scrollTop += (canvasSize.height - previousCanvasSize.height) / 2
    }

    previousCanvasSizeRef.current = canvasSize
    previousScreenIdsRef.current = new Set(screens.map((screen) => screen.id))
    previousFocusedScreenIdRef.current = focusedScreenId

    if (addedScreen) {
      scrollToScreen(addedScreen.id)
    } else if (focusedScreenChanged) {
      scrollToScreen(focusedScreenId)
    }
  }, [canvasSize, focusedScreenId, screens])

  function handlePointerDown(event) {
    if (event.button !== 0 || event.target.closest?.('.agent-avatar, .agent-status-window')) {
      return
    }

    const room = roomRef.current
    if (!room) {
      return
    }

    dragMovedRef.current = false
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: room.scrollLeft,
      scrollTop: room.scrollTop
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

    room.scrollLeft = dragState.scrollLeft - deltaX
    room.scrollTop = dragState.scrollTop - deltaY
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

    if (event.target === event.currentTarget) {
      setStatusScreenId(null)
      onDeselect?.()
    }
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
    >
      <div
        className="iso-room-stage"
        style={{ width: canvasSize.width, height: canvasSize.height }}
        onClick={handleRoomClick}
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
            const agentStatusLabel = getAgentStatusLabel(screen)
            const isPauseBusy = busyScreenAction === `pause:${screen.id}`
            const isPlayBusy = busyScreenAction === `play:${screen.id}`
            const isRetireBusy = busyScreenAction === `retire:${screen.id}`

            return (
              <Fragment key={screen.id}>
                <button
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
                {statusScreenId === screen.id ? (
                  <div
                    className="agent-status-window"
                    style={{ left: slot.left + 116, top: slot.top - 226 }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="agent-status-header">
                      <div>
                        <div className="agent-status-kicker">Agent</div>
                        <div className="agent-status-title">{agentHandle}</div>
                      </div>
                      <button
                        type="button"
                        className="agent-status-close"
                        aria-label={`Close ${agentHandle} info`}
                        onClick={() => setStatusScreenId(null)}
                      >
                        x
                      </button>
                    </div>
                    <div className="agent-status-actions">
                      <button
                        type="button"
                        className="agent-status-action"
                        aria-label={`Pause ${agentHandle}`}
                        disabled={isPaused || isPauseBusy || isRetireBusy}
                        onClick={() => runScreenAction('pause', screen.id, window.electronAPI.pauseAgent)}
                      >
                        Pause
                      </button>
                      <button
                        type="button"
                        className="agent-status-action"
                        aria-label={`Play ${agentHandle}`}
                        disabled={!isPaused || isPlayBusy || isRetireBusy}
                        onClick={() => runScreenAction('play', screen.id, window.electronAPI.resumeAgent)}
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        className="agent-status-action danger"
                        aria-label={`Retire ${agentHandle}`}
                        disabled={isRetireBusy}
                        onClick={() => runScreenAction('retire', screen.id, window.electronAPI.retireAgent)}
                      >
                        Retire
                      </button>
                    </div>
                    <div className="agent-status-grid">
                      <div className={`agent-status-row agent-status-row-${screen.agentStatus ?? 'running'}`}>
                        <span className="agent-status-label">Status</span>
                        <span className="agent-status-value">{agentStatusLabel}</span>
                      </div>
                      <div className="agent-status-row">
                        <span className="agent-status-label">Name</span>
                        <span className="agent-status-value">{agentName}</span>
                      </div>
                      <div className="agent-status-row">
                        <span className="agent-status-label">Platform</span>
                        <span className="agent-status-value">{screen.label}</span>
                      </div>
                      <div className="agent-status-row">
                        <span className="agent-status-label">Feed</span>
                        <span className="agent-status-value">{screen.screenLabel}</span>
                      </div>
                      <div className="agent-status-row">
                        <span className="agent-status-label">Scrolled</span>
                        <span className="agent-status-value">{screen.scrollCount ?? 0}</span>
                      </div>
                      {screen.memoryStatus ? (
                        <div className="agent-status-row">
                          <span className="agent-status-label">Memory</span>
                          <span className="agent-status-value">{screen.memoryStatus}</span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </Fragment>
            )
          })
        )}
      </div>
    </div>
  )
}
