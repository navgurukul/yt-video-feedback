-- School of Business: Student Module Submission Details
-- First YT project submission per student and module; no concept or Project Analyzer source.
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
eligible_students AS (
  SELECT c."ID"::text AS campus_id, TRIM(c."Campus_Name") AS campus_name,
         LOWER(TRIM(s."Navgurukul_Email")) AS email,
         TRIM(CONCAT_WS(' ', s."Name.first_name", s."Name.last_name")) AS student_name,
         TRIM(s."Select_School1") AS student_school
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)')
     AND LOWER(TRIM(s."Select_School1")) = LOWER('School of Business')
     AND NULLIF(TRIM(s."Navgurukul_Email"), '') IS NOT NULL
),
yt_project AS (
  SELECT LOWER(TRIM(e.email)) AS email, np.phase_uuid, MIN(e.created_at) AS first_submission
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases np
      ON np.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(np.phase_name)) = LOWER(TRIM(e.project_name)))
  GROUP BY LOWER(TRIM(e.email)), np.phase_uuid
)
SELECT es.campus_name, es.student_school AS school_name, es.student_name, es.email,
      bp.phase_name AS module_name, yp.first_submission
  FROM eligible_students es
  JOIN yt_project yp ON yp.email = es.email
  JOIN business_phases bp ON bp.phase_uuid = yp.phase_uuid
 ORDER BY es.campus_name, es.student_school, bp.phase_order, es.email;