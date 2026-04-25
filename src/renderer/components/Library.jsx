import { useEffect, useMemo, useState } from 'react'

const METRIC_DEFINITIONS = [
  { key: 'hook_efficiency', label: 'Hook' },
  { key: 'retention_potential', label: 'Retention' },
  { key: 'creativity', label: 'Creative' },
  { key: 'production_quality', label: 'Quality' },
  { key: 'trend_alignment', label: 'Trend' }
]

const NICHE_MODES = [
  { key: 'website', label: 'Enter your website', placeholder: 'https://your-site.com' },
  { key: 'social', label: 'Enter your social media link', placeholder: 'https://instagram.com/yourname' },
  { key: 'description', label: 'Describe yourself', placeholder: 'What do you make, sell, teach, or post about?' }
]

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

function formatMetric(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number.toFixed(1) : '--'
}

function formatDuration(value) {
  const seconds = Number(value)

  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '--'
  }

  const rounded = Math.round(seconds)
  const minutes = Math.floor(rounded / 60)
  const remainder = rounded % 60

  return minutes > 0 ? `${minutes}:${String(remainder).padStart(2, '0')}` : `${remainder}s`
}

function getMemoryTitle(memory) {
  return memory.videoTitle || memory.videoData?.title || memory.videoData?.caption || memory.videoLink || 'Untitled video'
}

function getCreator(memory) {
  return memory.videoUsername || memory.videoData?.username || memory.videoData?.author || 'Unknown creator'
}

function getSummary(memory) {
  return memory.commentary?.video_metadata?.summary || memory.commentaryText || memory.error || 'Analysis pending'
}

function getNiche(memory) {
  return memory.commentary?.video_metadata?.niche || 'Uncategorized'
}

function getNicheSimilarity(memory) {
  const value = Number(memory.commentary?.niche_similarity?.score ?? memory.commentary?.nicheSimilarity?.score)

  return Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : null
}

function getNicheSimilarityReason(memory) {
  return memory.commentary?.niche_similarity?.rationale || memory.commentary?.niche_similarity?.useful_content_angle || ''
}

function getTone(memory) {
  return memory.commentary?.video_metadata?.tone || '--'
}

function getPrimaryHook(memory) {
  return memory.commentary?.viral_intelligence?.primary_hook || '--'
}

function getReplicationIdea(memory) {
  return memory.commentary?.viral_intelligence?.replication_idea || '--'
}

function getMetrics(memory) {
  return memory.commentary?.ranking_metrics || null
}

function getMetricValue(memory, key) {
  const value = Number(getMetrics(memory)?.[key])
  return Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : null
}

function getOverallScore(memory) {
  const values = METRIC_DEFINITIONS.map((metric) => getMetricValue(memory, metric.key)).filter((value) => value !== null)

  if (values.length === 0) {
    return null
  }

  return values.reduce((total, value) => total + value, 0) / values.length
}

function getStatusLabel(status) {
  if (status === 'complete') {
    return 'Complete'
  }

  if (status === 'analysis_failed') {
    return 'Analysis failed'
  }

  if (status === 'analyzing') {
    return 'Analyzing'
  }

  return 'Captured'
}

function getStatusClass(status) {
  return status || 'captured'
}

function getPlatformLabel(memory) {
  return memory.platformLabel || memory.platformKey || 'Platform'
}

function matchesSearch(memory, searchTerm) {
  if (!searchTerm) {
    return true
  }

  const haystack = [
    getMemoryTitle(memory),
    getCreator(memory),
    getSummary(memory),
    getNiche(memory),
    getNicheSimilarityReason(memory),
    getPrimaryHook(memory),
    getReplicationIdea(memory),
    getPlatformLabel(memory)
  ]
    .join(' ')
    .toLowerCase()

  return haystack.includes(searchTerm)
}

function MetricPill({ label, value }) {
  const width = value === null ? 0 : value * 10

  return (
    <div className="memory-metric-pill">
      <div className="memory-metric-topline">
        <span>{label}</span>
        <strong>{value === null ? '--' : formatMetric(value)}</strong>
      </div>
      <div className="memory-metric-bar" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}

function MemoryMetrics({ memory, compact = false }) {
  const score = getOverallScore(memory)
  const metrics = compact ? METRIC_DEFINITIONS.slice(0, 3) : METRIC_DEFINITIONS

  return (
    <div className={compact ? 'memory-metrics compact' : 'memory-metrics'}>
      <div className="memory-score">
        <span>Score</span>
        <strong>{score === null ? '--' : formatMetric(score)}</strong>
      </div>
      <div className="memory-metric-list">
        {metrics.map((metric) => (
          <MetricPill key={metric.key} label={metric.label} value={getMetricValue(memory, metric.key)} />
        ))}
      </div>
    </div>
  )
}

function SimilarityMeter({ memory }) {
  const score = getNicheSimilarity(memory)
  const width = score === null ? 0 : score * 10
  const reason = getNicheSimilarityReason(memory)

  return (
    <div className="memory-similarity" title={reason}>
      <div className="memory-similarity-topline">
        <span>Similarity</span>
        <strong>{score === null ? '--' : formatMetric(score)}</strong>
      </div>
      <div className="memory-similarity-bar" aria-hidden="true">
        <span style={{ width: `${width}%` }} />
      </div>
      {reason ? <div className="memory-similarity-reason">{reason}</div> : null}
    </div>
  )
}

function NicheBox({ userNiche }) {
  const [mode, setMode] = useState('website')
  const [inputValue, setInputValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selectedMode = NICHE_MODES.find((candidate) => candidate.key === mode) ?? NICHE_MODES[0]
  const hasNiche = Boolean(userNiche?.output)

  useEffect(() => {
    if (userNiche?.sourceType) {
      setMode(userNiche.sourceType)
    }
  }, [userNiche?.sourceType])

  async function generateNiche(event) {
    event.preventDefault()

    if (!window.electronAPI || busy) {
      return
    }

    setBusy(true)
    setError('')

    try {
      await window.electronAPI.generateUserNiche({
        sourceType: mode,
        value: inputValue
      })
      setInputValue('')
    } catch (caughtError) {
      setError(caughtError.message || 'Could not generate the niche.')
    } finally {
      setBusy(false)
    }
  }

  async function clearNiche() {
    if (!window.electronAPI || busy) {
      return
    }

    setBusy(true)
    setError('')

    try {
      await window.electronAPI.clearUserNiche()
    } catch (caughtError) {
      setError(caughtError.message || 'Could not remove the niche.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="niche-box" aria-labelledby="niche-box-title">
      <div className="niche-box-header">
        <div>
          <h2 id="niche-box-title">What's Your Niche?</h2>
          <p>Gemini uses web search for links and stores the result for later agent work.</p>
        </div>
        {hasNiche ? (
          <button type="button" className="niche-remove" onClick={clearNiche} disabled={busy}>
            Remove
          </button>
        ) : null}
      </div>

      <form className="niche-form" onSubmit={generateNiche}>
        <div className="niche-mode-toggle" aria-label="Niche input type">
          {NICHE_MODES.map((candidate) => (
            <button
              key={candidate.key}
              type="button"
              className={mode === candidate.key ? 'active' : ''}
              onClick={() => setMode(candidate.key)}
              disabled={busy}
            >
              {candidate.label}
            </button>
          ))}
        </div>
        {mode === 'description' ? (
          <textarea
            className="niche-textarea ds-input"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder={selectedMode.placeholder}
            disabled={busy}
          />
        ) : (
          <input
            className="niche-input ds-input"
            type="text"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder={selectedMode.placeholder}
            disabled={busy}
          />
        )}
        <button type="submit" className="niche-submit" disabled={busy || !inputValue.trim()}>
          {busy ? 'Finding niche...' : 'Find niche'}
        </button>
      </form>

      {error ? <div className="niche-error">{error}</div> : null}
      {hasNiche ? <div className="niche-output">{userNiche.output}</div> : null}
    </section>
  )
}

export default function Library({ memories = [], userNiche = null }) {
  const [copyStateById, setCopyStateById] = useState({})
  const [viewMode, setViewMode] = useState('simple')
  const [searchQuery, setSearchQuery] = useState('')
  const sortedMemories = useMemo(() => memories ?? [], [memories])
  const searchTerm = searchQuery.trim().toLowerCase()
  const filteredMemories = useMemo(
    () => sortedMemories.filter((memory) => matchesSearch(memory, searchTerm)),
    [sortedMemories, searchTerm]
  )
  const libraryStats = useMemo(() => {
    const completed = sortedMemories.filter((memory) => memory.status === 'complete').length
    const totalShots = sortedMemories.reduce((total, memory) => total + (Number(memory.screenshotCount) || 0), 0)
    const scored = sortedMemories.map(getOverallScore).filter((score) => score !== null)
    const averageScore = scored.length > 0 ? scored.reduce((total, score) => total + score, 0) / scored.length : null

    return {
      total: sortedMemories.length,
      completed,
      totalShots,
      averageScore
    }
  }, [sortedMemories])

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.setFocusedScreen({ screenId: null })
    }
  }, [])

  async function copyMemory(memory) {
    const text = JSON.stringify(memory, null, 2)

    try {
      if (window.electronAPI?.copyText) {
        await window.electronAPI.copyText(text)
      } else {
        await navigator.clipboard.writeText(text)
      }

      setCopyStateById((prev) => ({ ...prev, [memory.id]: 'Copied' }))
      window.setTimeout(() => {
        setCopyStateById((prev) => ({ ...prev, [memory.id]: 'Copy JSON' }))
      }, 1_200)
    } catch {
      setCopyStateById((prev) => ({ ...prev, [memory.id]: 'Failed' }))
    }
  }

  return (
    <section className="library">
      <NicheBox userNiche={userNiche} />
      {sortedMemories.length === 0 ? (
        <div className="library-empty">
          <div className="library-empty-icon" aria-hidden="true">LIB</div>
          <h1>Library</h1>
          <p>Agent memories will appear here after a scroller watches and captures a video.</p>
        </div>
      ) : (
        <div className="memory-table-shell">
          <div className="memory-table-header">
            <div>
              <h1>Memory Library</h1>
              <p>{filteredMemories.length} of {libraryStats.total} captured videos</p>
            </div>
            <div className="memory-library-controls">
              <input
                className="memory-search ds-input"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search memories"
              />
              <div className="memory-view-toggle" aria-label="Library view">
                <button
                  type="button"
                  className={viewMode === 'simple' ? 'active' : ''}
                  onClick={() => setViewMode('simple')}
                >
                  Simple
                </button>
                <button
                  type="button"
                  className={viewMode === 'detailed' ? 'active' : ''}
                  onClick={() => setViewMode('detailed')}
                >
                  Detailed
                </button>
              </div>
            </div>
          </div>

          <div className="memory-stats" aria-label="Library statistics">
            <div className="memory-stat">
              <span>Complete</span>
              <strong>{libraryStats.completed}</strong>
            </div>
            <div className="memory-stat">
              <span>Average Score</span>
              <strong>{libraryStats.averageScore === null ? '--' : formatMetric(libraryStats.averageScore)}</strong>
            </div>
            <div className="memory-stat">
              <span>Screenshots</span>
              <strong>{libraryStats.totalShots}</strong>
            </div>
          </div>

          <div className={`memory-table-wrap ${viewMode}`}>
            {filteredMemories.length === 0 ? (
              <div className="memory-no-results">No memories match the current search.</div>
            ) : viewMode === 'simple' ? (
              <table className="memory-table memory-table-simple">
                <thead>
                  <tr>
                    <th>Video</th>
                    <th>Source</th>
                    <th>Takeaway</th>
                    <th>Scores</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMemories.map((memory) => (
                    <tr key={memory.id}>
                      <td className="memory-video-cell">
                        <div className="memory-title">{getMemoryTitle(memory)}</div>
                        <div className="memory-subtitle">{getCreator(memory)} / {formatDuration(memory.videoDurationSeconds)}</div>
                        {memory.videoLink ? (
                          <a href={memory.videoLink} target="_blank" rel="noreferrer" className="memory-link">
                            Open video
                          </a>
                        ) : null}
                      </td>
                      <td>
                        <span className={`memory-platform ${memory.platformKey}`}>{getPlatformLabel(memory)}</span>
                        <span className="memory-agent">Agent #{(memory.agentIndex ?? 0) + 1}</span>
                        <span className="memory-date">{formatDate(memory.createdAt)}</span>
                      </td>
                      <td>
                        <div className="memory-summary">{getSummary(memory)}</div>
                        <div className="memory-niche">{getNiche(memory)}</div>
                      </td>
                      <td>
                        <MemoryMetrics memory={memory} compact />
                        <SimilarityMeter memory={memory} />
                      </td>
                      <td>
                        <span className={`memory-status ${getStatusClass(memory.status)}`}>{getStatusLabel(memory.status)}</span>
                        <span className="memory-shots">{memory.screenshotCount || 0} shots</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="memory-table memory-table-detailed">
                <thead>
                  <tr>
                    <th>Captured</th>
                    <th>Agent</th>
                    <th>Video</th>
                    <th>Analysis</th>
                    <th>Viral Notes</th>
                    <th>Metrics</th>
                    <th>Data</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMemories.map((memory) => (
                    <tr key={memory.id}>
                      <td>
                        <div className="memory-date-strong">{formatDate(memory.createdAt)}</div>
                        <div className="memory-subtitle">Updated {formatDate(memory.updatedAt)}</div>
                      </td>
                      <td>
                        <span className={`memory-platform ${memory.platformKey}`}>{getPlatformLabel(memory)}</span>
                        <span className="memory-agent">Agent #{(memory.agentIndex ?? 0) + 1}</span>
                        <span className={`memory-status ${getStatusClass(memory.status)}`}>{getStatusLabel(memory.status)}</span>
                      </td>
                      <td className="memory-video-cell">
                        <div className="memory-title">{getMemoryTitle(memory)}</div>
                        <div className="memory-subtitle">{getCreator(memory)} / {formatDuration(memory.videoDurationSeconds)}</div>
                        <div className="memory-subtitle">{memory.screenshotCount || 0} screenshots</div>
                        {memory.videoLink ? (
                          <a href={memory.videoLink} target="_blank" rel="noreferrer" className="memory-link">
                            Open video
                          </a>
                        ) : null}
                      </td>
                      <td>
                        <div className="memory-summary">{getSummary(memory)}</div>
                        <div className="memory-detail-tags">
                          <span>{getNiche(memory)}</span>
                          <span>{getTone(memory)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="memory-note-label">Hook</div>
                        <div className="memory-note">{getPrimaryHook(memory)}</div>
                        <div className="memory-note-label">Reuse</div>
                        <div className="memory-note">{getReplicationIdea(memory)}</div>
                      </td>
                      <td>
                        <MemoryMetrics memory={memory} />
                        <SimilarityMeter memory={memory} />
                      </td>
                      <td>
                        <button type="button" className="memory-copy" onClick={() => copyMemory(memory)}>
                          {copyStateById[memory.id] || 'Copy JSON'}
                        </button>
                        <details className="memory-details">
                          <summary>Raw details</summary>
                          <pre>{JSON.stringify(memory.commentary || memory.videoData || memory.error, null, 2)}</pre>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
