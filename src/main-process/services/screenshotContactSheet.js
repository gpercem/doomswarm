import fs from 'node:fs/promises'
import { BrowserWindow } from 'electron'

export async function createScreenshotContactSheet({
  screenshots,
  outputPath,
  columns = 4,
  gap = 10,
  background = '#0A0A14'
}) {
  if (!screenshots.length) {
    throw new Error('At least one screenshot is required.')
  }

  const normalizedColumns = Math.min(Math.max(1, columns), screenshots.length)
  const width = Math.max(...screenshots.map((screenshot) => screenshot.width))
  const height = Math.max(...screenshots.map((screenshot) => screenshot.height))
  const rows = Math.ceil(screenshots.length / normalizedColumns)
  const sheetWidth = normalizedColumns * width + (normalizedColumns + 1) * gap
  const sheetHeight = rows * height + (rows + 1) * gap
  const window = new BrowserWindow({
    show: false,
    width: sheetWidth,
    height: sheetHeight,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      offscreen: true
    }
  })

  try {
    await window.loadURL('data:text/html;charset=utf-8,<html><body></body></html>')

    const dataUrl = await window.webContents.executeJavaScript(
      `(${renderContactSheet.toString()})(${JSON.stringify({
        screenshots: screenshots.map((screenshot) => ({
          dataUrl: screenshot.dataUrl,
          width: screenshot.width,
          height: screenshot.height
        })),
        columns: normalizedColumns,
        gap,
        background,
        width,
        height,
        sheetWidth,
        sheetHeight
      })})`,
      true
    )
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, '')

    await fs.writeFile(outputPath, Buffer.from(base64, 'base64'))

    return {
      outputPath,
      width: sheetWidth,
      height: sheetHeight,
      columns: normalizedColumns,
      rows
    }
  } finally {
    if (!window.isDestroyed()) {
      window.destroy()
    }
  }
}

function renderContactSheet({ screenshots, columns, gap, background, width, height, sheetWidth, sheetHeight }) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')

  canvas.width = sheetWidth
  canvas.height = sheetHeight
  context.fillStyle = background
  context.fillRect(0, 0, sheetWidth, sheetHeight)

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image()

      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('Failed to load screenshot.'))
      image.src = dataUrl
    })
  }

  return Promise.all(screenshots.map((screenshot) => loadImage(screenshot.dataUrl))).then((images) => {
    images.forEach((image, index) => {
      const column = index % columns
      const row = Math.floor(index / columns)
      const x = gap + column * (width + gap)
      const y = gap + row * (height + gap)

      context.fillStyle = '#111827'
      context.fillRect(x, y, width, height)
      context.drawImage(image, x, y, width, height)
    })

    return canvas.toDataURL('image/png')
  })
}
