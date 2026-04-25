# AGENTS.md

Guidance for coding agents working in this repository.

## Project Summary

Doomswarm is an Electron + React desktop app for running multiple short-form feed agents at once. The current platforms are YouTube Shorts and Instagram Reels.

The app is intentionally login-first:

1. The user chooses a platform login button in the toolbar.
2. A native Electron `BrowserView` opens that platform's login/home page.
3. The user logs in manually.
4. The user clicks `I'm logged in`.
5. The app enables platform-specific screen buttons.

Each platform uses its own persistent Electron session partition, so login survives restarts:

- YouTube: `persist:youtube`
- Instagram: `persist:instagram`

## Commands

Use these from the repo root:

```powershell
npm install
npm run dev
npm run build
npm run dist
```

- `npm run dev`: starts the electron-vite dev app.
- `npm run build`: builds main, preload, and renderer bundles into `out/`.
- `npm run dist`: builds Windows installer and portable executable into `release/`.

Generated folders should not be edited by hand:

- `node_modules/`
- `out/`
- `release/`

## Architecture

Root entry files are deliberately small:

- `main.js`: starts the Electron main process app.
- `preload.js`: exposes the safe preload API to the renderer.
- `index.html`: renderer HTML entry.

Main process code lives under `src/main-process/`:

```text
src/main-process/app.js                         App boot and lifecycle
src/main-process/config/platforms.js            Platform definitions and shortcuts
src/main-process/config/ui.js                   Window, toolbar, layout, timer constants
src/main-process/services/appMenu.js            Native menu construction
src/main-process/services/browserViewManager.js BrowserView lifecycle and orchestration
src/main-process/services/ipc.js                IPC handler registration
src/main-process/services/platformStateStore.js Persistent logged-in flags
src/main-process/services/shortcuts.js          Shortcut parsing and global shortcut setup
src/main-process/services/videoDataExtractors.js Shorts/Reels metadata extraction scripts
src/main-process/view/layout.js                 Portrait/grid layout calculations
src/main-process/window/createMainWindow.js     BrowserWindow creation
src/main-process/window/paths.js                Dev/build path resolution
```

Preload code lives under `src/preload/`:

```text
src/preload/electronApi.js
```

Renderer code lives under `src/renderer/`:

```text
src/renderer/components/Bedroom.jsx
src/renderer/components/EmptyState.jsx
src/renderer/components/IsometricRoom.jsx
src/renderer/components/Library.jsx
src/renderer/components/PhoneFrame.jsx
src/renderer/components/PlatformControls.jsx
src/renderer/components/ScreenDataPanels.jsx
src/renderer/components/Toolbar.jsx
src/renderer/hooks/useAppState.js
src/renderer/state/appState.js
src/renderer/utils/avatars.js
```

Top-level renderer shell files remain in `src/` because Vite currently points at `src/main.jsx`:

```text
src/App.jsx
src/main.jsx
src/styles.css
```

## Main Concepts

### BrowserViews

Platform screens are native Electron `BrowserView`s, not React iframe-like content. React renders only the toolbar and empty-state instructions.

`BrowserViewManager` owns:

- login BrowserView creation/removal
- screen BrowserView creation/removal
- shared platform sessions
- warmup BrowserWindows for new feed views
- parking hidden BrowserViews so they stay alive
- moving the selected BrowserView into the phone frame
- per-agent auto-scroll timers and scroll counts
- auto-scroll input events
- video metadata refreshes
- state broadcasts to React

If you need to change BrowserView behavior, start in:

```text
src/main-process/services/browserViewManager.js
```

New feed views must be actually visible for a short warmup before being parked, especially Instagram Reels. The current behavior opens a small frameless warmup `BrowserWindow`, loads the platform view there, then moves the `BrowserView` into the normal parked/phone flow after `WARMUP_VISIBLE_MS`.

Unselected agents should continue operating. Do not fully detach, destroy, or move active feed BrowserViews far offscreen just to hide them. Hidden views are parked barely on-window with their full portrait size so the site keeps rendering and accepting automated input.

Each agent owns its own scroll timer. Avoid reintroducing one global `setInterval` that scrolls every agent at the same time. Scroll-related state exposed to React includes:

- `createdAt`
- `lastScrolledAt`
- `nextScrollAt`
- `scrollCount`

The main process emits `agent-scrolled` events when one agent scrolls. The renderer uses those events for avatar jump/message effects.

### Bedroom UI

The primary renderer experience is the bedroom:

- `Bedroom.jsx`: coordinates the room and the phone frame.
- `IsometricRoom.jsx`: renders draggable/pannable agent avatars, speech bubbles, and the small status popover.
- `PhoneFrame.jsx`: provides the phone-shaped target whose screen bounds are sent to the main process.
- `Library.jsx`: placeholder library tab; agents should keep operating while this tab is active.
- `avatars.js`: imports bitmap avatar assets from `images/avatars/`.

Clicking an agent selects it for the phone frame and opens a small status window. Dragging the bedroom pans the room by manipulating the scroll position; scrollbars are intentionally hidden. Agent layout starts from the center and fills outward.

Avoid putting Electron imports in these React components. Use `window.electronAPI`.

### Layout

All feed screens should stay vertical/portrait. Main-process view layout math belongs in:

```text
src/main-process/view/layout.js
```

Do not put layout calculations directly in `BrowserViewManager` unless they are view lifecycle concerns, such as parking or moving a BrowserView into the phone frame.

Toolbar height constants must stay in sync with CSS responsive heights:

- `src/main-process/config/ui.js`
- `src/styles.css`

Current toolbar heights:

- default: `96`
- medium: `148`
- compact: `230`

### IPC

IPC channels are registered in:

```text
src/main-process/services/ipc.js
```

The renderer calls them through the preload API:

```text
src/preload/electronApi.js
```

Do not import `ipcRenderer` directly into React components. Keep `contextIsolation: true` and call `window.electronAPI`.

Current preload API:

- `getAppState()`
- `startLogin(platformKey)`
- `confirmLogin(platformKey)`
- `addView(platformKey)`
- `setFocusedScreen({ screenId, bounds })`
- `grabVideoData()`
- `onAppStateChanged(callback)`
- `onAgentScrolled(callback)`
- Wiro helper methods for text/image task workflows

### Persistent Login State

Electron cookies/session data are handled by platform session partitions. The app also stores a small local flag saying whether the user has confirmed login.

That flag is managed in:

```text
src/main-process/services/platformStateStore.js
```

The flag is not a security boundary. It only controls whether the UI enables add-screen buttons.

## Adding A Platform

Start here:

```text
src/main-process/config/platforms.js
```

Add:

1. The platform key to `PLATFORM_ORDER`.
2. A config entry with:
   - `label`
   - `screenLabel`
   - `partition`
   - `loginUrl`
   - `viewUrl`
   - `shortcutKey`
   - `shortcutLabel`

Then update renderer defaults:

```text
src/renderer/state/appState.js
```

Add the same platform key with default UI state:

```js
newPlatform: {
  label: 'Platform Name',
  screenLabel: 'Feed Name',
  loggedIn: false,
  count: 0
}
```

Most UI, menu, shortcut, IPC, and BrowserView behavior is driven by platform config.

## Coding Rules

- Keep root entry files tiny.
- Keep platform-specific data in `platforms.js`.
- Keep UI constants in `ui.js`.
- Keep React components free of Electron imports.
- Keep Electron APIs behind the preload bridge.
- Keep agent room UI behavior in renderer components; keep actual BrowserView lifecycle and input automation in `BrowserViewManager`.
- Preserve per-agent timers and per-agent state when changing scrolling behavior.
- Keep new agent warmup visible for `WARMUP_VISIBLE_MS`; do not replace it with an immediately hidden load.
- Keep generated files out of source changes.
- Prefer small modules over adding new responsibilities to `BrowserViewManager`.
- Run `npm run build` after code changes.
- Run `npm run dist` when the user needs updated `.exe` files.

## Security Notes

This is a local desktop tool. Still keep these defaults unless there is a clear reason to change them:

- Main window uses `contextIsolation: true`.
- Renderer does not use `nodeIntegration`.
- React calls Electron only through `window.electronAPI`.
- Platform `BrowserView`s use persistent sessions per platform.

Some platform BrowserViews currently use `webSecurity: false` for compatibility with embedded social platforms. Treat that as a local-tool concession, not a pattern for public apps.

## Verification Checklist

Before handing off a meaningful change:

```powershell
npm run build
```

For release changes:

```powershell
npm run dist
```

If you changed toolbar height, layout, or responsive CSS, check:

- login view starts below the toolbar
- portrait screens do not sit under the toolbar
- buttons remain visible at narrow widths
- add buttons stay disabled until login is confirmed
- a new Reels agent warms up visibly and then parks without covering the main app
- hidden/unselected agents continue to auto-scroll
- agents scroll on their own schedules rather than in one synchronized batch
- selecting an agent places its BrowserView inside the phone frame
- bedroom panning works without visible scrollbars

## Current Release Outputs

When built, Windows outputs appear under:

```text
release/Doomswarm Setup 1.0.0.exe
release/Doomswarm 1.0.0.exe
release/win-unpacked/Doomswarm.exe
```
