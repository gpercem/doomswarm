import { useCallback, useEffect, useRef } from 'react'
import IsometricRoom from './IsometricRoom.jsx'
import PhoneFrame from './PhoneFrame.jsx'

function getRoundedRect(node) {
  const rect = node.getBoundingClientRect()

  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  }
}

export default function Bedroom({ screens, focusedScreenId }) {
  const screenAreaRef = useRef(null)
  const focusedScreen = focusedScreenId
    ? screens.find((screen) => screen.id === focusedScreenId) ?? null
    : null

  const sendBounds = useCallback((screenId) => {
    if (!window.electronAPI) {
      return
    }

    if (!screenId) {
      window.electronAPI.setFocusedScreen({ screenId: null })
      return
    }

    const node = screenAreaRef.current
    if (!node) {
      return
    }

    window.electronAPI.setFocusedScreen({ screenId, bounds: getRoundedRect(node) })
  }, [])

  useEffect(() => {
    if (!focusedScreenId) {
      return undefined
    }

    const node = screenAreaRef.current
    if (!node) {
      return undefined
    }

    const handleResize = () => sendBounds(focusedScreenId)

    sendBounds(focusedScreenId)

    const observer = new ResizeObserver(handleResize)
    observer.observe(node)
    window.addEventListener('resize', handleResize)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', handleResize)
    }
  }, [focusedScreenId, sendBounds])

  useEffect(() => {
    return () => {
      if (window.electronAPI) {
        window.electronAPI.setFocusedScreen({ screenId: null })
      }
    }
  }, [])

  function handleSelect(screenId) {
    sendBounds(screenId)
  }

  function handleDeselect() {
    sendBounds(null)
  }

  return (
    <section className="bedroom">
      <div className="bedroom-room">
        <IsometricRoom
          screens={screens}
          focusedScreenId={focusedScreenId}
          onSelect={handleSelect}
          onDeselect={handleDeselect}
        />
      </div>
      <aside className="bedroom-phone">
        <div className="bedroom-phone-stage">
          <PhoneFrame ref={screenAreaRef} focusedScreen={focusedScreen} />
        </div>
        <div className="bedroom-phone-bottom">
          {focusedScreen && (
            <button type="button" className="bedroom-deselect" onClick={handleDeselect}>
              Put phone down
            </button>
          )}
        </div>
      </aside>
    </section>
  )
}
