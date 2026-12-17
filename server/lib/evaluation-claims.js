import { createHash } from 'node:crypto';
import { pgPool } from '../db.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DUPLICATE_MESSAGE = 'This YouTube video has already been submitted for this phase and cannot be evaluated again.';

export class DuplicateVideoError extends Error {
  constructor() {
    super(DUPLICATE_MESSAGE);
    this.status = 409;
    this.code = 'DUPLICATE_VIDEO';
  }
}

export async function resolveEvaluationPhaseKey({ body, institutionId, evaluationConfig }) {
  if (body.evaluationKind === 'custom' || body.evaluationType === 'custom' || body.videoType === 'other') return null;

  if (evaluationConfig?.phaseId) return `phase:${evaluationConfig.phaseId}`;

  if (body.videoAssignmentId) {
    const assignment = await pgPool.query(
      `SELECT va.phase_id::text AS phase_id
         FROM video_assignments va
         JOIN phases ph ON ph.id = va.phase_id
         JOIN programs p ON p.id = ph.program_id
        WHERE va.id::text = $1 AND p.institution_id = $2`,
      [String(body.videoAssignmentId), institutionId]);
    if (assignment.rows[0]?.phase_id) return `phase:${assignment.rows[0].phase_id}`;
  }

  const phaseName = String(body.selectedPhase || '').trim();
  if (!phaseName) return null;

  const matchingPhases = await pgPool.query(
    `SELECT ph.id::text AS phase_id
       FROM phases ph
       JOIN programs p ON p.id = ph.program_id
      WHERE p.institution_id = $1
        AND (lower(ph.name) = lower($2)
             OR ph.id = (
               SELECT phase_id FROM legacy_phase_name_map WHERE lower(old_name) = lower($2) LIMIT 1
             ))
      LIMIT 2`,
    [institutionId, phaseName]);
  if (matchingPhases.rows.length === 1) return `phase:${matchingPhases.rows[0].phase_id}`;

  const normalizedName = phaseName.normalize('NFKC').toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
  return `legacy:${normalizedName}`;
}

export function resolveEvaluationAttemptId(value, { institutionId, userId, phaseKey, videoId }) {
  if (value !== undefined && value !== null && value !== '') {
    return typeof value === 'string' && UUID_PATTERN.test(value) ? value : null;
  }

  const digest = createHash('sha256')
    .update(`${institutionId}:${userId}:${phaseKey}:${videoId}`)
    .digest('hex')
    .slice(0, 32)
    .split('');
  digest[12] = '5';
  digest[16] = 'a';
  const hex = digest.join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function reserveEvaluationVideo({ institutionId, phaseKey, videoId, attemptId, userId }) {
  const result = await pgPool.query(
    `INSERT INTO public.evaluation_video_claims (
       institution_id, phase_key, youtube_video_id, attempt_id, user_id, status, expires_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, 'reserved', NOW() + INTERVAL '30 minutes', NOW())
     ON CONFLICT (institution_id, phase_key, youtube_video_id) DO UPDATE
       SET attempt_id = EXCLUDED.attempt_id,
           user_id = EXCLUDED.user_id,
           status = 'reserved',
           evaluation_id = NULL,
           evaluation_type = NULL,
           expires_at = NOW() + INTERVAL '30 minutes',
           updated_at = NOW()
       WHERE evaluation_video_claims.status = 'reserved'
         AND (evaluation_video_claims.expires_at <= NOW()
              OR (evaluation_video_claims.attempt_id = EXCLUDED.attempt_id
                  AND evaluation_video_claims.user_id = EXCLUDED.user_id))
     RETURNING attempt_id`,
    [institutionId, phaseKey, videoId, attemptId, String(userId)]);

  if (!result.rows.length) throw new DuplicateVideoError();
}

export async function releaseEvaluationVideoClaim({ institutionId, attemptId, userId }) {
  if (!attemptId || !UUID_PATTERN.test(String(attemptId))) return;
  await pgPool.query(
    `UPDATE public.evaluation_video_claims
        SET expires_at = NOW(), updated_at = NOW()
      WHERE institution_id = $1 AND attempt_id = $2 AND user_id = $3 AND status = 'reserved'`,
    [institutionId, attemptId, String(userId)]);
}

export async function insertEvaluationWithClaim({
  institutionId, phaseKey, videoId, attemptId, userId, videoType, query, values,
}) {
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    const claimResult = await client.query(
      `SELECT attempt_id, user_id, status, evaluation_id
         FROM public.evaluation_video_claims
        WHERE institution_id = $1 AND phase_key = $2 AND youtube_video_id = $3
        FOR UPDATE`,
      [institutionId, phaseKey, videoId]);
    const claim = claimResult.rows[0];

    if (!claim || claim.attempt_id !== attemptId || claim.user_id !== String(userId)) {
      throw new DuplicateVideoError();
    }

    if (claim.status === 'completed') {
      await client.query('COMMIT');
      return { rows: [{ id: claim.evaluation_id }], alreadyStored: true };
    }

    const result = await client.query(query, values);
    const evaluationId = result.rows[0]?.id;
    await client.query(
      `UPDATE public.evaluation_video_claims
          SET status = 'completed', evaluation_id = $1, evaluation_type = $2,
              expires_at = NULL, updated_at = NOW()
        WHERE institution_id = $3 AND phase_key = $4 AND youtube_video_id = $5`,
      [String(evaluationId), videoType, institutionId, phaseKey, videoId]);
    await client.query('COMMIT');
    return { ...result, alreadyStored: false };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}