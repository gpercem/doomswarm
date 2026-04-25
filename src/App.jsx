import EmptyState from './renderer/components/EmptyState.jsx'
import ScreenDataPanels from './renderer/components/ScreenDataPanels.jsx'
import Toolbar from './renderer/components/Toolbar.jsx'
import { useAppState } from './renderer/hooks/useAppState.js'

export default function App() {
  const { appState, busyAction, runAction } = useAppState()

  return (
    <main className="app-shell">
      <Toolbar appState={appState} busyAction={busyAction} runAction={runAction} />
      {appState.totalScreens > 0 ? (
        <ScreenDataPanels screens={appState.screens} />
      ) : (
        <EmptyState platforms={appState.platforms} runAction={runAction} busyAction={busyAction} />
      )}
    </main>
  )
}
