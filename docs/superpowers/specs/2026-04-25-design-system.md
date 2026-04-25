# Doomswarm Design System Spec

## Overview

A design system for the Doomswarm Electron + React desktop app. Establishes foundations (colors, typography, spacing, radii, shadows) and a shared component library. The design is light, bold-industrial, and confident — not brutalist, not soft.

**Direction:** Light/white UI, bold typography, tight radii, uppercase labels, strong contrast. Personality without shouting.

**Font:** Outfit (Google Fonts) — geometric, clean, modern. Full weight range from 400–800.

**Brand accent:** Deep amber/orange (#E67E22 / #D35400). No logo mark — just the "DOOMSWARM" wordmark.

---

## Foundations

### Color Palette

#### Brand (Amber)

| Token       | Hex       | Usage              |
|-------------|-----------|--------------------|
| amber-50    | `#FEF3E2` | Tint backgrounds   |
| amber-200   | `#F5D5A0` | Borders            |
| amber-500   | `#E67E22` | Primary accent     |
| amber-600   | `#D35400` | Hover/active state |

#### Platform

| Token           | Hex       | Usage              |
|-----------------|-----------|--------------------|
| youtube         | `#E74C3C` | YouTube actions    |
| youtube-tint    | `#FDECEA` | YouTube backgrounds|
| instagram       | `#8B5CF6` | Instagram actions  |
| instagram-tint  | `#F3EEFF` | Instagram backgrounds|

#### Neutral

| Token     | Hex       | Usage            |
|-----------|-----------|------------------|
| white     | `#FFFFFF` | Surface          |
| gray-50   | `#F8F8F8` | Canvas           |
| gray-100  | `#F0F1F3` | Muted background |
| gray-200  | `#E5E7EB` | Borders          |
| gray-400  | `#9CA3AF` | Muted text       |
| gray-500  | `#6B7280` | Secondary text   |
| gray-700  | `#374151` | Body text        |
| navy-900  | `#1a1a2e` | Headings         |

#### Semantic

| Token        | Hex       | Usage      |
|--------------|-----------|------------|
| success      | `#10B981` | Confirmed  |
| success-tint | `#ECFDF5` | Success bg |
| danger       | `#EF4444` | Destructive|
| danger-tint  | `#FEF2F2` | Danger bg  |

### Typography

Font family: `'Outfit', sans-serif` loaded from Google Fonts.

| Level    | Size | Weight | Letter-spacing | Notes                 |
|----------|------|--------|----------------|-----------------------|
| Display  | 32px | 800    | -0.5px         | App title, hero text  |
| H1       | 24px | 800    | -0.5px         | Page headings         |
| H2       | 18px | 700    | -0.3px         | Section headings      |
| Body     | 14px | 500    | 0              | Paragraphs, descriptions |
| Label    | 11px | 700    | 0.5px          | Uppercase, tracking   |
| Caption  | 12px | 600    | 0              | Hints, shortcuts      |

### Spacing Scale

4px base unit. 7-step scale:

| Token | Value |
|-------|-------|
| xs    | 4px   |
| sm    | 8px   |
| md    | 12px  |
| lg    | 16px  |
| xl    | 20px  |
| 2xl   | 32px  |
| 3xl   | 48px  |

### Border Radius

| Token    | Value   | Usage                |
|----------|---------|----------------------|
| sharp    | 2px     | Tags, dividers       |
| default  | 4px     | Buttons, cards       |
| rounded  | 8px     | Modals, panels       |
| full     | 9999px  | Pills, badges        |

### Shadows (Elevation)

| Token  | Value                        | Usage                |
|--------|------------------------------|----------------------|
| none   | —                            | Flat elements        |
| low    | `0 1px 3px rgba(0,0,0,0.06)` | Cards at rest        |
| medium | `0 4px 12px rgba(0,0,0,0.08)`| Cards on hover       |
| high   | `0 8px 24px rgba(0,0,0,0.12)`| Modals, dropdowns    |

---

## Components

### Buttons

**Base:** `height: 36px`, `padding: 0 16px`, `border-radius: 4px`, `font-size: 13px`, `font-weight: 700`, `text-transform: uppercase`, `letter-spacing: 0.3px`.

**Variants:**

| Variant   | Background | Color   | Border            |
|-----------|------------|---------|-------------------|
| primary   | amber-500  | white   | none              |
| secondary | navy-900   | white   | none              |
| outline   | transparent| gray-700| 1.5px gray-200    |
| ghost     | transparent| gray-500| none              |
| danger    | danger     | white   | none              |
| youtube   | youtube    | white   | none              |
| instagram | instagram  | white   | none              |

**Sizes:** `sm` (30px/11px), default (36px/13px), `lg` (42px/14px).

**Icon-only:** Square, same height as size, no padding. SVG icon centered.

**States:**
- Hover: darken background or show background (ghost/outline).
- Active: `translateY(1px)`.
- Disabled: `opacity: 0.4`, `cursor: not-allowed`, no transform.

### Badges / Pills

**Base:** `border-radius: 9999px`, `padding: 3px 10px`, `font-size: 11px`, `font-weight: 700`, `text-transform: uppercase`, `letter-spacing: 0.3px`.

**Variants:** `amber`, `youtube`, `instagram`, `success`, `danger`, `neutral` — each uses its tint background and full-strength text color.

**Status dot:** 6px circle in `currentColor`, placed before label text.

**Count badge:** Min-width 22px circle, amber background, white text, `font-weight: 800`.

### Tooltips

Dark navy background (`navy-900`), white text, `border-radius: 4px`, `font-size: 12px`, `font-weight: 600`. Arrow via CSS `::after` border trick. Keyboard shortcut shown in a `kbd` element with `rgba(255,255,255,0.15)` background.

Positioned above the trigger element with 8px gap.

### Cards

**Structure:** `.ds-card` > `.ds-card-header` + `.ds-card-body` + `.ds-card-footer` (all optional).

- `border-radius: 8px`, `border: 1px solid gray-200`, white background.
- Header: flex row with title and badge/action, separated by bottom border.
- Footer: `gray-50` background, top border, flex row for actions.
- Hover: elevate to `shadow-medium`.

### Platform Controls (Compact Card)

A compact inline card for the toolbar. Flex row with:
- Platform label (uppercase, `font-size: 10px`).
- Screen count (large number, `font-weight: 800`).
- Platform-colored add button.
- Optional login/re-login button (outline).

Used inside the toolbar's action area.

### Toggle / Switch

Track: `40px x 22px`, `border-radius: 11px`, `gray-200` background. Active: `amber-500`.

Thumb: `18px` circle, white, `shadow-low`, positioned with `transform: translateX(18px)` when active.

Layout: toggle + label column (name in `font-weight: 600`, description in `gray-400`).

### Modal / Dialog

- Backdrop: `rgba(26,26,46,0.3)` overlay.
- Box: white, `border-radius: 8px`, `shadow-high`, max-width 420px.
- Header: title + close button (X icon, ghost style).
- Body: `font-size: 14px`, `gray-500` text.
- Footer: `gray-50` background, right-aligned buttons.

### Empty States

Container: `gray-50` background, `border-radius: 8px`, `border: 1px dashed gray-200`, centered content.

Content: large icon (36px, 0.5 opacity), heading (`font-size: 20px`, `font-weight: 800`), description (`font-size: 13px`, `gray-400`), optional CTA button(s).

Two variants used in the app:
1. **No screens:** Generic "get started" with primary CTA.
2. **Not logged in:** Platform-specific login buttons.

### Input Fields

`height: 36px`, `padding: 0 12px`, `border: 1.5px solid gray-200`, `border-radius: 4px`, `font-size: 13px`, `font-weight: 500`.

Focus: `border-color: amber-500`, `box-shadow: 0 0 0 3px amber-50`.

### Icon System

Use Lucide icons. Stroke-based, 24x24 viewbox, `stroke-width: 2`. Inline SVG — no icon font.

Core set: Add (+), Close (x), Settings (gear), Login (arrow-right-to-line), Chevron, Check, Info, View (eye), Layout (grid), Bookmark.

---

## Application to Existing UI

### Toolbar

- White background, amber 3px bottom border.
- "DOOMSWARM" wordmark (Display level, no logo mark).
- Status text as Label (uppercase, gray-400).
- Platform controls as compact cards inside the action area.
- Responsive breakpoints unchanged (1180px medium, 850px compact).
- Toolbar heights unchanged (96/148/230px) — synced with `src/main-process/config/ui.js`.

### Empty State

- Replace current dark empty state with the light variant.
- Dashed border container on `gray-50` canvas.
- Contextual: show "Not Logged In" variant when no platforms logged in, "No Screens" variant when logged in but no screens added.

### Global Styles

- `body` background: `gray-50` (`#F8F8F8`) instead of near-black (`#0b0d10`).
- Text color: `navy-900` for headings, `gray-700` for body, `gray-500` for secondary.
- Load Outfit from Google Fonts in `index.html`.
- Update `MAIN_WINDOW_OPTIONS.backgroundColor` in `src/main-process/config/ui.js` from `#0b0d10` to `#F8F8F8`.

---

## File Structure

New files to create:

```
src/renderer/components/ui/Button.jsx
src/renderer/components/ui/Badge.jsx
src/renderer/components/ui/Tooltip.jsx
src/renderer/components/ui/Card.jsx
src/renderer/components/ui/Toggle.jsx
src/renderer/components/ui/Modal.jsx
src/renderer/components/ui/Input.jsx
src/renderer/components/ui/Icon.jsx
```

CSS approach: single `src/styles.css` file with CSS custom properties for all design tokens. No CSS-in-JS, no Tailwind — keep the current plain CSS approach but structured with custom properties.

Existing files to modify:

```
index.html                                    — add Outfit font link
src/styles.css                                — replace with design system styles
src/renderer/components/Toolbar.jsx           — use new components
src/renderer/components/EmptyState.jsx        — use new components, add variants
src/renderer/components/PlatformControls.jsx  — use new components
```

---

## Constraints

- No new dependencies (Outfit loaded via Google Fonts CDN link in index.html).
- Lucide icons inlined as SVG — no npm package needed for the initial set.
- CSS custom properties for all tokens — no build-time theme processing.
- Toolbar height constants in `ui.js` remain unchanged.
- Responsive breakpoints remain unchanged.
- React components must not import Electron APIs (existing rule).
