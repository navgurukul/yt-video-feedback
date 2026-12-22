/**
 * Mandatory language validation before a video is evaluated (English as the main spoken
 * language of the explanation).
 *
 * Applies only to the programs in scope (default: NavGurukul's School of Programming and
 * School of Business), and only after the video is confirmed Public (lib/video-visibility.js,
 * which shares the scope). Before the first evaluation call of a submission, one small Gemini call
 * listens to the video with a fixed prompt and a tiny response schema. When English is not the
 * main spoken language (or there is no spoken explanation), the video is not evaluated: the
 * server returns exactly REJECTION below. The result is kept per evaluation attempt for 30
 * minutes, so the second call of a concept video (ability to explain) is not checked again.
 *
 * Configuration (server env):
 *   LANGUAGE_CHECK=off                      turns the check off everywhere (default: on)
 *   SUBMISSION_CHECK_PROGRAMS="slug:Program;slug:Program"   programs in scope for both checks
 *                                           (visibility and language; names, any case)
 */
import { Type, MediaResolution } from '@google/genai';

/** Returned, exactly, instead of an evaluation. */
export const REJECTION = Object.freeze({
  submission_status: 'REJECTED',
  evaluation_performed: false,
  rejection_type: 'NON_ENGLISH_VIDEO',
  reason: 'The video is not in English.',
  validation_error: 'The submitted video must use English as its main spoken language.',
  resubmission_message: 'Please re-submit the video in English. English is accepted at any level, from A1 to C2.',
});
export const rejectionResult = () => ({ ...REJECTION });
/** Any submission rejection (not public, not in English): never scored, never stored. */
export const isRejection = (parsed) => !!parsed && parsed.submission_status === 'REJECTED' && parsed.evaluation_performed === false;
/** The rejection's type as an error code: VIDEO_NOT_PUBLIC or NON_ENGLISH_VIDEO. */
export const rejectionCodeOf = (parsed) => (typeof parsed?.rejection_type === 'string' && /^[A-Z_]{3,40}$/.test(parsed.rejection_type) ? parsed.rejection_type : 'VIDEO_REJECTED');

export const DEFAULT_SCOPE = 'navgurukul:School of Programming;navgurukul:School of Business';

export function languageCheckEnabled(env = process.env) {
  return String(env.LANGUAGE_CHECK ?? 'on').trim().toLowerCase() !== 'off';
}

/** [{ institutionSlug, program }] from SUBMISSION_CHECK_PROGRAMS (or the default), lower-cased. */
export function parseScope(value = process.env.SUBMISSION_CHECK_PROGRAMS) {
  const text = value === undefined || value === null || String(value).trim() === '' ? DEFAULT_SCOPE : String(value);
  return text.split(';').map((s) => s.trim()).filter(Boolean).map((entry) => {
    const i = entry.indexOf(':');
    if (i <= 0) throw new Error(`SUBMISSION_CHECK_PROGRAMS: "${entry}" must be "institution-slug:Program name"`);
    return { institutionSlug: entry.slice(0, i).trim().toLowerCase(), program: entry.slice(i + 1).trim().toLowerCase() };
  });
}

export function inScope({ institutionSlug, programName }, scope = parseScope()) {
  if (!institutionSlug || !programName) return false;
  const slug = String(institutionSlug).trim().toLowerCase();
  const name = String(programName).trim().toLowerCase();
  return scope.some((s) => s.institutionSlug === slug && s.program === name);
}

/**
 * The program an evaluation request belongs to: from the server-built configuration, else the
 * video assignment, else the phase name (the same ways the duplicate-video check finds the
 * phase). Returns { institutionSlug, programName } or null (custom evaluations have none).
 */
export async function resolveEvaluationProgram({ body, institutionId, evaluationConfig }, db = null) {
  // The app's pool, loaded only when needed (tests pass their own and never load db.js).
  if (!db) db = (await import('../db.js')).pgPool;
  if (body.evaluationKind === 'custom' || body.evaluationType === 'custom' || body.videoType === 'other') return null;
  const one = async (sql, params) => (await db.query(sql, params)).rows[0] || null;
  const SELECT = `SELECT i.slug AS institution_slug, p.name AS program_name
                    FROM programs p JOIN institutions i ON i.id = p.institution_id`;
  let row = null;
  if (evaluationConfig?.programId) {
    row = await one(`${SELECT} WHERE p.id::text = $1 AND p.institution_id = $2`, [String(evaluationConfig.programId), institutionId]);
  }
  if (!row && body.videoAssignmentId) {
    row = await one(`${SELECT} JOIN phases ph ON ph.program_id = p.id JOIN video_assignments va ON va.phase_id = ph.id
                      WHERE va.id::text = $1 AND p.institution_id = $2`, [String(body.videoAssignmentId), institutionId]);
  }
  const phaseName = String(body.selectedPhase || '').trim();
  if (!row && phaseName) {
    row = await one(`${SELECT} JOIN phases ph ON ph.program_id = p.id
                      WHERE p.institution_id = $1 AND lower(ph.name) = lower($2) ORDER BY p.name LIMIT 1`, [institutionId, phaseName]);
  }
  return row ? { institutionSlug: row.institution_slug, programName: row.program_name } : null;
}

// ---- the check itself ----------------------------------------------------------------

export const CHECK_PROMPT = `MANDATORY LANGUAGE VALIDATION. Do not evaluate the video. Only determine its language.

1. Determine the main spoken language used to explain the concepts in the video.
2. The video must use English for its main spoken explanation.
   - English is valid at every proficiency level, including A1, A2, B1, B2, C1, and C2.
   - Do not consider accent, pronunciation, grammar, or speaking speed.
   - Do not consider written text or code on screen. If there is no spoken explanation, report that.
3. For a mixed-language video, English counts as the main language only if most of the explanation is spoken in English.
   Short words, technical terms, names, or quotations in another language do not change the main language.

Return only the JSON described by the response schema.`;

export const CHECK_SCHEMA = {
  type: Type.OBJECT,
  required: ['has_spoken_explanation', 'main_spoken_language', 'english_is_main_language'],
  properties: {
    has_spoken_explanation: { type: Type.BOOLEAN, description: 'true if a person explains the content by speaking; false for silent, music-only or text-only videos' },
    main_spoken_language: { type: Type.STRING, description: 'The main spoken language of the explanation (e.g. English, Hindi), or "none"' },
    english_is_main_language: { type: Type.BOOLEAN, description: 'true if English is the main spoken language of the explanation, at any level' },
  },
};

export const CHECK_CONFIG = {
  temperature: 0,
  responseMimeType: 'application/json',
  responseSchema: CHECK_SCHEMA,
  // Only the speech matters: low video resolution keeps the extra pass cheap.
  mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
};

/** Accept (true) or reject (false) from the check's answer; throws on an unusable answer. */
export function decide(answer) {
  if (!answer || typeof answer !== 'object') throw new Error('Language check returned no usable result');
  const { has_spoken_explanation: spoken, english_is_main_language: english } = answer;
  if (typeof spoken !== 'boolean' || typeof english !== 'boolean') throw new Error('Language check returned no usable result');
  return spoken && english;
}

/** One Gemini call on the video. `ai` is a GoogleGenAI client. Returns { answer, usage }. */
export async function runLanguageCheck({ ai, model, videoUrl }) {
  const response = await ai.models.generateContent({
    model,
    config: CHECK_CONFIG,
    contents: [{ role: 'user', parts: [{ fileData: { fileUri: videoUrl, mimeType: 'video/*' } }, { text: CHECK_PROMPT }] }],
  });
  const text = typeof response.text === 'function' ? response.text() : response.text;
  let answer = null;
  try { answer = JSON.parse(text); } catch {
    const m = String(text || '').match(/\{[\s\S]*\}/);
    if (m) { try { answer = JSON.parse(m[0]); } catch { /* unusable */ } }
  }
  return { answer, usage: response.usageMetadata ?? null };
}

// ---- per-attempt memory and the gate --------------------------------------------------

const TTL_MS = 30 * 60 * 1000; // as long as the duplicate-video reservation
const memory = new Map(); // key → { at, accepted, answer }

export function clearLanguageCheckMemory() { memory.clear(); }

/**
 * Runs the check once per (institution, attempt, video) and remembers the outcome.
 * `run()` performs the Gemini call ({ answer, usage }). Errors from run() propagate (the caller
 * treats them like any other Gemini error); nothing is remembered then.
 * Returns { accepted, answer, usage, fromMemory }.
 */
export async function languageGate({ institutionId, attemptId, videoId, run, now = Date.now() }) {
  const key = attemptId && videoId ? `${institutionId}|${attemptId}|${videoId}` : null;
  for (const [k, v] of memory) if (now - v.at > TTL_MS) memory.delete(k);
  if (key && memory.has(key)) {
    const m = memory.get(key);
    return { accepted: m.accepted, answer: m.answer, usage: null, fromMemory: true };
  }
  const { answer, usage } = await run();
  const accepted = decide(answer);
  if (key) memory.set(key, { at: now, accepted, answer });
  if (memory.size > 5000) memory.delete(memory.keys().next().value);
  return { accepted, answer, usage, fromMemory: false };
}
