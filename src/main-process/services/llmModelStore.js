import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_WIRO_MODEL_KEY, listWiroModels, normalizeWiroModelKey } from '../config/wiroModels.js'

export class LlmModelStore {
  constructor({ app }) {
    this.app = app
    this.selectedModelKey = DEFAULT_WIRO_MODEL_KEY
  }

  load() {
    try {
      const savedState = JSON.parse(fs.readFileSync(this.getStatePath(), 'utf8'))

      this.selectedModelKey = normalizeWiroModelKey(savedState.selectedModelKey)
    } catch {
      this.selectedModelKey = DEFAULT_WIRO_MODEL_KEY
      this.save()
    }
  }

  save() {
    fs.writeFileSync(
      this.getStatePath(),
      JSON.stringify(
        {
          selectedModelKey: this.selectedModelKey
        },
        null,
        2
      )
    )
  }

  setSelectedModelKey(modelKey) {
    this.selectedModelKey = normalizeWiroModelKey(modelKey)
    this.save()

    return this.getSnapshot()
  }

  getSelectedModelKey() {
    return this.selectedModelKey
  }

  getSnapshot() {
    return {
      selectedModelKey: this.selectedModelKey,
      models: listWiroModels()
    }
  }

  getStatePath() {
    return path.join(this.app.getPath('userData'), 'llm-model-state.json')
  }
}
