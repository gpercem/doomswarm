export const PLATFORM_ORDER = ['youtube', 'instagram']

export const PLATFORMS = {
  youtube: {
    label: 'YouTube',
    screenLabel: 'Shorts',
    partition: 'persist:youtube',
    loginUrl: 'https://www.youtube.com',
    viewUrl: 'https://www.youtube.com/shorts',
    shortcutKey: 'y',
    shortcutLabel: 'CommandOrControl+Shift+Y'
  },
  instagram: {
    label: 'Instagram',
    screenLabel: 'Reels',
    partition: 'persist:instagram',
    loginUrl: 'https://www.instagram.com',
    viewUrl: 'https://www.instagram.com/reels/',
    shortcutKey: 'g',
    shortcutLabel: 'CommandOrControl+Shift+G'
  }
}

export const MOBILE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

export function getPlatform(platformKey) {
  const platform = PLATFORMS[platformKey]

  if (!platform) {
    throw new Error(`Unknown platform: ${platformKey}`)
  }

  return platform
}
