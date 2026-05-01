import { clipboard, ipcRenderer } from 'electron'

export const electronApi = {
  getAppState: () => ipcRenderer.invoke('get-app-state'),
  startLogin: (platform) => ipcRenderer.invoke('start-login', platform),
  confirmLogin: (platform) => ipcRenderer.invoke('confirm-login', platform),
  addView: (platform) => ipcRenderer.invoke('add-view', platform),
  setFocusedScreen: (payload) => ipcRenderer.invoke('set-focused-screen', payload),
  pauseAgent: (screenId) => ipcRenderer.invoke('pause-agent', screenId),
  resumeAgent: (screenId) => ipcRenderer.invoke('resume-agent', screenId),
  retireAgent: (screenId) => ipcRenderer.invoke('retire-agent', screenId),
  grabVideoData: () => ipcRenderer.invoke('grab-video-data'),
  openVideoWindow: (payload) => ipcRenderer.invoke('open-video-window', payload),
  listAgentMemories: (options) => ipcRenderer.invoke('list-agent-memories', options),
  getAgentMemoryThumbnail: (memoryId) => ipcRenderer.invoke('get-agent-memory-thumbnail', memoryId),
  analyzeScreenMemory: (screenId, options) => ipcRenderer.invoke('analyze-screen-memory', screenId, options),
  setAiFeatureProvider: (featureKey, providerKey) => ipcRenderer.invoke('set-ai-feature-provider', featureKey, providerKey),
  setAiFeatureModel: (featureKey, modelKey) => ipcRenderer.invoke('set-ai-feature-model', featureKey, modelKey),
  setAiProviderApiKey: (providerKey, apiKey) => ipcRenderer.invoke('set-ai-provider-api-key', providerKey, apiKey),
  clearAiProviderApiKey: (providerKey) => ipcRenderer.invoke('clear-ai-provider-api-key', providerKey),
  testAiFeature: (featureKey) => ipcRenderer.invoke('test-ai-feature', featureKey),
  setLikeSimilarVideosToNiche: (enabled) => ipcRenderer.invoke('set-like-similar-videos-to-niche', enabled),
  setUseSoundRecording: (enabled) => ipcRenderer.invoke('set-use-sound-recording', enabled),
  generateUserNiche: (payload) => ipcRenderer.invoke('generate-user-niche', payload),
  clearUserNiche: () => ipcRenderer.invoke('clear-user-niche'),
  copyText: (text) => clipboard.writeText(text),
  getAiTaskDetail: (providerKey, taskReference) => ipcRenderer.invoke('ai-task-detail', providerKey, taskReference),
  cancelAiTask: (providerKey, taskReference) => ipcRenderer.invoke('ai-cancel-task', providerKey, taskReference),
  killAiTask: (providerKey, taskReference) => ipcRenderer.invoke('ai-kill-task', providerKey, taskReference),
  getAiDebugImageDataUrl: (requestId, imageId) => ipcRenderer.invoke('ai-debug-image-data-url', requestId, imageId),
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
  },
}
