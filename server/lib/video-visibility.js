/**
 * Mandatory visibility validation before a video is evaluated: the YouTube video must be
 * confirmed Public. Runs first, before the language check (lib/language-check.js) and before
 * any evaluation, for the same programs in scope (SUBMISSION_CHECK_PROGRAMS).
 *
 * Gemini can only read Public YouTube videos, and YouTube's link preview answers for Public and
 * Unlisted alike, so the server asks the YouTube Data API (videos.list, part=status, 1 quota
 * unit) for the video's privacyStatus:
 *   public                  → accepted
 *   unlisted / private / …  → rejected with exactly VISIBILITY_REJECTION
 *   no result               → rejected (private, deleted, or a wrong id)
 * When YouTube cannot answer (no key, quota used up, network, outage), the visibility is not
 * confirmed, so the video is not evaluated either: the caller returns a retryable error.
 *
 * A confirmed Public result is kept per evaluation attempt for 30 minutes (the second call of a
 * concept video is not checked again). A rejection is never kept: once the learner sets the
 * video to Public, the next try is checked afresh.
 *
 * Configuration (server env):
 *   YOUTUBE_API_KEY      an API key of a Google Cloud project with the YouTube Data API v3 on
 *   VISIBILITY_CHECK=off turns the check off everywhere (default: on)
 *
 * The API key travels only in the request URL: never log the URL.
 */

/** Returned, exactly, instead of an evaluation. */
export const VISIBILITY_REJECTION = Object.freeze({
  submission_status: 'REJECTED',
  evaluation_performed: false,
  rejection_type: 'VIDEO_NOT_PUBLIC',
  reason: 'The video is not public.',
  validation_error: 'The submitted YouTube video must be set to Public.',
  resubmission_message: 'Please set the video to Public on YouTube and re-submit it.',
});
export const visibilityRejectionResult = () => ({ ...VISIBILITY_REJECTION });

export function visibilityCheckEnabled(env = process.env) {
  return String(env.VISIBILITY_CHECK ?? 'on').trim().toLowerCase() !== 'off';
}

/** YouTube could not confirm the visibility: not a rejection, a retryable failure. */
export class VisibilityCheckUnavailable extends Error {
  constructor(message, { status = null } = {}) {
    super(message);
    this.name = 'VisibilityCheckUnavailable';
    this.code = 'VISIBILITY_CHECK_UNAVAILABLE';
    this.httpStatus = status;
  }
}

export const YOUTUBE_VIDEOS_ENDPOINT = 'https://www.googleapis.com/youtube/v3/videos';

/**
 * The video's privacyStatus, lower-cased ('public', 'unlisted', 'private', …), or 'not_found'
 * when YouTube returns no video for the id. Throws VisibilityCheckUnavailable when YouTube
 * cannot answer. Error messages never contain the key.
 */
export async function fetchPrivacyStatus({ videoId, apiKey = process.env.YOUTUBE_API_KEY, fetchImpl = globalThis.fetch, timeoutMs = 8000 }) {
  if (!videoId) return 'not_found';
  if (!apiKey || !String(apiKey).trim()) throw new VisibilityCheckUnavailable('YOUTUBE_API_KEY is not set on the server');
  const url = `${YOUTUBE_VIDEOS_ENDPOINT}?part=status&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(String(apiKey).trim())}`;
  let res;
  try {
    res = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new VisibilityCheckUnavailable(`YouTube could not be reached (${e?.name === 'TimeoutError' ? 'timed out' : e?.name || 'network error'})`);
  }
  if (!res.ok) {
    let reason = '';
    try { reason = (await res.json())?.error?.errors?.[0]?.reason || ''; } catch { /* no body */ }
    throw new VisibilityCheckUnavailable(`YouTube answered ${res.status}${reason ? ` (${reason})` : ''}`, { status: res.status });
  }
  let data;
  try { data = await res.json(); } catch { throw new VisibilityCheckUnavailable('YouTube returned an unreadable answer'); }
  const item = Array.isArray(data?.items) ? data.items[0] : null;
  if (!item) return 'not_found';
  const status = item.status?.privacyStatus;
  if (typeof status !== 'string' || !status.trim()) throw new VisibilityCheckUnavailable('YouTube returned no privacy status');
  return status.trim().toLowerCase();
}

/** Only a confirmed Public video passes. */
export const isPublic = (privacyStatus) => privacyStatus === 'public';

// ---- per-attempt memory and the gate --------------------------------------------------

const TTL_MS = 30 * 60 * 1000; // as long as the duplicate-video reservation
const memory = new Map(); // key → { at }   (confirmed Public only)

export function clearVisibilityMemory() { memory.clear(); }

/**
 * Checks once per (institution, attempt, video) until Public is confirmed. `run()` returns the
 * privacyStatus. Errors from run() propagate; nothing is remembered then.
 * Returns { accepted, privacyStatus, fromMemory }.
 */
export async function visibilityGate({ institutionId, attemptId, videoId, run, now = Date.now() }) {
  const key = attemptId && videoId ? `${institutionId}|${attemptId}|${videoId}` : null;
  for (const [k, v] of memory) if (now - v.at > TTL_MS) memory.delete(k);
  if (key && memory.has(key)) return { accepted: true, privacyStatus: 'public', fromMemory: true };
  const privacyStatus = await run();
  const accepted = isPublic(privacyStatus);
  if (accepted && key) memory.set(key, { at: now });
  if (memory.size > 5000) memory.delete(memory.keys().next().value);
  return { accepted, privacyStatus, fromMemory: false };
}
