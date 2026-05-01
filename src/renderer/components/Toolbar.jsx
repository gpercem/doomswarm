import { useMemo } from 'react'
import { PLATFORM_ORDER } from '../state/appState.js'
import PlatformControls from './PlatformControls.jsx'
import logoAvatar from '/images/avatars/1741466_Image_4.png'

export const SHOW_DEBUG_TAB = import.meta.env.DEV

export const TABS = [
  { key: 'bedroom', label: 'Bedroom' },
  { key: 'library', label: 'Library' },
  ...(SHOW_DEBUG_TAB ? [{ key: 'debug', label: 'Debug' }] : [])
]

export default function Toolbar({ appState, busyAction, runAction, activeTab, onTabChange }) {
  const activePlatform = appState.activeLoginPlatform
  const activePlatformLabel = activePlatform ? appState.platforms[activePlatform]?.label : null
  const statusText = useMemo(() => {
    if (activePlatformLabel) {
      return `Logging in to ${activePlatformLabel}`
    }

    if (PLATFORM_ORDER.every((platformKey) => appState.platforms[platformKey]?.loggedIn)) {
      return `Ready · ${appState.totalScreens} screens`
    }

    return 'Log in to get started'
  }, [activePlatformLabel, appState.platforms, appState.totalScreens])

  return (
    <header className="toolbar">
      <div className="toolbar-title">
        <img src={logoAvatar} alt="" className="toolbar-logo-avatar" />
        <div className="toolbar-title-text">
          <span className="toolbar-wordmark">DOOMSWARM</span>
          <span className="toolbar-status">{statusText}</span>
        </div>
      </div>

      <nav className="toolbar-tabs" aria-label="View tabs">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`toolbar-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => onTabChange(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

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
