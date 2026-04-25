import { Menu } from 'electron'
import { PLATFORM_ORDER, PLATFORMS } from '../config/platforms.js'

export function createAppMenu(browserViewManager) {
  const platformItems = PLATFORM_ORDER.map((platformKey) => {
    const platform = PLATFORMS[platformKey]

    return {
      label: `Add ${platform.label} ${platform.screenLabel} screen`,
      accelerator: platform.shortcutLabel,
      click: () => {
        browserViewManager.addPlatformView(platformKey)
      }
    }
  })

  const menu = Menu.buildFromTemplate([
    {
      label: 'Screens',
      submenu: [
        ...platformItems,
        { type: 'separator' },
        {
          label: 'Reload all screens',
          accelerator: 'CommandOrControl+R',
          click: () => {
            browserViewManager.reloadAllViews()
          }
        },
        {
          label: 'Log current video data',
          accelerator: 'CommandOrControl+Shift+D',
          click: async () => {
            console.log(JSON.stringify(await browserViewManager.grabVideoData(), null, 2))
          }
        }
      ]
    },
    {
      role: 'viewMenu'
    }
  ])

  Menu.setApplicationMenu(menu)
}
