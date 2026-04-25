import { useMemo } from 'react'
import { PLATFORM_ORDER } from '../state/appState.js'
import PlatformControls from './PlatformControls.jsx'

export const TABS = [
  { key: 'bedroom', label: 'Bedroom' },
  { key: 'library', label: 'Library' },
  { key: 'debug', label: 'Debug' }
]

export default function Toolbar({ appState, busyAction, runAction, activeTab, onTabChange }) {
  const activePlatform = appState.activeLoginPlatform
  const activePlatformLabel = activePlatform ? appState.platforms[activePlatform]?.label : null
  const selectedModelKey = appState.llm?.selectedModelKey
  const llmModels = appState.llm?.models ?? []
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
        <span className="toolbar-wordmark">DOOMSWARM</span>
        <span className="toolbar-status">{statusText}</span>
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
        <label className="llm-model-picker">
          <span>LLM</span>
          <select
            value={selectedModelKey ?? ''}
            disabled={busyAction !== null || llmModels.length === 0}
            onChange={(event) => runAction('llm:model', () => window.electronAPI.setLlmModel(event.target.value))}
          >
            {llmModels.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label}
              </option>
            ))}
          </select>
        </label>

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
