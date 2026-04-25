import { contextBridge } from 'electron'
import { electronApi } from './src/preload/electronApi.js'

contextBridge.exposeInMainWorld('electronAPI', electronApi)
