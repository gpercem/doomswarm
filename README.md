# Doomswarm

Multi-screen desktop viewer for short-form feeds. The app asks the user to log in first, then enables vertical YouTube Shorts and Instagram Reels screens that share persistent Electron sessions.

## Commands

```powershell
npm install
npm run dev
npm run build
npm run dist
```

`npm run dist` creates Windows executables in `release/`.

## Source Layout

```text
main.js                         Electron boot entry
preload.js                      Safe renderer bridge entry
src/main-process/config/        Platforms, layout constants, window constants
src/main-process/services/      IPC, menu, shortcuts, state, BrowserView orchestration
src/main-process/view/          Native BrowserView layout calculations
src/main-process/window/        BrowserWindow creation and build path resolution
src/preload/                    Preload API implementation
src/renderer/components/        React UI components
src/renderer/hooks/             React hooks
src/renderer/state/             Renderer state defaults/order
```

## Adding A Platform

Start in `src/main-process/config/platforms.js`:

1. Add a new key to `PLATFORM_ORDER`.
2. Add platform config with `label`, `screenLabel`, `partition`, `loginUrl`, `viewUrl`, `shortcutKey`, and `shortcutLabel`.
3. Add matching default state in `src/renderer/state/appState.js`.

Most app behavior will pick it up automatically through the shared platform order.
