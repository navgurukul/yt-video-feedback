/**
 * The mandatory submission checks, in their fixed order, for a video in a program in scope:
 *   1. VISIBILITY  the YouTube video is confirmed Public       (lib/video-visibility.js)
 *   2. LANGUAGE    English is the main spoken language          (lib/language-check.js)
 *   3. only then   normal evaluation (rubric scores and feedback, by the caller)
 * A later check never runs when an earlier one rejects the video.
 *
 * Returns { accepted: true } or { accepted: false, rejection, check, usage }, where `rejection`
 * is the exact REJECTED result to return instead of an evaluation and `check` describes why.
 * Throws VisibilityCheckUnavailable when YouTube cannot confirm the visibility (no evaluation,
 * retryable), and the language check's errors (handled like any other Gemini error).
 */
import { visibilityGate, visibilityRejectionResult } from './video-visibility.js';
import { languageGate, rejectionResult } from './language-check.js';

export async function runSubmissionChecks({
  visibility = true,
  language = true,
  institutionId,
  attemptId,
  videoId,
  fetchStatus, // () => privacyStatus           (YouTube Data API)
  runLanguage, // () => ({ answer, usage })      (one Gemini call)
}) {
  if (visibility) {
    const v = await visibilityGate({ institutionId, attemptId, videoId, run: fetchStatus });
    if (!v.accepted) {
      return { accepted: false, rejection: visibilityRejectionResult(), check: { visibility_check: { privacy_status: v.privacyStatus } }, usage: null };
    }
  }
  if (language) {
    const g = await languageGate({ institutionId, attemptId, videoId: attemptId ? videoId : null, run: runLanguage });
    if (!g.accepted) {
      return {
        accepted: false,
        rejection: rejectionResult(),
        check: { language_check: { main_spoken_language: g.answer?.main_spoken_language ?? null, has_spoken_explanation: g.answer?.has_spoken_explanation ?? null } },
        usage: g.usage ?? null,
      };
    }
  }
  return { accepted: true };
}
