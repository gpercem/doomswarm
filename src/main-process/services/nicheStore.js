import fs from 'node:fs'
import path from 'node:path'

const DEFAULT_STATE = {
  sourceType: null,
  input: '',
  output: '',
  updatedAt: null,
  provider: null,
  model: null,
  grounding: null
}

export class NicheStore {
  constructor({ app }) {
    this.app = app
    this.state = { ...DEFAULT_STATE }
  }

  load() {
    try {
      const savedState = JSON.parse(fs.readFileSync(this.getStatePath(), 'utf8'))

      this.state = normalizeState(savedState)
    } catch {
      this.state = { ...DEFAULT_STATE }
      this.save()
    }
  }

  save() {
    fs.writeFileSync(this.getStatePath(), JSON.stringify(this.state, null, 2))
  }

  setAnalysis(analysis) {
    this.state = normalizeState(analysis)
    this.save()

    return this.getSnapshot()
  }

  clear() {
    this.state = { ...DEFAULT_STATE }
    this.save()

    return this.getSnapshot()
  }

  getSnapshot() {
    return structuredClone(this.state)
  }

  getStatePath() {
    return path.join(this.app.getPath('userData'), 'niche-state.json')
  }
}

function normalizeState(value) {
  return {
    sourceType: normalizeSourceType(value?.sourceType),
    input: String(value?.input ?? ''),
    output: String(value?.output ?? ''),
    updatedAt: Number.isFinite(value?.updatedAt) ? value.updatedAt : null,
    provider: value?.provider ? String(value.provider) : null,
    model: value?.model ? String(value.model) : null,
    grounding: value?.grounding ?? null
  }
}

function normalizeSourceType(sourceType) {
  const normalizedSourceType = String(sourceType ?? '').trim()

  return ['website', 'social', 'description'].includes(normalizedSourceType) ? normalizedSourceType : null
}
