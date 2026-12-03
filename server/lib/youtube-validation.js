const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function extractYouTubeVideoId(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;

  let url;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(url.protocol)) return null;
  if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;

  let candidate = null;
  const host = url.hostname.toLowerCase();

  if (host === 'youtu.be') {
    candidate = url.pathname.split('/').filter(Boolean)[0] || null;
  } else if (url.pathname === '/watch') {
    candidate = url.searchParams.get('v');
  } else {
    const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)$/);
    candidate = match?.[1] || null;
  }

  return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

export function youtubeValidationError(validation, statusCode) {
  return {
    statusCode,
    body: {
      error: {
        type: 'youtube_validation_error',
        message: validation.message,
        status_code: statusCode,
        error_code: validation.reason,
      },
      validation,
    },
  };
}

export async function validateYouTubeVideo(rawUrl, options = {}) {
  const videoId = extractYouTubeVideoId(rawUrl);

  if (!videoId) {
    const validation = {
      videoId: null,
      privacyStatus: 'unknown',
      accessibility: 'unknown',
      canEvaluate: false,
      reason: 'INVALID_YOUTUBE_URL',
      message: 'Invalid YouTube URL. Please provide a valid YouTube watch, shorts, embed, live, or youtu.be video link.',
    };
    return youtubeValidationError(validation, 400);
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    const validation = {
      videoId,
      privacyStatus: 'unknown',
      accessibility: 'unknown',
      canEvaluate: false,
      reason: 'YOUTUBE_API_CONFIGURATION_ERROR',
      message: "We couldn't verify your YouTube video right now. Please try again.",
    };
    return youtubeValidationError(validation, 503);
  }

  const endpoint = new URL('https://www.googleapis.com/youtube/v3/videos');
  endpoint.searchParams.set('part', 'status,snippet');
  endpoint.searchParams.set('id', videoId);
  endpoint.searchParams.set('key', apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 8000);

  try {
    const fetchImpl = options.fetchImpl || globalThis.fetch;
    const response = await fetchImpl(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    let data;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    if (!response.ok) {
      const apiError = data?.error || {};
      const reasons = (apiError.errors || []).map((item) => item.reason).filter(Boolean);
      const reasonText = reasons.join(', ');

      if (response.status === 429 || /quotaExceeded|dailyLimitExceeded|rateLimitExceeded/i.test(`${reasonText} ${apiError.message || ''}`)) {
        const validation = {
          videoId, privacyStatus: 'unknown', accessibility: 'unknown', canEvaluate: false,
          reason: 'YOUTUBE_API_QUOTA_EXCEEDED',
          message: 'YouTube verification is temporarily unavailable because its API quota was exceeded. Please try again later.',
        };
        return youtubeValidationError(validation, 429);
      }

      if (response.status === 401 || /auth|api key/i.test(apiError.message || '') || reasons.includes('keyInvalid')) {
        const validation = {
          videoId, privacyStatus: 'unknown', accessibility: 'unknown', canEvaluate: false,
          reason: 'YOUTUBE_API_CONFIGURATION_ERROR',
          message: "We couldn't verify your YouTube video right now. Please try again.",
        };
        return youtubeValidationError(validation, 503);
      }

      const validation = {
        videoId, privacyStatus: 'unknown', accessibility: 'unknown', canEvaluate: false,
        reason: 'YOUTUBE_API_ERROR',
        message: "We couldn't verify your YouTube video right now. Please try again.",
      };
      return youtubeValidationError(validation, response.status >= 500 ? 503 : 502);
    }

    if (!data || !Array.isArray(data.items)) {
      const validation = {
        videoId, privacyStatus: 'unknown', accessibility: 'unknown', canEvaluate: false,
        reason: 'YOUTUBE_API_UNEXPECTED_RESPONSE',
        message: "We couldn't verify your YouTube video right now. Please try again.",
      };
      return youtubeValidationError(validation, 502);
    }

    if (data.items.length === 0) {
      const validation = {
        videoId,
        privacyStatus: 'unknown',
        accessibility: 'unavailable',
        canEvaluate: false,
        reason: 'VIDEO_UNAVAILABLE',
        message: "We couldn't access your video. Please check its visibility and make sure it is publicly accessible.",
      };
      return youtubeValidationError(validation, 404);
    }

    const privacyStatus = data.items[0]?.status?.privacyStatus;

    if (privacyStatus === 'public') {
      const validation = {
        videoId,
        privacyStatus: 'public',
        accessibility: 'accessible',
        canEvaluate: true,
        reason: 'PUBLIC_VIDEO',
        message: 'Your video is accessible. Starting evaluation...',
      };
      return { statusCode: 200, body: { validation } };
    }

    if (privacyStatus === 'unlisted') {
      const validation = {
        videoId,
        privacyStatus: 'unlisted',
        accessibility: 'accessible',
        canEvaluate: false,
        reason: 'UNLISTED_VIDEO',
        message: 'This video is Unlisted. Our current Gemini URL evaluation supports Public videos. Please change its visibility to Public and try again.',
      };
      return youtubeValidationError(validation, 400);
    }

    if (privacyStatus === 'private') {
      const validation = {
        videoId,
        privacyStatus: 'private',
        accessibility: 'unavailable',
        canEvaluate: false,
        reason: 'PRIVATE_VIDEO',
        message: 'We couldn\'t access your video. Please check its visibility and make sure it is publicly accessible.',
      };
      return youtubeValidationError(validation, 403);
    }

    const validation = {
      videoId,
      privacyStatus: 'unknown',
      accessibility: 'unknown',
      canEvaluate: false,
      reason: 'VIDEO_STATUS_UNKNOWN',
      message: "We couldn't verify whether this video is public. Please check it and try again.",
    };
    return youtubeValidationError(validation, 422);
  } catch (error) {
    const timedOut = error?.name === 'AbortError';
    const validation = {
      videoId,
      privacyStatus: 'unknown',
      accessibility: 'unknown',
      canEvaluate: false,
      reason: timedOut ? 'YOUTUBE_API_TIMEOUT' : 'YOUTUBE_API_NETWORK_ERROR',
      message: "We couldn't verify your YouTube video right now. Please try again.",
    };
    return youtubeValidationError(validation, 503);
  } finally {
    clearTimeout(timeout);
  }
}
