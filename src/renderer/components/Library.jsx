import { useEffect, useMemo, useState } from 'react'
import VideoDetailsModal, { buildVideoDetailsFromData } from './VideoDetailsModal.jsx'
import Modal from './ui/Modal.jsx'
import { AVATAR_URLS } from '../utils/avatars.js'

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

const LIBRARY_TABS = [
  { key: 'creation', label: 'Creation' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'memories', label: 'Memories' },
  { key: 'configuration', label: 'Configuration' }
]

const CREATION_TOOLS = [
  {
    key: 'newest_trends',
    title: 'Newest Trends',
    subtitle: 'What are people posting nowadays?'
  },
  {
    key: 'new_ideas',
    title: 'New Ideas',
    subtitle: "Let's steal some ideas"
  },
  {
    key: 'apply_to_niche',
    title: 'Apply To My Niche',
    subtitle: 'Turn one memory into a teleprompter timeline'
  },
  {
    key: 'faceless_video',
    title: 'Create AI Video',
    subtitle: 'Mimic one video as a faceless Wiro video',
    requiresNiche: true,
    requiresMemory: true
  }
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

function getTranscript(memory) {
  return (
    memory.commentary?.video_metadata?.audio_transcript?.text ||
    memory.providerResponse?.transcription?.text ||
    ''
  )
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

function createMemoryVideoDetails(memory) {
  const videoData = {
    ...(memory.videoData ?? {}),
    platform: memory.platformKey,
    title: getMemoryTitle(memory),
    username: getCreator(memory),
    link: memory.videoLink || memory.videoData?.link || memory.videoData?.canonicalUrl,
    durationSeconds: memory.videoDurationSeconds ?? memory.videoData?.durationSeconds,
    capturedAt: memory.createdAt
  }
  const details = buildVideoDetailsFromData({
    data: videoData,
    platformKey: memory.platformKey,
    platformLabel: getPlatformLabel(memory),
    sourceRows: [
      { label: 'Agent', value: getAgentLabel(memory) },
      { label: 'Status', value: getStatusLabel(memory.status) },
      { label: 'Screenshots', value: memory.screenshotCount || 0 },
      { label: 'Niche', value: getNiche(memory) },
      { label: 'Tone', value: getTone(memory) }
    ],
    sections: [
      { label: 'Summary', value: getSummary(memory) },
      { label: 'Primary Hook', value: getPrimaryHook(memory) },
      { label: 'Reuse Idea', value: getReplicationIdea(memory) },
      { label: 'Transcript', value: getTranscript(memory) },
      { label: 'Similarity Rationale', value: getNicheSimilarityReason(memory) }
    ],
    raw: memory
  })
  const score = getOverallScore(memory)
  const similarity = getNicheSimilarity(memory)

  return {
    ...details,
    updatedAt: memory.updatedAt,
    stats: [
      ...details.stats,
      { label: 'Score', value: score === null ? '--' : formatMetric(score) },
      { label: 'Similarity', value: similarity === null ? '--' : formatMetric(similarity) }
    ]
  }
}

function getPlatformLabel(memory) {
  return memory.platformLabel || memory.platformKey || 'Platform'
}

function getAgentLabel(memory) {
  return memory.agentHandle || memory.agentName || `Agent #${(memory.agentIndex ?? 0) + 1}`
}

function getAgentTags(memory) {
  return Array.from(new Set([
    ...(Array.isArray(memory.agentTags) ? memory.agentTags : []),
    getPlatformLabel(memory),
    getNiche(memory),
    getStatusLabel(memory.status)
  ].filter(Boolean)))
}

function matchesSearch(memory, searchTerm) {
  if (!searchTerm) {
    return true
  }

  const haystack = [
    getMemoryTitle(memory),
    getCreator(memory),
    getSummary(memory),
    getTranscript(memory),
    getNiche(memory),
    getNicheSimilarityReason(memory),
    getPrimaryHook(memory),
    getReplicationIdea(memory),
    getPlatformLabel(memory),
    getAgentLabel(memory),
    ...getAgentTags(memory)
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

function MemoryThumbnail({ memory, className = '' }) {
  const [thumbnailSrc, setThumbnailSrc] = useState('')
  const canLoadThumbnail = Boolean(memory?.thumbnailPath || memory?.screenshotSheetPath)

  useEffect(() => {
    let cancelled = false

    setThumbnailSrc('')

    if (!canLoadThumbnail || !window.electronAPI?.getAgentMemoryThumbnail) {
      return () => {
        cancelled = true
      }
    }

    window.electronAPI
      .getAgentMemoryThumbnail(memory.id)
      .then((src) => {
        if (!cancelled && src) {
          setThumbnailSrc(src)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setThumbnailSrc('')
        }
      })

    return () => {
      cancelled = true
    }
  }, [canLoadThumbnail, memory?.id])

  return (
    <div className={`memory-thumbnail ${className}`} aria-hidden="true">
      {thumbnailSrc ? <img src={thumbnailSrc} alt="" /> : <span />}
    </div>
  )
}

function clampPercent(value) {
  const number = Number(value)

  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0
}

function average(values) {
  const validValues = values.filter((value) => Number.isFinite(value))

  if (validValues.length === 0) {
    return null
  }

  return validValues.reduce((total, value) => total + value, 0) / validValues.length
}

function getReplicabilityScore(memory) {
  const value = Number(memory.commentary?.viral_intelligence?.replicability_score)

  return Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : null
}

function getMemoryTime(memory) {
  const time = new Date(memory.createdAt).getTime()

  return Number.isFinite(time) ? time : 0
}

function getMetricTone(value) {
  if (value === null) {
    return 'muted'
  }

  if (value >= 7) {
    return 'strong'
  }

  if (value >= 5) {
    return 'steady'
  }

  return 'weak'
}

function createBucketKey(memory, key) {
  const agentKey = memory.agentHandle || (memory.agentIndex ?? 'unknown')

  return `${memory.platformKey || 'unknown'}:${agentKey}:${key}`
}

function summarizeAnalytics(memories) {
  const items = memories ?? []
  const completed = items.filter((memory) => memory.status === 'complete')
  const scored = items
    .map((memory) => ({ memory, score: getOverallScore(memory) }))
    .filter((item) => item.score !== null)
  const similar = items
    .map((memory) => ({ memory, score: getNicheSimilarity(memory) }))
    .filter((item) => item.score !== null)
  const replicable = items
    .map((memory) => ({ memory, score: getReplicabilityScore(memory) }))
    .filter((item) => item.score !== null)
  const totalShots = items.reduce((total, memory) => total + (Number(memory.screenshotCount) || 0), 0)
  const averageScore = average(scored.map((item) => item.score))
  const averageSimilarity = average(similar.map((item) => item.score))
  const averageReplicability = average(replicable.map((item) => item.score))
  const metricAverages = METRIC_DEFINITIONS.map((metric) => {
    const value = average(items.map((memory) => getMetricValue(memory, metric.key)).filter((score) => score !== null))

    return {
      ...metric,
      value,
      width: value === null ? 0 : value * 10,
      tone: getMetricTone(value)
    }
  })
  const bestVideos = [...scored]
    .sort((a, b) => b.score - a.score || getMemoryTime(b.memory) - getMemoryTime(a.memory))
    .slice(0, 5)
  const similarVideos = [...similar]
    .sort((a, b) => b.score - a.score || getMemoryTime(b.memory) - getMemoryTime(a.memory))
    .slice(0, 5)
  const platformBuckets = Array.from(
    items.reduce((buckets, memory) => {
      const key = memory.platformKey || 'unknown'
      const bucket = buckets.get(key) ?? {
        key,
        label: getPlatformLabel(memory),
        count: 0,
        shots: 0,
        scores: [],
        similarities: []
      }

      bucket.count += 1
      bucket.shots += Number(memory.screenshotCount) || 0

      const score = getOverallScore(memory)
      const similarity = getNicheSimilarity(memory)

      if (score !== null) {
        bucket.scores.push(score)
      }

      if (similarity !== null) {
        bucket.similarities.push(similarity)
      }

      buckets.set(key, bucket)

      return buckets
    }, new Map()).values()
  )
    .map((bucket) => ({
      ...bucket,
      share: items.length > 0 ? (bucket.count / items.length) * 100 : 0,
      averageScore: average(bucket.scores),
      averageSimilarity: average(bucket.similarities)
    }))
    .sort((a, b) => b.count - a.count)
  const agentRows = Array.from(
    items.reduce((buckets, memory) => {
      const key = createBucketKey(memory, 'agent')
      const bucket = buckets.get(key) ?? {
        key,
        label: getAgentLabel(memory),
        count: 0,
        shots: 0,
        completed: 0,
        scores: [],
        similarities: [],
        tags: getAgentTags(memory)
      }

      bucket.count += 1
      bucket.shots += Number(memory.screenshotCount) || 0

      if (memory.status === 'complete') {
        bucket.completed += 1
      }

      const score = getOverallScore(memory)
      const similarity = getNicheSimilarity(memory)

      if (score !== null) {
        bucket.scores.push(score)
      }

      if (similarity !== null) {
        bucket.similarities.push(similarity)
      }

      buckets.set(key, bucket)

      return buckets
    }, new Map()).values()
  )
    .map((bucket) => ({
      ...bucket,
      averageScore: average(bucket.scores),
      averageSimilarity: average(bucket.similarities)
    }))
    .sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1) || b.count - a.count)
    .slice(0, 6)
  const nicheRows = Array.from(
    items.reduce((buckets, memory) => {
      const label = getNiche(memory)
      const bucket = buckets.get(label) ?? {
        label,
        count: 0,
        scores: [],
        similarities: []
      }

      bucket.count += 1

      const score = getOverallScore(memory)
      const similarity = getNicheSimilarity(memory)

      if (score !== null) {
        bucket.scores.push(score)
      }

      if (similarity !== null) {
        bucket.similarities.push(similarity)
      }

      buckets.set(label, bucket)

      return buckets
    }, new Map()).values()
  )
    .map((bucket) => ({
      ...bucket,
      averageScore: average(bucket.scores),
      averageSimilarity: average(bucket.similarities)
    }))
    .sort((a, b) => b.count - a.count || (b.averageScore ?? -1) - (a.averageScore ?? -1))
    .slice(0, 6)
  const recentTrend = [...items]
    .sort((a, b) => getMemoryTime(a) - getMemoryTime(b))
    .slice(-14)
    .map((memory) => ({
      id: memory.id,
      title: getMemoryTitle(memory),
      score: getOverallScore(memory),
      similarity: getNicheSimilarity(memory),
      createdAt: memory.createdAt
    }))
  const ideaRows = items
    .filter((memory) => getPrimaryHook(memory) !== '--' || getReplicationIdea(memory) !== '--')
    .sort((a, b) => getMemoryTime(b) - getMemoryTime(a))
    .slice(0, 5)

  return {
    total: items.length,
    completed: completed.length,
    totalShots,
    averageScore,
    averageSimilarity,
    averageReplicability,
    metricAverages,
    bestVideos,
    similarVideos,
    platformBuckets,
    agentRows,
    nicheRows,
    recentTrend,
    ideaRows,
    lastUpdatedAt: items[0]?.updatedAt || items[0]?.createdAt || null
  }
}

function AnalyticsKpi({ label, value, detail, tone = 'neutral' }) {
  return (
    <div className={`analytics-kpi ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  )
}

function AnalyticsPanelHeader({ analytics }) {
  return (
    <div className="analytics-header">
      <div>
        <h1>Memory Analytics</h1>
        <p>
          {analytics.total} memories / {analytics.completed} complete / refreshed {formatDate(analytics.lastUpdatedAt)}
        </p>
      </div>
      <div className="analytics-refresh-indicator">
        <span aria-hidden="true" />
        Live
      </div>
    </div>
  )
}

function AnalyticsMetricBars({ metrics }) {
  return (
    <section className="analytics-panel analytics-metric-panel" aria-labelledby="analytics-metrics-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-metrics-title">Ranking Metrics</h2>
        <span>Average score</span>
      </div>
      <div className="analytics-bars">
        {metrics.map((metric) => (
          <div key={metric.key} className="analytics-bar-row">
            <div className="analytics-bar-topline">
              <span>{metric.label}</span>
              <strong>{metric.value === null ? '--' : formatMetric(metric.value)}</strong>
            </div>
            <div className={`analytics-bar-track ${metric.tone}`} aria-hidden="true">
              <span style={{ width: `${metric.width}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function AnalyticsClickableRow({ memory, className, children, onShowVideoDetails }) {
  return (
    <button type="button" className={`${className} clickable`} onClick={() => onShowVideoDetails(memory)}>
      {children}
    </button>
  )
}

function AnalyticsVideoList({ title, subtitle, items, valueLabel, emptyLabel, onShowVideoDetails }) {
  return (
    <section className="analytics-panel analytics-leaderboard" aria-labelledby={`analytics-${valueLabel}-title`}>
      <div className="analytics-panel-heading">
        <h2 id={`analytics-${valueLabel}-title`}>{title}</h2>
        <span>{subtitle}</span>
      </div>
      <div className="analytics-video-list">
        {items.length === 0 ? (
          <div className="analytics-empty-row">{emptyLabel}</div>
        ) : (
          items.map(({ memory, score }, index) => (
            <AnalyticsClickableRow
              key={memory.id}
              memory={memory}
              className="analytics-video-row"
              onShowVideoDetails={onShowVideoDetails}
            >
              <div className="analytics-rank">{index + 1}</div>
              <MemoryThumbnail memory={memory} className="analytics-video-thumbnail" />
              <div className="analytics-video-copy">
                <div className="analytics-video-title">{getMemoryTitle(memory)}</div>
                <div className="analytics-video-meta">
                  {getCreator(memory)} / {getAgentLabel(memory)} / {formatDate(memory.createdAt)}
                </div>
                <div className="analytics-agent-tags">
                  {getAgentTags(memory).map((tag) => (
                    <em key={tag}>{tag}</em>
                  ))}
                </div>
              </div>
              <div className="analytics-video-score">
                <strong>{formatMetric(score)}</strong>
                <span>{valueLabel}</span>
              </div>
            </AnalyticsClickableRow>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsPlatformMix({ platforms }) {
  return (
    <section className="analytics-panel analytics-platform-panel" aria-labelledby="analytics-platform-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-platform-title">Platform Mix</h2>
        <span>Captured memories</span>
      </div>
      <div className="analytics-platform-list">
        {platforms.length === 0 ? (
          <div className="analytics-empty-row">No platform data yet.</div>
        ) : (
          platforms.map((platform) => (
            <div key={platform.key} className="analytics-platform-row">
              <div className="analytics-platform-topline">
                <span className={`memory-platform ${platform.key}`}>{platform.label}</span>
                <strong>{platform.count}</strong>
              </div>
              <div className="analytics-share-track" aria-hidden="true">
                <span style={{ width: `${clampPercent(platform.share)}%` }} />
              </div>
              <div className="analytics-row-foot">
                <span>Score {platform.averageScore === null ? '--' : formatMetric(platform.averageScore)}</span>
                <span>Similarity {platform.averageSimilarity === null ? '--' : formatMetric(platform.averageSimilarity)}</span>
                <span>{platform.shots} shots</span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsIdeaList({ ideas, onShowVideoDetails }) {
  return (
    <section className="analytics-panel analytics-idea-panel" aria-labelledby="analytics-ideas-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-ideas-title">Reusable Ideas</h2>
        <span>Hooks and formats</span>
      </div>
      <div className="analytics-idea-list">
        {ideas.length === 0 ? (
          <div className="analytics-empty-row">Reusable hooks will appear once memories are analyzed.</div>
        ) : (
          ideas.map((memory) => (
            <AnalyticsClickableRow
              key={memory.id}
              memory={memory}
              className="analytics-idea-row"
              onShowVideoDetails={onShowVideoDetails}
            >
              <div className="analytics-idea-copy">
                <strong>{getPrimaryHook(memory)}</strong>
                <span>{getReplicationIdea(memory)}</span>
                <div className="analytics-agent-tags">
                  {getAgentTags(memory).map((tag) => (
                    <em key={tag}>{tag}</em>
                  ))}
                </div>
              </div>
            </AnalyticsClickableRow>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsAgentLeaderboard({ agents }) {
  return (
    <section className="analytics-panel analytics-agent-panel" aria-labelledby="analytics-agent-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-agent-title">Agent Leaderboard</h2>
        <span>Best scouts</span>
      </div>
      <div className="analytics-agent-list">
        {agents.length === 0 ? (
          <div className="analytics-empty-row">Agents will rank once memories are analyzed.</div>
        ) : (
          agents.map((agent, index) => (
            <div key={agent.key} className="analytics-agent-row">
              <div className="analytics-rank">{index + 1}</div>
              <div>
                <strong>{agent.label}</strong>
                <span>{agent.count} memories / {agent.completed} complete / {agent.shots} shots</span>
                <div className="analytics-agent-tags">
                  {agent.tags.map((tag) => (
                    <em key={tag}>{tag}</em>
                  ))}
                </div>
              </div>
              <b>{agent.averageScore === null ? '--' : formatMetric(agent.averageScore)}</b>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsNicheMap({ niches }) {
  return (
    <section className="analytics-panel analytics-niche-panel" aria-labelledby="analytics-niche-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-niche-title">Niche Clusters</h2>
        <span>Memory density</span>
      </div>
      <div className="analytics-niche-grid">
        {niches.length === 0 ? (
          <div className="analytics-empty-row">Analyzed niches will appear here.</div>
        ) : (
          niches.map((niche) => (
            <div key={niche.label} className="analytics-niche-chip">
              <strong>{niche.label}</strong>
              <span>{niche.count} memories</span>
              <div className="analytics-share-track" aria-hidden="true">
                <span style={{ width: `${clampPercent((niche.averageSimilarity ?? niche.averageScore ?? 0) * 10)}%` }} />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsTrend({ trend }) {
  return (
    <section className="analytics-panel analytics-trend-panel" aria-labelledby="analytics-trend-title">
      <div className="analytics-panel-heading">
        <h2 id="analytics-trend-title">Recent Memory Trend</h2>
        <span>Score and similarity</span>
      </div>
      <div className="analytics-trend-chart">
        {trend.length === 0 ? (
          <div className="analytics-empty-row">No recent trend yet.</div>
        ) : (
          trend.map((item) => (
            <div key={item.id} className="analytics-trend-column" title={item.title}>
              <div className="analytics-trend-stack">
                <span className="score" style={{ height: `${clampPercent((item.score ?? 0) * 10)}%` }} />
                <span className="similarity" style={{ height: `${clampPercent((item.similarity ?? 0) * 10)}%` }} />
              </div>
              <small>{formatDate(item.createdAt).split(',')[0]}</small>
            </div>
          ))
        )}
      </div>
    </section>
  )
}

function AnalyticsPanel({ memories, onShowVideoDetails }) {
  const analytics = useMemo(() => summarizeAnalytics(memories), [memories])

  return (
    <div className="analytics-dashboard">
      <AnalyticsPanelHeader analytics={analytics} />

      <div className="analytics-kpi-grid">
        <AnalyticsKpi label="Memories" value={analytics.total} detail={`${analytics.totalShots} screenshots`} tone="navy" />
        <AnalyticsKpi
          label="Avg Score"
          value={analytics.averageScore === null ? '--' : formatMetric(analytics.averageScore)}
          detail={`${analytics.completed} analyzed`}
          tone="amber"
        />
        <AnalyticsKpi
          label="Similarity"
          value={analytics.averageSimilarity === null ? '--' : formatMetric(analytics.averageSimilarity)}
          detail="niche match"
          tone="green"
        />
        <AnalyticsKpi
          label="Replicable"
          value={analytics.averageReplicability === null ? '--' : formatMetric(analytics.averageReplicability)}
          detail="reuse potential"
          tone="blue"
        />
      </div>

      <div className="analytics-grid">
        <AnalyticsMetricBars metrics={analytics.metricAverages} />
        <AnalyticsVideoList
          title="Best Videos"
          subtitle="Overall ranking"
          items={analytics.bestVideos}
          valueLabel="score"
          emptyLabel="No scored videos yet."
          onShowVideoDetails={onShowVideoDetails}
        />
        <AnalyticsVideoList
          title="Most Similar"
          subtitle="Closest to niche"
          items={analytics.similarVideos}
          valueLabel="match"
          emptyLabel="No niche similarity scores yet."
          onShowVideoDetails={onShowVideoDetails}
        />
        <AnalyticsPlatformMix platforms={analytics.platformBuckets} />
        <AnalyticsAgentLeaderboard agents={analytics.agentRows} />
        <AnalyticsIdeaList ideas={analytics.ideaRows} onShowVideoDetails={onShowVideoDetails} />
        <AnalyticsNicheMap niches={analytics.nicheRows} />
        <AnalyticsTrend trend={analytics.recentTrend} />
      </div>
    </div>
  )
}

function getCreationMemoryOptions(memories) {
  return (memories ?? [])
    .filter((memory) => memory.status === 'complete' && memory.commentary)
    .sort((a, b) => (getOverallScore(b) ?? -1) - (getOverallScore(a) ?? -1) || getMemoryTime(b) - getMemoryTime(a))
}

function getCreationOutputText(result) {
  if (!result) {
    return ''
  }

  if (result.output) {
    return formatCreationOutputAsText(result.output)
  }

  return result.text || ''
}

function formatCreationOutputAsText(output) {
  if (!output || typeof output !== 'object') {
    return ''
  }

  if (output.type === 'newest_trends') {
    const insights = Array.isArray(output.trendInsights) ? output.trendInsights : []

    return compactText([
      output.title || 'Newest Trends',
      output.summary,
      ...insights.map((insight, index) =>
        compactText([
          `${index + 1}. ${insight.trend || 'Trend'}`,
          insight.evidence ? `Evidence: ${insight.evidence}` : '',
          insight.whyItWorks ? `Why it works: ${insight.whyItWorks}` : '',
          insight.creatorMove ? `Creator move: ${insight.creatorMove}` : ''
        ])
      ),
      Array.isArray(output.warnings) && output.warnings.length ? `Warnings:\n${output.warnings.join('\n')}` : ''
    ])
  }

  if (output.type === 'new_ideas') {
    const ideas = Array.isArray(output.ideas) ? output.ideas : []

    return compactText([
      output.title || 'New Ideas',
      output.niche ? `Niche: ${output.niche}` : '',
      ...ideas.map((idea, index) =>
        compactText([
          `${index + 1}. ${idea.title || 'Idea'}`,
          idea.openingHook ? `Hook: ${idea.openingHook}` : '',
          idea.premise ? `Premise: ${idea.premise}` : '',
          idea.format ? `Format: ${idea.format}` : '',
          Array.isArray(idea.timelineBeatSheet) ? `Timeline:\n${idea.timelineBeatSheet.join('\n')}` : '',
          idea.nicheFit ? `Niche fit: ${idea.nicheFit}` : ''
        ])
      )
    ])
  }

  if (output.type === 'teleprompter_timeline') {
    return formatTeleprompterScript(output)
  }

  if (output.type === 'faceless_video') {
    const outputs = Array.isArray(output.outputs) ? output.outputs : []
    const taskId = output.taskReference?.taskid || output.taskReference?.tasktoken || output.taskReference?.socketaccesstoken

    return compactText([
      output.title || 'Faceless Video',
      output.strategy ? `Strategy: ${output.strategy}` : '',
      output.taskStatus ? `Status: ${output.taskStatus}` : '',
      taskId ? `Task: ${taskId}` : '',
      outputs.length ? `Outputs:\n${outputs.map((item) => item.url).filter(Boolean).join('\n')}` : ''
    ])
  }

  return compactText([output.title, output.summary, output.caption])
}

function formatTeleprompterScript(output) {
  const scenes = getTimelineScenes(output)

  return compactText([
    output.title || 'Teleprompter Timeline',
    output.caption ? `Caption: ${output.caption}` : '',
    ...scenes.map((scene) =>
      compactText([
        `[${normalizeTimelineSeconds(scene.startSeconds).toFixed(0)}-${normalizeTimelineSeconds(scene.endSeconds).toFixed(0)}s]`,
        scene.onScreenText ? `On-screen: ${scene.onScreenText}` : '',
        scene.spokenLine ? `Spoken: ${scene.spokenLine}` : '',
        scene.visualDirection ? `Visual: ${scene.visualDirection}` : '',
        scene.pacingNote ? `Pacing: ${scene.pacingNote}` : ''
      ])
    ),
    Array.isArray(output.productionNotes) && output.productionNotes.length
      ? `Production notes:\n${output.productionNotes.join('\n')}`
      : ''
  ])
}

function compactText(parts) {
  return parts
    .filter((part) => typeof part === 'string' && part.trim())
    .map((part) => part.trim())
    .join('\n\n')
}

function getTimelineScenes(output) {
  return Array.isArray(output?.scenes) ? output.scenes : []
}

function toolNeedsMemoryPicker(toolKey) {
  return toolKey === 'apply_to_niche' || toolKey === 'faceless_video'
}

function getPickerTitle(toolKey) {
  return toolKey === 'faceless_video' ? 'Select a Video to Mimic' : 'Select a Memory'
}

function getPickerActionLabel(toolKey, busyTool) {
  if (toolKey === 'faceless_video') {
    return busyTool === 'faceless_video' ? 'Creating...' : 'Create AI Video'
  }

  return busyTool === 'apply_to_niche' ? 'Creating...' : 'Create Timeline'
}

function getCreationTool(toolKey) {
  return CREATION_TOOLS.find((tool) => tool.key === toolKey) ?? {
    key: toolKey,
    title: 'Creation',
    subtitle: 'Queued creation tool'
  }
}

function getCreationJobTitle(job) {
  return job?.result?.output?.title || getCreationTool(job?.toolKey).title
}

function getCreationJobKind(job) {
  const outputType = job?.result?.output?.type

  if (outputType === 'faceless_video') {
    return 'Video'
  }

  if (outputType === 'teleprompter_timeline') {
    return 'Teleprompter'
  }

  if (outputType === 'newest_trends') {
    return 'Trends'
  }

  if (outputType === 'new_ideas') {
    return 'Ideas'
  }

  return getCreationTool(job?.toolKey).title
}

function getCreationStatusLabel(status) {
  if (status === 'queued') {
    return 'Queued'
  }

  if (status === 'running') {
    return 'Running'
  }

  if (status === 'complete') {
    return 'Ready'
  }

  if (status === 'failed') {
    return 'Failed'
  }

  return 'Waiting'
}

function normalizeTimelineSeconds(value) {
  const number = Number(value)

  return Number.isFinite(number) ? Math.max(0, number) : 0
}

function CopyTextButton({ text, children = 'Copy Text', className = 'memory-copy' }) {
  const [label, setLabel] = useState(children)

  async function copyText() {
    if (!text) {
      return
    }

    try {
      if (window.electronAPI?.copyText) {
        await window.electronAPI.copyText(text)
      } else {
        await navigator.clipboard.writeText(text)
      }

      setLabel('Copied')
      window.setTimeout(() => setLabel(children), 1_200)
    } catch {
      setLabel('Failed')
    }
  }

  return (
    <button type="button" className={className} disabled={!text} onClick={copyText}>
      {label}
    </button>
  )
}

function CreationPanel({ memories, userNiche }) {
  const [enqueuingTool, setEnqueuingTool] = useState(null)
  const [error, setError] = useState('')
  const [creationJobs, setCreationJobs] = useState([])
  const [selectedJobId, setSelectedJobId] = useState(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerToolKey, setPickerToolKey] = useState('apply_to_niche')
  const [selectedMemoryId, setSelectedMemoryId] = useState(null)
  const [copyLabel, setCopyLabel] = useState('Copy Text')
  const [clearingCreations, setClearingCreations] = useState(false)
  const memoryOptions = useMemo(() => getCreationMemoryOptions(memories), [memories])
  const hasNiche = Boolean(userNiche?.output)
  const selectedJob = creationJobs.find((job) => job.id === selectedJobId) ?? null
  const outputText = getCreationOutputText(selectedJob?.result)
  const canClearCreations = creationJobs.some((job) => job.status !== 'running')

  useEffect(() => {
    if (!selectedMemoryId && memoryOptions.length > 0) {
      setSelectedMemoryId(memoryOptions[0].id)
    }
  }, [memoryOptions, selectedMemoryId])

  useEffect(() => {
    let active = true

    window.electronAPI?.listCreationJobs?.().then((jobs) => {
      if (active) {
        setCreationJobs(Array.isArray(jobs) ? jobs : [])
      }
    }).catch(() => null)

    const unsubscribe = window.electronAPI?.onCreationQueueChanged?.((jobs) => {
      setCreationJobs(Array.isArray(jobs) ? jobs : [])
    })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  async function enqueueTool(toolKey, memoryId = null) {
    if (!window.electronAPI || enqueuingTool) {
      return
    }

    setEnqueuingTool(toolKey)
    setError('')

    try {
      const jobs = await window.electronAPI.enqueueCreationTool({ toolKey, memoryId })
      setCreationJobs(Array.isArray(jobs) ? jobs : [])
      setPickerOpen(false)
    } catch (caughtError) {
      setError(caughtError.message || 'The creation tool could not be queued.')
    } finally {
      setEnqueuingTool(null)
    }
  }

  async function copyOutput() {
    if (!outputText) {
      return
    }

    try {
      if (window.electronAPI?.copyText) {
        await window.electronAPI.copyText(outputText)
      } else {
        await navigator.clipboard.writeText(outputText)
      }

      setCopyLabel('Copied')
      window.setTimeout(() => setCopyLabel('Copy Text'), 1_200)
    } catch {
      setCopyLabel('Failed')
    }
  }

  function closeResultModal() {
    setSelectedJobId(null)
    setCopyLabel('Copy Text')
  }

  async function clearCreations() {
    if (!window.electronAPI?.clearCreationJobs || clearingCreations || !canClearCreations) {
      return
    }

    setClearingCreations(true)
    setError('')

    try {
      const jobs = await window.electronAPI.clearCreationJobs()
      setCreationJobs(Array.isArray(jobs) ? jobs : [])
      setSelectedJobId(null)
      setCopyLabel('Copy Text')
    } catch (caughtError) {
      setError(caughtError.message || 'Creations could not be cleared.')
    } finally {
      setClearingCreations(false)
    }
  }

  return (
    <div className="creation-workbench">
      <section className="creation-header" aria-labelledby="creation-title">
        <div>
          <h1 id="creation-title">Creation</h1>
          <p>{memoryOptions.length} analyzed memories available / niche {hasNiche ? 'ready' : 'not set'}</p>
        </div>
        {hasNiche ? <span>{userNiche.output}</span> : <span>Set your niche in Configuration for sharper outputs.</span>}
      </section>

      <div className="creation-tool-grid">
        {CREATION_TOOLS.map((tool, index) => {
          const avatarUrl = AVATAR_URLS.length > 0 ? AVATAR_URLS[index % AVATAR_URLS.length] : null

          return (
            <button
              key={tool.key}
              type="button"
              className="creation-tool-button"
              style={avatarUrl ? { '--creation-tool-avatar': `url("${avatarUrl}")` } : undefined}
              disabled={enqueuingTool !== null || memoryOptions.length === 0 || (tool.requiresNiche && !hasNiche)}
              onClick={() => {
                if (toolNeedsMemoryPicker(tool.key)) {
                  setPickerToolKey(tool.key)
                  setPickerOpen(true)
                  return
                }

                enqueueTool(tool.key)
              }}
            >
              <strong>{enqueuingTool === tool.key ? 'Queueing...' : tool.title}</strong>
              <span>{tool.subtitle}</span>
            </button>
          )
        })}
      </div>

      <section className="creation-queue" aria-labelledby="creations-title">
        <div className="creation-queue-header">
          <div>
            <h2 id="creations-title">Creations</h2>
            <p>{creationJobs.length} queued or finished outputs</p>
          </div>
          <button
            type="button"
            className="memory-copy"
            disabled={!canClearCreations || clearingCreations}
            onClick={clearCreations}
          >
            {clearingCreations ? 'Clearing...' : 'Clear'}
          </button>
        </div>

        {creationJobs.length > 0 ? (
          <div className="creation-job-grid">
            {creationJobs.map((job) => (
              <button
                key={job.id}
                type="button"
                className={`creation-job-button ${job.status}`}
                disabled={job.status !== 'complete' && job.status !== 'failed'}
                onClick={() => setSelectedJobId(job.id)}
              >
                <span className="creation-job-topline">
                  <strong>{getCreationJobTitle(job)}</strong>
                  <em>{getCreationStatusLabel(job.status)}</em>
                </span>
                <span>{getCreationTool(job.toolKey).subtitle}</span>
                <small>
                  {getCreationJobKind(job)} / {formatDate(job.finishedAt || job.startedAt || job.createdAt)}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <div className="creation-empty">Queued outputs will appear here while Wiro works in the background.</div>
        )}
      </section>

      {error ? <div className="creation-error">{error}</div> : null}

      {memoryOptions.length === 0 ? (
        <div className="creation-empty">Analyze watched videos first; Creation tools use completed database memories.</div>
      ) : null}

      <Modal
        open={Boolean(selectedJob)}
        onClose={closeResultModal}
        title={selectedJob ? getCreationJobTitle(selectedJob) : 'Creation Output'}
        className="creation-result-modal"
        footer={
          selectedJob ? (
            <>
              <button type="button" className="memory-copy" onClick={closeResultModal}>
                Close
              </button>
              <button type="button" className="niche-submit" onClick={copyOutput} disabled={!outputText}>
                {copyLabel}
              </button>
            </>
          ) : null
        }
      >
        {selectedJob?.status === 'failed' ? (
          <div className="creation-error">{selectedJob.error || 'This creation failed.'}</div>
        ) : null}
        {selectedJob?.result ? (
          <div className="creation-result-content">
            <div className="creation-result-header">
              <div>
                <h2 id="creation-result-title">{selectedJob.result.output?.title || 'Creation Output'}</h2>
                <p>{selectedJob.result.sourceMemories?.length || 0} source memories</p>
              </div>
              <span className={`creation-status-pill ${selectedJob.status}`}>
                {getCreationStatusLabel(selectedJob.status)}
              </span>
            </div>
            {selectedJob.result.output?.type === 'newest_trends' ? <TrendOutput output={selectedJob.result.output} /> : null}
            {selectedJob.result.output?.type === 'new_ideas' ? <IdeaOutput output={selectedJob.result.output} /> : null}
            {selectedJob.result.output?.type === 'teleprompter_timeline' ? (
              <TeleprompterOutput output={selectedJob.result.output} />
            ) : null}
            {selectedJob.result.output?.type === 'faceless_video' ? <FacelessVideoOutput output={selectedJob.result.output} /> : null}
            {!selectedJob.result.output ? <pre className="creation-json">{selectedJob.result.text}</pre> : null}
          </div>
        ) : null}
      </Modal>

      {pickerOpen ? (
        <div className="modal-backdrop" onClick={() => setPickerOpen(false)}>
          <div className="modal-box creation-picker-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{getPickerTitle(pickerToolKey)}</h3>
              <button className="modal-close" type="button" onClick={() => setPickerOpen(false)}>
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="creation-memory-list">
                {memoryOptions.map((memory) => (
                  <label
                    key={memory.id}
                    className={`creation-memory-option${selectedMemoryId === memory.id ? ' active' : ''}`}
                  >
                    <input
                      type="radio"
                      name="creation-memory"
                      checked={selectedMemoryId === memory.id}
                      onChange={() => setSelectedMemoryId(memory.id)}
                    />
                    <MemoryThumbnail memory={memory} className="creation-memory-thumbnail" />
                    <span>
                      <strong>{getMemoryTitle(memory)}</strong>
                      <em>
                        {getCreator(memory)} / score {getOverallScore(memory) === null ? '--' : formatMetric(getOverallScore(memory))} / trend{' '}
                        {getMetricValue(memory, 'trend_alignment') === null
                          ? '--'
                          : formatMetric(getMetricValue(memory, 'trend_alignment'))}
                      </em>
                      <small>{getSummary(memory)}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="memory-copy" onClick={() => setPickerOpen(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="niche-submit"
                disabled={enqueuingTool !== null || !selectedMemoryId}
                onClick={() => enqueueTool(pickerToolKey, selectedMemoryId)}
              >
                {getPickerActionLabel(pickerToolKey, enqueuingTool)}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function FacelessVideoOutput({ output }) {
  const outputs = Array.isArray(output.outputs) ? output.outputs : []
  const videoOutputs = outputs.filter((item) => String(item.contenttype || '').toLowerCase().startsWith('video/'))
  const displayOutputs = videoOutputs.length > 0 ? videoOutputs : outputs
  const taskId = output.taskReference?.taskid || output.taskReference?.tasktoken || output.taskReference?.socketaccesstoken

  return (
    <div className="creation-output-list">
      <article className="creation-output-item">
        <div>
          <strong>Generator task</strong>
          <span>{output.taskStatus || 'submitted'}</span>
        </div>
        <p>{taskId || 'Task accepted by Wiro.'}</p>
        {taskId ? <CopyTextButton text={taskId}>Copy Task</CopyTextButton> : null}
        {output.strategy ? <small>{output.strategy}</small> : null}
      </article>

      <article className="creation-output-item">
        <div>
          <strong>Video settings</strong>
          <span>{output.generatorRequest?.totalVideoSeconds || '30'}s / {output.generatorRequest?.videoQuality || '1080p'}</span>
        </div>
        <p>{output.strategy || 'Generation settings are ready.'}</p>
      </article>

      {displayOutputs.length > 0 ? (
        <div className="faceless-output-links">
          {displayOutputs.map((item) => (
            <div key={item.url} className="faceless-output-row">
              <a href={item.url} target="_blank" rel="noreferrer">
                {item.name || item.url}
              </a>
              <CopyTextButton text={item.url}>Copy Link</CopyTextButton>
            </div>
          ))}
        </div>
      ) : (
        <div className="creation-empty">Wiro accepted the video task. Use the task reference in the JSON while it finishes.</div>
      )}
    </div>
  )
}

function TrendOutput({ output }) {
  const insights = Array.isArray(output.trendInsights) ? output.trendInsights : []

  return (
    <div className="creation-output-list">
      <p className="creation-output-summary">{output.summary}</p>
      {insights.map((insight, index) => (
        <article key={`${insight.trend}-${index}`} className="creation-output-item">
          <div>
            <strong>{insight.trend}</strong>
            <span>{insight.evidence}</span>
          </div>
          <p>{insight.whyItWorks}</p>
          <small>{insight.creatorMove}</small>
        </article>
      ))}
    </div>
  )
}

function IdeaOutput({ output }) {
  const ideas = Array.isArray(output.ideas) ? output.ideas : []

  return (
    <div className="creation-output-list">
      {ideas.map((idea, index) => (
        <article key={`${idea.title}-${index}`} className="creation-output-item">
          <div>
            <strong>{idea.title}</strong>
            <span>{idea.openingHook}</span>
          </div>
          <p>{idea.premise}</p>
          <small>{idea.nicheFit}</small>
        </article>
      ))}
    </div>
  )
}

function TeleprompterOutput({ output }) {
  const scenes = getTimelineScenes(output)
  const totalDuration = normalizeTimelineSeconds(
    output.totalDurationSeconds || scenes[scenes.length - 1]?.endSeconds || 0
  )
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [playing, setPlaying] = useState(false)
  const currentScene =
    scenes.find((scene) => {
      const start = normalizeTimelineSeconds(scene.startSeconds)
      const end = normalizeTimelineSeconds(scene.endSeconds)

      return elapsedSeconds >= start && elapsedSeconds < end
    }) || scenes[scenes.length - 1]
  const progress = totalDuration > 0 ? Math.min(100, (elapsedSeconds / totalDuration) * 100) : 0

  useEffect(() => {
    setElapsedSeconds(0)
    setPlaying(false)
  }, [output])

  useEffect(() => {
    if (!playing) {
      return undefined
    }

    const timer = window.setInterval(() => {
      setElapsedSeconds((current) => {
        const next = Math.min(totalDuration, current + 0.1)

        if (next >= totalDuration) {
          setPlaying(false)
        }

        return next
      })
    }, 100)

    return () => window.clearInterval(timer)
  }, [playing, totalDuration])

  return (
    <div className="teleprompter-shell">
      <div className="teleprompter-stage">
        <div className="teleprompter-time">
          {elapsedSeconds.toFixed(1)}s / {totalDuration.toFixed(1)}s
        </div>
        <div className="teleprompter-text">{currentScene?.onScreenText || currentScene?.spokenLine || output.title}</div>
        <div className="teleprompter-spoken">{currentScene?.spokenLine}</div>
        <div className="teleprompter-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="teleprompter-controls">
        <button type="button" className="memory-copy" onClick={() => setElapsedSeconds(0)}>
          Reset
        </button>
        <CopyTextButton text={formatTeleprompterScript(output)}>Copy Script</CopyTextButton>
        <button type="button" className="niche-submit" onClick={() => setPlaying((current) => !current)}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <div className="teleprompter-scenes">
        {scenes.map((scene) => (
          <button
            key={scene.id || `${scene.startSeconds}-${scene.endSeconds}`}
            type="button"
            className={currentScene === scene ? 'active' : ''}
            onClick={() => {
              setElapsedSeconds(normalizeTimelineSeconds(scene.startSeconds))
              setPlaying(false)
            }}
          >
            <strong>
              {normalizeTimelineSeconds(scene.startSeconds).toFixed(0)}-{normalizeTimelineSeconds(scene.endSeconds).toFixed(0)}s
            </strong>
            <span>{scene.onScreenText || scene.spokenLine}</span>
          </button>
        ))}
      </div>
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

function ConfigurationPanel({ userNiche, llm, automation, busyAction, runAction }) {
  const selectedModelKey = llm?.selectedModelKey
  const llmModels = llm?.models ?? []
  const likeSimilarVideosToNiche = Boolean(automation?.likeSimilarVideosToNiche)
  const useSoundRecording = Boolean(automation?.useSoundRecording)

  return (
    <div className="library-configuration">
      <section className="configuration-box" aria-labelledby="library-config-title">
        <div className="configuration-box-header">
          <h2 id="library-config-title">Agent Configuration</h2>
        </div>

        <div className="configuration-grid">
          <label className="configuration-field">
            <span>LLM</span>
            <select
              value={selectedModelKey ?? ''}
              disabled={busyAction !== null || llmModels.length === 0}
              onChange={(event) => runAction('llm:model', () => window.electronAPI.setLlmModel(event.target.value))}
            >
              {llmModels.map((model) => (
                <option key={model.key} value={model.key}>
                  {model.label}
                </option>
              ))}
            </select>
          </label>

          <label className="configuration-checkbox">
            <input
              type="checkbox"
              checked={likeSimilarVideosToNiche}
              disabled={busyAction !== null}
              onChange={(event) =>
                runAction('automation:like-similar', () =>
                  window.electronAPI.setLikeSimilarVideosToNiche(event.target.checked)
                )
              }
            />
            <span>Like Similar Videos to My Niche</span>
          </label>

          <label className="configuration-checkbox">
            <input
              type="checkbox"
              checked={useSoundRecording}
              disabled={busyAction !== null}
              onChange={(event) =>
                runAction('automation:sound-recording', () =>
                  window.electronAPI.setUseSoundRecording(event.target.checked)
                )
              }
            />
            <span>Use Sound Recording</span>
          </label>
        </div>
      </section>

      <NicheBox userNiche={userNiche} />
    </div>
  )
}

export default function Library({ memories = [], userNiche = null, llm = null, automation = null, busyAction, runAction }) {
  const [copyStateById, setCopyStateById] = useState({})
  const [selectedVideoDetails, setSelectedVideoDetails] = useState(null)
  const [activeTab, setActiveTab] = useState('creation')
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

  function showVideoDetails(memory) {
    setSelectedVideoDetails(createMemoryVideoDetails(memory))
  }

  return (
    <section className="library">
      <div className="library-shell">
        <div className="library-tabs" role="tablist" aria-label="Library sections">
          {LIBRARY_TABS.map((tab) => (
            <button
              key={tab.key}
              id={`library-tab-${tab.key}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              aria-controls={`library-panel-${tab.key}`}
              className={activeTab === tab.key ? 'active' : ''}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          id={`library-panel-${activeTab}`}
          className="library-panel"
          role="tabpanel"
          aria-labelledby={`library-tab-${activeTab}`}
        >
          {activeTab === 'creation' ? <CreationPanel memories={sortedMemories} userNiche={userNiche} /> : null}
          {activeTab === 'analytics' ? (
            <AnalyticsPanel memories={sortedMemories} onShowVideoDetails={showVideoDetails} />
          ) : null}
          {activeTab === 'configuration' ? (
            <ConfigurationPanel
              userNiche={userNiche}
              llm={llm}
              automation={automation}
              busyAction={busyAction}
              runAction={runAction}
            />
          ) : null}
          {activeTab === 'memories' ? (
            sortedMemories.length === 0 ? (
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
                              <div className="memory-video-with-thumb">
                                <MemoryThumbnail memory={memory} />
                                <div>
                                  <div className="memory-title">{getMemoryTitle(memory)}</div>
                                  <div className="memory-subtitle">{getCreator(memory)} / {formatDuration(memory.videoDurationSeconds)}</div>
                                  <button type="button" className="memory-link" onClick={() => showVideoDetails(memory)}>
                                    Details
                                  </button>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className={`memory-platform ${memory.platformKey}`}>{getPlatformLabel(memory)}</span>
                              <span className="memory-agent">{getAgentLabel(memory)}</span>
                              <span className="memory-date">{formatDate(memory.createdAt)}</span>
                              <div className="memory-agent-tags">
                                {getAgentTags(memory).map((tag) => (
                                  <span key={tag}>{tag}</span>
                                ))}
                              </div>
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
                              <span className="memory-agent">{getAgentLabel(memory)}</span>
                              <span className={`memory-status ${getStatusClass(memory.status)}`}>{getStatusLabel(memory.status)}</span>
                              <div className="memory-agent-tags">
                                {getAgentTags(memory).map((tag) => (
                                  <span key={tag}>{tag}</span>
                                ))}
                              </div>
                            </td>
                            <td className="memory-video-cell">
                              <div className="memory-video-with-thumb">
                                <MemoryThumbnail memory={memory} />
                                <div>
                                  <div className="memory-title">{getMemoryTitle(memory)}</div>
                                  <div className="memory-subtitle">{getCreator(memory)} / {formatDuration(memory.videoDurationSeconds)}</div>
                                  <div className="memory-subtitle">{memory.screenshotCount || 0} screenshots</div>
                                  <button type="button" className="memory-link" onClick={() => showVideoDetails(memory)}>
                                    Details
                                  </button>
                                </div>
                              </div>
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
                              {getTranscript(memory) ? (
                                <>
                                  <div className="memory-note-label">Captions</div>
                                  <div className="memory-note">{getTranscript(memory)}</div>
                                </>
                              ) : null}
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
            )
          ) : null}
        </div>
      </div>
      <VideoDetailsModal details={selectedVideoDetails} onClose={() => setSelectedVideoDetails(null)} />
    </section>
  )
}
