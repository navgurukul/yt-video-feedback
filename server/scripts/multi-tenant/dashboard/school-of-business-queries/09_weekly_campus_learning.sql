-- School of Business: Weekly Campus Learning
-- Only YT project evaluations contribute activity; concept and Project Analyzer counts stay zero.
WITH
scope AS (
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Business' AND p.is_active
),
business_phases AS (
  SELECT ph.id AS phase_uuid, ph.name AS phase_name
    FROM public.phases ph JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
eligible_students AS (
  SELECT c."ID"::text AS campus_id, TRIM(c."Campus_Name") AS campus_name,
         LOWER(TRIM(s."Navgurukul_Email")) AS email
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)')
     AND LOWER(TRIM(s."Select_School1")) = LOWER('School of Business')
     AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
),
campus_student_counts AS (
  SELECT campus_id, campus_name, COUNT(DISTINCT email) AS active_students
    FROM eligible_students GROUP BY campus_id, campus_name
),
activity AS (
  SELECT es.campus_id, es.campus_name, DATE_TRUNC('week', e.created_at)::date AS week,
         'yt_project'::text AS source
    FROM eligible_students es
    JOIN public.tbl_ailabs_ytfeedback_project_evaluation e ON LOWER(TRIM(e.email)) = es.email
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases bp
      ON bp.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(bp.phase_name)) = LOWER(TRIM(e.project_name)))
   WHERE e.project_explanation_evaluationjson IS NOT NULL
     AND TRIM(e.project_explanation_evaluationjson) <> ''
),
weekly AS (
  SELECT a.campus_name, a.week, c.active_students, COUNT(*) AS yt_project
    FROM activity a JOIN campus_student_counts c ON c.campus_id = a.campus_id
   GROUP BY a.campus_name, a.week, c.active_students
)
SELECT campus_name, week, active_students,
       yt_project AS "Total Learnings",
       ROUND(yt_project::numeric / NULLIF(active_students, 0) * 100, 2) AS "% Learning per Active Student",
       yt_project AS "Youtube Project",
       0::bigint AS "Youtube Concept",
       0::bigint AS "Project Analyzer Projects"
  FROM weekly
 ORDER BY week DESC, "% Learning per Active Student" ASC;