import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const SELECT_COLUMNS = `
  id,
  created_at AS createdAt,
  updated_at AS updatedAt,
  screen_id AS screenId,
  agent_index AS agentIndex,
  agent_name AS agentName,
  agent_number AS agentNumber,
  agent_handle AS agentHandle,
  agent_tags_json AS agentTagsJson,
  platform_key AS platformKey,
  platform_label AS platformLabel,
  video_key AS videoKey,
  video_link AS videoLink,
  video_title AS videoTitle,
  video_username AS videoUsername,
  video_duration_seconds AS videoDurationSeconds,
  video_data_json AS videoDataJson,
  screenshot_count AS screenshotCount,
  screenshot_sheet_path AS screenshotSheetPath,
  thumbnail_path AS thumbnailPath,
  commentary_json AS commentaryJson,
  commentary_text AS commentaryText,
  provider_key AS providerKey,
  provider_response_json AS providerResponseJson,
  status,
  error
`

export class AgentMemoryStore {
  constructor({ app }) {
    this.app = app
    this.db = null
  }

  load() {
    fs.mkdirSync(this.getAssetsDir(), { recursive: true })
    this.db = new DatabaseSync(this.getDatabasePath())
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS agent_memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        screen_id INTEGER,
        agent_index INTEGER,
        agent_name TEXT,
        agent_number TEXT,
        agent_handle TEXT,
        agent_tags_json TEXT,
        platform_key TEXT NOT NULL,
        platform_label TEXT,
        video_key TEXT,
        video_link TEXT,
        video_title TEXT,
        video_username TEXT,
        video_duration_seconds REAL,
        video_data_json TEXT NOT NULL,
        screenshot_count INTEGER NOT NULL DEFAULT 0,
        screenshot_sheet_path TEXT,
        thumbnail_path TEXT,
        commentary_json TEXT,
        commentary_text TEXT,
        provider_key TEXT,
        provider_response_json TEXT,
        status TEXT NOT NULL,
        error TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_agent_memories_created_at
        ON agent_memories(created_at DESC);

      CREATE INDEX IF NOT EXISTS idx_agent_memories_video_key
        ON agent_memories(video_key);
    `)

    ensureColumn(this.db, 'agent_memories', 'agent_name', 'TEXT')
    ensureColumn(this.db, 'agent_memories', 'agent_number', 'TEXT')
    ensureColumn(this.db, 'agent_memories', 'agent_handle', 'TEXT')
    ensureColumn(this.db, 'agent_memories', 'agent_tags_json', 'TEXT')
    ensureColumn(this.db, 'agent_memories', 'thumbnail_path', 'TEXT')
  }

  close() {
    this.db?.close()
    this.db = null
  }

  insertMemory(memory) {
    this.assertLoaded()

    const now = new Date().toISOString()
    const result = this.db.prepare(`
      INSERT INTO agent_memories (
        created_at,
        updated_at,
        screen_id,
        agent_index,
        agent_name,
        agent_number,
        agent_handle,
        agent_tags_json,
        platform_key,
        platform_label,
        video_key,
        video_link,
        video_title,
        video_username,
        video_duration_seconds,
        video_data_json,
        screenshot_count,
        screenshot_sheet_path,
        thumbnail_path,
        commentary_json,
        commentary_text,
        provider_key,
        provider_response_json,
        status,
        error
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      memory.createdAt ?? now,
      now,
      memory.screenId ?? null,
      memory.agentIndex ?? null,
      memory.agentName ?? null,
      memory.agentNumber ?? null,
      memory.agentHandle ?? null,
      stringifyOptionalJson(memory.agentTags),
      memory.platformKey,
      memory.platformLabel ?? null,
      memory.videoKey ?? null,
      memory.videoLink ?? null,
      memory.videoTitle ?? null,
      memory.videoUsername ?? null,
      memory.videoDurationSeconds ?? null,
      stringifyJson(memory.videoData ?? null),
      memory.screenshotCount ?? 0,
      memory.screenshotSheetPath ?? null,
      memory.thumbnailPath ?? null,
      stringifyOptionalJson(memory.commentary),
      memory.commentaryText ?? null,
      memory.providerKey ?? null,
      stringifyOptionalJson(memory.providerResponse),
      memory.status ?? 'captured',
      memory.error ?? null
    )

    return this.getMemory(Number(result.lastInsertRowid))
  }

  updateMemory(id, patch) {
    this.assertLoaded()

    const existing = this.getMemory(id)

    if (!existing) {
      return null
    }

    const next = {
      commentaryJson: patch.commentary !== undefined ? stringifyOptionalJson(patch.commentary) : existing.commentaryJson,
      commentaryText: patch.commentaryText !== undefined ? patch.commentaryText : existing.commentaryText,
      providerKey: patch.providerKey !== undefined ? patch.providerKey : existing.providerKey,
      providerResponseJson:
        patch.providerResponse !== undefined ? stringifyOptionalJson(patch.providerResponse) : existing.providerResponseJson,
      thumbnailPath: patch.thumbnailPath !== undefined ? patch.thumbnailPath : existing.thumbnailPath,
      status: patch.status !== undefined ? patch.status : existing.status,
      error: patch.error !== undefined ? patch.error : existing.error
    }

    this.db.prepare(`
      UPDATE agent_memories
      SET
        updated_at = ?,
        commentary_json = ?,
        commentary_text = ?,
        provider_key = ?,
        provider_response_json = ?,
        thumbnail_path = ?,
        status = ?,
        error = ?
      WHERE id = ?
    `).run(
      new Date().toISOString(),
      next.commentaryJson,
      next.commentaryText,
      next.providerKey,
      next.providerResponseJson,
      next.thumbnailPath,
      next.status,
      next.error,
      id
    )

    return this.getMemory(id)
  }

  getMemory(id) {
    this.assertLoaded()

    const row = this.db.prepare(`SELECT ${SELECT_COLUMNS} FROM agent_memories WHERE id = ?`).get(id)

    return row ? normalizeMemoryRow(row) : null
  }

  listMemories({ limit = 200 } = {}) {
    this.assertLoaded()

    const normalizedLimit = Math.min(1_000, Math.max(1, Number.parseInt(limit, 10) || 200))
    const rows = this.db
      .prepare(`SELECT ${SELECT_COLUMNS} FROM agent_memories ORDER BY created_at DESC, id DESC LIMIT ?`)
      .all(normalizedLimit)

    return rows.map(normalizeMemoryRow)
  }

  createScreenshotSheetPath({ screenId, videoKey }) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const key = String(videoKey || `screen-${screenId || 'unknown'}`).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 80)

    return path.join(this.getAssetsDir(), `${timestamp}-${key}.png`)
  }

  createThumbnailPath({ screenId, videoKey }) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const key = String(videoKey || `screen-${screenId || 'unknown'}`).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 80)

    return path.join(this.getAssetsDir(), `${timestamp}-${key}-thumbnail.png`)
  }

  createAudioCapturePath({ screenId, videoKey } = {}) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const key = String(videoKey || `screen-${screenId || 'unknown'}`).replace(/[^a-z0-9_-]+/gi, '-').slice(0, 80)

    return path.join(this.getAssetsDir(), `${timestamp}-${key}.webm`)
  }

  getDatabasePath() {
    return path.join(this.app.getPath('userData'), 'agent-memory.sqlite')
  }

  getAssetsDir() {
    return path.join(this.app.getPath('userData'), 'agent-memory-assets')
  }

  isAssetPath(filePath) {
    if (!filePath) {
      return false
    }

    const assetsDir = path.resolve(this.getAssetsDir())
    const resolvedPath = path.resolve(filePath)
    const relativePath = path.relative(assetsDir, resolvedPath)

    return relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)
  }

  assertLoaded() {
    if (!this.db) {
      throw new Error('Agent memory store has not been loaded.')
    }
  }
}

function stringifyJson(value) {
  return JSON.stringify(value ?? null)
}

function stringifyOptionalJson(value) {
  return value === undefined || value === null ? null : JSON.stringify(value)
}

function parseOptionalJson(value) {
  if (!value) {
    return null
  }

  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function ensureColumn(db, tableName, columnName, definition) {
  const existingColumns = db.prepare(`PRAGMA table_info(${tableName})`).all()

  if (existingColumns.some((column) => column.name === columnName)) {
    return
  }

  db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`)
}

function normalizeMemoryRow(row) {
  const providerResponse = parseOptionalJson(row.providerResponseJson)
  const commentary =
    parseOptionalJson(row.commentaryJson) ??
    parseOptionalJson(row.commentaryText) ??
    findStructuredCommentary(providerResponse) ??
    parseOptionalJson(extractProviderText(providerResponse))

  return {
    ...row,
    agentTags: parseOptionalJson(row.agentTagsJson) ?? [],
    videoData: parseOptionalJson(row.videoDataJson),
    commentary,
    providerResponse
  }
}

function findStructuredCommentary(value, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  if (
    Object.prototype.hasOwnProperty.call(value, 'video_metadata') &&
    Object.prototype.hasOwnProperty.call(value, 'ranking_metrics') &&
    Object.prototype.hasOwnProperty.call(value, 'viral_intelligence')
  ) {
    return value
  }

  for (const [key, child] of Object.entries(value)) {
    if (PROVIDER_TEXT_IGNORED_KEYS.has(key.toLowerCase())) {
      continue
    }

    const found = findStructuredCommentary(child, visited)

    if (found) {
      return found
    }
  }

  return null
}

function extractProviderText(value, visited = new WeakSet()) {
  if (typeof value === 'string') {
    const trimmed = value.trim()

    return trimmed ? trimmed : null
  }

  if (Array.isArray(value)) {
    const parts = value.map((item) => extractProviderText(item, visited)).filter(Boolean)

    return parts.length > 0 ? parts.join('\n') : null
  }

  if (!value || typeof value !== 'object') {
    return null
  }

  if (visited.has(value)) {
    return null
  }

  visited.add(value)

  for (const key of ['debugoutput', 'answer', 'raw', 'text', 'output', 'response', 'message', 'generatedText']) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      continue
    }

    const found = extractProviderText(value[key], visited)

    if (found) {
      return found
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (PROVIDER_TEXT_IGNORED_KEYS.has(key.toLowerCase())) {
      continue
    }

    if (!child || typeof child !== 'object') {
      continue
    }

    const found = extractProviderText(child, visited)

    if (found) {
      return found
    }
  }

  return null
}

const PROVIDER_TEXT_IGNORED_KEYS = new Set([
  'parameters',
  'prompt',
  'inputimage',
  'inputall',
  'inputimages',
  'systeminstructions',
  'user_id',
  'session_id',
  'taskreference',
  'socketaccesstoken',
  'media'
])
