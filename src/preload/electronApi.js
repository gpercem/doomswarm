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
  setLlmModel: (modelKey) => ipcRenderer.invoke('set-llm-model', modelKey),
  setLikeSimilarVideosToNiche: (enabled) => ipcRenderer.invoke('set-like-similar-videos-to-niche', enabled),
  setUseSoundRecording: (enabled) => ipcRenderer.invoke('set-use-sound-recording', enabled),
  generateUserNiche: (payload) => ipcRenderer.invoke('generate-user-niche', payload),
  clearUserNiche: () => ipcRenderer.invoke('clear-user-niche'),
  runCreationTool: (payload) => ipcRenderer.invoke('run-creation-tool', payload),
  enqueueCreationTool: (payload) => ipcRenderer.invoke('enqueue-creation-tool', payload),
  listCreationJobs: () => ipcRenderer.invoke('list-creation-jobs'),
  clearCreationJobs: () => ipcRenderer.invoke('clear-creation-jobs'),
  copyText: (text) => clipboard.writeText(text),
  runWiroText: (prompt, options) => ipcRenderer.invoke('wiro-run-text', prompt, options),
  runWiroImage: (request) => ipcRenderer.invoke('wiro-run-image', request),
  getWiroTaskDetail: (taskReference) => ipcRenderer.invoke('wiro-task-detail', taskReference),
  cancelWiroTask: (taskReference) => ipcRenderer.invoke('wiro-cancel-task', taskReference),
  killWiroTask: (taskReference) => ipcRenderer.invoke('wiro-kill-task', taskReference),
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
  onCreationQueueChanged: (callback) => {
    const listener = (_event, jobs) => callback(jobs)

    ipcRenderer.on('creation-queue-changed', listener)

    return () => {
      ipcRenderer.removeListener('creation-queue-changed', listener)
    }
  }
}
