import test from 'node:test';
import assert from 'node:assert/strict';
import { extractYouTubeVideoId, validateYouTubeVideo } from './lib/youtube-validation.js';

const originalKey = process.env.YOUTUBE_API_KEY;

function setKey(value) {
  if (value === undefined) delete process.env.YOUTUBE_API_KEY;
  else process.env.YOUTUBE_API_KEY = value;
}

function mockFetch(responseStatus, body) {
  return async (url, init) => ({
    ok: responseStatus >= 200 && responseStatus < 300,
    status: responseStatus,
    json: async () => body,
  });
}

test('extracts supported YouTube URL formats', () => {
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeVideoId('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeVideoId('https://youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeVideoId('https://youtube.com/embed/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeVideoId('https://youtube.com/live/abcdefghijk'), 'abcdefghijk');
  assert.equal(extractYouTubeVideoId('https://example.com/watch?v=abcdefghijk'), null);
});

test('rejects invalid URL without calling YouTube API', async () => {
  setKey('test-key');
  let calls = 0;
  const result = await validateYouTubeVideo('https://example.com/video', {
    fetchImpl: async () => { calls += 1; },
  });
  assert.equal(result.statusCode, 400);
  assert.equal(calls, 0);
  assert.equal(result.body.validation.reason, 'INVALID_YOUTUBE_URL');
});

test('allows confirmed public video', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: mockFetch(200, { items: [{ status: { privacyStatus: 'public' } }] }),
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.validation.canEvaluate, true);
  assert.equal(result.body.validation.privacyStatus, 'public');
});

test('rejects unlisted video', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: mockFetch(200, { items: [{ status: { privacyStatus: 'unlisted' } }] }),
  });
  assert.equal(result.statusCode, 400);
  assert.equal(result.body.validation.privacyStatus, 'unlisted');
  assert.equal(result.body.validation.canEvaluate, false);
});

test('rejects confirmed private video', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: mockFetch(200, { items: [{ status: { privacyStatus: 'private' } }] }),
  });
  assert.equal(result.statusCode, 403);
  assert.equal(result.body.validation.privacyStatus, 'private');
});

test('does not classify empty items as private', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: mockFetch(200, { items: [] }),
  });
  assert.equal(result.statusCode, 404);
  assert.equal(result.body.validation.privacyStatus, 'unknown');
  assert.equal(result.body.validation.accessibility, 'unavailable');
  assert.equal(result.body.validation.reason, 'VIDEO_UNAVAILABLE');
});

test('handles quota failure as temporary API error', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: mockFetch(403, { error: { message: 'quotaExceeded', errors: [{ reason: 'quotaExceeded' }] } }),
  });
  assert.equal(result.statusCode, 429);
  assert.equal(result.body.validation.reason, 'YOUTUBE_API_QUOTA_EXCEEDED');
  assert.equal(result.body.validation.canEvaluate, false);
});

test('handles timeout as temporary API error', async () => {
  setKey('test-key');
  const result = await validateYouTubeVideo('https://youtu.be/abcdefghijk', {
    fetchImpl: async () => { throw new DOMException('The operation was aborted', 'AbortError'); },
  });
  assert.equal(result.statusCode, 503);
  assert.equal(result.body.validation.reason, 'YOUTUBE_API_TIMEOUT');
});

test.after(() => setKey(originalKey));
