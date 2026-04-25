export const AGENT_MEMORY = {
  defaultScreenshotCount: 12,
  minScreenshotCount: 1,
  maxScreenshotCount: 20,
  fallbackWatchMs: 10_000,
  maxWatchMs: 45_000,
  minCaptureDelayMs: 250,
  contactSheetColumns: 4,
  screenshotMaxWidth: 360,
  defaultUseSoundRecording: false
}

export function getDefaultScreenshotCount() {
  const value = Number.parseInt(process.env.DOOMSWARM_SCREENSHOT_COUNT ?? '', 10)

  if (!Number.isFinite(value)) {
    return AGENT_MEMORY.defaultScreenshotCount
  }

  return Math.min(AGENT_MEMORY.maxScreenshotCount, Math.max(AGENT_MEMORY.minScreenshotCount, value))
}

export function getDefaultUseSoundRecording() {
  return ['1', 'true', 'yes', 'on'].includes(
    String(process.env.DOOMSWARM_USE_SOUND_RECORDING ?? AGENT_MEMORY.defaultUseSoundRecording)
      .trim()
      .toLowerCase()
  )
}
