import Modal from './ui/Modal.jsx'

function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) {
    return '--'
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

function formatDate(value) {
  if (!value) {
    return '--'
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

function hasValue(value) {
  return value !== null && value !== undefined && value !== ''
}

function DetailRow({ label, value }) {
  if (!hasValue(value)) {
    return null
  }

  return (
    <div className="video-detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function TextSection({ label, value }) {
  if (!hasValue(value)) {
    return null
  }

  return (
    <section className="video-detail-section">
      <h4>{label}</h4>
      <p>{value}</p>
    </section>
  )
}

export function buildVideoDetailsFromData({ data, platformKey, platformLabel, sourceRows = [], sections = [], raw = null }) {
  const counts = data?.counts ?? {}
  const countText = data?.countText ?? {}

  return {
    platformKey: platformKey || data?.platform || null,
    platformLabel: platformLabel || data?.platform || 'Platform',
    title: data?.title || data?.caption || data?.link || 'Untitled video',
    caption: data?.caption || null,
    creator: data?.username || data?.author || 'Unknown creator',
    link: data?.link || data?.canonicalUrl || data?.pageUrl || '',
    durationSeconds: Number(data?.durationSeconds),
    capturedAt: data?.capturedAt || null,
    stats: [
      { label: 'Likes', value: formatCount(counts.likes, countText.likes) },
      { label: 'Comments', value: formatCount(counts.comments, countText.comments) },
      { label: 'Shares', value: formatCount(counts.shares, countText.shares) },
      counts.plays !== undefined ? { label: 'Plays', value: formatCount(counts.plays, countText.plays) } : null
    ].filter(Boolean),
    sourceRows,
    sections,
    raw: raw ?? data ?? null
  }
}

export default function VideoDetailsModal({ details, onClose }) {
  const open = Boolean(details)

  async function openVideoWindow() {
    if (!details?.link) {
      return
    }

    if (window.electronAPI?.openVideoWindow) {
      await window.electronAPI.openVideoWindow({
        url: details.link,
        platformKey: details.platformKey
      })
      return
    }

    window.open(details.link, '_blank', 'noreferrer')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Video Details"
      className="video-details-modal"
      footer={
        <>
          <button type="button" className="video-detail-secondary" onClick={onClose}>
            Close
          </button>
          <button type="button" className="video-detail-primary" onClick={openVideoWindow} disabled={!details?.link}>
            Open video
          </button>
        </>
      }
    >
      {details ? (
        <div className="video-detail-content">
          <div className="video-detail-heading">
            <span className={`video-detail-platform ${details.platformKey || ''}`}>{details.platformLabel}</span>
            <h3>{details.title}</h3>
            <p>{details.creator}</p>
          </div>

          <div className="video-detail-stats" aria-label="Video statistics">
            <DetailRow label="Duration" value={formatDuration(details.durationSeconds)} />
            {details.stats.map((item) => (
              <DetailRow key={item.label} label={item.label} value={item.value} />
            ))}
          </div>

          <div className="video-detail-grid">
            <DetailRow label="Captured" value={formatDate(details.capturedAt)} />
            <DetailRow label="Updated" value={formatDate(details.updatedAt)} />
            {details.sourceRows.map((item) => (
              <DetailRow key={item.label} label={item.label} value={item.value} />
            ))}
          </div>

          <TextSection label="Caption" value={details.caption} />
          {details.sections.map((section) => (
            <TextSection key={section.label} label={section.label} value={section.value} />
          ))}

          {details.raw ? (
            <details className="video-detail-raw">
              <summary>Raw data</summary>
              <pre>{JSON.stringify(details.raw, null, 2)}</pre>
            </details>
          ) : null}
        </div>
      ) : null}
    </Modal>
  )
}
