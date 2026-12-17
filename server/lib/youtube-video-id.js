const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

export function extractYouTubeVideoId(videoUrl) {
  if (typeof videoUrl !== 'string') return null;

  let url;
  try {
    url = new URL(videoUrl);
  } catch {
    return null;
  }

  if (!['http:', 'https:'].includes(url.protocol) || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) {
    return null;
  }

  const segments = url.pathname.split('/').filter(Boolean);
  let videoId = null;

  if (url.hostname.toLowerCase() === 'youtu.be') {
    videoId = segments[0];
  } else if (url.pathname === '/watch') {
    videoId = url.searchParams.get('v');
  } else if (['shorts', 'embed', 'live', 'v'].includes(segments[0])) {
    videoId = segments[1];
  }

  return videoId && VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
}