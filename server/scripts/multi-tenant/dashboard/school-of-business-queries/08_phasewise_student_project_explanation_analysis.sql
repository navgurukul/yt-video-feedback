-- School of Business: Modulewise Student Project Explanation Analysis
-- Latest YT Tool project evaluation per student and module. There is no Project Analyzer source.
WITH
scope AS (
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Business' AND p.is_active
),
eligible_students AS (
  SELECT DISTINCT ON (LOWER(TRIM(s."Navgurukul_Email")))
         LOWER(TRIM(s."Navgurukul_Email")) AS email,
         TRIM(c."Campus_Name") AS campus_name,
         TRIM(s."Select_School1") AS school_name
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)')
     AND LOWER(TRIM(s."Select_School1")) = LOWER('School of Business')
     AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
   ORDER BY LOWER(TRIM(s."Navgurukul_Email")), c."ID"::text
),
business_phases AS (
  SELECT ph.id AS phase_uuid,
         ROW_NUMBER() OVER (ORDER BY ph.sort_order, ph.name) AS phase_order,
         ph.name AS phase_name
    FROM public.phases ph JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
yt_project AS (
  SELECT e.id, es.campus_name, es.school_name, LOWER(TRIM(e.email)) AS email,
         bp.phase_uuid, bp.phase_order, bp.phase_name, e.created_at,
         e.project_explanation_evaluationjson::jsonb AS evaluation_json
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN eligible_students es ON es.email = LOWER(TRIM(e.email))
    JOIN business_phases bp
      ON bp.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(bp.phase_name)) = LOWER(TRIM(e.project_name)))
   WHERE e.project_explanation_evaluationjson IS NOT NULL
     AND TRIM(e.project_explanation_evaluationjson) <> ''
),
latest_eval AS (
  SELECT DISTINCT ON (email, phase_uuid) *
    FROM yt_project
   ORDER BY email, phase_uuid, created_at DESC
),
feedback_rows AS (
  SELECT l.email, l.campus_name, l.school_name, l.phase_order,
         CONCAT('Module ', l.phase_order) AS module_name,
         'YT Tool'::text AS source, l.created_at AS evaluated_at,
         prm.value ->> 'name' AS criteria, prm.value ->> 'level' AS level,
         (SELECT string_agg(item, chr(10))
            FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(prm.value -> 'feedback' -> 'What you did well.') = 'array'
                                                THEN prm.value -> 'feedback' -> 'What you did well.' ELSE '[]'::jsonb END) item) AS did_well,
         (SELECT string_agg(item, chr(10))
            FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(prm.value -> 'feedback' -> 'What could you do better.') = 'array'
                                                THEN prm.value -> 'feedback' -> 'What could you do better.' ELSE '[]'::jsonb END) item) AS could_be_better,
         (SELECT string_agg(item, chr(10))
            FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(prm.value -> 'feedback' -> 'Suggestion for project improvement.') = 'array'
                                                THEN prm.value -> 'feedback' -> 'Suggestion for project improvement.' ELSE '[]'::jsonb END) item) AS suggestions
    FROM latest_eval l
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(l.evaluation_json -> 'parameters') = 'array'
                                                THEN l.evaluation_json -> 'parameters' ELSE '[]'::jsonb END) prm
)
SELECT email, campus_name, school_name, module_name, source, evaluated_at, criteria, level,
       did_well AS "What you did well?",
       could_be_better AS "What could you do better?",
       suggestions AS "Suggestion for improvement?"
  FROM feedback_rows
 ORDER BY email, phase_order, source, criteria;