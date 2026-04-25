const CELL_X = 280
const CELL_Y = 280
const PADDING_X = 220
const PADDING_Y = 220

function getRingForCount(count) {
  if (count <= 1) {
    return 0
  }

  return Math.ceil((Math.sqrt(count) - 1) / 2)
}

function getCenteredGridPoint(index) {
  if (index === 0) {
    return { x: 0, y: 0 }
  }

  const ring = getRingForCount(index + 1)
  const previousRingCapacity = (ring * 2 - 1) ** 2
  const offset = index - previousRingCapacity
  const sideLength = ring * 2

  if (offset < sideLength) {
    return { x: -ring + offset, y: -ring }
  }

  if (offset < sideLength * 2) {
    return { x: ring, y: -ring + (offset - sideLength) }
  }

  if (offset < sideLength * 3) {
    return { x: ring - (offset - sideLength * 2), y: ring }
  }

  return { x: -ring, y: ring - (offset - sideLength * 3) }
}

export function getCanvasSize(count) {
  const ring = Math.max(1, getRingForCount(count))
  const diameter = ring * 2 + 1

  return {
    width: PADDING_X * 2 + diameter * CELL_X,
    height: PADDING_Y * 2 + diameter * CELL_Y
  }
}

export function getSlotForIndex(index, canvasSize) {
  const point = getCenteredGridPoint(index)

  return {
    left: canvasSize.width / 2 + point.x * CELL_X,
    top: canvasSize.height / 2 + point.y * CELL_Y
  }
}

export function getScrollTargetForSlot(slot, room) {
  return {
    left: Math.max(0, slot.left - room.clientWidth / 2),
    top: Math.max(0, slot.top - room.clientHeight / 2)
  }
}
