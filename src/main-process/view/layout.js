import { RESPONSIVE_BREAKPOINTS, SCREEN_LAYOUT, TOOLBAR_HEIGHTS } from '../config/ui.js'

export function getToolbarHeight(windowWidth) {
  if (windowWidth <= RESPONSIVE_BREAKPOINTS.compact) {
    return TOOLBAR_HEIGHTS.compact
  }

  if (windowWidth <= RESPONSIVE_BREAKPOINTS.medium) {
    return TOOLBAR_HEIGHTS.medium
  }

  return TOOLBAR_HEIGHTS.default
}

export function getLoginViewBounds(windowWidth, windowHeight) {
  const toolbarHeight = getToolbarHeight(windowWidth)

  return {
    x: 0,
    y: toolbarHeight,
    width: windowWidth,
    height: Math.max(0, windowHeight - toolbarHeight)
  }
}

export function getScreenViewBounds(viewCount, windowWidth, windowHeight) {
  const toolbarHeight = getToolbarHeight(windowWidth)
  const contentHeight = Math.max(0, windowHeight - toolbarHeight)
  const availableWidth = Math.max(0, windowWidth - SCREEN_LAYOUT.gap * 2)
  const availableHeight = Math.max(0, contentHeight - SCREEN_LAYOUT.gap * 2)
  const layout = getPortraitLayout(viewCount, availableWidth, availableHeight)
  const gridWidth = layout.columns * layout.width + (layout.columns - 1) * SCREEN_LAYOUT.gap
  const gridHeight = layout.rows * layout.height + (layout.rows - 1) * SCREEN_LAYOUT.gap
  const startX = Math.max(SCREEN_LAYOUT.gap, Math.floor((windowWidth - gridWidth) / 2))
  const startY = toolbarHeight + Math.max(SCREEN_LAYOUT.gap, Math.floor((contentHeight - gridHeight) / 2))

  return Array.from({ length: viewCount }, (_item, index) => {
    const column = index % layout.columns
    const row = Math.floor(index / layout.columns)

    return {
      x: startX + column * (layout.width + SCREEN_LAYOUT.gap),
      y: startY + row * (layout.height + SCREEN_LAYOUT.gap),
      width: layout.width,
      height: layout.height
    }
  })
}

function getPortraitLayout(viewCount, availableWidth, availableHeight) {
  let bestLayout = {
    columns: 1,
    rows: viewCount,
    width: Math.max(1, Math.floor(availableHeight * (SCREEN_LAYOUT.portraitWidth / SCREEN_LAYOUT.portraitHeight))),
    height: Math.max(1, availableHeight),
    area: 0
  }

  for (let columns = 1; columns <= viewCount; columns += 1) {
    const rows = Math.ceil(viewCount / columns)
    const cellWidth = (availableWidth - SCREEN_LAYOUT.gap * (columns - 1)) / columns
    const cellHeight = (availableHeight - SCREEN_LAYOUT.gap * (rows - 1)) / rows

    if (cellWidth <= 0 || cellHeight <= 0) {
      continue
    }

    const scale = Math.min(cellWidth / SCREEN_LAYOUT.portraitWidth, cellHeight / SCREEN_LAYOUT.portraitHeight)
    const width = Math.max(1, Math.floor(SCREEN_LAYOUT.portraitWidth * scale))
    const height = Math.max(1, Math.floor(SCREEN_LAYOUT.portraitHeight * scale))
    const area = width * height

    if (area > bestLayout.area) {
      bestLayout = { columns, rows, width, height, area }
    }
  }

  return bestLayout
}
