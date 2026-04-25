# Doomswarm Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a full design system with foundations (tokens, typography, colors) and shared UI components (Button, Badge, Tooltip, Card, Toggle, Modal, Input, Icon), then apply them to the existing Toolbar, EmptyState, and PlatformControls.

**Architecture:** CSS custom properties define all design tokens in `src/styles.css`. Each UI component is a small React component in `src/renderer/components/ui/` that composes CSS classes. Existing page-level components are updated to use the new primitives. No new npm dependencies.

**Tech Stack:** React 19, plain CSS with custom properties, Outfit font via Google Fonts CDN, inline SVG icons.

**Note:** This project has no test framework configured. Verification is `npm run build` after each task. Visual verification via `npm run dev`.

---

### Task 1: Foundations — Font, Tokens, and Global Styles

**Files:**
- Modify: `index.html` — add Outfit font link
- Modify: `src/styles.css` — replace entirely with design token custom properties and all component/layout CSS
- Modify: `src/main-process/config/ui.js` — update backgroundColor

- [ ] **Step 1: Add Outfit font to index.html**

Open `index.html` and add the Google Fonts link inside `<head>`, before the closing `</head>` tag:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
    <title>Doomswarm Shorts/Reels Viewer</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Replace src/styles.css with design system**

Replace the entire contents of `src/styles.css` with design tokens and all component styles. This is a full replacement — the file is self-contained.

```css
/* ============================================================
   DOOMSWARM DESIGN SYSTEM
   ============================================================ */

/* --- DESIGN TOKENS --- */
:root {
  /* Brand */
  --amber-50: #FEF3E2;
  --amber-200: #F5D5A0;
  --amber-500: #E67E22;
  --amber-600: #D35400;

  /* Platform */
  --youtube: #E74C3C;
  --youtube-hover: #C0392B;
  --youtube-tint: #FDECEA;
  --instagram: #8B5CF6;
  --instagram-hover: #7C3AED;
  --instagram-tint: #F3EEFF;

  /* Neutral */
  --white: #FFFFFF;
  --gray-50: #F8F8F8;
  --gray-100: #F0F1F3;
  --gray-200: #E5E7EB;
  --gray-400: #9CA3AF;
  --gray-500: #6B7280;
  --gray-700: #374151;
  --navy-900: #1a1a2e;

  /* Semantic */
  --success: #10B981;
  --success-tint: #ECFDF5;
  --danger: #EF4444;
  --danger-hover: #DC2626;
  --danger-tint: #FEF2F2;

  /* Radius */
  --radius-sharp: 2px;
  --radius-default: 4px;
  --radius-rounded: 8px;
  --radius-full: 9999px;

  /* Shadow */
  --shadow-low: 0 1px 3px rgba(0, 0, 0, 0.06);
  --shadow-medium: 0 4px 12px rgba(0, 0, 0, 0.08);
  --shadow-high: 0 8px 24px rgba(0, 0, 0, 0.12);

  /* Spacing */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 12px;
  --space-lg: 16px;
  --space-xl: 20px;
  --space-2xl: 32px;
  --space-3xl: 48px;

  /* Typography */
  --font-family: 'Outfit', sans-serif;
  --font-display: 800 32px/1.1 var(--font-family);
  --font-h1: 800 24px/1.2 var(--font-family);
  --font-h2: 700 18px/1.3 var(--font-family);
  --font-body: 500 14px/1.5 var(--font-family);
  --font-label: 700 11px/1.4 var(--font-family);
  --font-caption: 600 12px/1.4 var(--font-family);

  color: var(--navy-900);
  background: var(--gray-50);
  font-family: var(--font-family);
  font-synthesis: none;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
  overflow: hidden;
}

button {
  font-family: var(--font-family);
}

/* --- APP SHELL --- */
.app-shell {
  width: 100vw;
  height: 100vh;
  background: var(--gray-50);
}

/* --- BUTTONS --- */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-default);
  font: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.3px;
  cursor: pointer;
  white-space: nowrap;
  line-height: 1;
  transition: all 0.15s ease;
}

.btn:active { transform: translateY(1px); }
.btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

.btn-primary { background: var(--amber-500); color: var(--white); }
.btn-primary:hover:not(:disabled) { background: var(--amber-600); }

.btn-secondary { background: var(--navy-900); color: var(--white); }
.btn-secondary:hover:not(:disabled) { background: #2d2d4a; }

.btn-outline { background: transparent; color: var(--gray-700); border: 1.5px solid var(--gray-200); }
.btn-outline:hover:not(:disabled) { border-color: var(--gray-400); background: var(--gray-50); }

.btn-ghost { background: transparent; color: var(--gray-500); }
.btn-ghost:hover:not(:disabled) { background: var(--gray-100); color: var(--gray-700); }

.btn-danger { background: var(--danger); color: var(--white); }
.btn-danger:hover:not(:disabled) { background: var(--danger-hover); }

.btn-youtube { background: var(--youtube); color: var(--white); }
.btn-youtube:hover:not(:disabled) { background: var(--youtube-hover); }

.btn-instagram { background: var(--instagram); color: var(--white); }
.btn-instagram:hover:not(:disabled) { background: var(--instagram-hover); }

.btn-success { background: var(--success); color: var(--white); }
.btn-success:hover:not(:disabled) { background: #059669; }

.btn-sm { height: 30px; padding: 0 12px; font-size: 11px; }
.btn-lg { height: 42px; padding: 0 20px; font-size: 14px; }

.btn-icon { width: 36px; padding: 0; }
.btn-icon.btn-sm { width: 30px; }
.btn-icon svg { width: 16px; height: 16px; }

.btn .btn-add-symbol { font-size: 16px; line-height: 0; }

/* --- BADGES --- */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  font: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.3px;
  line-height: 1.4;
}

.badge-amber { background: var(--amber-50); color: var(--amber-600); }
.badge-youtube { background: var(--youtube-tint); color: var(--youtube); }
.badge-instagram { background: var(--instagram-tint); color: var(--instagram); }
.badge-success { background: var(--success-tint); color: #059669; }
.badge-danger { background: var(--danger-tint); color: var(--danger-hover); }
.badge-neutral { background: var(--gray-100); color: var(--gray-500); }

.badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.badge-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 800;
  background: var(--amber-500);
  color: var(--white);
  line-height: 1;
}

/* --- TOOLTIP --- */
.tooltip-wrapper {
  position: relative;
  display: inline-flex;
}

.tooltip-content {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  background: var(--navy-900);
  color: var(--white);
  padding: 6px 12px;
  border-radius: var(--radius-default);
  font: var(--font-caption);
  white-space: nowrap;
  box-shadow: var(--shadow-medium);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
  z-index: 50;
}

.tooltip-content::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 5px solid transparent;
  border-top-color: var(--navy-900);
}

.tooltip-wrapper:hover .tooltip-content {
  opacity: 1;
}

.tooltip-kbd {
  display: inline-block;
  background: rgba(255, 255, 255, 0.15);
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
  margin-left: 6px;
}

/* --- CARDS --- */
.ds-card {
  background: var(--white);
  border-radius: var(--radius-rounded);
  border: 1px solid var(--gray-200);
  overflow: hidden;
  transition: box-shadow 0.15s ease;
}

.ds-card:hover {
  box-shadow: var(--shadow-medium);
}

.ds-card-header {
  padding: var(--space-lg) var(--space-xl);
  border-bottom: 1px solid var(--gray-200);
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.ds-card-header h3 {
  font: var(--font-body);
  font-weight: 700;
  margin: 0;
}

.ds-card-body {
  padding: var(--space-xl);
}

.ds-card-body p {
  font: var(--font-body);
  color: var(--gray-500);
  margin: 0;
}

.ds-card-footer {
  padding: var(--space-md) var(--space-xl);
  background: var(--gray-50);
  border-top: 1px solid var(--gray-200);
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

/* --- TOGGLE --- */
.toggle-track {
  width: 40px;
  height: 22px;
  border-radius: 11px;
  background: var(--gray-200);
  position: relative;
  cursor: pointer;
  transition: background 0.2s ease;
  border: 0;
  padding: 0;
  flex-shrink: 0;
}

.toggle-track.active {
  background: var(--amber-500);
}

.toggle-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--white);
  position: absolute;
  top: 2px;
  left: 2px;
  box-shadow: var(--shadow-low);
  transition: transform 0.2s ease;
  pointer-events: none;
}

.toggle-track.active .toggle-thumb {
  transform: translateX(18px);
}

.toggle-row {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

.toggle-label {
  font: var(--font-body);
  font-weight: 600;
  color: var(--gray-700);
}

.toggle-desc {
  font: var(--font-caption);
  color: var(--gray-400);
}

/* --- MODAL --- */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(26, 26, 46, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.modal-box {
  background: var(--white);
  border-radius: var(--radius-rounded);
  width: 100%;
  max-width: 420px;
  box-shadow: var(--shadow-high);
  overflow: hidden;
}

.modal-header {
  padding: var(--space-xl) var(--space-xl) 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.modal-header h3 {
  font: var(--font-h2);
  margin: 0;
}

.modal-close {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-default);
  border: 0;
  background: transparent;
  cursor: pointer;
  font-size: 18px;
  color: var(--gray-400);
  display: grid;
  place-items: center;
}

.modal-close:hover {
  background: var(--gray-100);
}

.modal-body {
  padding: var(--space-md) var(--space-xl) var(--space-xl);
}

.modal-body p {
  font: var(--font-body);
  color: var(--gray-500);
  margin: 0;
}

.modal-footer {
  padding: var(--space-lg) var(--space-xl);
  background: var(--gray-50);
  border-top: 1px solid var(--gray-200);
  display: flex;
  justify-content: flex-end;
  gap: var(--space-sm);
}

/* --- INPUT --- */
.ds-input {
  font-family: var(--font-family);
  height: 36px;
  padding: 0 var(--space-md);
  border: 1.5px solid var(--gray-200);
  border-radius: var(--radius-default);
  font: var(--font-body);
  color: var(--navy-900);
  background: var(--white);
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.ds-input:focus {
  border-color: var(--amber-500);
  box-shadow: 0 0 0 3px var(--amber-50);
}

.ds-input::placeholder {
  color: var(--gray-400);
}

.ds-input:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* --- TOOLBAR --- */
.toolbar {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  height: 96px;
  gap: var(--space-lg);
  padding: var(--space-md) var(--space-xl);
  border-bottom: 3px solid var(--amber-500);
  background: var(--white);
  color: var(--navy-900);
  user-select: none;
}

.toolbar-title {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  min-width: 200px;
}

.toolbar-wordmark {
  font: var(--font-h2);
  letter-spacing: -0.3px;
  color: var(--navy-900);
}

.toolbar-status {
  font: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--gray-400);
}

.toolbar-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-md);
  min-width: 0;
}

/* --- PLATFORM CONTROLS --- */
.platform-controls {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: 10px var(--space-lg);
  border: 1px solid var(--gray-200);
  border-radius: var(--radius-default);
  background: var(--white);
}

.platform-info {
  min-width: 0;
}

.platform-label {
  font: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--gray-400);
  font-size: 10px;
}

.platform-count {
  font-size: 16px;
  font-weight: 800;
  color: var(--navy-900);
  line-height: 1.2;
}

.platform-count-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--gray-400);
}

/* --- EMPTY STATE --- */
.empty-state {
  display: grid;
  height: calc(100vh - 96px);
  place-content: center;
  padding: var(--space-2xl);
}

.empty-state-box {
  background: var(--gray-50);
  border-radius: var(--radius-rounded);
  border: 1px dashed var(--gray-200);
  padding: var(--space-3xl) var(--space-2xl);
  text-align: center;
  max-width: 480px;
}

.empty-state-icon {
  font-size: 36px;
  opacity: 0.5;
  margin-bottom: var(--space-md);
}

.empty-state-box h1 {
  font: var(--font-h1);
  color: var(--navy-900);
  margin: 0 0 var(--space-sm);
}

.empty-state-box p {
  font: var(--font-body);
  color: var(--gray-400);
  margin: 0 0 var(--space-xl);
  max-width: 360px;
  margin-left: auto;
  margin-right: auto;
}

.empty-state-actions {
  display: flex;
  gap: var(--space-sm);
  justify-content: center;
}

/* --- RESPONSIVE --- */
@media (max-width: 1180px) {
  .toolbar {
    height: 148px;
    align-items: flex-start;
    flex-direction: column;
  }

  .toolbar-actions {
    width: 100%;
    justify-content: space-between;
  }

  .empty-state {
    height: calc(100vh - 148px);
  }
}

@media (max-width: 850px) {
  .toolbar {
    height: 230px;
  }

  .toolbar-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .platform-controls {
    justify-content: space-between;
  }

  .empty-state {
    height: calc(100vh - 230px);
  }
}
```

- [ ] **Step 3: Update backgroundColor in ui.js**

In `src/main-process/config/ui.js`, change the `backgroundColor` value in `MAIN_WINDOW_OPTIONS`:

Change `backgroundColor: '#0b0d10'` to `backgroundColor: '#F8F8F8'`.

- [ ] **Step 4: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 5: Commit**

```bash
git add index.html src/styles.css src/main-process/config/ui.js
git commit -m "feat: add design system foundations — tokens, typography, component CSS"
```

---

### Task 2: Icon Component

**Files:**
- Create: `src/renderer/components/ui/Icon.jsx`

- [ ] **Step 1: Create the Icon component**

Create `src/renderer/components/ui/Icon.jsx`:

```jsx
const ICONS = {
  plus: (
    <path d="M12 5v14M5 12h14" />
  ),
  x: (
    <path d="M18 6L6 18M6 6l12 12" />
  ),
  settings: (
    <path d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" />
  ),
  login: (
    <>
      <path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4" />
      <path d="M10 17l5-5-5-5" />
      <path d="M15 12H3" />
    </>
  ),
  'chevron-right': (
    <path d="M9 18l6-6-6-6" />
  ),
  check: (
    <path d="M20 6L9 17l-5-5" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  layout: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18" />
      <path d="M9 21V9" />
    </>
  ),
  bookmark: (
    <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />
  ),
}

export default function Icon({ name, size = 20, className = '' }) {
  const paths = ICONS[name]
  if (!paths) return null

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths}
    </svg>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Icon.jsx
git commit -m "feat: add Icon component with Lucide SVG icons"
```

---

### Task 3: Button Component

**Files:**
- Create: `src/renderer/components/ui/Button.jsx`

- [ ] **Step 1: Create the Button component**

Create `src/renderer/components/ui/Button.jsx`:

```jsx
export default function Button({
  variant = 'primary',
  size,
  iconOnly = false,
  className = '',
  children,
  ...props
}) {
  const classes = [
    'btn',
    `btn-${variant}`,
    size && `btn-${size}`,
    iconOnly && 'btn-icon',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button className={classes} type="button" {...props}>
      {children}
    </button>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Button.jsx
git commit -m "feat: add Button component with variant/size/icon support"
```

---

### Task 4: Badge Component

**Files:**
- Create: `src/renderer/components/ui/Badge.jsx`

- [ ] **Step 1: Create the Badge component**

Create `src/renderer/components/ui/Badge.jsx`:

```jsx
export default function Badge({ variant = 'neutral', dot = false, children }) {
  return (
    <span className={`badge badge-${variant}`}>
      {dot && <span className="badge-dot" />}
      {children}
    </span>
  )
}

export function CountBadge({ children, style }) {
  return (
    <span className="badge-count" style={style}>
      {children}
    </span>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Badge.jsx
git commit -m "feat: add Badge and CountBadge components"
```

---

### Task 5: Tooltip Component

**Files:**
- Create: `src/renderer/components/ui/Tooltip.jsx`

- [ ] **Step 1: Create the Tooltip component**

Create `src/renderer/components/ui/Tooltip.jsx`:

```jsx
export default function Tooltip({ label, shortcut, children }) {
  return (
    <span className="tooltip-wrapper">
      {children}
      <span className="tooltip-content">
        {label}
        {shortcut && <kbd className="tooltip-kbd">{shortcut}</kbd>}
      </span>
    </span>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Tooltip.jsx
git commit -m "feat: add Tooltip component with keyboard shortcut support"
```

---

### Task 6: Card Component

**Files:**
- Create: `src/renderer/components/ui/Card.jsx`

- [ ] **Step 1: Create the Card component**

Create `src/renderer/components/ui/Card.jsx`:

```jsx
export default function Card({ children, className = '' }) {
  return <div className={`ds-card ${className}`.trim()}>{children}</div>
}

export function CardHeader({ children }) {
  return <div className="ds-card-header">{children}</div>
}

export function CardBody({ children }) {
  return <div className="ds-card-body">{children}</div>
}

export function CardFooter({ children }) {
  return <div className="ds-card-footer">{children}</div>
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Card.jsx
git commit -m "feat: add Card component with header/body/footer slots"
```

---

### Task 7: Toggle Component

**Files:**
- Create: `src/renderer/components/ui/Toggle.jsx`

- [ ] **Step 1: Create the Toggle component**

Create `src/renderer/components/ui/Toggle.jsx`:

```jsx
export default function Toggle({ active, label, description, onToggle }) {
  return (
    <div className="toggle-row">
      <button
        className={`toggle-track${active ? ' active' : ''}`}
        type="button"
        onClick={onToggle}
        aria-pressed={active}
      >
        <span className="toggle-thumb" />
      </button>
      <div>
        <div className="toggle-label">{label}</div>
        {description && <div className="toggle-desc">{description}</div>}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Toggle.jsx
git commit -m "feat: add Toggle component with active state and labels"
```

---

### Task 8: Modal Component

**Files:**
- Create: `src/renderer/components/ui/Modal.jsx`

- [ ] **Step 1: Create the Modal component**

Create `src/renderer/components/ui/Modal.jsx`:

```jsx
export default function Modal({ open, onClose, title, children, footer }) {
  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" type="button" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Modal.jsx
git commit -m "feat: add Modal component with backdrop and close behavior"
```

---

### Task 9: Input Component

**Files:**
- Create: `src/renderer/components/ui/Input.jsx`

- [ ] **Step 1: Create the Input component**

Create `src/renderer/components/ui/Input.jsx`:

```jsx
export default function Input({ className = '', ...props }) {
  return <input className={`ds-input ${className}`.trim()} {...props} />
}
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/ui/Input.jsx
git commit -m "feat: add Input component with design system styles"
```

---

### Task 10: Update PlatformControls to Use Design System

**Files:**
- Modify: `src/renderer/components/PlatformControls.jsx`

- [ ] **Step 1: Rewrite PlatformControls**

Replace the entire contents of `src/renderer/components/PlatformControls.jsx`:

```jsx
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
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/PlatformControls.jsx
git commit -m "feat: update PlatformControls to use Button component and new layout"
```

---

### Task 11: Update Toolbar to Use Design System

**Files:**
- Modify: `src/renderer/components/Toolbar.jsx`

- [ ] **Step 1: Rewrite Toolbar**

Replace the entire contents of `src/renderer/components/Toolbar.jsx`:

```jsx
import { useMemo } from 'react'
import { useAppState } from '../hooks/useAppState.js'
import { PLATFORM_ORDER } from '../state/appState.js'
import PlatformControls from './PlatformControls.jsx'

export default function Toolbar() {
  const { appState, busyAction, runAction } = useAppState()
  const activePlatform = appState.activeLoginPlatform
  const activePlatformLabel = activePlatform ? appState.platforms[activePlatform]?.label : null
  const statusText = useMemo(() => {
    if (activePlatformLabel) {
      return `Logging in to ${activePlatformLabel}`
    }

    if (PLATFORM_ORDER.every((platformKey) => appState.platforms[platformKey]?.loggedIn)) {
      return `Ready \u00B7 ${appState.totalScreens} screens`
    }

    return 'Log in to get started'
  }, [activePlatformLabel, appState.platforms, appState.totalScreens])

  return (
    <header className="toolbar">
      <div className="toolbar-title">
        <span className="toolbar-wordmark">DOOMSWARM</span>
        <span className="toolbar-status">{statusText}</span>
      </div>

      <div className="toolbar-actions">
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
```

- [ ] **Step 2: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/Toolbar.jsx
git commit -m "feat: update Toolbar with DOOMSWARM wordmark and new design"
```

---

### Task 12: Update EmptyState and App to Use Design System

**Files:**
- Modify: `src/renderer/components/EmptyState.jsx`
- Modify: `src/App.jsx`

- [ ] **Step 1: Rewrite EmptyState with contextual variants**

Replace the entire contents of `src/renderer/components/EmptyState.jsx`:

```jsx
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
```

- [ ] **Step 2: Update App.jsx to pass state to EmptyState**

Replace the entire contents of `src/App.jsx`:

```jsx
import EmptyState from './renderer/components/EmptyState.jsx'
import Toolbar from './renderer/components/Toolbar.jsx'
import { useAppState } from './renderer/hooks/useAppState.js'

export default function App() {
  const { appState, busyAction, runAction } = useAppState()

  return (
    <main className="app-shell">
      <Toolbar />
      <EmptyState
        platforms={appState.platforms}
        runAction={runAction}
        busyAction={busyAction}
      />
    </main>
  )
}
```

- [ ] **Step 3: Build verification**

Run: `npm run build`
Expected: Build completes with no errors.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/components/EmptyState.jsx src/App.jsx
git commit -m "feat: update EmptyState with contextual variants and new design"
```

---

### Task 13: Final Build and Visual Verification

**Files:** None (verification only)

- [ ] **Step 1: Clean build**

Run: `npm run build`
Expected: Build completes with no errors, output in `out/`.

- [ ] **Step 2: Visual verification with dev server**

Run: `npm run dev`

Check:
- Toolbar has white background with amber bottom border
- "DOOMSWARM" wordmark shows in Outfit font, no logo mark
- Status text is uppercase, gray
- Platform controls show as compact cards with count + buttons
- Empty state has dashed border, light background, centered content
- Buttons use correct platform colors (red for YouTube, purple for Instagram)
- Hover states work on all buttons

- [ ] **Step 3: Commit any final adjustments**

If any visual tweaks are needed, make them and commit:

```bash
git add -A
git commit -m "fix: final design system adjustments after visual review"
```
