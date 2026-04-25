import fs from 'node:fs'
import path from 'node:path'

export class PlatformStateStore {
  constructor({ app, platforms }) {
    this.app = app
    this.platforms = platforms
    this.state = this.createDefaultState()
  }

  load() {
    try {
      const savedState = JSON.parse(fs.readFileSync(this.getStatePath(), 'utf8'))

      this.state = Object.fromEntries(
        Object.keys(this.platforms).map((platformKey) => [
          platformKey,
          { loggedIn: Boolean(savedState[platformKey]?.loggedIn) }
        ])
      )
    } catch {
      this.save()
    }
  }

  save() {
    fs.writeFileSync(this.getStatePath(), JSON.stringify(this.state, null, 2))
  }

  isLoggedIn(platformKey) {
    this.assertPlatform(platformKey)

    return this.state[platformKey].loggedIn
  }

  markLoggedIn(platformKey) {
    this.assertPlatform(platformKey)
    this.state[platformKey].loggedIn = true
    this.save()
  }

  getSnapshot() {
    return structuredClone(this.state)
  }

  getStatePath() {
    return path.join(this.app.getPath('userData'), 'platform-state.json')
  }

  createDefaultState() {
    return Object.fromEntries(Object.keys(this.platforms).map((platformKey) => [platformKey, { loggedIn: false }]))
  }

  assertPlatform(platformKey) {
    if (!this.platforms[platformKey]) {
      throw new Error(`Unknown platform: ${platformKey}`)
    }
  }
}
