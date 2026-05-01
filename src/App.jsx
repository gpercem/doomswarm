import { useState } from 'react'
import Bedroom from './renderer/components/Bedroom.jsx'
import DebugTab from './renderer/components/DebugTab.jsx'
import Library from './renderer/components/Library.jsx'
import Toolbar, { SHOW_DEBUG_TAB } from './renderer/components/Toolbar.jsx'
import { useAppState } from './renderer/hooks/useAppState.js'

export default function App() {
  const { appState, busyAction, runAction } = useAppState()
  const [activeTab, setActiveTab] = useState('bedroom')

  return (
    <main className="app-shell">
      <Toolbar
        appState={appState}
        busyAction={busyAction}
        runAction={runAction}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />
      <div className="app-body">
        {activeTab === 'bedroom' ? (
          <Bedroom screens={appState.screens} focusedScreenId={appState.focusedScreenId} />
        ) : activeTab === 'library' ? (
          <Library
            memories={appState.memories}
            userNiche={appState.userNiche}
            aiProviders={appState.aiProviders}
            automation={appState.automation}
            busyAction={busyAction}
            runAction={runAction}
          />
        ) : SHOW_DEBUG_TAB && activeTab === 'debug' ? (
          <DebugTab requests={appState.aiDebugRequests} />
        ) : (
          <Bedroom screens={appState.screens} focusedScreenId={appState.focusedScreenId} />
        )}
      </div>
    </main>
  )
}
