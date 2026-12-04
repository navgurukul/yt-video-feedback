-- School of Business: Campus Module Timeline & Score
-- YT project submissions only. Scores use each module's assigned rubric weightages;
-- module names/order come from the VideoAnalyzer module configuration.
WITH
scope AS (
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Business' AND p.is_active
),
business_phases AS (
  SELECT ph.id AS phase_uuid,
         ROW_NUMBER() OVER (ORDER BY
           CASE ph.name
             WHEN 'GS-Project Bollywood' THEN 1
             WHEN 'GS-Data Automation' THEN 2
             ELSE ph.sort_order + 2
           END,
           ph.sort_order, ph.name) AS phase_order,
         ph.name AS phase_name
    FROM public.phases ph JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
eligible_students AS (
  SELECT c."ID"::text AS campus_id, TRIM(c."Campus_Name") AS campus_name,
         LOWER(TRIM(s."Navgurukul_Email")) AS email, TRIM(s."Select_School1") AS student_school
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)')
     AND LOWER(TRIM(s."Select_School1")) = LOWER('School of Business')
     AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
),
yt_project AS (
  SELECT e.id, LOWER(TRIM(e.email)) AS email, np.phase_uuid, np.phase_order, np.phase_name, e.created_at,
         e.project_explanation_evaluationjson::jsonb AS evaluation_json,
         COALESCE(e.rubric_id, va.rubric_id) AS rubric_id
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases np
      ON np.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(np.phase_name)) = LOWER(TRIM(e.project_name)))
    LEFT JOIN LATERAL (
      SELECT va.rubric_id FROM public.video_assignments va
       WHERE va.phase_id = np.phase_uuid AND va.video_type = 'project' AND va.is_active
       ORDER BY va.sort_order LIMIT 1
    ) va ON TRUE
),
student_phase_first AS (
  SELECT es.campus_id, es.campus_name, es.email, es.student_school, y.phase_uuid, y.phase_order, y.phase_name,
         MIN(y.created_at) AS first_submission
    FROM eligible_students es JOIN yt_project y ON y.email = es.email
  GROUP BY es.campus_id, es.campus_name, es.email, es.student_school, y.phase_uuid, y.phase_order, y.phase_name
),
student_phase_gaps AS (
  SELECT f.*,
         CASE WHEN prev.first_submission IS NULL THEN 1
              ELSE GREATEST(1, CEIL(EXTRACT(EPOCH FROM f.first_submission - prev.first_submission)::numeric / 86400))
          END AS days_taken
    FROM student_phase_first f
    LEFT JOIN LATERAL (
      SELECT p.first_submission
        FROM student_phase_first p
       WHERE p.campus_id = f.campus_id
         AND p.student_school IS NOT DISTINCT FROM f.student_school
         AND p.email = f.email
         AND p.phase_order < f.phase_order
       ORDER BY p.phase_order DESC
       LIMIT 1
    ) prev ON TRUE
),
latest_eval AS (
  SELECT DISTINCT ON (email, phase_uuid) email, phase_uuid, phase_order, rubric_id, evaluation_json
    FROM yt_project
   WHERE evaluation_json IS NOT NULL
   ORDER BY email, phase_uuid, created_at DESC
),
rubric_levels AS (
  SELECT l.email, l.phase_uuid, l.phase_order, prm.value ->> 'level' AS level,
         regexp_replace(lower(trim(prm.value ->> 'name')), '[^a-z0-9]+', ' ', 'g') AS criterion,
         COALESCE(NULLIF(regexp_replace(COALESCE(rc.value ->> 'Weightage (%)', rc.value ->> 'weightage'), '[^0-9.]', '', 'g'), '')::numeric, 0) AS weightage
    FROM latest_eval l
    JOIN public.rubrics r ON r.id = l.rubric_id
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(l.evaluation_json -> 'parameters') = 'array'
                                                THEN l.evaluation_json -> 'parameters' ELSE '[]'::jsonb END) prm
    JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.criteria::jsonb) = 'array'
                                          THEN r.criteria::jsonb ELSE '[]'::jsonb END) rc
      ON regexp_replace(lower(trim(COALESCE(rc.value ->> 'Parameter', rc.value ->> 'parameter', rc.value ->> 'Criteria'))), '[^a-z0-9]+', ' ', 'g')
       = regexp_replace(lower(trim(prm.value ->> 'name')), '[^a-z0-9]+', ' ', 'g')
),
student_phase_scores AS (
  SELECT email, phase_uuid, phase_order,
         ROUND(SUM((CASE lower(split_part(trim(level), ' (', 1))
                      WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2 WHEN 'advanced' THEN 3 WHEN 'expert' THEN 4 END
                    / 4.0) * weightage)::numeric, 2) AS phase_score
    FROM rubric_levels
  WHERE lower(split_part(trim(level), ' (', 1)) IN ('beginner', 'intermediate', 'advanced', 'expert')
  GROUP BY email, phase_uuid, phase_order
),
campus_phase_scores AS (
  SELECT es.campus_id, es.student_school, sps.phase_uuid,
         ROUND(AVG(sps.phase_score)::numeric, 2) AS avg_score
    FROM eligible_students es JOIN student_phase_scores sps ON sps.email = es.email
  GROUP BY es.campus_id, es.student_school, sps.phase_uuid
)
SELECT g.campus_name, g.student_school AS school_name, g.phase_name AS module_name,
       COUNT(DISTINCT g.email) AS student_count,
       ROUND(AVG(g.days_taken)::numeric, 1) AS avg_time_days,
       MAX(cs.avg_score) AS avg_score
  FROM student_phase_gaps g
  LEFT JOIN campus_phase_scores cs ON cs.campus_id = g.campus_id
                                  AND cs.student_school = g.student_school AND cs.phase_uuid = g.phase_uuid
 GROUP BY g.campus_id, g.campus_name, g.student_school, g.phase_uuid, g.phase_order, g.phase_name
 ORDER BY g.campus_name, g.student_school, g.phase_order;