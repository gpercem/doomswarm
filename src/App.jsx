import EmptyState from './renderer/components/EmptyState.jsx'
import Toolbar from './renderer/components/Toolbar.jsx'

export default function App() {
  return (
    <main className="app-shell">
      <Toolbar />
      <EmptyState />
    </main>
  )
}
