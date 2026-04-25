import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const SELECT_COLUMNS = `
  id,
  created_at AS createdAt,
  updated_at AS updatedAt,
  screen_id AS screenId,
  agent_index AS agentIndex,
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
        commentary_json,
        commentary_text,
        provider_key,
        provider_response_json,
        status,
        error
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      memory.createdAt ?? now,
      now,
      memory.screenId ?? null,
      memory.agentIndex ?? null,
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
        status = ?,
        error = ?
      WHERE id = ?
    `).run(
      new Date().toISOString(),
      next.commentaryJson,
      next.commentaryText,
      next.providerKey,
      next.providerResponseJson,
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

  getDatabasePath() {
    return path.join(this.app.getPath('userData'), 'agent-memory.sqlite')
  }

  getAssetsDir() {
    return path.join(this.app.getPath('userData'), 'agent-memory-assets')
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

function normalizeMemoryRow(row) {
  return {
    ...row,
    videoData: parseOptionalJson(row.videoDataJson),
    commentary: parseOptionalJson(row.commentaryJson),
    providerResponse: parseOptionalJson(row.providerResponseJson)
  }
}
