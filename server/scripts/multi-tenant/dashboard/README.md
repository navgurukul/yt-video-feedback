# Campus Learning Dashboard (Superset) on the TEST database

Location: `yt-video-feedback/server/scripts/multi-tenant/dashboard/`. Run every command from `yt-video-feedback/server`.

Superset's **NayaGharCentralDB** connection is the YT tool's production database (`PG_*` in `server/.env`, `ghar_central_db`). This folder makes the same dashboard run entirely on **`test_ghar_central_db`** (`TEST_PG_*`):

- **YT and Project Analyzer data:** read from the new multi-tenant tables, Navgurukul rows only. The daily `cutover/sync-from-main.js` of both tools keeps them current.
- **Everything else the dashboard reads:** copied from production. MAIN is only read.
  - students, campuses and schools
  - leave and attendance
  - English write and speak grades
  - parameter weightages
  - the original syllabus tables

## Run

```bash
cd yt-video-feedback/server
node scripts/multi-tenant/cutover/sync-from-main.js                                       # YT data → TEST
(cd "../../Project Analyzer/athena-pa-admin" && node scripts/multi-tenant/cutover/sync-from-main.js)   # PA data → TEST
node scripts/multi-tenant/dashboard/run.js
```

`run.js` runs these steps:

| Step | What it does | Writes |
|---|---|---|
| `copy-dashboard-tables.js` | Copies the 10 non-tool tables from production; MAIN always wins. Re-creates the two production views (`v_ailabs_*`) in TEST and saves their definitions in `production-views/`. | TEST only |
| `apply-dash-views.js` | Rebuilds schema `dash`: one view per query in `superset-queries/`. Uses the `TEST_PG_*` user; creates no roles or logins. | TEST only |
| `compare-old-new.js` | Compares old and new queries cell by cell (see below). | nothing (both read only) |

## SQL query for each dashboard component (`superset-queries/`)

Each file is one complete query for one chart and runs independently on TEST. Components 01–05 now use the active School of Programming phase configuration rather than fixed `phase1`…`phase7` fields or generated full-title phase labels. Their output schemas intentionally differ from the legacy production datasets and the saved Superset datasets/charts must be rebuilt or reconfigured. Components 06–09 retain their row-based grain; components 07 and 08 add roster campus/school filter columns. The queries continue to use the new multi-tenant tables:

- **YT project video:** uses the configured phase link when available; the timeline (02) preserves its legacy project-name matching rule for counts.
- **Concept video:** matched by video title, or "title - phase name".
- **Video numbers:** as in the original syllabus table.
- **Project Analyzer projects:** matched to a phase through their phase spec.
- **Scores:** same weighted formula as production.
- **Component 07:** keeps the production view's `LIMIT 1000`.

For dynamic phase output, component 01 returns one row per campus/school with one student-count column per active phase; its short phase columns retain embedded numbers (Phase 1–6, Phase 8–11) and must be updated when the active phase list changes. Components 02–08 display concise phase labels rather than full syllabus titles; phase sequencing continues to use configured `phase_order` internally, and order is exposed where needed for Superset sorting. Component 02 returns one row per campus/school/phase, component 03 returns configured phase IDs/order for student submissions, component 04 returns configured phase UUID/order for missing submissions, and component 05 returns one row per student with one score column for each currently configured phase (for example `phase_1_score` … `phase_6_score`, then `phase_8_score` … `phase_11_score`). Its current/expected phase fields appear once per student; the day-based `expected_phase` schedule is unchanged. Component 05's explicit score columns must be updated when the active phase configuration changes. Components 06–08 include `campus_name` and `school_name` for Superset filters and include only Active/Intern (In Campus) roster students whose school is School of Programming or one of the three Bachelor of Computer Applications- Eternal cohorts (24-27, 25-28, and 26-29). The numeric phase order follows active `phases.sort_order` then name, which also preserves the legacy weightage phase-number mapping. Concept-video numbering in 06/07 remains tied to the legacy video catalog.

| File | Chart | Production dataset it replaces |
|---|---|---|
| `01_campus_phase_progress.sql` | Campus Phase Progress (phase count columns) | Campus Phase Progress |
| `02_campus_phase_timeline_score.sql` | Campus Phase Timeline & Score | Campus Phase Timeline & Score |
| `03_student_phase_submission_details.sql` | Student Phase Submission Details | Phase Submission Student Details |
| `04_student_missing_phase_submission_details.sql` | Student Missing Phase Submission Details | Student Missing Phase Submission Details |
| `05_student_current_phase_and_phase_scores.sql` | Student Current Phase and Phase Scores (one row per student, phase scores in columns) | Student Current Phase and Phase Scores |
| `06_concept_explanation_summary_view.sql` | Concept Explanation Summary View | Concept Explanation Summary View |
| `07_students_concept_explanation_analysis.sql` | Students Concept Explanation Analysis | view `v_ailabs_students_concept_explanationanalysis` |
| `08_phasewise_student_project_explanation_analysis.sql` | Phasewise Student Project Explanation Analysis | view `v_ailabs_phasewise_student_project_explanation_analysis` |
| `09_weekly_campus_learning.sql` | Weekly Campus Learning | Weekly Campus Wise Summary |

Two behaviours are kept from production on purpose, so the numbers match. Each query has a one-line comment showing how to change it:

- YT project videos saved under an **old phase name** are not counted, as in production. Using the phase link instead would count them.
- Component 07 shows only the **first 1000 rows**, ordered by email, phase and video. Students later in the alphabet don't appear, as in production.

## School of Business queries

The separate `school-of-business-queries/` folder contains the same nine dashboard components scoped to Navgurukul's **School of Business** program and campus school. Display labels use “Module” while the underlying configured records remain in the database's `phases` table. Components 01, 01_v2, 02 and 05 place `GS-Project Bollywood` first and `GS-Data Automation` second; remaining modules retain their configured order. Modulewise analysis query 08 displays each module's configured name and includes `campus_name` and `school_name` filters for eligible Active/Intern (In Campus) School of Business students. The dashboard queries use YT Tool **project explanation** submissions only: Project Analyzer data is excluded, and components 06–07 return empty results because this branch has no concept explanation submissions.

Run these queries individually in SQL Lab on TEST, using the same build-a-chart steps below. They are intentionally separate from `superset-queries/`, so the existing School of Programming `run.js`/`apply-dash-views.js` workflow is unchanged.

Component 01 returns one row per campus/school/module; 01_v2 returns one row per campus/school with a count column per module. Component 02 reports elapsed days between a student's first submission for a module and the first submission for the immediately preceding module; when that preceding submission is absent, `avg_time_days` remains NULL. Component 05 returns one row per student, a `current_module` of `No Submission` when no YT project evaluation exists, `expected_module` based on total present days (Induction 0–30, Google Sheet 31–60, CRM 61–105, Digital Marketing 106–150, and Human Resource Management from day 151 onward), and one weighted score column per module. The score columns are named with normalized module slugs (for example, `gs_project_bollywood_score`, `crm_1_score`, and `dm_final_score`). If the configured School of Business module list changes, update the explicit module columns in components 01_v2 and 05 and rebuild the corresponding Superset dataset/chart.

| File | Component |
|---|---|
| `school-of-business-queries/01_campus_module_progress.sql` | Campus Module Progress |
| `school-of-business-queries/01_campus_module_progress_v2.sql` | Campus Module Progress (column-wise variant) |
| `school-of-business-queries/02_campus_module_timeline_score.sql` | Campus Module Timeline & Score |
| `school-of-business-queries/03_student_module_submission_details.sql` | Student Module Submission Details |
| `school-of-business-queries/04_student_missing_module_submission_details.sql` | Student Missing Module Submission Details |
| `school-of-business-queries/05_student_current_module_and_module_scores.sql` | Student Current Module and Module Scores |
| `school-of-business-queries/06_concept_explanation_summary_view.sql` | Concept Explanation Summary View (empty by design; `module_name` output label) |
| `school-of-business-queries/07_students_concept_explanation_analysis.sql` | Students Concept Explanation Analysis (empty by design; `module_name` output label) |
| `school-of-business-queries/08_modulewise_student_project_explanation_analysis.sql` | Modulewise Student Project Explanation Analysis |
| `school-of-business-queries/09_weekly_campus_learning.sql` | Weekly Campus Learning |

**To build or refresh a chart from a query by hand:**

1. Open **SQL Lab** on the TEST connection, paste the file and click **Run**.
2. Click **Save → Save dataset**. If the dataset already exists, create a new dataset or update its SQL and columns; component output labels and columns were changed to “Module” for the applicable queries.
3. Rebuild or reconfigure the chart to use the `module_name` output column for row-based components 01, 02, 03, 04, 06, 07, and 08; use the module score columns for component 05. Then **Save → Add to dashboard**.

## Comparison: `compare-old-new.js` → `last-compare-report.txt` + `compare-out/*.csv`

For each of the 9 components, the script runs the **old** production query (`production-datasets/`) and the **new** query, then compares:

| Check | Compares | Answers |
|---|---|---|
| **QUERY CHECK** | old vs new query, both on TEST (same data) | Do the new queries compute exactly what the old ones did? |
| **END TO END** | old query on production vs new query on TEST | Will the new dashboard show what the current one shows? |
| **DATA CHECK** | old query on production vs old query on TEST | Is TEST's copy of the data complete? |

**IDENTICAL** means the same number of rows, the same columns in the same order, and every cell equal (compared as exact text). Otherwise the report lists:

- counts of differing cells, per column
- sample rows with the old and new values
- a reason per row

Every differing cell goes into `compare-out/<component>.csv`.

The legacy production queries still return fixed phase pivots and generated `Phase N` labels, so differences for components 01–05 are expected after the dynamic-schema migration. Do not use the legacy comparison result as a requirement to restore those fixed columns; validate the new phase IDs/names/order and row grain against active configuration instead. The comparison remains useful for components whose output schema and semantics are unchanged.

Known reasons:

- **Tool data differs between production and TEST** (sync not run yet, or testers' rows): run the syncs.
- **Rows of another institution:** the new queries are Navgurukul-only, so this only affects the query check.
- **UNEXPLAINED:** send me the CSV.

The **CONFIG CHECK** at the top compares the original syllabus tables (phase names, concept video titles) with the new multi-tenant configuration. Any difference there shows up in the components.

## Superset

Import `campus_learning_dashboard_multitenant.zip` (Dashboards → Import).

- **Connection:** use the TEST connection you already have in Superset. The simplest way is to build each chart from its `superset-queries/` file in SQL Lab (steps above). If you import the zip instead, it adds a connection **NayaGharTestDB (multi-tenant)**; edit it (Settings → Database Connections) to use the same user and password as your existing TEST connection.
- **Datasets and charts:** 9 SQL datasets named "… (TEST)", each holding the matching query, plus the 9 charts and the dashboard **Campus Learning Dashboard (Multi-tenant TEST)**.
- **Production is safe:** the production dashboard is untouched, because all UUIDs are new.

Optional: to read the campus and student tables live from production instead of copying them, run `10-main-ro-fdw.sql` (postgres_fdw, read only) and then `apply-dash-views.js --src main_ro`.
