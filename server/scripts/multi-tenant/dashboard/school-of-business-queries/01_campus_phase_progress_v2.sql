-- School of Business: Campus Phase Progress (column-wise version 2)
-- One row per campus/school. Each active Select Phase dropdown value is a column;
-- its value is the number of eligible students currently assigned to that phase.
-- Phase names/order must be refreshed here if the active dropdown configuration changes.
WITH
scope AS (
  SELECT i.id AS institution_id, p.id AS program_id
    FROM public.institutions i
    JOIN public.programs p ON p.institution_id = i.id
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
phase_limits AS (SELECT MAX(phase_order) AS max_phase_order FROM business_phases),
eligible_students AS (
  SELECT c."ID"::text AS campus_id, TRIM(c."Campus_Name") AS campus_name,
         s."ID"::text AS student_id,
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
  SELECT LOWER(TRIM(e.email)) AS email, bp.phase_order
    FROM public.tbl_ailabs_ytfeedback_project_evaluation e
    JOIN scope s ON s.institution_id = e.institution_id AND e.program_id = s.program_id
    JOIN business_phases bp
      ON bp.phase_uuid = e.phase_id
      OR (e.phase_id IS NULL AND LOWER(TRIM(bp.phase_name)) = LOWER(TRIM(e.project_name)))
),
student_current_phase AS (
  SELECT es.campus_id, es.email, es.student_school,
         CASE WHEN mp.max_phase_order IS NULL THEN 1
              WHEN mp.max_phase_order >= pl.max_phase_order THEN pl.max_phase_order
              ELSE mp.max_phase_order + 1 END AS phase_order
    FROM eligible_students es
    CROSS JOIN phase_limits pl
    LEFT JOIN (SELECT email, MAX(phase_order) AS max_phase_order FROM yt_project GROUP BY email) mp
      ON mp.email = es.email
),
campus_schools AS (
  SELECT DISTINCT a."Campuses"::text AS campus_id, TRIM(a."Schools_Name") AS school_name
    FROM public.tbl_ghar_assign_school_to_campus a
   WHERE LOWER(TRIM(a."Schools_Name")) = LOWER('School of Business')
),
campus_school_totals AS (
  SELECT es.campus_id, es.campus_name, cs.school_name, COUNT(DISTINCT es.email) AS total_students
    FROM eligible_students es
    JOIN campus_schools cs ON cs.campus_id = es.campus_id
                          AND LOWER(cs.school_name) = LOWER(es.student_school)
   GROUP BY es.campus_id, es.campus_name, cs.school_name
),
campus_school_phase_counts AS (
  SELECT cp.campus_id, cs.school_name, bp.phase_uuid, bp.phase_order, COUNT(DISTINCT cp.email) AS student_count
    FROM student_current_phase cp
    JOIN campus_schools cs ON cs.campus_id = cp.campus_id
                          AND LOWER(cs.school_name) = LOWER(cp.student_school)
    JOIN business_phases bp ON bp.phase_order = cp.phase_order
   GROUP BY cp.campus_id, cs.school_name, bp.phase_uuid, bp.phase_order
),
latest_grade AS (
  SELECT 'write' AS kind, g.*
    FROM (SELECT DISTINCT ON ("Name") "Name"::text AS student_id, "Grade" AS grade
            FROM public."tbl_ghar_Write_Improve_Data"
           ORDER BY "Name", "Completion_Date" DESC NULLS LAST) g
  UNION ALL
  SELECT 'speak', g.*
    FROM (SELECT DISTINCT ON ("Name") "Name"::text AS student_id, "Grade" AS grade
            FROM public."tbl_ghar_Speak_Improve_Data"
           ORDER BY "Name", "Completion_Date" DESC NULLS LAST) g
),
campus_grades AS (
  SELECT campus_id, school_name, kind,
         CASE ROUND(AVG(grade_num)::numeric)
           WHEN 0 THEN 'Absent in Exam' WHEN 1 THEN '-A1' WHEN 2 THEN 'A1' WHEN 3 THEN 'A2'
           WHEN 4 THEN 'B1' WHEN 5 THEN 'B2' WHEN 6 THEN 'C1' WHEN 7 THEN 'C2' END AS grade
    FROM (
      SELECT es.campus_id, cs.school_name, g.kind,
             CASE g.grade WHEN 'Absent in Exam' THEN 0 WHEN '-A1' THEN 1 WHEN 'A1' THEN 2 WHEN 'A2' THEN 3
                          WHEN 'B1' THEN 4 WHEN 'B2' THEN 5 WHEN 'C1' THEN 6 WHEN 'C2' THEN 7 END AS grade_num
        FROM eligible_students es
        JOIN campus_schools cs ON cs.campus_id = es.campus_id
                              AND LOWER(cs.school_name) = LOWER(es.student_school)
        JOIN latest_grade g ON g.student_id = es.student_id
       WHERE g.grade IS NOT NULL
    ) x
   GROUP BY campus_id, school_name, kind
)
SELECT t.campus_name,
       t.school_name,
       t.total_students,
       MAX(gw.grade) AS avg_write_grade,
       MAX(gs.grade) AS avg_speak_grade,
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'GS-Project Bollywood'), 0) AS "GS-Project Bollywood",
        COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'GS-Data Automation'), 0) AS "GS-Data Automation",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-1'), 0) AS "CRM-1",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-2'), 0) AS "CRM-2",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-3'), 0) AS "CRM-3",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-4'), 0) AS "CRM-4",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-5'), 0) AS "CRM-5",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-6'), 0) AS "CRM-6",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-7'), 0) AS "CRM-7",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-8'), 0) AS "CRM-8",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'CRM-Final Project'), 0) AS "CRM-Final Project",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'HRM-1'), 0) AS "HRM-1",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'HRM-2'), 0) AS "HRM-2",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'HRM-3'), 0) AS "HRM-3",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'HRM-4'), 0) AS "HRM-4",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-1'), 0) AS "DM-1",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-2'), 0) AS "DM-2",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-3'), 0) AS "DM-3",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-4'), 0) AS "DM-4",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-5'), 0) AS "DM-5",
       COALESCE(MAX(pc.student_count) FILTER (WHERE bp.phase_name = 'DM-Final'), 0) AS "DM-Final"
  FROM campus_school_totals t
  LEFT JOIN campus_school_phase_counts pc ON pc.campus_id = t.campus_id AND pc.school_name = t.school_name
  LEFT JOIN business_phases bp ON bp.phase_uuid = pc.phase_uuid
  LEFT JOIN campus_grades gw ON gw.campus_id = t.campus_id AND gw.school_name = t.school_name AND gw.kind = 'write'
  LEFT JOIN campus_grades gs ON gs.campus_id = t.campus_id AND gs.school_name = t.school_name AND gs.kind = 'speak'
 GROUP BY t.campus_id, t.campus_name, t.school_name, t.total_students
 ORDER BY t.campus_name, t.school_name;
