const CELL_X = 280
const CELL_Y = 280
const PADDING_X = 220
const PADDING_Y = 220
const TAU = Math.PI * 2
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const RING_RADIUS_X = 275
const RING_RADIUS_Y = 220
const RADIUS_JITTER = 48
const ANGLE_JITTER = 0.28

function hashSlotSeed(seed) {
  const value = String(seed)
  let hash = 2166136261

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return hash >>> 0
}

function getStableSlotVariation(seed) {
  const hash = hashSlotSeed(seed)
  const radiusRatio = (hash & 0xffff) / 0xffff
  const angleRatio = ((hash >>> 16) & 0xffff) / 0xffff

  return {
    radius: (radiusRatio * 2 - 1) * RADIUS_JITTER,
    angle: (angleRatio * 2 - 1) * ANGLE_JITTER
  }
}

function getRingForCount(count) {
  if (count <= 1) {
    return 0
  }

  return Math.ceil((Math.sqrt(count) - 1) / 2)
}

function getOrganicPoint(index, seed) {
  if (index === 0) {
    return { x: 0, y: 0 }
  }

  const ring = getRingForCount(index + 1)
  const variation = getStableSlotVariation(seed)
  const radiusScale = ring + variation.radius / Math.max(RING_RADIUS_X, RING_RADIUS_Y)
  const angle = index * GOLDEN_ANGLE + variation.angle

  return {
    x: Math.cos(angle) * radiusScale,
    y: Math.sin(angle) * radiusScale
  }
}

export function getCanvasSize(count) {
  const ring = Math.max(1, getRingForCount(count))
  const diameter = ring * 2 + 1

  return {
    width: PADDING_X * 2 + diameter * CELL_X,
    height: PADDING_Y * 2 + diameter * CELL_Y
  }
}

export function getSlotForIndex(index, canvasSize, seed = index) {
  const point = getOrganicPoint(index, seed)

  return {
    left: canvasSize.width / 2 + point.x * RING_RADIUS_X,
    top: canvasSize.height / 2 + point.y * RING_RADIUS_Y
  }
}

export function getScrollTargetForSlot(slot, room, zoom = 1) {
  return {
    left: Math.max(0, slot.left * zoom - room.clientWidth / 2),
    top: Math.max(0, slot.top * zoom - room.clientHeight / 2)
  }
}
