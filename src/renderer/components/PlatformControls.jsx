export default function PlatformControls({ platformKey, platform, activePlatform, busyAction, runAction }) {
  const isLoggedIn = platform.loggedIn
  const isActiveLogin = activePlatform === platformKey
  const addAction = `${platformKey}:add`

  return (
    <div className="platform-actions">
      <span className="platform-count">
        {platform.label}: {platform.count}
      </span>

      {isActiveLogin ? (
        <button
          className="login-confirm-button"
          type="button"
          disabled={busyAction !== null}
          onClick={() => runAction(`${platformKey}:confirm`, () => window.electronAPI.confirmLogin(platformKey))}
        >
          I'm logged in
        </button>
      ) : (
        <button
          className="login-button"
          type="button"
          disabled={busyAction !== null}
          onClick={() => runAction(`${platformKey}:login`, () => window.electronAPI.startLogin(platformKey))}
        >
          {isLoggedIn ? `Re-login ${platform.label}` : `Log in ${platform.label}`}
        </button>
      )}

      <button
        className={`add-view-button ${platformKey}`}
        type="button"
        disabled={!isLoggedIn || busyAction === addAction || isActiveLogin}
        onClick={() => runAction(addAction, () => window.electronAPI.addView(platformKey))}
      >
        <span className="add-symbol">+</span>
        <span>Add {platform.screenLabel}</span>
      </button>
    </div>
  )
}
