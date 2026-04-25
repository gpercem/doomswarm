import fs from 'node:fs'
import path from 'node:path'

export function getPreloadPath(mainDir) {
  return resolveFirstExisting(
    [
      path.join(mainDir, '..', 'preload', 'preload.mjs'),
      path.join(mainDir, 'out', 'preload', 'preload.mjs'),
      path.join(mainDir, 'preload.js')
    ],
    'Preload script not found.'
  )
}

export function getRendererPath(mainDir) {
  return resolveFirstExisting(
    [
      path.join(mainDir, '..', 'renderer', 'index.html'),
      path.join(mainDir, 'out', 'renderer', 'index.html'),
      path.join(mainDir, 'dist', 'index.html')
    ],
    'Renderer build not found. Run npm run build before npm start.'
  )
}

function resolveFirstExisting(candidates, errorMessage) {
  const existingPath = candidates.find((candidate) => fs.existsSync(candidate))

  if (!existingPath) {
    throw new Error(errorMessage)
  }

  return existingPath
}
