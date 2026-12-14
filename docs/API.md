# API Reference (multi-tenant)

All endpoints except `/health` need `Authorization: Bearer <Supabase access token>`.
- **Optional header:** `X-Institution-Id: <uuid>`. It picks the active institution for a user who belongs to several, and is ignored if the user isn't a member there. A super admin may use any institution.
- **Errors:** `{ error, details? }`.
- **401:** `UNAUTHENTICATED`.
- **403:** `NOT_ENROLLED` (no institution) or `FORBIDDEN` (role too low).
- **400:** validation failed; `details` lists the reasons.
- **409:** duplicate name or slug.

Roles, lowest to highest: `student` < `evaluator` < `institution_admin` < `super_admin`.

## Everyone (student+)

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Public. |
| GET | `/api/me` | `{ email, isSuperAdmin, role, memberships[], activeInstitution }` |
| GET | `/api/config` | Active institution's syllabus: `institution`, `programs[].phases[].videos[]` (active only, ordered). Cached 60 s and refreshed on every admin change. |
| GET | `/api/rubrics/:id` | A rubric of your institution (to render results). |
| POST | `/evaluate` | **New:** `{ videoUrl, videoAssignmentId, evaluationKind: accuracy\|ability_to_explain\|project, apiKey?, model? }` or `{ videoUrl, evaluationKind: "custom", customPrompt, customContext? }`. The server loads the prompt and rubric from the DB; the response adds `evaluation_config` (video, prompt and rubric ids + versions). **Legacy** bodies with `promptbegining` still work but log a deprecation. Gemini key: institution key → `apiKey` → server env. |
| POST | `/store-evaluation` | Identity comes from the token. Send `videoAssignmentId` to link the exact video; otherwise it's resolved from `selectedPhase`/`selectedVideoTitle`. `config_snapshot` records the rubric and prompt versions used. |
| GET | `/concept-history`, `/project-history`, `/custom-history` | Your own rows in the active institution. The legacy `?email=` is ignored. |
| GET / DELETE | `/{concept,project,custom}-evaluation/:id` | Read: the owner, or an evaluator+ of the same institution. Delete: the owner, or an institution_admin+. |
| GET / POST | `/failed-requests` | Failed-request recovery: your own saved failed evaluations in the active institution. POST saves one (owner from the token; API keys stripped). |
| GET / DELETE | `/failed-requests/:id` | Owner only. |
| POST | `/failed-requests/:id/retry` | Owner only. Replays the request through `/evaluate` and `/store-evaluation` with your login (project and custom; concept retry is not supported). Gemini key: institution → `apiKey` → server env. |
| POST | `/api/roadmaps/generate` | Generates and saves an education-to-work roadmap using the configured DeepSeek integration. Requires a verified login and `consentToAIProcessing: true`; public learners must be 18+ and cannot create child profiles until guardian consent is supported. Institution-specific age rules are unchanged. Limited to 10 generations/user/hour. |
| GET | `/api/roadmaps/access` | Returns `{ isPublicLearner }` for the signed-in user. Public learners have no institution membership and may use roadmap APIs only. |
| GET | `/api/roadmaps` | List the signed-in learner's own roadmaps. |
| GET | `/api/roadmaps/:id` | Read own roadmap, milestone states, attempts, and derived practice-readiness status. |
| PATCH | `/api/roadmaps/:id` | Edit activity title/objective/instructions/evidence and reorder existing milestones/activities. Competencies, required/optional status, tools, pass criteria, and thresholds are immutable. |
| POST / DELETE | `/api/roadmaps/:id/milestones/:milestoneId/skip` | Skip/resume optional milestones only. Skipping never counts as passing a competency. POST requires a reason. |
| POST | `/api/roadmaps/youtube-upload` | Upload a recorded practice video to YouTube and return its public URL. Requires Google OAuth with `youtube.upload`. A channel upload-limit response returns `429` with `YOUTUBE_UPLOAD_LIMIT_REACHED`. |
| POST | `/api/roadmaps/:id/milestones/:milestoneId/activities/:activityId/youtube-evaluate` | Evaluate an uploaded YouTube video for an owned self-practice activity. Body: `{ videoUrl, evidenceText, apiKey? }`. A provided frontend key takes precedence over institution and server fallback keys. Uses the server-loaded activity criteria and Gemini's video input; returns `{ success, evaluation }` without saving an attempt. |
| POST | `/api/roadmaps/:id/milestones/:milestoneId/activities/:activityId/attempts` | Submit evidence for an available activity; creates a repeatable `pending_review` attempt. Learners cannot submit their own scores. A frontend `apiKey` is used for video evaluation. |
| DELETE | `/api/roadmaps/:id` | Delete own roadmap and its saved attempts. |
| GET | `/api/roadmaps/review-queue` | Evaluator+ queue for pending roadmaps belonging to the active institution; Superadmins can review platform-wide. |
| POST | `/api/roadmaps/:id/attempts/:attemptId/review` | Evaluator+ submits a score and feedback. A milestone passes only after every activity in it has a passing reviewed attempt. |

Roadmap request body includes the learner profile and goal fields plus `consentToAIProcessing: true`. Returns and saves ordered milestones and activities after strict schema validation. A verified Supabase login without institution membership may use only `/api/roadmaps/*`; every other endpoint still requires institution enrollment. Public learners must be at least 18 and cannot save or generate child profiles until guardian consent is supported; institution-specific age rules are unchanged. Generation is limited to 10 requests per user per hour. Public roadmap/profile/attempt data is scoped to the Supabase user UUID and stored with `institution_id = NULL`. The learner's name, age, gender, and profile context are stored in the roadmap context; name, age, and gender are excluded from the DeepSeek planning prompt. Public learners receive self-practice activities; institution learners may also use YouTube Feedback. Project Analyzer, AI Interviewer, Flowchart, and Prompt remain excluded until their request/result contracts and adapters are implemented. The `/roadmap` page is available outside the institution gate. The database has no FK from roadmap user IDs to Supabase Auth; account deletion therefore needs an explicit roadmap-data cleanup policy.

An attempt submission body can include `{ "trustedReceiptIds": ["uuid", "uuid"] }` along with evidence. These one-time IDs are issued by `/evaluate` only for authenticated server-configured Gemini runs, bind the parsed output to the user, institution, video and assignment, and expire after 24 hours if not attached. Expired unattached receipts are cleaned up when a new one is issued. A project activity attaches one project result; a concept activity attaches both accuracy and ability-to-explain results. The server verifies ownership and records immutable result/config snapshots. Institution evaluators can use the review queue; public learners cannot access institution review or scoring. Public self-practice attempts are scored automatically: text evidence uses the configured DeepSeek integration, while video evidence uses Gemini and requires an authorized Gemini key. A passing score is compared with the saved activity threshold; this is practice feedback, not certification or a job guarantee. Apply [20261209000001_create_learner_roadmaps.sql](../supabase/migrations/20261209000001_create_learner_roadmaps.sql) and [20261209000002_add_verified_evaluation_receipts.sql](../supabase/migrations/20261209000002_add_verified_evaluation_receipts.sql) before enabling this flow.

## Evaluator+

| Method | Path | Notes |
|---|---|---|
| GET | `/all-evaluations?page&limit&type&search&sortBy&sortOrder` | Your institution only. A super admin can add `&institutionId=`. |
| GET | `/manual-eval-videos[?id=]` (also `/api/…`) | Excludes the emails in the institution setting `manualEvalExcludedEmails`. |
| POST | `/manual-evaluation` (also `/api/…`) | `{ projectEvaluationId, evaluationJson, overallRating?, overallComments?, … }`. The evaluator is taken from the token. |

## Institution admin (`/api/admin/*`)

**Deleting** a program, phase or video only deactivates it, so past evaluations keep their links.
**Editing** a rubric or prompt creates a new version, and videos using the old version move to the new one. Past evaluations keep the version they were graded with.

| Method | Path | Body / notes |
|---|---|---|
| GET | `/api/admin/config` | Same tree as `/api/config`, including inactive items. |
| POST | `/api/admin/programs` | `{ name, description?, sortOrder?, isActive? }` |
| PATCH / DELETE | `/api/admin/programs/:id` | Partial body / deactivate. |
| POST | `/api/admin/phases` | `{ programId, name, description?, sortOrder? }` |
| PATCH / DELETE | `/api/admin/phases/:id` | |
| POST | `/api/admin/programs/:id/phases/reorder` | `{ ids: [phaseId, …] }` |
| POST | `/api/admin/videos` | See the example below. |
| PATCH / DELETE | `/api/admin/videos/:id` | |
| POST | `/api/admin/phases/:id/videos/reorder` | `{ ids: [videoId, …] }` |
| GET | `/api/admin/rubrics` | Latest version of each rubric, plus `versions` count. |
| GET | `/api/admin/rubrics/:id`, `/api/admin/rubrics/:id/versions` | |
| POST | `/api/admin/rubrics` | See the example below. |
| POST | `/api/admin/rubrics/:id/versions` | `{ criteria, levels? }`. Returns `version`, `videosUpdated`, `warnings`. "Restore" = post an old version's criteria. |
| GET | `/api/admin/prompts` | Own prompts plus global defaults (`isGlobalDefault: true`, read-only). |
| GET | `/api/admin/prompts/:id`, `/api/admin/prompts/:id/versions` | |
| POST | `/api/admin/prompts` | `{ kind: accuracy\|ability_to_explain\|project\|custom, name, promptText, generationConfig }` |
| POST | `/api/admin/prompts/:id/versions` | `{ promptText, generationConfig }` |
| POST | `/api/admin/prompts/:id/test` | `{ videoUrl, videoAssignmentId, apiKey?, model? }`. A dry run with Gemini; nothing is stored. Returns `promptText`, `text`, `parsed`, `usage`, `keySource`. |
| GET | `/api/admin/users` | Members with their evaluation counts. |
| POST | `/api/admin/users` | `{ email, role: student\|evaluator\|institution_admin, programId? }` |
| PATCH / DELETE | `/api/admin/users/:id` | You can't remove your own admin role. |
| GET / PUT | `/api/admin/settings` | See the example below. |
| GET | `/api/admin/stats` | Totals, active students (30 days), LLM calls and tokens (30 days), evaluations per phase. |

**Example: create a video** (`POST /api/admin/videos`)

```json
{ "phaseId": "…", "videoType": "project", "title": "Final Pitch",
  "whatToCover": "…", "keyTopics": ["Market", "Pricing"],
  "rubricId": "…", "projectPromptId": "…" }
```
- Concept videos use `questionsToAnswer`, `abilityRubricId`, `accuracyPromptId` and `abilityPromptId` instead.
- Linked rubrics and prompts must belong to the institution. Prompts may also be global defaults.

**Example: create a rubric** (`POST /api/admin/rubrics`)

```json
{ "name": "Pitch Rubric", "rubricType": "project",
  "levels": ["Beginner (1)", "Intermediate (2)", "Advanced (3)", "Expert (4)"],
  "criteria": [{ "Parameter": "Clarity", "Weightage (%)": 50,
                 "Beginner (1)": "…", "Intermediate (2)": "…", "Advanced (3)": "…", "Expert (4)": "…",
                 "Checklist": ["…"] }] }
```
- Every criterion needs a name, a weight from 1 to 100, and a description for each level.
- Weights that don't total 100% return a **warning**, not an error. Navgurukul's own rubrics total 30–60%.

**Prompt validation:** the `responseSchema` must contain the fields the results page reads:

| Kind | Required fields |
|---|---|
| accuracy | `Accuracy Level` |
| ability_to_explain | `Ability to explain` |
| project | `video_validation`, `topic_coverage`, `parameters` |
| custom | `evaluation_result` |

**Example: update settings** (`PUT /api/admin/settings`)

```json
{ "name": "…", "logoUrl": "…", "allowedEmailDomains": ["college.edu"],
  "geminiApiKey": "…", "manualEvalExcludedEmails": ["staff@college.edu"] }
```
- The Gemini key is encrypted with AES-256-GCM using `ENCRYPTION_KEY`. Only `••••last4` is ever returned.
- Send `"geminiApiKey": null` to remove the key.

## Super admin (`/api/super/*`)

| Method | Path | Body / notes |
|---|---|---|
| GET | `/api/super/institutions` | Every institution with students, admins, programs, evaluations and tokens (30 days). |
| POST | `/api/super/institutions` | See the example below. Creates the institution and its first `institution_admin`. |
| PATCH | `/api/super/institutions/:id` | `{ name?, type?, status: active\|suspended, allowedEmailDomains?, logoUrl? }`. A suspended institution's users get `NOT_ENROLLED`. |
| POST | `/api/super/institutions/:id/users` | `{ email, role }`, e.g. to add another admin. |
| GET | `/api/super/stats` | Platform totals plus per-institution rows. |
| GET | `/api/super/integrations` | Platform-wide tool endpoints and auth metadata; secrets are never returned. |
| PUT | `/api/super/integrations/:key` | Configure a supported tool (`deepseek`, `project_analyzer`, `ai_interviewer`, `flowchart`, `prompt_tool`). Superadmin only. |
| POST | `/api/super/integrations/:key/test` | Tests saved URL/auth; DeepSeek uses authenticated `GET /models`, other tools use fixed GET to base URL. 8-second timeout, public HTTPS DNS validation, redirects disabled, and no response body returned. |

**Platform integrations:** Settings are shared across institutions. API credentials are encrypted with `ENCRYPTION_KEY` and masked as `hasSecret`; send `secret` only to set/replace it, omit it to retain the saved value, or send `removeSecret: true` to remove it. Supported auth types are `bearer`, `api_key_header`, and `none`. URLs must use HTTPS and a hostname that resolves only to public IP addresses; URL credentials, IP-literal hosts, query parameters, and fragments are rejected. Selecting `none` removes any saved credential. Integration adapters must load these settings server-side; never send saved credentials to a browser. Changes and connection-test outcomes are audit-logged without secret values. The test only reports connection/status metadata; a provider may not implement GET on its configured base path, so HTTP 404/405 means reachable but not a successful health check.

Example body:

```json
{ "baseUrl": "https://api.example.com/v1", "enabled": true,
  "authType": "bearer", "authHeaderName": "Authorization",
  "modelName": "deepseek-chat", "secret": "<new credential>" }
```

The settings catalog is now available for tool adapters. The separate roadmap and external-tool request adapters are not yet implemented; adding a configuration does not itself make a tool operational.

**Example: create an institution** (`POST /api/super/institutions`)

```json
{ "name": "Demo MBA College", "slug": "demo-mba", "type": "college",
  "allowedEmailDomains": ["demo-mba.edu"], "adminEmail": "dean@demo-mba.edu",
  "cloneFromInstitutionId": "<optional uuid>" }
```
`cloneFromInstitutionId` copies that institution's active programs, phases, videos, rubrics and prompts.

## Environment (server/.env)

| Variable | Purpose |
|---|---|
| `DB_TARGET` | `test` \| `prod` \| `prod-readonly` (see `server/db.js`) |
| `TEST_PG_*` / `PG_*` | Database connections. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Verifying logins. Falls back to `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` from the root `.env`. |
| `ENCRYPTION_KEY` | Encrypts institution Gemini keys. Any random string of 32+ characters; keep it stable. |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins. |
| `GEMINI_API_KEY` | Optional server-wide fallback key. |

Frontend (root `.env`): `VITE_USE_DB_CONFIG=false` makes the analyzer use the built-in Navgurukul syllabus and send client-built prompts (legacy mode). By default it loads `/api/config`, and falls back to the built-in data automatically if that fails.
