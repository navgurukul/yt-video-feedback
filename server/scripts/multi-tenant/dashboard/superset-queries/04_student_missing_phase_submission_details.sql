-- ==================================================================================
-- Dashboard component: Student Missing Phase Submission Details
-- Database: TEST (test_ghar_central_db). Includes configured phase_id, phase_order/name, last-submitted phase name/order, and missing_type.
-- Every student x phase with no submission. missing_type: 'Not started' (nothing submitted),
-- 'Skipped (gap)' (a later phase was submitted), 'Pending' (not reached yet).
-- ==================================================================================
WITH
scope AS (                -- Navgurukul / School of Programming in the multi-tenant tools
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i
    JOIN public.programs p ON p.institution_id = i.id
   WHERE i.slug = 'navgurukul' AND p.name = 'School of Programming'
),
nav_phases AS (
  SELECT ph.id AS phase_uuid,
         ROW_NUMBER() OVER (ORDER BY ph.sort_order, ph.name) AS phase_no,
         ph.name AS phase_name
    FROM public.phases ph
    JOIN scope s ON s.program_id = ph.program_id
   WHERE ph.is_active
),
eligible_students AS (        -- students (copied from production: tbl_ghar_*)
  SELECT c."ID"::text                                                   AS campus_id,
         TRIM(c."Campus_Name")                                          AS campus_name,
         s."ID"::text                                                   AS student_id,
         LOWER(TRIM(s."Navgurukul_Email"))                              AS email,
         TRIM(CONCAT_WS(' ', s."Name.first_name", s."Name.last_name"))  AS student_name,
         s."Joining_Date"                                               AS joining_date,
         TRIM(s."Select_School1")                                       AS student_school,
         s."Status"                                                     AS student_status
    FROM public.tbl_ghar_add_student s
    JOIN public.tbl_ghar_create_campus c ON c."ID"::text = s."Select_Campus"::text
   WHERE s."Status" IN ('Active', 'Intern (In Campus)')
     AND TRIM(s."Select_School1") IN ('School of Programming',
                 'Bachelor of Computer Applications- Eternal 24-27',
                 'Bachelor of Computer Applications- Eternal 25-28',
                 'Bachelor of Computer Applications- Eternal 26-29')
     AND s."Navgurukul_Email" IS NOT NULL
     AND TRIM(s."Navgurukul_Email") <> ''
),
yt_project AS (           -- Prefer the linked configured phase; use exact phase name for legacy rows.
  SELECT e.id, LOWER(TRIM(e.email)) AS email, np.phase_no, np.phase_name, e.created_at,
         e.project_explanation_evaluationjson AS evaluation_json,
         (e.project_explanation_evaluationjson IS NOT NULL
          AND TRIM(e.project_explanation_evaluationjson) <> '') AS has_evaluation
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id
    JOIN nav_phases np
      ON np.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(np.phase_name)) = LOWER(TRIM(e.project_name)))
),
pa_project AS (           -- Project Analyzer projects, matched to a phase through their phase spec
  SELECT pp."_id" AS project_id, LOWER(TRIM(pu.email)) AS email, np.phase_no, np.phase_name,
         LOWER(TRIM(COALESCE(pp.status, ''))) AS status,
         pp."finalFeedback"::jsonb AS final_feedback,
         COALESCE(pp."updatedAt", pp."createdAt") AT TIME ZONE 'UTC' AS evaluated_at   -- *_af times are UTC
    FROM public.tbl_ailabs_projectanalyzer_projects_af pp
    JOIN scope s ON s.institution_id = pp.institution_id
    JOIN public.tbl_ailabs_projectanalyzer_users_af pu ON pu."_id" = pp."userId"
    LEFT JOIN public.pa_phase_specs ps ON ps.id = pp.pa_phase_spec_id
    JOIN nav_phases np
      ON np.phase_uuid = ps.phase_id
      OR (ps.id IS NULL AND pp.phase ~ '^phase[0-9]+$'
          AND np.phase_no = substring(pp.phase FROM 6)::int)
),
submitted AS (            -- phases each student submitted: YT project video or completed PA project
  SELECT DISTINCT email, phase_no
    FROM (SELECT email, phase_no FROM yt_project
          UNION ALL
          SELECT email, phase_no FROM pa_project WHERE status = 'completed') x
),
last_submitted AS (
  SELECT email, MAX(phase_no) AS max_submitted_phase FROM submitted GROUP BY email
)
SELECT es.campus_name,
       es.student_school                AS school_name,
       es.student_name,
       es.email,
       ph.phase_uuid                    AS phase_id,
       ph.phase_no                      AS phase_order,
      COALESCE((regexp_match(ph.phase_name, '^(Phase\s+\d+)', 'i'))[1], CONCAT('Phase ', ph.phase_no)) AS phase_name,
      COALESCE((regexp_match(last_phase.phase_name, '^(Phase\s+\d+)', 'i'))[1], CONCAT('Phase ', ls.max_submitted_phase)) AS last_submitted_phase,
       ls.max_submitted_phase           AS last_submitted_phase_order,
       CASE WHEN ls.max_submitted_phase IS NULL THEN 'Not started'
            WHEN ph.phase_no < ls.max_submitted_phase THEN 'Skipped (gap)'
            ELSE 'Pending' END          AS missing_type
  FROM eligible_students es
 CROSS JOIN nav_phases ph
  LEFT JOIN submitted s       ON s.email = es.email AND s.phase_no = ph.phase_no
  LEFT JOIN last_submitted ls ON ls.email = es.email
  LEFT JOIN nav_phases last_phase ON last_phase.phase_no = ls.max_submitted_phase
 WHERE s.email IS NULL
 ORDER BY es.campus_name, es.student_school, ph.phase_no, es.email
