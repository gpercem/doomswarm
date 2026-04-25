const avatarModules = import.meta.glob('/images/avatars/*.{png,jpg,jpeg,webp,gif,svg,PNG,JPG,JPEG,WEBP,GIF,SVG}', {
  eager: true,
  query: '?url',
  import: 'default'
})

export const AVATAR_URLS = Object.entries(avatarModules)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url)

export function pickAvatarUrl(seed) {
  if (AVATAR_URLS.length === 0) {
    return null
  }

  const numericSeed = Number(seed) || 0
  const hash = ((numericSeed + 1) * 2654435761) >>> 0

  return AVATAR_URLS[hash % AVATAR_URLS.length]
}
