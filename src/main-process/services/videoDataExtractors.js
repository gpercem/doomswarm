export function getVideoDataExtractorScript(platformKey) {
  return `(${extractCurrentVideoData.toString()})(${JSON.stringify(platformKey)})`
}

function extractCurrentVideoData(platformKey) {
  function cleanText(value) {
    return String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function getMetaContent(...names) {
    for (const name of names) {
      const selector = [
        `meta[property="${name}"]`,
        `meta[name="${name}"]`,
        `meta[itemprop="${name}"]`
      ].join(',')
      const content = document.querySelector(selector)?.getAttribute('content')

      if (content) {
        return cleanText(content)
      }
    }

    return null
  }

  function visibleScore(element) {
    if (!element) {
      return 0
    }

    const rect = element.getBoundingClientRect()
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))

    return width * height
  }

  function getVisibleVideo() {
    return [...document.querySelectorAll('video')]
      .map((video) => ({ video, score: visibleScore(video) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)[0]?.video ?? document.querySelector('video')
  }

  function parseCompactNumber(text) {
    const value = cleanText(text).match(/([\d.,]+)\s*([KMB])?/i)

    if (!value) {
      return null
    }

    const rawNumber = value[1]
    const suffix = value[2]?.toUpperCase()
    const decimalNormalized =
      rawNumber.includes(',') && !rawNumber.includes('.')
        ? rawNumber.replace(',', '.')
        : rawNumber.replace(/,/g, '')
    const parsed = Number.parseFloat(decimalNormalized)

    if (!Number.isFinite(parsed)) {
      return null
    }

    const multiplier = suffix === 'K' ? 1_000 : suffix === 'M' ? 1_000_000 : suffix === 'B' ? 1_000_000_000 : 1

    return Math.round(parsed * multiplier)
  }

  function readInteractiveLabels(container) {
    const root = container ?? document

    return [...root.querySelectorAll('button, a, [role="button"]')]
      .map((element) => {
        const aria = cleanText(element.getAttribute('aria-label'))
        const title = cleanText(element.getAttribute('title'))
        const text = cleanText(element.textContent)

        return {
          aria,
          title,
          text,
          combined: cleanText(`${aria} ${title} ${text}`)
        }
      })
      .filter(({ combined }) => combined)
  }

  function pickCount(labels, keywords) {
    const normalizedKeywords = keywords.map((keyword) => keyword.toLowerCase())

    for (const label of labels) {
      const combined = label.combined.toLowerCase()

      if (!normalizedKeywords.some((keyword) => combined.includes(keyword))) {
        continue
      }

      const raw = label.text || label.aria || label.title

      return {
        raw,
        value: parseCompactNumber(raw || label.combined)
      }
    }

    return { raw: null, value: null }
  }

  function getCanonicalUrl() {
    return (
      document.querySelector('link[rel="canonical"]')?.href ||
      getMetaContent('og:url') ||
      window.location.href
    )
  }

  function getYouTubeData(video) {
    const container =
      video?.closest('ytd-reel-video-renderer, ytd-shorts, ytd-watch-flexy') ??
      document.querySelector('ytd-reel-video-renderer[is-active]') ??
      document
    const labels = readInteractiveLabels(container)
    const canonicalUrl = getCanonicalUrl()
    const videoId =
      window.location.pathname.match(/\/shorts\/([^/?#]+)/)?.[1] ??
      canonicalUrl.match(/[?&]v=([^&#]+)/)?.[1] ??
      canonicalUrl.match(/\/shorts\/([^/?#]+)/)?.[1] ??
      null
    const channelLink =
      [...container.querySelectorAll('a[href^="/@"]')].find((link) => cleanText(link.textContent)) ??
      document.querySelector('a[href^="/@"]')
    const username =
      cleanText(channelLink?.textContent) ||
      (channelLink ? `@${channelLink.getAttribute('href')?.split('/@')[1]?.split(/[/?#]/)[0]}` : null)
    const title =
      cleanText(container.querySelector('#title, h1, h2')?.textContent) ||
      cleanText(getMetaContent('og:title', 'twitter:title')?.replace(/\s+-\s+YouTube$/, ''))
    const likeCount = pickCount(labels, ['like'])
    const commentCount = pickCount(labels, ['comment'])
    const shareCount = pickCount(labels, ['share'])

    return {
      platform: 'youtube',
      videoId,
      username: username || null,
      title: title || null,
      caption: null,
      link: videoId ? `https://www.youtube.com/shorts/${videoId}` : canonicalUrl,
      canonicalUrl,
      durationSeconds: Number.isFinite(video?.duration) ? video.duration : null,
      counts: {
        likes: likeCount.value,
        comments: commentCount.value,
        shares: shareCount.value
      },
      countText: {
        likes: likeCount.raw,
        comments: commentCount.raw,
        shares: shareCount.raw
      },
      media: {
        currentSrc: video?.currentSrc || video?.src || null,
        poster: video?.poster || getMetaContent('og:image') || null
      }
    }
  }

  function getInstagramData(video) {
    const container = video?.closest('article') ?? document.querySelector('article') ?? document
    const labels = readInteractiveLabels(container)
    const pageText = cleanText(container.textContent)
    const canonicalUrl = getCanonicalUrl()
    const shortcode =
      window.location.pathname.match(/\/reel\/([^/?#]+)/)?.[1] ??
      window.location.pathname.match(/\/reels\/([^/?#]+)/)?.[1] ??
      canonicalUrl.match(/\/reel\/([^/?#]+)/)?.[1] ??
      null
    const excludedPaths = new Set([
      'about',
      'accounts',
      'direct',
      'explore',
      'p',
      'reel',
      'reels',
      'stories'
    ])
    const usernameLink = [...container.querySelectorAll('a[href^="/"]')].find((link) => {
      const path = link.getAttribute('href')?.split(/[/?#]/)[1]

      return path && !excludedPaths.has(path) && cleanText(link.textContent)
    })
    const metaTitle = getMetaContent('og:title', 'twitter:title')
    const metaDescription = getMetaContent('og:description', 'description')
    const likeText = pageText.match(/([\d.,]+\s*[KMB]?)\s+likes?/i)?.[0] ?? null
    const commentText =
      pageText.match(/view all\s+([\d.,]+\s*[KMB]?)\s+comments?/i)?.[0] ??
      pageText.match(/([\d.,]+\s*[KMB]?)\s+comments?/i)?.[0] ??
      null
    const likeCount = likeText ? { raw: likeText, value: parseCompactNumber(likeText) } : pickCount(labels, ['like'])
    const commentCount = commentText
      ? { raw: commentText, value: parseCompactNumber(commentText) }
      : pickCount(labels, ['comment'])
    const shareCount = pickCount(labels, ['share'])

    return {
      platform: 'instagram',
      shortcode,
      username: cleanText(usernameLink?.textContent) || null,
      title: metaTitle || null,
      caption: metaDescription || null,
      link: shortcode ? `https://www.instagram.com/reel/${shortcode}/` : canonicalUrl,
      canonicalUrl,
      durationSeconds: Number.isFinite(video?.duration) ? video.duration : null,
      counts: {
        likes: likeCount.value,
        comments: commentCount.value,
        shares: shareCount.value
      },
      countText: {
        likes: likeCount.raw,
        comments: commentCount.raw,
        shares: shareCount.raw
      },
      media: {
        currentSrc: video?.currentSrc || video?.src || null,
        poster: video?.poster || getMetaContent('og:image') || null
      }
    }
  }

  const video = getVisibleVideo()
  const baseData = {
    capturedAt: new Date().toISOString(),
    pageUrl: window.location.href,
    readyState: document.readyState
  }

  if (platformKey === 'youtube') {
    return { ...baseData, ...getYouTubeData(video) }
  }

  if (platformKey === 'instagram') {
    return { ...baseData, ...getInstagramData(video) }
  }

  return {
    ...baseData,
    platform: platformKey,
    error: `No extractor is configured for ${platformKey}.`
  }
}
