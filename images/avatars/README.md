# Agent avatars

Drop avatar images here (PNG, JPG, JPEG, WEBP, GIF, or SVG).

The Bedroom view picks one at random per active agent (deterministic per
screen id, so a given agent keeps the same avatar across re-renders). If the
folder is empty, the room falls back to colored circles tagged with the
platform initial.

Files in this directory are picked up at build time via `import.meta.glob`,
so adding or removing images requires the dev server / build to reload.
