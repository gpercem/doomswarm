import { useMemo } from 'react'
import { useAppState } from '../hooks/useAppState.js'
import { PLATFORM_ORDER } from '../state/appState.js'
import PlatformControls from './PlatformControls.jsx'

export default function Toolbar() {
  const { appState, busyAction, runAction } = useAppState()
  const activePlatform = appState.activeLoginPlatform
  const activePlatformLabel = activePlatform ? appState.platforms[activePlatform]?.label : null
  const statusText = useMemo(() => {
    if (activePlatformLabel) {
      return `Log in to ${activePlatformLabel}, then click "I'm logged in".`
    }

    if (PLATFORM_ORDER.every((platformKey) => appState.platforms[platformKey]?.loggedIn)) {
      return 'Ready. Add Shorts or Reels screens.'
    }

    return 'Log in first, then add screens.'
  }, [activePlatformLabel, appState.platforms])

  return (
    <header className="toolbar">
      <div className="toolbar-title">
        <span className="brand-mark">D</span>
        <div>
          <span>Doomswarm</span>
          <span className="toolbar-status">{statusText}</span>
        </div>
      </div>

      <div className="toolbar-actions">
        {PLATFORM_ORDER.map((platformKey) => (
          <PlatformControls
            key={platformKey}
            platformKey={platformKey}
            platform={appState.platforms[platformKey]}
            activePlatform={activePlatform}
            busyAction={busyAction}
            runAction={runAction}
          />
        ))}
      </div>
    </header>
  )
}
