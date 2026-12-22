// Mandatory submission checks: visibility (lib/video-visibility.js) and the fixed order
// visibility → English → evaluation (lib/submission-checks.js). No database and no network:
// YouTube and Gemini are stubs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VISIBILITY_REJECTION, visibilityRejectionResult, visibilityCheckEnabled, fetchPrivacyStatus, isPublic,
  visibilityGate, clearVisibilityMemory, VisibilityCheckUnavailable, YOUTUBE_VIDEOS_ENDPOINT, resolveYouTubeKey,
} from '../lib/video-visibility.js';
import { clearLanguageCheckMemory, isRejection, rejectionCodeOf } from '../lib/language-check.js';
import { runSubmissionChecks } from '../lib/submission-checks.js';

const KEY = 'test-key-not-real';
const answer = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const youtube = (privacyStatus) => answer(200, { kind: 'youtube#videoListResponse', items: privacyStatus ? [{ id: 'abcdefghijk', status: { privacyStatus } }] : [] });

test('the visibility rejection is exactly the agreed result', () => {
  assert.equal(JSON.stringify(visibilityRejectionResult()),
    '{"submission_status":"REJECTED","evaluation_performed":false,"rejection_type":"VIDEO_NOT_PUBLIC","reason":"The video is not public.","validation_error":"The submitted YouTube video must be set to Public.","resubmission_message":"Please set the video to Public on YouTube and re-submit it."}');
  assert.deepEqual(visibilityRejectionResult(), { ...VISIBILITY_REJECTION });
  assert.ok(Object.isFrozen(VISIBILITY_REJECTION));
  assert.equal(isRejection(visibilityRejectionResult()), true);
  assert.equal(rejectionCodeOf(visibilityRejectionResult()), 'VIDEO_NOT_PUBLIC');
});

test('switch: on unless VISIBILITY_CHECK=off', () => {
  assert.equal(visibilityCheckEnabled({}), true);
  assert.equal(visibilityCheckEnabled({ VISIBILITY_CHECK: 'on' }), true);
  assert.equal(visibilityCheckEnabled({ VISIBILITY_CHECK: ' Off ' }), false);
});

test('YouTube call: videos.list, part=status, the video id and the key; nothing else', async () => {
  let seenUrl = null;
  let seenInit = null;
  const fetchImpl = async (url, init) => { seenUrl = url; seenInit = init; return youtube('public')(); };
  assert.equal(await fetchPrivacyStatus({ videoId: 'abc-DEF_123', apiKey: KEY, fetchImpl }), 'public');
  const u = new URL(seenUrl);
  assert.equal(`${u.origin}${u.pathname}`, YOUTUBE_VIDEOS_ENDPOINT);
  assert.equal(YOUTUBE_VIDEOS_ENDPOINT, 'https://www.googleapis.com/youtube/v3/videos');
  assert.deepEqual(Object.fromEntries(u.searchParams), { part: 'status', id: 'abc-DEF_123', key: KEY });
  assert.ok(seenInit.signal, 'the call has a timeout');
});

test('the key: YOUTUBE_API_KEY first, else the Gemini key the browser sent', () => {
  assert.deepEqual(resolveYouTubeKey({ envKey: ' yt-key ', browserKey: 'gemini-key-x' }), { apiKey: 'yt-key', source: 'YOUTUBE_API_KEY' });
  assert.deepEqual(resolveYouTubeKey({ envKey: '', browserKey: 'gemini-key-x' }), { apiKey: 'gemini-key-x', source: 'browser Gemini key' });
  assert.deepEqual(resolveYouTubeKey({ envKey: undefined, browserKey: ' gemini-key-x ' }), { apiKey: 'gemini-key-x', source: 'browser Gemini key' });
  assert.deepEqual(resolveYouTubeKey({ envKey: '  ', browserKey: null }), { apiKey: null, source: null });
  assert.deepEqual(resolveYouTubeKey({ envKey: '', fallbackKey: 'institution-key' }), { apiKey: null, source: null }, 'no other key is accepted');
});

test('privacy status: public, unlisted, private, missing video', async () => {
  for (const s of ['public', 'unlisted', 'private']) {
    assert.equal(await fetchPrivacyStatus({ videoId: 'v', apiKey: KEY, fetchImpl: youtube(s) }), s);
  }
  assert.equal(await fetchPrivacyStatus({ videoId: 'v', apiKey: KEY, fetchImpl: youtube('Public') }), 'public');
  assert.equal(await fetchPrivacyStatus({ videoId: 'v', apiKey: KEY, fetchImpl: youtube(null) }), 'not_found');
  assert.equal(await fetchPrivacyStatus({ videoId: null, apiKey: KEY, fetchImpl: () => assert.fail('no call without an id') }), 'not_found');
  assert.equal(isPublic('public'), true);
  for (const s of ['unlisted', 'private', 'not_found', 'PUBLIC', undefined]) assert.equal(isPublic(s), false);
});

test('YouTube cannot answer → VisibilityCheckUnavailable, and the key never appears in the error', async () => {
  const cases = [
    { apiKey: '', fetchImpl: youtube('public'), match: /set YOUTUBE_API_KEY in server\/\.env/ },
    { apiKey: undefined, fetchImpl: youtube('public'), match: /set YOUTUBE_API_KEY in server\/\.env/ },
    { apiKey: KEY, fetchImpl: answer(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }), match: /YouTube answered 403 \(quotaExceeded\) using YOUTUBE_API_KEY - the YouTube Data API daily quota is used up/ },
    { apiKey: KEY, fetchImpl: answer(400, { error: { errors: [{ reason: 'keyInvalid' }] } }), match: /YouTube answered 400 \(keyInvalid\) using YOUTUBE_API_KEY - check that "YouTube Data API v3" is enabled/ },
    { apiKey: KEY, keySource: 'browser Gemini key', fetchImpl: answer(403, { error: { status: 'PERMISSION_DENIED', errors: [{ reason: 'accessNotConfigured' }], details: [{ reason: 'SERVICE_DISABLED' }] } }),
      match: /YouTube answered 403 \(accessNotConfigured, PERMISSION_DENIED, SERVICE_DISABLED\) using browser Gemini key - the Gemini key saved in the app cannot use the YouTube Data API: enable "YouTube Data API v3"/ },
    { apiKey: KEY, fetchImpl: answer(503, null), match: /YouTube answered 503/ },
    { apiKey: KEY, fetchImpl: async () => { throw Object.assign(new Error(`getaddrinfo ENOTFOUND ?key=${KEY}`), { name: 'TypeError' }); }, match: /could not be reached \(TypeError\)/ },
    { apiKey: KEY, fetchImpl: async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); }, match: /timed out/ },
    { apiKey: KEY, fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('bad'); } }), match: /unreadable/ },
    { apiKey: KEY, fetchImpl: answer(200, { items: [{ id: 'v', status: {} }] }), match: /no privacy status/ },
  ];
  for (const c of cases) {
    const env = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    try {
      await assert.rejects(fetchPrivacyStatus({ videoId: 'v', apiKey: c.apiKey, keySource: c.keySource, fetchImpl: c.fetchImpl }), (e) => {
        assert.ok(e instanceof VisibilityCheckUnavailable);
        assert.equal(e.code, 'VISIBILITY_CHECK_UNAVAILABLE');
        assert.match(e.message, c.match);
        assert.ok(!e.message.includes(KEY), 'no key in the message');
        return true;
      });
    } finally {
      if (env !== undefined) process.env.YOUTUBE_API_KEY = env;
    }
  }
});

test('visibility gate: remembers a confirmed Public per attempt, never a rejection or an error', async () => {
  clearVisibilityMemory();
  let calls = 0;
  const status = (s) => async () => { calls += 1; return s; };

  const a = await visibilityGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: status('public') });
  assert.deepEqual([a.accepted, a.fromMemory, calls], [true, false, 1]);
  const b = await visibilityGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: status('private') });
  assert.deepEqual([b.accepted, b.fromMemory, calls], [true, true, 1]); // concept video's second call

  // a rejection is checked again next time (the learner may have made the video Public)
  await visibilityGate({ institutionId: 'i1', attemptId: 'a2', videoId: 'v2', run: status('unlisted') });
  const c = await visibilityGate({ institutionId: 'i1', attemptId: 'a2', videoId: 'v2', run: status('public') });
  assert.deepEqual([c.accepted, c.privacyStatus, c.fromMemory, calls], [true, 'public', false, 3]);

  await assert.rejects(visibilityGate({ institutionId: 'i1', attemptId: 'a3', videoId: 'v3', run: async () => { throw new VisibilityCheckUnavailable('down'); } }), /down/);
  const d = await visibilityGate({ institutionId: 'i1', attemptId: 'a3', videoId: 'v3', run: status('private') });
  assert.deepEqual([d.accepted, d.privacyStatus], [false, 'private']);

  // other institutions and later times do not share it
  const e = await visibilityGate({ institutionId: 'i2', attemptId: 'a1', videoId: 'v1', run: status('private') });
  assert.equal(e.accepted, false);
  const f = await visibilityGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: status('private'), now: Date.now() + 31 * 60 * 1000 });
  assert.equal(f.accepted, false);

  // without an attempt (admin test), nothing is remembered
  calls = 0;
  await visibilityGate({ institutionId: 'i1', attemptId: null, videoId: 'v9', run: status('public') });
  await visibilityGate({ institutionId: 'i1', attemptId: null, videoId: 'v9', run: status('public') });
  assert.equal(calls, 2);
});

// ---- the order: visibility → English → evaluation ------------------------------------

const english = { answer: { has_spoken_explanation: true, main_spoken_language: 'English', english_is_main_language: true }, usage: { totalTokenCount: 7 } };
const hindi = { answer: { has_spoken_explanation: true, main_spoken_language: 'Hindi', english_is_main_language: false }, usage: { totalTokenCount: 9 } };

function harness({ status = 'public', language = english } = {}) {
  const calls = [];
  return {
    calls,
    fetchStatus: async () => { calls.push('visibility'); if (status instanceof Error) throw status; return status; },
    runLanguage: async () => { calls.push('language'); if (language instanceof Error) throw language; return language; },
  };
}
const fresh = () => { clearVisibilityMemory(); clearLanguageCheckMemory(); };
let n = 0;
const ids = () => ({ institutionId: 'i1', attemptId: `att-${++n}`, videoId: `vid-${n}` });

test('order: a Public English video passes both checks, visibility first', async () => {
  fresh();
  const h = harness();
  assert.deepEqual(await runSubmissionChecks({ ...ids(), ...h }), { accepted: true });
  assert.deepEqual(h.calls, ['visibility', 'language']);
});

test('order: a video that is not Public is rejected without the language check', async () => {
  for (const status of ['unlisted', 'private', 'not_found']) {
    fresh();
    const h = harness({ status });
    const out = await runSubmissionChecks({ ...ids(), ...h });
    assert.equal(out.accepted, false);
    assert.deepEqual(out.rejection, visibilityRejectionResult());
    assert.deepEqual(out.check, { visibility_check: { privacy_status: status } });
    assert.deepEqual(h.calls, ['visibility'], 'no Gemini call for a video that is not Public');
  }
});

test('order: a Public video not in English is rejected after the visibility check', async () => {
  fresh();
  const h = harness({ language: hindi });
  const out = await runSubmissionChecks({ ...ids(), ...h });
  assert.equal(out.accepted, false);
  assert.equal(out.rejection.rejection_type, 'NON_ENGLISH_VIDEO');
  assert.deepEqual(out.check, { language_check: { main_spoken_language: 'Hindi', has_spoken_explanation: true } });
  assert.deepEqual(out.usage, { totalTokenCount: 9 });
  assert.deepEqual(h.calls, ['visibility', 'language']);
});

test('order: YouTube unavailable → error, no language check, no evaluation', async () => {
  fresh();
  const h = harness({ status: new VisibilityCheckUnavailable('YouTube answered 503') });
  await assert.rejects(runSubmissionChecks({ ...ids(), ...h }), (e) => e.code === 'VISIBILITY_CHECK_UNAVAILABLE');
  assert.deepEqual(h.calls, ['visibility']);
});

test('order: a language-check error propagates (handled like a Gemini error)', async () => {
  fresh();
  const h = harness({ language: Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }) });
  await assert.rejects(runSubmissionChecks({ ...ids(), ...h }), /RESOURCE_EXHAUSTED/);
  assert.deepEqual(h.calls, ['visibility', 'language']);
});

test('switches: each check can be turned off on its own', async () => {
  fresh();
  let h = harness({ status: 'private' });
  assert.deepEqual(await runSubmissionChecks({ ...ids(), ...h, visibility: false }), { accepted: true });
  assert.deepEqual(h.calls, ['language']);
  h = harness({ language: hindi });
  assert.deepEqual(await runSubmissionChecks({ ...ids(), ...h, language: false }), { accepted: true });
  assert.deepEqual(h.calls, ['visibility']);
});

test('a concept video\'s second evaluation call reuses both results', async () => {
  fresh();
  const h = harness();
  const same = ids();
  await runSubmissionChecks({ ...same, ...h });
  await runSubmissionChecks({ ...same, ...h }); // ability to explain
  assert.deepEqual(h.calls, ['visibility', 'language']);
});
