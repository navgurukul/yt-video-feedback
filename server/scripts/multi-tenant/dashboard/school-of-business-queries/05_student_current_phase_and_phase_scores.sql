-- School of Business: Student Current Phase and Phase Scores
-- One row per student and configured Business phase. Names and order come from Select Phase.
-- Current phase and weighted scores use YT project results only; expected_phase is NULL because
-- a Business day-based progression schedule was not supplied.
WITH
scope AS (
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Business' AND p.is_active
),
business_phases AS (
  SELECT ph.id AS phase_uuid,
         ROW_NUMBER() OVER (ORDER BY ph.sort_order, ph.name) AS phase_order,
         ph.name AS phase_name
    FROM public.phases ph JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
students AS (
  SELECT c."ID"::text AS campus_id, TRIM(c."Campus_Name") AS campus_name,
         s."ID"::text AS student_id, LOWER(TRIM(s."Navgurukul_Email")) AS email,
         TRIM(CONCAT_WS(' ', s."Name.first_name", s."Name.last_name")) AS student_name,
         s."Joining_Date" AS joining_date, TRIM(s."Select_School1") AS student_school,
         s."Status" AS student_status
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)', 'Intern (Out Campus)', 'InActive')
     AND LOWER(TRIM(s."Select_School1")) = LOWER('School of Business')
     AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
),
yt_project AS (
  SELECT LOWER(TRIM(e.email)) AS email, bp.phase_uuid, bp.phase_order, bp.phase_name, e.created_at,
         e.project_explanation_evaluationjson::jsonb AS evaluation_json,
         COALESCE(e.rubric_id, va.rubric_id) AS rubric_id
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases bp
      ON bp.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(bp.phase_name)) = LOWER(TRIM(e.project_name)))
    LEFT JOIN LATERAL (
      SELECT va.rubric_id FROM public.video_assignments va
       WHERE va.phase_id = bp.phase_uuid AND va.video_type = 'project' AND va.is_active
       ORDER BY va.sort_order LIMIT 1
    ) va ON TRUE
),
last_submitted AS (
  SELECT DISTINCT ON (email) email, phase_order AS last_phase_order
    FROM yt_project
   WHERE evaluation_json IS NOT NULL
   ORDER BY email, phase_order DESC
),
latest_eval AS (
  SELECT DISTINCT ON (email, phase_uuid) email, phase_uuid, rubric_id, evaluation_json
    FROM yt_project
   WHERE evaluation_json IS NOT NULL
   ORDER BY email, phase_uuid, created_at DESC
),
rubric_levels AS (
  SELECT l.email, l.phase_uuid, prm.value ->> 'level' AS level,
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
  SELECT email, phase_uuid,
         ROUND(SUM((CASE lower(split_part(trim(level), ' (', 1))
                      WHEN 'beginner' THEN 1 WHEN 'intermediate' THEN 2 WHEN 'advanced' THEN 3 WHEN 'expert' THEN 4 END
                    / 4.0) * weightage)::numeric, 2) AS phase_score
    FROM rubric_levels
   WHERE lower(split_part(trim(level), ' (', 1)) IN ('beginner', 'intermediate', 'advanced', 'expert')
  GROUP BY email, phase_uuid
),
latest_grade AS (
  SELECT 'write' AS kind, g.*
    FROM (SELECT DISTINCT ON ("Name") "Name"::text AS student_id, "Grade" AS grade
            FROM public."tbl_ghar_Write_Improve_Data" ORDER BY "Name", "Completion_Date" DESC NULLS LAST) g
  UNION ALL
  SELECT 'speak', g.*
    FROM (SELECT DISTINCT ON ("Name") "Name"::text AS student_id, "Grade" AS grade
            FROM public."tbl_ghar_Speak_Improve_Data" ORDER BY "Name", "Completion_Date" DESC NULLS LAST) g
),
leave_days AS (
  SELECT LOWER(TRIM(s."Navgurukul_Email")) AS email,
         SUM(COALESCE(NULLIF(TRIM(al."Days"::text), '')::numeric, 0)) AS days
    FROM public.tbl_ghar_apply_leave al
    JOIN public.tbl_ghar_add_student s ON al."Student1" = s."ID"::text
    JOIN public.tbl_ghar_leave_type lt ON al."Leave_Type" = lt."ID"::text
   WHERE NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL AND al."Leave_status" IS NOT NULL
   GROUP BY LOWER(TRIM(s."Navgurukul_Email"))
),
base AS (
  SELECT st.*, ls.last_phase_order,
         CASE WHEN st.joining_date IS NOT NULL THEN CURRENT_DATE - st.joining_date END AS time_on_campus_days,
         CASE WHEN st.joining_date IS NOT NULL
              THEN GREATEST(((CURRENT_DATE - st.joining_date) - COALESCE(ld.days, 0))::int, 0)
              ELSE 0 END AS total_present_days
    FROM students st
    LEFT JOIN last_submitted ls ON ls.email = st.email
    LEFT JOIN leave_days ld ON ld.email = st.email
)
SELECT b.campus_name, b.student_school AS school_name, b.student_name, b.email, b.student_status,
       b.time_on_campus_days, b.total_present_days, gw.grade AS write_grade, gs.grade AS speak_grade,
       CASE WHEN b.last_phase_order IS NULL THEN
              (SELECT bp2.phase_name FROM business_phases bp2 ORDER BY bp2.phase_order LIMIT 1)
            ELSE
              (SELECT bp2.phase_name FROM business_phases bp2
                WHERE bp2.phase_order = LEAST(b.last_phase_order + 1,
                  (SELECT MAX(bp3.phase_order) FROM business_phases bp3)))
        END AS current_phase,
       NULL::text AS expected_phase,
       bp.phase_uuid AS phase_id,
       bp.phase_name,
       sps.phase_score
  FROM base b
 CROSS JOIN business_phases bp
  LEFT JOIN latest_grade gw ON gw.student_id = b.student_id AND gw.kind = 'write'
  LEFT JOIN latest_grade gs ON gs.student_id = b.student_id AND gs.kind = 'speak'
  LEFT JOIN student_phase_scores sps ON sps.email = b.email AND sps.phase_uuid = bp.phase_uuid
 GROUP BY b.campus_id, b.campus_name, b.student_school, b.student_name, b.email, b.student_status,
          b.joining_date, b.time_on_campus_days, b.total_present_days, b.last_phase_order,
          gw.grade, gs.grade, bp.phase_uuid, bp.phase_order, bp.phase_name, sps.phase_score
 ORDER BY b.campus_name, b.student_name, b.email, bp.phase_order;