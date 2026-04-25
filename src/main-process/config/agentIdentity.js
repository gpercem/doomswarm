export const TURKISH_AGENT_NAMES = [
  'Ada',
  'Ahmet',
  'Aylin',
  'Baran',
  'Cem',
  'Cengiz',
  'Defne',
  'Deniz',
  'Derya',
  'Ece',
  'Ege',
  'Elif',
  'Emir',
  'Esra',
  'Gizem',
  'Hakan',
  'Ipek',
  'Kerem',
  'Levent',
  'Melis',
  'Mert',
  'Naz',
  'Nil',
  'Ozan',
  'Pelin',
  'Selin',
  'Sinem',
  'Taylan',
  'Yagiz',
  'Zeynep'
]

export function createAgentIdentity(existingHandles = new Set()) {
  const maxAttempts = TURKISH_AGENT_NAMES.length * 9_000

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const name = TURKISH_AGENT_NAMES[Math.floor(Math.random() * TURKISH_AGENT_NAMES.length)]
    const number = String(1_000 + Math.floor(Math.random() * 9_000))
    const handle = `${name}#${number}`

    if (!existingHandles.has(handle)) {
      return { agentName: name, agentNumber: number, agentHandle: handle }
    }
  }

  const fallbackNumber = String(1_000 + existingHandles.size).slice(-4).padStart(4, '0')
  const fallbackName = TURKISH_AGENT_NAMES[existingHandles.size % TURKISH_AGENT_NAMES.length]

  return {
    agentName: fallbackName,
    agentNumber: fallbackNumber,
    agentHandle: `${fallbackName}#${fallbackNumber}`
  }
}
