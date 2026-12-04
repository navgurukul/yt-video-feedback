-- ==================================================================================
-- Dashboard component: Concept Explanation Summary View
-- Database: TEST (test_ghar_central_db). Includes campus_name and school_name for Superset filters.
-- Per student (anyone with a concept-video evaluation) and phase: videos cleared (accuracy > 80, latest
-- evaluation per video), share of evaluated videos cleared, latest ability-to-explain level.
-- ==================================================================================
WITH
scope AS (                -- Navgurukul / School of Programming in the multi-tenant tools
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i
    JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Programming'
),
eligible_students AS (
     SELECT DISTINCT ON (LOWER(TRIM(s."Navgurukul_Email")))
                     LOWER(TRIM(s."Navgurukul_Email")) AS email,
                     TRIM(c."Campus_Name") AS campus_name,
                     TRIM(s."Select_School1") AS school_name
          FROM public.tbl_ghar_add_student s
          JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
      WHERE s."Status" IN ('Active', 'Intern (In Campus)')
           AND TRIM(s."Select_School1") IN ('School of Programming',
                       'Bachelor of Computer Applications- Eternal 24-27',
                       'Bachelor of Computer Applications- Eternal 25-28',
                       'Bachelor of Computer Applications- Eternal 26-29')
           AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
      ORDER BY LOWER(TRIM(s."Navgurukul_Email")), c."ID"::text
),
nav_phases AS (
  SELECT ph.id AS phase_uuid,
                     ROW_NUMBER() OVER (ORDER BY ph.sort_order, ph.name) AS phase_no,
         ph.name AS phase_name
    FROM public.phases ph
    JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
concept_videos AS (       -- concept videos of each phase; numbered as in the original syllabus table
                          -- (tbl_ailabls_ytfeedback_phasevideos, as production), videos added later after them
  SELECT x.video_uuid, x.phase_no, x.phase_name, x.video_title,
         COALESCE(x.legacy_number,
                  COALESCE(MAX(x.legacy_number) OVER (PARTITION BY x.phase_no), 0)
                  + ROW_NUMBER() OVER (PARTITION BY x.phase_no, (x.legacy_number IS NULL)
                                       ORDER BY x.sort_order, x.video_title)) AS video_number
    FROM (SELECT va.id AS video_uuid, np.phase_no, np.phase_name, va.title AS video_title, va.sort_order,
                 lv.legacy_number
            FROM public.video_assignments va
            JOIN nav_phases np ON np.phase_uuid = va.phase_id
            LEFT JOIN (SELECT phase_id AS phase_no, LOWER(TRIM(video_title)) AS title_key, MIN(n) AS legacy_number
                         FROM (SELECT pv.phase_id, pv.video_title,
                                      ROW_NUMBER() OVER (PARTITION BY pv.phase_id ORDER BY pv.id) AS n
                                 FROM public.tbl_ailabls_ytfeedback_phasevideos pv) z
                        GROUP BY phase_id, LOWER(TRIM(video_title))) lv
                   ON lv.phase_no = np.phase_no AND lv.title_key = LOWER(TRIM(va.title))
           WHERE va.video_type = 'concept' AND va.is_active) x
),
concept_matches AS (      -- every concept-video evaluation x every video it matches: by video title,
                          -- or "title - phase name" (same rule as production)
     SELECT ce.id, es.campus_name, es.school_name, LOWER(TRIM(ce.email)) AS email, v.phase_no, v.phase_name,
         v.video_uuid, v.video_number, v.video_title,
         ce.concept_explanation_accuracy::text AS concept_explanation_accuracy,
         ce.ability_to_explain_evaluation, ce.ability_to_explain_feedback, ce.concept_explanation_feedback,
         ce.created_at
    FROM public.tbl_ailabs_ytfeedback_concept_evaluations ce
    JOIN scope s ON s.institution_id = ce.institution_id
     JOIN eligible_students es ON es.email = LOWER(TRIM(ce.email))
    JOIN concept_videos v
      ON LOWER(TRIM(ce.page_name)) = LOWER(TRIM(v.video_title))
      OR LOWER(TRIM(ce.page_name)) = LOWER(TRIM(v.video_title || ' - ' || v.phase_name))
),
latest_video_eval AS (    -- latest evaluation per student and video
  SELECT DISTINCT ON (email, phase_no, video_uuid)
       email, campus_name, school_name, phase_no, video_uuid,
       concept_explanation_accuracy, ability_to_explain_evaluation, created_at
    FROM concept_matches
   ORDER BY email, phase_no, video_uuid, created_at DESC
),
phase_metrics AS (
     SELECT s.email, s.campus_name, s.school_name, ph.phase_no, ph.phase_name,
         COUNT(l.video_uuid) AS evaluated_videos,
         COUNT(*) FILTER (WHERE NULLIF(REGEXP_REPLACE(COALESCE(l.concept_explanation_accuracy, ''), '%', '', 'g'), '')::numeric > 80) AS videos_cleared,
         (SELECT l2.ability_to_explain_evaluation
            FROM latest_video_eval l2
           WHERE l2.email = s.email AND l2.phase_no = ph.phase_no
           ORDER BY l2.created_at DESC LIMIT 1) AS last_level
     FROM (SELECT DISTINCT email, campus_name, school_name FROM latest_video_eval) s
   CROSS JOIN nav_phases ph
    LEFT JOIN latest_video_eval l ON l.email = s.email AND l.phase_no = ph.phase_no
     GROUP BY s.email, s.campus_name, s.school_name, ph.phase_no, ph.phase_name
)
SELECT email,
           campus_name,
           school_name,
     COALESCE((regexp_match(phase_name, '^(Phase\s+\d+)', 'i'))[1], CONCAT('Phase ', phase_no)) AS phase_name,
       CASE WHEN evaluated_videos = 0 THEN '-'
            WHEN videos_cleared = 0   THEN '0'
            ELSE videos_cleared::text END AS videos_cleared,
       CASE WHEN evaluated_videos = 0 THEN '-'
            ELSE ROUND(videos_cleared::numeric * 100 / evaluated_videos)::text || '%' END AS video_cleared_accuracy,
       COALESCE(last_level, '—') AS last_ability_to_explain_level
  FROM phase_metrics
 ORDER BY email, phase_no
