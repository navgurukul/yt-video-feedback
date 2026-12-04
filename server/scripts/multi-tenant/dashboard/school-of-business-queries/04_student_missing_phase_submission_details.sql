-- School of Business: Student Missing Module Submission Details
-- Every eligible student x active business module with no YT project submission.
-- Missing categories retain the Programming dashboard's definitions.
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
submitted AS (
  SELECT DISTINCT LOWER(TRIM(e.email)) AS email, bp.phase_uuid, bp.phase_order, bp.phase_name
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases bp
      ON bp.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(bp.phase_name)) = LOWER(TRIM(e.project_name)))
),
last_submitted AS (
  SELECT DISTINCT ON (email) email, phase_order AS max_submitted_order, phase_name AS last_submitted_module
    FROM submitted
   ORDER BY email, phase_order DESC
)
SELECT es.campus_name, es.student_school AS school_name, es.student_name, es.email,
      bp.phase_uuid AS module_id, bp.phase_name AS module_name, bp.phase_name AS full_module_name,
      ls.last_submitted_module,
       CASE WHEN ls.max_submitted_order IS NULL THEN 'Not started'
            WHEN bp.phase_order < ls.max_submitted_order THEN 'Skipped (gap)'
            ELSE 'Pending' END AS missing_type
  FROM eligible_students es
 CROSS JOIN business_phases bp
  LEFT JOIN submitted sub ON sub.email = es.email AND sub.phase_uuid = bp.phase_uuid
  LEFT JOIN last_submitted ls ON ls.email = es.email
 WHERE sub.email IS NULL
 ORDER BY es.campus_name, es.student_school, bp.phase_order, es.email;