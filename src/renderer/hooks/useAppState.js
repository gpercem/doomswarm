import { useEffect, useState } from 'react'
import { INITIAL_APP_STATE } from '../state/appState.js'

export function useAppState() {
  const [appState, setAppState] = useState(INITIAL_APP_STATE)
  const [busyAction, setBusyAction] = useState(null)

  useEffect(() => {
    let unsubscribe
    let cancelled = false

    if (!window.electronAPI) {
      return undefined
    }

    window.electronAPI.getAppState().then((state) => {
      if (!cancelled) {
        setAppState(state)
      }
    })

    unsubscribe = window.electronAPI.onAppStateChanged(setAppState)

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [])

  async function runAction(actionKey, action) {
    if (!window.electronAPI) {
      return
    }

    setBusyAction(actionKey)

    try {
      setAppState(await action())
    } finally {
      setBusyAction(null)
    }
  }

  return { appState, busyAction, runAction }
}
