export function getVideoDataExtractorScript(platformKey) {
  return `(() => {
    try {
      return (${extractCurrentVideoData.toString()})(${JSON.stringify(platformKey)})
    } catch (error) {
      return {
        platform: ${JSON.stringify(platformKey)},
        capturedAt: new Date().toISOString(),
        pageUrl: window.location.href,
        readyState: document.readyState,
        error: error?.message ?? String(error),
        errorStack: error?.stack ?? null
      }
    }
  })()`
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
    const value = cleanText(text).match(/([\d.,]+)\s*(K|M|B|thousand|million|billion)?/i)

    if (!value) {
      return null
    }

    const rawNumber = value[1]
    const suffix = value[2]?.toLowerCase()
    const hasSingleDecimalComma = /^\d+,\d{1,2}$/.test(rawNumber) && Boolean(suffix)
    const decimalNormalized = hasSingleDecimalComma ? rawNumber.replace(',', '.') : rawNumber.replace(/,/g, '')
    const parsed = Number.parseFloat(decimalNormalized)

    if (!Number.isFinite(parsed)) {
      return null
    }

    const multiplier =
      suffix === 'k' || suffix === 'thousand'
        ? 1_000
        : suffix === 'm' || suffix === 'million'
          ? 1_000_000
          : suffix === 'b' || suffix === 'billion'
            ? 1_000_000_000
            : 1

    return Math.round(parsed * multiplier)
  }

  function numberFromValue(value) {
    if (Number.isFinite(value)) {
      return value
    }

    if (typeof value === 'string') {
      return parseCompactNumber(value)
    }

    return null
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

      const raw = parseCompactNumber(label.combined) !== null ? label.combined : label.text || label.aria || label.title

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

  function getJsonScriptValues(token) {
    const values = []

    for (const script of document.scripts) {
      const text = script.textContent?.trim()

      if (!text || (token && !text.includes(token))) {
        continue
      }

      try {
        if (text.startsWith('{') || text.startsWith('[')) {
          values.push(JSON.parse(text))
        } else {
          values.push(text)
        }
      } catch (_error) {
        values.push(text)
      }
    }

    return values
  }

  function getObjectValue(object, keys, visited = new WeakSet(), depth = 0) {
    if (!object || typeof object !== 'object') {
      return null
    }

    if (depth > 16) {
      return null
    }

    if (visited.has(object)) {
      return null
    }

    visited.add(object)

    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(object, key)) {
        const value = object[key]

        if (value !== null && value !== undefined && value !== '') {
          return value
        }
      }
    }

    for (const value of Object.values(object)) {
      const found = getObjectValue(value, keys, visited, depth + 1)

      if (found !== null && found !== undefined && found !== '') {
        return found
      }
    }

    return null
  }

  function getRegexNumberFromScripts(token, fieldNames) {
    const scripts = getJsonScriptValues(token).filter((value) => typeof value === 'string')

    for (const text of scripts) {
      for (const fieldName of fieldNames) {
        const match = text.match(new RegExp(`"${fieldName}"\\s*:\\s*"?([\\d.,]+)"?`, 'i'))

        if (match) {
          return numberFromValue(match[1])
        }
      }
    }

    return null
  }

  function getRegexStringFromScripts(token, fieldNames) {
    const scripts = getJsonScriptValues(token).filter((value) => typeof value === 'string')

    for (const text of scripts) {
      for (const fieldName of fieldNames) {
        const match = text.match(new RegExp(`"${fieldName}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, 'i'))

        if (match) {
          try {
            return cleanText(JSON.parse(`"${match[1]}"`))
          } catch (_error) {
            return cleanText(match[1])
          }
        }
      }
    }

    return null
  }

  function getInstagramEmbeddedData(shortcode) {
    if (!shortcode) {
      return {}
    }

    const parsedScripts = getJsonScriptValues(shortcode).filter((value) => value && typeof value === 'object')
    const embedded = {}

    for (const value of parsedScripts) {
      embedded.likeCount ??= numberFromValue(
        getObjectValue(value, ['like_count', 'likeCount', 'edge_media_preview_like_count'])
      )
      embedded.commentCount ??= numberFromValue(
        getObjectValue(value, ['comment_count', 'commentCount', 'comments_count', 'edge_media_to_comment_count'])
      )
      embedded.likeCount ??= numberFromValue(getObjectValue(getObjectValue(value, ['edge_media_preview_like']), ['count']))
      embedded.commentCount ??= numberFromValue(getObjectValue(getObjectValue(value, ['edge_media_to_comment']), ['count']))
      embedded.playCount ??= numberFromValue(getObjectValue(value, ['play_count', 'playCount', 'view_count', 'viewCount']))
      embedded.caption ??= cleanText(
        getObjectValue(value, ['caption_text', 'captionText', 'accessibility_caption', 'accessibilityCaption'])
      )

      const captionObject = getObjectValue(value, ['caption', 'edge_media_to_caption'])
      if (!embedded.caption && typeof captionObject === 'string') {
        embedded.caption = cleanText(captionObject)
      } else if (!embedded.caption && captionObject && typeof captionObject === 'object') {
        embedded.caption = cleanText(getObjectValue(captionObject, ['text']))
      }

      const ownerObject = getObjectValue(value, ['owner', 'user'])
      if (!embedded.username && ownerObject && typeof ownerObject === 'object') {
        embedded.username = cleanText(getObjectValue(ownerObject, ['username']))
      }
    }

    embedded.likeCount ??= getRegexNumberFromScripts(shortcode, ['like_count', 'likeCount'])
    embedded.commentCount ??= getRegexNumberFromScripts(shortcode, ['comment_count', 'commentCount', 'comments_count'])
    embedded.playCount ??= getRegexNumberFromScripts(shortcode, ['play_count', 'playCount', 'view_count', 'viewCount'])
    embedded.caption ??= getRegexStringFromScripts(shortcode, [
      'caption_text',
      'captionText',
      'accessibility_caption',
      'accessibilityCaption'
    ])
    embedded.username ??= getRegexStringFromScripts(shortcode, ['username'])

    return embedded
  }

  function parseInstagramMediaUrlData(video) {
    const source = video?.currentSrc || video?.src || ''
    const data = {}

    try {
      const url = new URL(source)
      const efg = url.searchParams.get('efg')

      if (efg) {
        const decoded = JSON.parse(atob(decodeURIComponent(efg)))

        data.durationSeconds = numberFromValue(decoded.duration_s)
        data.assetId = decoded.xpv_asset_id ?? null
        data.assetAgeDays = numberFromValue(decoded.asset_age_days)
        data.urlgenSource = decoded.urlgen_source ?? null
      }
    } catch (_error) {
      return data
    }

    return data
  }

  function getYouTubeData(video) {
    const container =
      video?.closest('ytd-reel-video-renderer, ytd-shorts, ytd-watch-flexy') ??
      document.querySelector('ytd-reel-video-renderer[is-active]') ??
      document
    const labels = readInteractiveLabels(container)
    const pageCanonicalUrl = getCanonicalUrl()
    const videoId =
      window.location.pathname.match(/\/shorts\/([^/?#]+)/)?.[1] ??
      pageCanonicalUrl.match(/[?&]v=([^&#]+)/)?.[1] ??
      pageCanonicalUrl.match(/\/shorts\/([^/?#]+)/)?.[1] ??
      null
    const linkFromVideoId = videoId ? `https://www.youtube.com/shorts/${videoId}` : null
    const canonicalUrl = linkFromVideoId ?? pageCanonicalUrl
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
      link: linkFromVideoId ?? canonicalUrl,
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
      },
      error: null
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
    const embedded = getInstagramEmbeddedData(shortcode)
    const mediaUrlData = parseInstagramMediaUrlData(video)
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
    const visibleLikeCount = likeText ? { raw: likeText, value: parseCompactNumber(likeText) } : pickCount(labels, ['like'])
    const visibleCommentCount = commentText
      ? { raw: commentText, value: parseCompactNumber(commentText) }
      : pickCount(labels, ['comment'])
    const shareCount = pickCount(labels, ['share'])
    const likeCount = {
      raw: likeText || visibleLikeCount.raw,
      value: visibleLikeCount.value ?? embedded.likeCount ?? null
    }
    const commentCount = {
      raw: commentText || visibleCommentCount.raw,
      value: visibleCommentCount.value ?? embedded.commentCount ?? null
    }
    const caption = metaDescription || embedded.caption || null
    const username = cleanText(usernameLink?.textContent) || embedded.username || null

    return {
      platform: 'instagram',
      shortcode,
      username,
      title: metaTitle || null,
      caption,
      link: shortcode ? `https://www.instagram.com/reel/${shortcode}/` : canonicalUrl,
      canonicalUrl,
      durationSeconds: Number.isFinite(video?.duration) ? video.duration : mediaUrlData.durationSeconds ?? null,
      counts: {
        likes: likeCount.value,
        comments: commentCount.value,
        shares: shareCount.value,
        plays: embedded.playCount ?? null
      },
      countText: {
        likes: likeCount.raw,
        comments: commentCount.raw,
        shares: shareCount.raw,
        plays: embedded.playCount ? String(embedded.playCount) : null
      },
      media: {
        currentSrc: video?.currentSrc || video?.src || null,
        poster: video?.poster || getMetaContent('og:image') || null,
        instagramAssetId: mediaUrlData.assetId ?? null,
        instagramAssetAgeDays: mediaUrlData.assetAgeDays ?? null,
        instagramUrlgenSource: mediaUrlData.urlgenSource ?? null
      },
      error: null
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
