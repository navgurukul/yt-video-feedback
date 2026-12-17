import assert from 'node:assert/strict';
import test from 'node:test';
import { extractYouTubeVideoId } from '../lib/youtube-video-id.js';

const VIDEO_ID = 'dQw4w9WgXcQ';

test('extracts one video ID across supported YouTube URL forms', () => {
  const urls = [
    `https://www.youtube.com/watch?v=${VIDEO_ID}&t=20`,
    `https://youtu.be/${VIDEO_ID}?si=tracking`,
    `https://m.youtube.com/shorts/${VIDEO_ID}`,
    `https://www.youtube.com/embed/${VIDEO_ID}`,
    `https://youtube.com/live/${VIDEO_ID}`,
    `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`,
  ];

  for (const url of urls) assert.equal(extractYouTubeVideoId(url), VIDEO_ID);
});

test('rejects unsupported hosts, protocols, and malformed video IDs', () => {
  assert.equal(extractYouTubeVideoId(`https://not-youtube.com/watch?v=${VIDEO_ID}`), null);
  assert.equal(extractYouTubeVideoId(`ftp://youtube.com/watch?v=${VIDEO_ID}`), null);
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=too-short'), null);
  assert.equal(extractYouTubeVideoId(`https://youtube.com/playlist?list=${VIDEO_ID}`), null);
  assert.equal(extractYouTubeVideoId('not a URL'), null);
});