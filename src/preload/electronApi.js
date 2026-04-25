import { clipboard, ipcRenderer } from 'electron'

export const electronApi = {
  getAppState: () => ipcRenderer.invoke('get-app-state'),
  startLogin: (platform) => ipcRenderer.invoke('start-login', platform),
  confirmLogin: (platform) => ipcRenderer.invoke('confirm-login', platform),
  addView: (platform) => ipcRenderer.invoke('add-view', platform),
  setFocusedScreen: (payload) => ipcRenderer.invoke('set-focused-screen', payload),
  grabVideoData: () => ipcRenderer.invoke('grab-video-data'),
  copyText: (text) => clipboard.writeText(text),
  runWiroText: (prompt, options) => ipcRenderer.invoke('wiro-run-text', prompt, options),
  runWiroImage: (request) => ipcRenderer.invoke('wiro-run-image', request),
  getWiroTaskDetail: (taskReference) => ipcRenderer.invoke('wiro-task-detail', taskReference),
  cancelWiroTask: (taskReference) => ipcRenderer.invoke('wiro-cancel-task', taskReference),
  killWiroTask: (taskReference) => ipcRenderer.invoke('wiro-kill-task', taskReference),
  onAppStateChanged: (callback) => {
    const listener = (_event, state) => callback(state)

    ipcRenderer.on('app-state-changed', listener)

    return () => {
      ipcRenderer.removeListener('app-state-changed', listener)
    }
  },
  onAgentScrolled: (callback) => {
    const listener = (_event, payload) => callback(payload)

    ipcRenderer.on('agent-scrolled', listener)

    return () => {
      ipcRenderer.removeListener('agent-scrolled', listener)
    }
  }
}
