import 'dotenv/config'
import { startApp } from './src/main-process/app.js'

startApp().catch((error) => {
  console.error('Failed to start Doomswarm:', error)
})
