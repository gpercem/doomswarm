import { PLATFORM_ORDER, PLATFORMS } from '../config/platforms.js'

export function getPlatformKeyFromInput(input) {
  if (input.type !== 'keyDown' || !(input.control || input.meta) || !input.shift) {
    return null
  }

  const pressedKey = input.key.toLowerCase()

  return PLATFORM_ORDER.find((platformKey) => PLATFORMS[platformKey].shortcutKey === pressedKey) ?? null
}

export function registerGlobalPlatformShortcuts(globalShortcut, browserViewManager) {
  for (const platformKey of PLATFORM_ORDER) {
    globalShortcut.register(PLATFORMS[platformKey].shortcutLabel, () => {
      browserViewManager.addPlatformView(platformKey)
    })
  }
}
