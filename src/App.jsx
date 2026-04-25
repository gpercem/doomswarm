import { useState } from 'react'
import Bedroom from './renderer/components/Bedroom.jsx'
import Library from './renderer/components/Library.jsx'
import Toolbar from './renderer/components/Toolbar.jsx'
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
        ) : (
          <Library />
        )}
      </div>
    </main>
  )
}
