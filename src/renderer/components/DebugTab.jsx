import { useEffect, useMemo, useState } from 'react'

function formatDateTime(value) {
  if (!value) {
    return '--'
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(new Date(value))
}

function getRequestTitle(request) {
  const promptStart = String(request.prompt ?? '').split('\n').find(Boolean)

  return promptStart?.slice(0, 96) || `${request.provider || 'AI'} request`
}

function getStatusLabel(status) {
  if (status === 'failed') {
    return 'Failed'
  }

  if (status === 'received') {
    return 'Received'
  }

  return 'Pending'
}

function stringifyJson(value) {
  return JSON.stringify(value ?? null, null, 2)
}

function collectImageUrls(value, urls = new Set(), visited = new WeakSet()) {
  if (!value) {
    return urls
  }

  if (typeof value === 'string') {
    if (isImageUrl(value)) {
      urls.add(value)
    }

    return urls
  }

  if (typeof value !== 'object') {
    return urls
  }

  if (visited.has(value)) {
    return urls
  }

  visited.add(value)

  const url = value.url ?? value.uri ?? value.outputUrl
  const contentType = String(value.contenttype ?? value.contentType ?? value.mimeType ?? '').toLowerCase()

  if (typeof url === 'string' && (contentType.startsWith('image/') || isImageUrl(url))) {
    urls.add(url)
  }

  for (const child of Object.values(value)) {
    collectImageUrls(child, urls, visited)
  }

  return urls
}

function isImageUrl(value) {
  return /^data:image\//i.test(value) || /^https?:\/\/.+\.(?:apng|avif|gif|jpe?g|png|webp)(?:[?#].*)?$/i.test(value)
}

function JsonViewer({ value }) {
  return <pre className="debug-json-viewer">{stringifyJson(value)}</pre>
}

function DebugImage({ requestId, image }) {
  const [src, setSrc] = useState(image?.url ?? null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false

    setError(null)

    if (!image) {
      setSrc(null)
      return undefined
    }

    if (image.url) {
      setSrc(image.url)
      return undefined
    }

    setSrc(null)
    window.electronAPI
      ?.getAiDebugImageDataUrl(requestId, image.id)
      .then((dataUrl) => {
        if (!cancelled) {
          setSrc(dataUrl)
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(loadError.message)
        }
      })

    return () => {
      cancelled = true
    }
  }, [image, requestId])

  return (
    <figure className="debug-image-tile">
      {src ? <img src={src} alt={image.label || 'AI request input'} /> : <div className="debug-image-missing">No preview</div>}
      <figcaption>{error || image.label || image.path || image.url}</figcaption>
    </figure>
  )
}

function OutputImageTile({ url, index }) {
  return (
    <figure className="debug-image-tile">
      <img src={url} alt={`AI response image ${index + 1}`} />
      <figcaption>{url}</figcaption>
    </figure>
  )
}

export default function DebugTab({ requests = [] }) {
  const [selectedId, setSelectedId] = useState(null)
  const [copyState, setCopyState] = useState('Copy JSON')
  const sortedRequests = useMemo(() => requests ?? [], [requests])
  const selectedRequest = sortedRequests.find((request) => request.id === selectedId) ?? sortedRequests[0] ?? null
  const receivedPayload = selectedRequest
    ? {
        taskReference: selectedRequest.taskReference,
        response: selectedRequest.response,
        taskDetails: selectedRequest.taskDetails,
        error: selectedRequest.error
      }
    : null
  const outputImageUrls = selectedRequest ? [...collectImageUrls(receivedPayload)] : []

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.setFocusedScreen({ screenId: null })
    }
  }, [])

  useEffect(() => {
    if (!selectedRequest && sortedRequests[0]) {
      setSelectedId(sortedRequests[0].id)
    }
  }, [selectedRequest, sortedRequests])

  async function copyReceivedJson() {
    if (!selectedRequest) {
      return
    }

    try {
      const text = stringifyJson(receivedPayload)

      if (window.electronAPI?.copyText) {
        window.electronAPI.copyText(text)
      } else {
        await navigator.clipboard.writeText(text)
      }

      setCopyState('Copied')
      window.setTimeout(() => setCopyState('Copy JSON'), 1_200)
    } catch {
      setCopyState('Failed')
    }
  }

  return (
    <section className="debug-tab">
      {sortedRequests.length === 0 ? (
        <div className="debug-empty">
          <div className="debug-empty-icon" aria-hidden="true">DBG</div>
          <h1>Debug</h1>
          <p>AI request records will appear here when the app sends a Wiro request.</p>
        </div>
      ) : (
        <div className="debug-shell">
          <aside className="debug-request-list">
            <div className="debug-list-header">
              <h1>Debug</h1>
              <p>{sortedRequests.length} AI requests</p>
            </div>
            <div className="debug-list-items">
              {sortedRequests.map((request) => (
                <button
                  key={request.id}
                  type="button"
                  className={`debug-request-item${selectedRequest?.id === request.id ? ' active' : ''}`}
                  onClick={() => setSelectedId(request.id)}
                >
                  <span className={`debug-request-status ${request.status}`}>{getStatusLabel(request.status)}</span>
                  <span className="debug-request-title">{getRequestTitle(request)}</span>
                  <span className="debug-request-meta">
                    {request.provider} / {request.kind} / {formatDateTime(request.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <article className="debug-detail">
            <header className="debug-detail-header">
              <div>
                <h1>Request #{selectedRequest.id}</h1>
                <p>{formatDateTime(selectedRequest.updatedAt)}</p>
              </div>
              <button type="button" className="memory-copy" onClick={copyReceivedJson}>
                {copyState}
              </button>
            </header>

            <div className="debug-grid">
              <section className="debug-panel debug-prompt-panel">
                <h2>Prompt</h2>
                <pre className="debug-prompt-viewer">{selectedRequest.prompt}</pre>
              </section>

              <section className="debug-panel">
                <h2>Input Images</h2>
                {selectedRequest.inputImages.length ? (
                  <div className="debug-image-grid">
                    {selectedRequest.inputImages.map((image) => (
                      <DebugImage key={image.id} requestId={selectedRequest.id} image={image} />
                    ))}
                  </div>
                ) : (
                  <div className="debug-panel-empty">None</div>
                )}
              </section>

              <section className="debug-panel">
                <h2>Options</h2>
                <JsonViewer value={selectedRequest.options} />
              </section>

              <section className="debug-panel debug-json-panel">
                <h2>Received JSON</h2>
                <JsonViewer value={receivedPayload} />
              </section>

              <section className="debug-panel">
                <h2>Received Images</h2>
                {outputImageUrls.length ? (
                  <div className="debug-image-grid">
                    {outputImageUrls.map((url, index) => (
                      <OutputImageTile key={url} url={url} index={index} />
                    ))}
                  </div>
                ) : (
                  <div className="debug-panel-empty">None</div>
                )}
              </section>
            </div>
          </article>
        </div>
      )}
    </section>
  )
}
