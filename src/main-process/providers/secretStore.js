import { safeStorage } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

const PROVIDER_ENV_KEYS = {
  wiro: ['WIRO_API_KEY'],
  gemini: ['GEMINI_API_KEY', 'GOOGLE_GEMINI_API_KEY']
}

export class AiSecretStore {
  constructor({ app }) {
    this.app = app
    this.state = {
      providers: {}
    }
  }

  load() {
    try {
      this.state = normalizeState(JSON.parse(fs.readFileSync(this.getStatePath(), 'utf8')))
    } catch {
      this.state = { providers: {} }
      this.save()
    }
  }

  save() {
    fs.writeFileSync(this.getStatePath(), JSON.stringify(this.state, null, 2))
  }

  setApiKey(providerKey, apiKey) {
    const normalizedProviderKey = normalizeProviderKey(providerKey)
    const normalizedApiKey = String(apiKey ?? '').trim()

    if (!normalizedApiKey) {
      throw new Error('Paste an API key before saving.')
    }

    this.state = {
      ...this.state,
      providers: {
        ...this.state.providers,
        [normalizedProviderKey]: encryptSecret(normalizedApiKey)
      }
    }
    this.save()

    return this.getProviderStatus(normalizedProviderKey)
  }

  clearApiKey(providerKey) {
    const normalizedProviderKey = normalizeProviderKey(providerKey)
    const nextProviders = { ...this.state.providers }

    delete nextProviders[normalizedProviderKey]
    this.state = {
      ...this.state,
      providers: nextProviders
    }
    this.save()

    return this.getProviderStatus(normalizedProviderKey)
  }

  getApiKey(providerKey) {
    const normalizedProviderKey = normalizeProviderKey(providerKey)
    const storedSecret = this.state.providers[normalizedProviderKey]
    const decryptedSecret = storedSecret ? decryptSecret(storedSecret) : ''

    return decryptedSecret || getEnvApiKey(normalizedProviderKey)
  }

  getProviderStatus(providerKey) {
    const normalizedProviderKey = normalizeProviderKey(providerKey)
    const storedSecret = this.state.providers[normalizedProviderKey]
    const envKey = getConfiguredEnvKey(normalizedProviderKey)

    return {
      configured: Boolean(storedSecret || envKey),
      source: storedSecret ? 'stored' : envKey ? 'env' : null,
      envKeys: PROVIDER_ENV_KEYS[normalizedProviderKey] ?? [],
      encrypted: Boolean(storedSecret?.encrypted)
    }
  }

  getSnapshot() {
    return {
      providers: Object.fromEntries(
        Object.keys(PROVIDER_ENV_KEYS).map((providerKey) => [providerKey, this.getProviderStatus(providerKey)])
      )
    }
  }

  getStatePath() {
    return path.join(this.app.getPath('userData'), 'ai-secrets-state.json')
  }
}

function normalizeState(value) {
  return {
    providers:
      value?.providers && typeof value.providers === 'object' && !Array.isArray(value.providers)
        ? value.providers
        : {}
  }
}

function normalizeProviderKey(providerKey) {
  const normalizedProviderKey = String(providerKey ?? '').trim()

  if (!normalizedProviderKey) {
    throw new Error('Provider is required.')
  }

  return normalizedProviderKey
}

function encryptSecret(secret) {
  if (safeStorage.isEncryptionAvailable()) {
    return {
      encrypted: true,
      value: safeStorage.encryptString(secret).toString('base64')
    }
  }

  return {
    encrypted: false,
    value: Buffer.from(secret, 'utf8').toString('base64')
  }
}

function decryptSecret(secret) {
  try {
    if (secret?.encrypted) {
      return safeStorage.decryptString(Buffer.from(secret.value, 'base64'))
    }

    return Buffer.from(String(secret?.value ?? ''), 'base64').toString('utf8')
  } catch {
    return ''
  }
}

function getEnvApiKey(providerKey) {
  const envKey = getConfiguredEnvKey(providerKey)

  return envKey ? process.env[envKey] : ''
}

function getConfiguredEnvKey(providerKey) {
  return (PROVIDER_ENV_KEYS[providerKey] ?? []).find((envKey) => process.env[envKey])
}
