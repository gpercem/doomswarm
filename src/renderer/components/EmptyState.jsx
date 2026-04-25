import Button from './ui/Button.jsx'
import { PLATFORM_ORDER } from '../state/appState.js'

export default function EmptyState({ platforms, runAction, busyAction }) {
  const anyLoggedIn = PLATFORM_ORDER.some((key) => platforms[key]?.loggedIn)

  if (anyLoggedIn) {
    return (
      <section className="empty-state">
        <div className="empty-state-box">
          <div className="empty-state-icon">&#9881;</div>
          <h1>No Screens Yet</h1>
          <p>Add Shorts or Reels screens from the toolbar to start swarming.</p>
        </div>
      </section>
    )
  }

  return (
    <section className="empty-state">
      <div className="empty-state-box">
        <div className="empty-state-icon">&#128274;</div>
        <h1>Log In First</h1>
        <p>Choose a platform and complete the login flow to unlock screen controls.</p>
        <div className="empty-state-actions">
          {PLATFORM_ORDER.map((platformKey) => (
            <Button
              key={platformKey}
              variant={platformKey}
              size="sm"
              disabled={busyAction !== null}
              onClick={() =>
                runAction(`${platformKey}:login`, () => window.electronAPI.startLogin(platformKey))
              }
            >
              Log in {platforms[platformKey]?.label}
            </Button>
          ))}
        </div>
      </div>
    </section>
  )
}
