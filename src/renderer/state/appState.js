export const PLATFORM_ORDER = ['youtube', 'instagram']

export const INITIAL_APP_STATE = {
  activeLoginPlatform: null,
  focusedScreenId: null,
  totalScreens: 0,
  screens: [],
  platforms: {
    youtube: { label: 'YouTube', screenLabel: 'Shorts', loggedIn: false, count: 0 },
    instagram: { label: 'Instagram', screenLabel: 'Reels', loggedIn: false, count: 0 }
  }
}
