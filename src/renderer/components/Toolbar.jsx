import { useMemo } from 'react'
import { PLATFORM_ORDER } from '../state/appState.js'
import Button from './ui/Button.jsx'
import PlatformControls from './PlatformControls.jsx'

export default function Toolbar({ appState, busyAction, runAction }) {
  const activePlatform = appState.activeLoginPlatform
  const activePlatformLabel = activePlatform ? appState.platforms[activePlatform]?.label : null
  const viewsHidden = Boolean(appState.viewsHidden)
  const statusText = useMemo(() => {
    if (activePlatformLabel) {
      return `Logging in to ${activePlatformLabel}`
    }

    if (PLATFORM_ORDER.every((platformKey) => appState.platforms[platformKey]?.loggedIn)) {
      return `Ready \u00B7 ${appState.totalScreens} screens`
    }

    return 'Log in to get started'
  }, [activePlatformLabel, appState.platforms, appState.totalScreens])

  return (
    <header className="toolbar">
      <div className="toolbar-title">
        <span className="toolbar-wordmark">DOOMSWARM</span>
        <span className="toolbar-status">{statusText}</span>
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
        <Button
          variant={viewsHidden ? 'success' : 'outline'}
          size="sm"
          disabled={busyAction !== null}
          onClick={() => runAction('views:toggle-hidden', () => window.electronAPI.setViewsHidden(!viewsHidden))}
        >
          {viewsHidden ? 'Show views' : 'Hide views'}
        </Button>
      </div>
    </header>
  )
}
