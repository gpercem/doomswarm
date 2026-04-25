import { useState } from 'react'

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return 'Duration --'
  }

  const totalSeconds = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = String(totalSeconds % 60).padStart(2, '0')

  return `${minutes}:${remainingSeconds}`
}

function formatCount(value, fallback) {
  if (fallback) {
    return fallback
  }

  if (!Number.isFinite(value)) {
    return '--'
  }

  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

function getDisplayTitle(data) {
  return data?.title || data?.caption || data?.link || 'Waiting for video data'
}

function getCopyPayload(screen) {
  return {
    copiedAt: new Date().toISOString(),
    screen: {
      id: screen.id,
      index: screen.index,
      agentName: screen.agentName,
      agentNumber: screen.agentNumber,
      agentHandle: screen.agentHandle,
      platformKey: screen.platformKey,
      label: screen.label,
      screenLabel: screen.screenLabel
    },
    videoData: screen.videoData ?? null,
    error: screen.videoDataError ?? null
  }
}

export default function ScreenDataPanels({ screens }) {
  return (
    <section className="screen-data-layer" aria-label="Current video data">
      {screens.map((screen) => (
        <article
          className={`screen-data-panel ${screen.platformKey}`}
          key={screen.id}
          style={{
            left: `${screen.dataBounds?.x ?? 0}px`,
            top: `${screen.dataBounds?.y ?? 0}px`,
            width: `${screen.dataBounds?.width ?? 0}px`,
            height: `${screen.dataBounds?.height ?? 0}px`
          }}
        >
          <ScreenDataPanel screen={screen} />
        </article>
      ))}
    </section>
  )
}

function ScreenDataPanel({ screen }) {
  const data = screen.videoData
  const [copyState, setCopyState] = useState('Copy')

  async function copyVideoData() {
    const text = JSON.stringify(getCopyPayload(screen), null, 2)

    try {
      if (window.electronAPI?.copyText) {
        window.electronAPI.copyText(text)
      } else {
        await navigator.clipboard.writeText(text)
      }

      setCopyState('Copied')
      window.setTimeout(() => setCopyState('Copy'), 1_200)
    } catch (error) {
      setCopyState('Failed')
      window.setTimeout(() => setCopyState('Copy'), 1_500)
    }
  }

  if (screen.videoDataError) {
    return (
      <>
        <div className="screen-data-heading">
          <span>{screen.label}</span>
          <div className="screen-data-actions">
            <span>Data error</span>
            <button className="screen-data-copy" type="button" onClick={copyVideoData}>
              {copyState}
            </button>
          </div>
        </div>
        <p className="screen-data-title">{screen.videoDataError}</p>
      </>
    )
  }

  return (
    <>
      <div className="screen-data-heading">
        <span>{screen.label}</span>
        <div className="screen-data-actions">
          <span>{formatDuration(data?.durationSeconds)}</span>
          <button className="screen-data-copy" type="button" onClick={copyVideoData}>
            {copyState}
          </button>
        </div>
      </div>
      <p className="screen-data-title">{getDisplayTitle(data)}</p>
      <div className="screen-data-meta">
        <span>{data?.username || 'Unknown user'}</span>
        <a href={data?.link || '#'} rel="noreferrer" target="_blank" title={data?.link || ''}>
          Link
        </a>
      </div>
      <div className="screen-data-counts">
        <span>Likes {formatCount(data?.counts?.likes, data?.countText?.likes)}</span>
        <span>Comments {formatCount(data?.counts?.comments, data?.countText?.comments)}</span>
        <span>Shares {formatCount(data?.counts?.shares, data?.countText?.shares)}</span>
        {data?.counts?.plays !== undefined ? (
          <span>Plays {formatCount(data?.counts?.plays, data?.countText?.plays)}</span>
        ) : null}
      </div>
    </>
  )
}
