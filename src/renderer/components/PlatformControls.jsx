import Button from './ui/Button.jsx'

export default function PlatformControls({ platformKey, platform, activePlatform, busyAction, runAction }) {
  const isLoggedIn = platform.loggedIn
  const isActiveLogin = activePlatform === platformKey
  const addAction = `${platformKey}:add`

  return (
    <div className="platform-controls">
      <div className="platform-info">
        <div className="platform-label">{platform.label}</div>
        <div className="platform-count">
          {platform.count} <span className="platform-count-label">{platform.screenLabel}</span>
        </div>
      </div>

      {isActiveLogin ? (
        <Button
          variant="success"
          size="sm"
          disabled={busyAction !== null}
          onClick={() => runAction(`${platformKey}:confirm`, () => window.electronAPI.confirmLogin(platformKey))}
        >
          Logged in
        </Button>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={busyAction !== null}
          onClick={() => runAction(`${platformKey}:login`, () => window.electronAPI.startLogin(platformKey))}
        >
          {isLoggedIn ? 'Re-login' : 'Login'}
        </Button>
      )}

      <Button
        variant={platformKey}
        size="sm"
        disabled={!isLoggedIn || busyAction === addAction || isActiveLogin}
        onClick={() => runAction(addAction, () => window.electronAPI.addView(platformKey))}
      >
        <span className="btn-add-symbol">+</span>
        {platform.screenLabel}
      </Button>
    </div>
  )
}
