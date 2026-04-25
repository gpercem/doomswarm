const avatarModules = import.meta.glob('/images/avatars/*.{png,jpg,jpeg,webp,gif,svg,PNG,JPG,JPEG,WEBP,GIF,SVG}', {
  eager: true,
  query: '?url',
  import: 'default'
})

export const AVATAR_URLS = Object.entries(avatarModules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url)

const assignedAvatarUrls = new Map()
let avatarDeck = []

function shuffleAvatarUrls() {
  const shuffled = [...AVATAR_URLS]

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))
    const currentUrl = shuffled[index]
    shuffled[index] = shuffled[randomIndex]
    shuffled[randomIndex] = currentUrl
  }

  return shuffled
}

export function pickAvatarUrl(seed) {
  if (AVATAR_URLS.length === 0) {
    return null
  }

  const assignmentKey = String(seed ?? assignedAvatarUrls.size)

  if (assignedAvatarUrls.has(assignmentKey)) {
    return assignedAvatarUrls.get(assignmentKey)
  }

  if (avatarDeck.length === 0) {
    avatarDeck = shuffleAvatarUrls()
  }

  const avatarUrl = avatarDeck.pop()

  assignedAvatarUrls.set(assignmentKey, avatarUrl)

  return avatarUrl
}
