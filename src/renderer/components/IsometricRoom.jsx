import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { pickAvatarUrl } from '../utils/avatars.js'

const CELL_X = 380
const CELL_Y = 380
const PADDING_X = 260
const PADDING_Y = 260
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

function getRingForCount(count) {
  if (count <= 1) {
    return 0
  }

  return Math.ceil((Math.sqrt(count) - 1) / 2)
}

function getCenteredGridPoint(index) {
  if (index === 0) {
    return { x: 0, y: 0 }
  }

  const ring = getRingForCount(index + 1)
  const previousRingCapacity = (ring * 2 - 1) ** 2
  const offset = index - previousRingCapacity
  const sideLength = ring * 2

  if (offset < sideLength) {
    return { x: -ring + offset, y: -ring }
  }

  if (offset < sideLength * 2) {
    return { x: ring, y: -ring + (offset - sideLength) }
  }

  if (offset < sideLength * 3) {
    return { x: ring - (offset - sideLength * 2), y: ring }
  }

  return { x: -ring, y: ring - (offset - sideLength * 3) }
}

function getSlotForIndex(index, canvasSize) {
  const point = getCenteredGridPoint(index)

  return {
    left: canvasSize.width / 2 + point.x * CELL_X,
    top: canvasSize.height / 2 + point.y * CELL_Y
  }
}

function getCanvasSize(count) {
  const ring = Math.max(1, getRingForCount(count))
  const diameter = ring * 2 + 1

  return {
    width: PADDING_X * 2 + diameter * CELL_X,
    height: PADDING_Y * 2 + diameter * CELL_Y
  }
}

export default function IsometricRoom({ screens, focusedScreenId, onSelect, onDeselect }) {
  const [jumpKeys, setJumpKeys] = useState({})
  const [isDragging, setIsDragging] = useState(false)
  const [messageByScreenId, setMessageByScreenId] = useState({})
  const [leavingMessageByScreenId, setLeavingMessageByScreenId] = useState({})
  const [statusScreenId, setStatusScreenId] = useState(null)
  const roomRef = useRef(null)
  const dragStateRef = useRef(null)
  const dragMovedRef = useRef(false)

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

  useLayoutEffect(() => {
    const room = roomRef.current

    if (!room) {
      return
    }

    room.scrollLeft = Math.max(0, (room.scrollWidth - room.clientWidth) / 2)
    room.scrollTop = Math.max(0, (room.scrollHeight - room.clientHeight) / 2)
  }, [canvasSize.width, canvasSize.height, screens.length])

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
    onSelect(screenId)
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
            const slot = getSlotForIndex(index, canvasSize)
            const avatarUrl = pickAvatarUrl(screen.id)
            const isSelected = focusedScreenId === screen.id
            const jumpKey = jumpKeys[screen.id] ?? 0

            return (
              <Fragment key={screen.id}>
                <button
                  type="button"
                  className={`agent-avatar agent-avatar-${screen.platformKey}${isSelected ? ' selected' : ''}`}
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
                          <span className="agent-avatar-initial">{screen.label?.[0] ?? '?'}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="agent-avatar-tag">
                    <span className="agent-avatar-name">Agent #{screen.index + 1}</span>
                    <span className="agent-avatar-platform">{screen.label}</span>
                  </div>
                </button>
                {statusScreenId === screen.id ? (
                  <div
                    className="agent-status-window"
                    style={{ left: slot.left + 116, top: slot.top - 226 }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="agent-status-title">Agent #{screen.index + 1}</div>
                    <div className="agent-status-actions">
                      <button type="button">Scrolled {screen.scrollCount ?? 0}</button>
                      <button type="button">{screen.label}</button>
                      <button type="button">{screen.screenLabel}</button>
                      <button type="button" onClick={() => setStatusScreenId(null)}>Close</button>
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
