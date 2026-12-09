# India AI Learning Platform: Scale Research Brief

**Status:** Desk-based market and scale study; internal evidence remains un-audited  
**Prepared:** 5 December 2026  
**Purpose:** Guide an evidence-led assessment of scaling Navgurukul’s existing AI learning tools to additional Indian education boards, universities, and vocational institutions.

> **Evidence labels used here**  
> **Internal-reported:** supplied by Navgurukul; not independently audited here.  
> **Dashboard-observed:** visible in the two campus dashboard PDF exports supplied for this work; definitions and extraction should be confirmed with the dashboard owner.  
> **External-source:** cited to a public source.  
> **Hypothesis:** a research question or provisional interpretation, not a finding.

## 1. Executive framing

Navgurukul reports that the tools have been in use for six months and wants to scale an existing portfolio—not begin with a new proof-of-concept. The reported activity is substantial enough to justify structured expansion research and operational due diligence. It does **not**, by itself, establish learning impact or prove that results will transfer to other institutions.

The portfolio described by Navgurukul includes:

- YouTube Analyzer
- Project Analyzer (PA)
- English Learning App
- AI Interviewer
- Flowchart tool
- Prompt tools

The supplied campus dashboards add potentially useful learning-operation indicators: module progress, learner writing/speaking grades, module completion counts, assessment scores, time to completion, weekly active learners and learning events, project-explanation feedback, missing modules, attendance, and current/expected module. These are promising inputs to a scale case, but metric definitions, cohort windows, denominators, and assessment comparability must be confirmed before treating them as outcomes.

**Recommendation:** scale through institution-level partners that resemble the current Navgurukul delivery context—vocational/project-based programs with explicit modules, frequent learner artifacts, educator oversight, and an identified curriculum owner. Begin partner discovery with one vocational/skilling provider and one higher-education program, subject to access and readiness evidence. Keep one school-board comparator (CBSE or Karnataka state-board skill/ICT context) for a later tranche; school deployment has additional age, consent, safeguarding, and governance requirements. This is a recommended sequence, not a confirmed partnership or board endorsement.

## 2. Navgurukul baseline supplied for the research

### 2.1 Reported six-month usage

| Tool | Navgurukul-reported volume | Unit as described | Evidence status |
|---|---:|---|---|
| YouTube Analyzer | 3,000+ | Evaluations | Internal-reported; confirm date window, completed vs. attempted, and repeat evaluations |
| Project Analyzer | 5,500+ | Evaluations | Internal-reported; confirm rubric/version, completed vs. attempted, and repeat evaluations |
| English Learning App | 500+ | Interactions | Internal-reported; define an interaction and whether counts are sessions, turns, or learners |
| AI Interviewer | 500+ | Interviews | Internal-reported; define completed interviews and repeat use |
| Flowchart tool | 500+ | Users | Internal-reported; define unique-user method and active period |
| Prompt tools | Not provided | — | Include in portfolio inventory; request usage and outcome data |

Do not sum these figures into a “total learners” number: units differ and the same learner may use multiple tools or repeat activities. Request source exports, metric definitions, date boundaries, and a de-identified learner-level linkage method before making cross-tool funnel claims.

### 2.2 What the supplied dashboards visibly contain

The two supplied PDFs appear to be dashboard exports with overlapping campus-level content. Visible panels include:

- **Campus Module Progress:** campus and school, total students, average writing and speaking grades, and counts for named modules/projects.
- **Campus Module Timeline & Score:** learner counts, module names, average time in days, and average score. The screenshot includes several module examples with different learner counts and scores; these are not a controlled comparison.
- **Student Project Explanation Analysis:** evaluation source, module, evaluation timestamp, proficiency level, criteria, improvement suggestions, and “what could you do better?” feedback. At least one visible row is marked Beginner and includes project-specific corrective guidance.
- **Weekly Campus Learning:** week, active students, total learnings, “% Learning per Active Student,” and YouTube project counts. Some displayed percentages exceed 100%, which suggests the denominator may be learning events per active learner rather than unique learner participation. Confirm this before reporting it as a participation rate.
- **Student submission details / missing module details:** submission dates, modules, status categories such as not started/skipped, and learner identifiers.
- **Current module / module score detail:** current/expected module, attendance-related fields, and learner status.

**Interpretation:** these exports show an instrumentation foundation for monitoring engagement, progression, time, scores, and feedback. They do not establish that the tools caused score improvement. Repository review of the School of Business dashboard SQL further shows important semantics: “Active Students” in its weekly query is the eligible current roster repeated by week; “Total Learnings” counts YT project-evaluation rows; the percentage is events divided by roster, so it is an event-per-roster ratio and can exceed 100%, not learner participation. That query sets PA and concept counts to zero. The project-explanation panel selects the latest YT Tool evaluation per learner/module, not PA. Module timeline time uses first submission relative to previous submitted module (or a default one day); scores depend on ordinal rubric mappings. Missing-module statuses are inferred from submission history, and “current module” is a next-module estimate, not necessarily a live assignment. Thus the dashboard snapshots and query definitions provide operational indicators, not a documented longitudinal impact study or causal evidence. Confirm that these SQL definitions match the exact PDF/dashboard version before using them.

**Privacy handling:** the exports show names and email addresses in detailed tables. Treat the raw PDFs as restricted internal data. Before sharing externally, remove direct identifiers, inspect image layers/metadata, and use aggregated cells with small-group suppression. Obtain institutional/privacy review before linking learner records across tools.

### 2.3 Evidence needed to substantiate outcomes

Request, for the six-month period and by tool where feasible:

1. Metric dictionary: event definitions, unique-user logic, time zone, date range, inclusion/exclusion rules, and treatment of retries.
2. De-identified learner cohort counts: eligible, activated, active, completed, repeat users, and attrition.
3. Baseline and follow-up measures using the same assessment rubric or task; score distributions and sample sizes, not only averages.
4. Rubric versions, assessor training, inter-rater agreement or review procedure, and AI-to-human agreement checks.
5. Module completion and time-on-task definitions; attendance denominator and exclusions.
6. English skill evidence: task design and validated scoring for speaking/writing/listening/reading as applicable; do not treat app turns as proficiency gains.
7. Interview readiness evidence: blinded human ratings or structured rubric before and after practice; do not infer hiring outcomes from practice counts.
8. Flowchart evidence: concept/process accuracy, transfer to a new task, or human-rated clarity; do not equate registrations with skill improvement.
9. Educator/student qualitative feedback, response rates, consent process, and negative or null findings.
10. Operational measures: uptime, response latency, failure/retry rate, cost per completed activity, educator review time, and support burden.

## 3. Product and scaling scope

Treat the six tools as an **operationally reported Navgurukul portfolio** based on the organization’s account. The current repository documents a narrower set of capabilities—video evaluation, configurable rubrics/prompts, evaluator review, history/recovery, and institution-specific configuration. The repository is not a complete inventory of all products Navgurukul operates. Before product or technical scale recommendations, create a verified system inventory for each tool: owner, URL/app, codebase, data store, model/provider, access controls, analytics, uptime, integrations, and institution configuration path.

### Tool-to-outcome hypotheses to test

| Tool | Plausible learning objective | Evidence to collect | Scale dependency |
|---|---|---|---|
| YouTube Analyzer | Explain a concept accurately and clearly; reflect on communication | Pre/post explanation rubric, accuracy, feedback action, resubmission change | Curriculum-aligned rubric, reliable video processing, consent and media handling |
| Project Analyzer | Explain and improve a project against explicit criteria | Blind human-rated project artifacts/explanations, rubric agreement, revision quality | Course/module mapping, project artifact standards, teacher moderation |
| English Learning App | Improve a defined English communication skill through practice | Repeated comparable tasks, proficiency rubric, learner confidence plus human validation | Language/accent fairness, accessibility, low-bandwidth support, age-appropriate design |
| AI Interviewer | Practice structured responses and interview communication | Standardized mock interview ratings before/after; feedback usefulness | Safe role-play boundaries, transparent AI limitations, human career guidance |
| Flowchart tool | Organize and communicate processes/concepts | Accuracy/completeness rubric and transfer task, educator rating | Subject templates, export/accessibility, integration with assignments |
| Prompt tools | Help learners plan questions/tasks and use AI critically | Prompt quality rubric, task performance, attribution/verification behavior | Guardrails, age-appropriate prompts, integration with curriculum and AI literacy |

These are hypotheses, not claims that the tools currently achieve these outcomes.

## 4. India market segments and expansion logic

Use an initial, representative comparison rather than attempting an exhaustive national market estimate.

| Segment | Candidate examples | Potential fit to portfolio | Key unknowns to validate |
|---|---|---|---|
| Existing Navgurukul campuses/programs | Current campus learning dashboard population | Highest operational familiarity; strongest basis for validating outcome measurement and implementation readiness | Campus-level data quality, cohort definitions, current outcome trends, learner consent, support capacity |
| Vocational and skilling providers | State/central skill programs, ITIs, nonprofit or private vocational institutions | Project Analyzer, YouTube Analyzer, English practice, interview practice, and flowcharts may align with demonstrable tasks and employability competencies | Course standards, assessment authority, device/connectivity access, procurement and certification requirements |
| CBSE schools | Select schools and skill/project subjects; use current subject-specific curriculum | Potential fit for project explanations, practical work, communication, and AI literacy where explicitly mapped | School safeguarding, minors’ data, teacher workload, board/school approval, curriculum fit by grade/subject |
| CISCE schools | ICSE/ISC schools and vocational subjects | Potential fit for project work, presentation, communication, and practical assessment where aligned | School-level access and approval; current syllabus/licensing terms; implementation support |
| NIOS learners/study centres | Secondary, senior secondary, vocational and open-learning materials | Potential value in flexible practice and remote feedback | Learner heterogeneity, accessibility, offline use, authorized delivery channel and NIOS content-use restrictions |
| Universities and colleges | Selected programs in computing, business, communication, and teacher education | Project explanation, interview preparation, communication, and process mapping may be relevant | Faculty ownership, LMS integration, academic integrity, procurement, course credit and assessment policy |

Prioritize partners by similarity to the proven operating environment, not institutional prestige alone. A first expansion partner should have an identified academic owner, a small cohort of consenting learners, stable learning objectives, access to the relevant syllabus/outcomes, and capacity for educator review.

### Candidate selection rubric (score 1–5; preliminary, not yet scored)

- Curriculum/competency fit and quality of official outcome materials — 20%
- Access to a committed institutional sponsor and learner cohort — 20%
- Strength and specificity of learner/educator need — 15%
- Similarity to the existing Navgurukul delivery model — 15%
- Ability to collect baseline/follow-up evidence — 10%
- Device, connectivity, accessibility, and language readiness — 10%
- Safeguarding, privacy, procurement, and deployment feasibility — 10%

Do not assign numeric scores until stakeholder access and the exact curriculum documents have been reviewed. Score evidence confidence separately from attractiveness.

## 5. Curriculum collection and mapping method

For each target institution, collect the current official syllabus, learning outcomes/competency framework, assessment scheme, and applicable digital/AI policy. Record source URL, issuing body, document title, academic year/version, download date, reuse terms, and the person who verified the mapping. Store references and concise outcome identifiers; do not republish substantial textbook or syllabus content without permission.

Create one mapping row per outcome:

| Institution/program | Grade/course/module | Source & version | Outcome identifier (paraphrased) | Tool | Learner activity | Evidence artifact | Alignment (strong/partial/weak) | Confidence | Educator sign-off |
|---|---|---|---|---|---|---|---|---|---|

**Mapping rules:**

- “Strong” means the tool activity directly practices or evidences a stated outcome.
- “Partial” means the activity supports a related skill but does not assess the outcome by itself.
- “Weak” means the connection is speculative; do not position it as curriculum alignment.
- Require a qualified educator to approve every mapping and rubric before learner use.
- Track syllabus changes and retire/update mappings when an official version changes.

## 6. Competitor and alternatives research plan

Do not assume that a general AI chatbot, language app, or LMS is a direct competitor. Compare tool categories and the current non-AI workflow. For each product, verify from product documentation and independent evidence where possible:

- Actual feature set and supported age/learner segment
- India availability, Indian language support, accessibility and offline capability
- Curriculum/rubric customization and educator controls
- Pricing and procurement model (publicly listed or confirmed directly; otherwise “not disclosed”)
- Data handling, retention, model use, and safeguards
- Evidence type: randomized/controlled study, pre/post study, usability report, marketing claim, or no public evidence

Categories to investigate include video/rubric assessment, project portfolios, spoken-English practice, interview practice, concept mapping/diagramming, prompt/AI-literacy tools, LMS/assessment systems, and human tutoring/coaching. Build a comparison table only after feature and price claims are independently verified. Public marketing statements are not proof of learning efficacy.

## 7. Recommended scaling sequence

### Phase A — Internal evidence and operational readiness (0–30 days)

- Confirm product owners and technical inventory for all six tools.
- Reconcile six-month counts to source logs and publish a metric dictionary.
- Rebuild dashboard definitions, especially “learning,” “active student,” “% learning per active student,” module score, average time, and completion.
- De-identify exports; review permissions and data minimization.
- Select one outcome per tool and identify a valid baseline/follow-up measure.
- Review AI/human scoring quality and current failure/support patterns.

### Phase B — Curriculum and partner discovery (31–60 days)

- Interview learners, instructors, campus/program leaders, IT/privacy staff, and potential partner institutions.
- Select a small set of official curricula: current Navgurukul modules plus one vocational partner program and one school or university comparator, subject to access.
- Build educator-reviewed mappings and adaptation requirements.
- Assess connectivity/device realities, language needs, workflow integration, procurement, safeguarding, and training.
- Obtain written partner interest and required institutional approvals before learner data collection.

### Phase C — Controlled replication cohort (61–90 days to launch; evaluation period set by course cadence)

- Deploy to one or two external cohorts with explicit opt-in/consent and a named educator owner.
- Use a staggered or matched comparison design where practical; if not feasible, use a transparent repeated-measures design and avoid causal claims.
- Compare baseline/follow-up tasks scored by trained reviewers unaware of learner exposure where feasible.
- Report participation, completion, learning outcomes, educator time, equity/access, reliability, and cost separately.
- Hold a scale gate: expand only if learning evidence is promising, no unacceptable safety/privacy issues arise, educators can sustain the workflow, and unit economics are viable.

## 8. Suggested scale metrics

### Learning outcomes (primary)

- Change in curriculum-aligned rubric score on a comparable task
- Accuracy, completeness, explanation clarity, and ability to apply learning to a new problem
- English skill change on defined tasks, independently reviewed where possible
- Project quality/revision quality and interview-response competency against published rubrics
- Flowchart accuracy, completeness, and transfer to an unfamiliar process

### Adoption and engagement (secondary; not impact substitutes)

- Eligible, activated, weekly active, returning, and completing learners by tool
- Completion and abandonment rates with stated denominators
- Time to complete, repeat practice, feedback viewed, and revision submitted
- Reach by campus, gender where appropriately and lawfully collected, language, disability/access needs, and connectivity context

### Delivery and risk

- Human/AI score agreement and feedback correction rate
- AI failure, retry, latency, and uptime
- Educator review minutes per learner and support requests
- Cost per completed learning activity and per learner completing the target outcome
- Complaints, safeguarding escalations, privacy requests, and adverse events

Pre-register primary outcomes and decision thresholds with the partner before implementation. Publish null and negative results internally as well as positive findings.

## 9. Responsible scaling checklist

- Complete institution-specific privacy and safeguarding review; establish lawful purpose, notices, consent/guardian requirements where applicable, retention/deletion schedule, access control, and breach response.
- Minimize learner data; avoid collecting sensitive data that is not necessary for learning. Keep direct identifiers out of evaluation exports and research reports.
- Make AI-generated feedback clearly identifiable; tell learners what the AI can and cannot assess; provide educator correction and appeal paths.
- Test performance across accents, language backgrounds, disability/access needs, device types, and connectivity constraints. Do not use automated scores as sole high-stakes decisions.
- Ensure practice tools scaffold learner effort and reflection rather than simply provide final answers. Include source checking and AI-literacy guidance in prompt features.
- Review video/audio capture, third-party model processing, retention, and cross-border transfer with qualified privacy/security counsel and each institution.
- Verify reuse rights before embedding curriculum documents, textbook excerpts, questions, or sample videos. NCERT and NIOS pages publish specific restrictions; linking to official sources and mapping short outcome identifiers is safer than republishing content, subject to legal review.
- Maintain a documented incident process, model/provider inventory, change log, and versioned rubrics/prompts.

This section is an operational checklist, not legal advice. Apply the law and institutional policies in force at deployment after qualified review.

## 10. Open questions for Navgurukul and partners

1. Which campuses/programs and learner cohorts are included in each six-month tool count? Are the five supplied figures all from the same start/end dates?
2. What is counted as a YouTube evaluation, PA evaluation, English interaction, interview, and Flowchart user? What is the unique learner count across tools?
3. Which dashboard metrics are used by staff to make decisions, and how are averages, denominators, skipped/missing modules, and weekly learning rates computed?
4. Are the module scores produced by AI, educators, or both? Were rubric versions stable over time? What is the human moderation rate?
5. Do learners have comparable baseline and follow-up records? What measurable outcomes already exist, and what are their limitations?
6. Which tools are separate products/codebases from this repository? Who owns them and their data, model integrations, analytics, and support?
7. Which institutions have expressed interest or can provide a named sponsor, course, syllabus, and cohort?
8. What languages do learners actually use for instructions, feedback, and practice? Which access barriers matter most?
9. What approval, consent, age, accessibility, data retention, and vendor review processes currently exist?
10. What cost and staffing capacity are available for onboarding, educator training, implementation support, model use, and evaluation?

## 11. Thirty/sixty/ninety-day action plan

| Timing | Deliverable | Owner(s) | Exit condition |
|---|---|---|---|
| Days 1–30 | Verified product inventory, reconciled usage dictionary, de-identified outcomes baseline, dashboard metric notes | Product/data/learning leads | Counts reconcile; definitions and gaps documented; privacy review initiated |
| Days 31–60 | Partner shortlist, interviews, curriculum document register, tool-to-outcome mappings, partner readiness score | Research/partnership/academic leads | At least one feasible partner and educator-approved mappings; approvals path known |
| Days 61–90 | External cohort plan, implementation checklist, outcome protocol, training/support plan, scale gate | Product/engineering/partner/evaluation leads | Written partner approval; consent and data plan approved; baseline task and success criteria ready |

Do not promise an external launch by day 90 if procurement, institutional approval, or safeguarding review is incomplete. In that case, the day-90 deliverable is an approved launch-ready plan.

## 12. Sources and reference register

Public sources below are starting points for the research. Verify the exact current academic-year document and terms before each mapping; pages may change.

1. **CBSE Academic curriculum portal** — use the 2026–27 listing and relevant subject/skill documents; the prior-year `curriculum_2026.html` page showed 2025–26, so it must not be used as the current version: [CBSE Curriculum 2026–27](https://cbseacademic.nic.in/curriculum_2027.html) and [CBSE Skill Education Curriculum](https://cbseacademic.nic.in/skill-education-curriculum.html).
2. **CISCE regulations and syllabuses** — official page lists ICSE/ISC syllabuses by examination year, including vocational subjects: [CISCE Regulations and Syllabuses](https://cisce.org/regulations-and-syllabuses/).
3. **NIOS online course material** — official pages for secondary, senior secondary, vocational, and open basic education materials; the site includes a copyright warning: [NIOS Online Course Material](https://www.nios.ac.in/online-course-material.aspx).
4. **NCERT textbooks and copyright notice** — official textbooks page states textbooks are copyrighted and restricts republication/redistribution and use in digital content packages without permission: [NCERT Textbooks](https://ncert.nic.in/textbook.php).
5. **Ministry of Education NEP section** — official entry point for National Education Policy material and implementation resources; retrieve the policy document from the current official page and retain the exact document/version: [Ministry of Education — NEP](https://www.education.gov.in/nep).
6. **DigiLocker** — official description of the government document wallet; relevant if credential or verified document workflows are considered, not evidence that an integration exists: [DigiLocker](https://www.digilocker.gov.in/).
7. **Digital Personal Data Protection Act, 2023** — obtain the current official Act, rules/notifications, and commencement status from MeitY/India Code before deployment; have counsel assess applicability and current obligations. MeitY’s official [Data Protection Framework](https://www.meity.gov.in/data-protection-framework) is a starting point; verify the exact instruments and commencement notifications directly before relying on them.
8. **Navgurukul dashboard exports** — internal evidence supplied by Navgurukul: `ng-sob-campus-learning-dashboard-2026-12-05T07-29-33.206Z.pdf` and `ng-sob-campus-learning-dashboard-2026-12-05T07-29-43.465Z.pdf`. These contain learner identifiers; keep access restricted. Dashboard capture date is indicated in filenames, not an independently verified reporting period.
9. **Navgurukul usage figures** — internal-reported by the user for six months: 3,000+ YouTube evaluations; 5,500+ PA evaluations; 500+ English-learning interactions; 500+ AI interviews; 500+ Flowchart users. Obtain underlying exports and definitions before external publication.

## 14. Market context and institutional scale

India is not one uniform education market. A board sets curriculum/examination frameworks, while an individual school, college, university, skilling provider, or nonprofit program usually controls the day-to-day learning workflow and may control procurement. The initial customer discovery should therefore target institution/program owners, not assume a board-level sale.

| Market layer | Official evidence and scale context | Implication for Navgurukul |
|---|---|---|
| School education | The Ministry of Education’s [UDISE+ live dashboard](https://dashboard.udiseplus.gov.in/) displayed 2025–26 figures during the 5 Dec 2026 desk review: 14.67 lakh schools, 1.03 crore teachers, and 24.72 crore students. This is a dynamic dashboard snapshot; reconcile with the final report and definitions before external use. | Large system, but not a serviceable-market estimate. School sales entail many separate school/management decisions and child safeguarding requirements. Begin with a school-level partner, not a claim of national board access. |
| Higher education | The Ministry’s [AISHE Final Report portal](https://aishe.gov.in/aishe-final-report/) listed the 2023–24 final report in PDF and Excel, with the portal last updated 4 June 2025 at review. AISHE is the appropriate official source for institution and enrollment counts; no total is quoted here because report tables and denominator definitions were not extracted into this study. | University is not a single segment: course, faculty owner, assessment rules, LMS, procurement, and student age vary. Start with one course/program and formative use. |
| Vocational and skills | NIOS publishes secondary, senior-secondary, and vocational learning materials through its [official course-material catalogue](https://www.nios.ac.in/online-course-material.aspx); CBSE separately lists [skill education curriculum](https://cbseacademic.nic.in/skill-education-curriculum.html). MSDE and NCVET are the official ministry/regulatory starting points for recognized skill qualifications ([MSDE](https://www.msde.gov.in/), [NCVET](https://ncvet.gov.in/)). | Strongest initial fit hypothesis: project explanation, feedback, communication and interview practice can be tied to observable task artifacts. Confirm qualification outcomes and awarding-body rules course by course; do not imply certification or credit. |
| State systems | Karnataka DSERT publishes a 2026–27 learning-outcome-based assessment question bank with grade pages for Classes 1–10 ([DSERT question bank](https://dsert.karnataka.gov.in/50/learning-outcome-based-assesment-question-bank-2026-27/kn)); KSEAB is the official examination-board portal ([KSEAB](https://kseab.karnataka.gov.in/english)). | Karnataka is a practical state-board comparator because current-year outcome-based assessment resources were located. The question bank alone is not a complete curriculum; obtain the subject syllabus, assessment blueprint, language requirements, and reuse terms. |

**Market sizing limitation:** UDISE+ and AISHE system totals are context, not TAM/SAM/SOM. A defensible serviceable-market estimate requires eligible institution counts by course/program, learner cohort size, access/need, willingness-to-pay or funded procurement, approved implementation model, reachable sales channel, and realistic annual support capacity. Do not multiply national enrollment by a speculative software price.

### Stakeholder and purchase map

| Stakeholder | Value proposition to test | Adoption concern / evidence needed |
|---|---|---|
| Learner | More practice and timely, rubric-linked feedback; low-stakes spoken/project practice | Is feedback understandable, actionable, fair across language/accent/access needs, and does it improve a new task? |
| Instructor/mentor | Reviewable learner artifacts, reusable rubrics, visibility into gaps and revisions | Does this save time or add monitoring burden? Can educator override/appeal AI feedback? |
| Program/campus academic lead | Course-level progression and consistent formative assessment | Are outcomes aligned, scores valid, and dashboards interpretable? Who owns curriculum mapping? |
| Principal/Dean/board/management | Consistent quality, skills readiness, safe data practices, evidence for program decisions | Procurement, child/student data, integration, policy, budget, approvals, and accountability. Board curriculum access is not a board endorsement. |
| IT/privacy/security team | Tenant-scoped accounts, access controls, retention and vendor transparency | Data flows, audio/video processing, model providers/subprocessors, audit logs, security testing, deletion and incident response. |
| Employer/placement team | More structured practice and evidence of communication/project explanation | Practice results do not guarantee employability; use validated rubrics and human judgment, not automated screening. |

## 15. Partner shortlist, ranking and selection

The following are **candidate segments**, not committed partnerships. A numeric score is intentionally deferred because no partner access, institutional readiness interview, or complete syllabus pack has been confirmed. Ranking below is qualitative for sequence only.

| Priority | Candidate | Why include it | Preliminary fit | Gate before selection |
|---|---|---|---|---|
| 1 | Navgurukul existing campus/program cohort | Existing use and dashboard instrumentation provide a baseline to reconcile and validate outcomes before external claims. | Highest operational readiness; outcome evidence still incomplete | Confirm counts, cohort/metric definitions, dashboard SQL version, rubric stability, privacy approvals, and baseline/follow-up records. |
| 2 | One vocational/skilling provider or employer-linked training course | Closest transfer case for project artifacts, explanation, English, flowcharts, and interview practice. NIOS and CBSE publish distinct vocational/skill materials; qualification-specific standards must be used. | Strongest scale hypothesis | Named sponsor, course outcomes, learner access, artifact workflow, recognized qualification rules, educator capacity, and consent/data approvals. |
| 3 | One university/college course in computing or applied skills | Project Analyzer and video explanation are potentially relevant to practical coursework; AI Interviewer/English can be optional practice. UGC lists apprenticeship, internship, and recognition-of-prior-learning guidance, but local academic rules control. | Moderate-to-strong for formative project practice | Faculty owner, approved course mapping, academic-integrity approach, LMS/SSO feasibility, and no use of AI score as sole grade. |
| 4 | CBSE or Karnataka school skill/ICT cohort | Provides a school curriculum comparator and potential route to broader school relevance. CBSE lists 2026–27 subject and skill curricula; Karnataka DSERT has 2026–27 outcome-based resources. | Conditional; higher safeguarding/approval burden | School leadership and teacher commitment, exact grade/subject syllabus and learning outcomes, parent/guardian/learner notices as applicable, safeguarding review and accessible devices. |
| 5 | CISCE school or NIOS study-centre cohort | Adds curricular diversity (ICSE/ISC and open schooling) and tests portability. CISCE publishes exam-year syllabuses; NIOS publishes secondary, senior-secondary and vocational materials. | Later expansion comparator | Institution-specific permission, course-level source/version, content licensing, language/accessibility needs, and delivery partner readiness. |

### Transparent weighted selection rubric

Apply the weights from Section 4 to each named **institution/program**, not the board as a whole. Each factor is scored 1–5 with a written evidence note; multiply by weight to produce a 100-point total. Also record evidence confidence (high/medium/low) independently. **Mandatory gates:** (1) named academic sponsor, (2) lawful and approved learner-data plan, (3) syllabus/outcome source and educator sign-off, (4) reachable cohort and accessibility plan, (5) a feasible baseline/follow-up measure. A high score cannot override a failed gate. Current scoring remains “not yet assessed,” not zero.

## 16. Preliminary curriculum-to-tool fit map

This is a **document-led, provisional fit map**, not final syllabus alignment. Public index pages identify sources and course families, but exact outcome statements, grade/course versions, assessment schemes, and reuse terms must be recorded before a “strong” curriculum-alignment claim. Fit below refers to likely learning-task fit; educator confidence remains **low-to-medium** pending document review.

| Institution/course source to collect | Outcome area to verify in the exact current document | Strongest tool hypotheses | Provisional fit / confidence | Evidence artifact / caveat |
|---|---|---|---|---|
| Navgurukul current module syllabi, rubrics, and dashboard metric dictionary (internal, version/date required) | Explain concepts and project decisions; meet module-specific technical criteria; communication expectations | YouTube Analyzer, PA; Flowchart; English practice; AI Interviewer; Prompt tools | Strongest local mapping potential; confidence low until current rubric versions and data dictionary are reconciled | Original video, project artifact, versioned rubric score, learner revision, and educator moderation. Do not use current-module estimates as mastery evidence. |
| CBSE Academic 2026–27 secondary/senior-secondary subject and skill documents; collect exact class/subject PDF and assessment scheme ([curriculum index](https://cbseacademic.nic.in/curriculum_2027.html), [skill curriculum](https://cbseacademic.nic.in/skill-education-curriculum.html)) | Practical/skill course outcomes, project or presentation requirements, communication/ICT/computational thinking where explicitly specified | PA, YouTube Analyzer, Flowchart; Prompt tools only where AI literacy is taught; English tool only where language outcome is explicit | Partial overall; potentially strong for a named project/skill outcome; low confidence pending PDFs and teacher approval | Course artifact + teacher-rated rubric; not a substitute for board practical/internal assessment. |
| CISCE ICSE/ISC 2027 and vocational-subject syllabus/regulations ([CISCE syllabus index](https://cisce.org/regulations-and-syllabuses/)) | For selected subjects such as Computer Applications, Mass Media & Communication, or Hospitality Management, verify practical/project/presentation outcomes in the official syllabus | PA, YouTube Analyzer, Flowchart; English/AI Interviewer as supplementary practice | Partial; low confidence until the relevant subject documents and school sponsor are selected | Subject-specific artifact and educator review; no blanket claim across ICSE/ISC. |
| NIOS Secondary, Senior Secondary, Vocational and Communicative English material ([NIOS course-material index](https://www.nios.ac.in/online-course-material.aspx)) | Course-specific practical/communication competencies and assessment activities; account for self-paced/open-learning delivery | English Learning App, PA, YouTube Analyzer, Flowchart; interview practice only where employability outcome exists | Partial; medium confidence in segment fit, low confidence in any specific course mapping | Course task, repeat practice and human-scored outcome. NIOS content has explicit copyright warning; use references/permission, not copied corpus. |
| Karnataka DSERT 2026–27 outcome-based assessment resources and KSEAB subject documents ([DSERT](https://dsert.karnataka.gov.in/50/learning-outcome-based-assesment-question-bank-2026-27/kn), [KSEAB](https://kseab.karnataka.gov.in/english)) | Grade/subject learning outcomes and assessment blueprint to be extracted from official documents; question bank does not define the full syllabus | Flowchart, PA, YouTube Analyzer where task is demonstrable; English practice where language outcome exists | Partial; low confidence pending subject/grade and syllabus material | Teacher-validated activity and new-task transfer assessment; do not reuse question-bank content without rights review. |
| University computing/applied course: collect institution’s approved course syllabus, assessment regulations, and applicable UGC frameworks ([UGC guidelines](https://www.ugc.gov.in/Guideline), [UGC regulations](https://www.ugc.gov.in/regulations)) | Course outcomes, practical/project work, internships/apprenticeship, communication or interview readiness as approved locally | PA and YouTube Analyzer; Flowchart; English/AI Interviewer as optional practice; prompt tool as AI-literacy support | Strong hypothesis for formative practice, but actual curricular fit varies by course; low-to-medium confidence | Rubric-scored project/explanation, internship reflection, new-task transfer; AI output must not alone determine marks/credit. |

**Source collection register (minimum):** issuing body; full title; academic year/examination year; subject/grade/course; document URL; publication/update date; download/access date; applicable assessment scheme; copyright/reuse terms; file checksum/version; mapping owner; educator sign-off date. NCERT explicitly restricts republication/redistribution and use of textbooks in digital content packages without permission ([NCERT terms](https://ncert.nic.in/textbook.php)); NIOS also warns its digital content is copyright-protected ([NIOS terms and course material](https://www.nios.ac.in/online-course-material.aspx)).

## 17. Competitor and alternatives scan

The following desk scan reports only product-page facts and clearly separates vendor claims from efficacy evidence. Pages and plans are dynamic; prices are shown only when visible on reviewed official pages. **Accessed 5 December 2026.** This is not a procurement, security, hands-on feature, or systematic efficacy audit.

| Category | Examples and official evidence | Market comparison / caveat |
|---|---|---|
| Video practice/rubric feedback | [GoReact](https://get.goreact.com/) describes video practice, feedback, assessment/analytics and AI-enabled tools; its site notes it is now part of Echo360. Price and languages not publicly verified. [Bongo](https://bongolearn.com/ai-video-assessments/) describes rubric-based AI video assessment/role-play and communication signals; contact-sales pricing and language list unverified. [Edthena VC3](https://www.edthena.com/video-coaching-for-teachers/) focuses on teacher video coaching; its site lists about US$5,000/year/building. | GoReact/Bongo are closer product analogues. Edthena is adjacent teacher-coaching. Edthena links external teacher-coaching research, including [this peer-reviewed article](https://www.nature.com/articles/s41599-023-02260-2); it does not demonstrate student project-video learning gains. |
| Project/coding assessment | [Gradescope](https://www.turnitin.com/products/gradescope) supports rubric-based grading, answer grouping, analytics and LMS workflows; universal institutional price not disclosed. [CodeGrade](https://www.codegrade.com/) supports programming autograding, rubrics/manual criteria, inline feedback and assignment-level AI rules; its site advertises free use up to 50 students, but broader paid pricing was not verified on the reviewed page. [CodeHS](https://codehs.com/) offers K–12 CS curriculum, coding LMS, autograders and progress tracking; institutional plans vary. | These are coding/assignment assessment systems, not necessarily video project-explanation analyzers. Vendor time-saving claims are not equivalent to learning gain. CodeGrade lists GDPR/FERPA information; verify actual contract and Indian data processing. |
| English practice | [ELSA Speak / ELSA Schools](https://elsaspeak.com/en/enterprise/schools) describes speaking practice, pronunciation/fluency feedback, teacher-created lessons and class analytics; school pricing is quote-based. [Duolingo for Schools](https://schools.duolingo.com/) is free and provides assignments/progress insights; its page states sunset on 31 July 2027. [British Council LearnEnglish](https://www.britishcouncil.org/english/learn-online/resources-apps) offers free learning resources and EnglishScore testing/certificate options. | ELSA publishes vendor-reported scoring agreement and internal studies; do not present these as independent durable learning gains. British Council is a strong non-AI content alternative; not a direct automated speaking tutor. Verify supported Indian languages/accent performance. |
| Interview practice | [Huru](https://huru.ai/) describes conversational mock interviews, custom questions and feedback; job-seeker use is free, while institutional plans are sales-led. It lists multiple languages, but local language/accent performance needs testing. [InterviewBuddy](https://interviewbuddy.net/) is an Indian provider offering expert-led and AI mock interview options; price and AI governance need direct confirmation. [Big Interview](https://www.biginterview.com/) offers lessons, practice and AI feedback; its page lists consumer plans at US$39/month, US$99/three months, or US$299 lifetime, while institutional pricing is sales-led. [Yoodli](https://yoodli.ai/) describes role-play communication coaching and enterprise controls. | Vendor user testimonials and job-placement/job-search claims are not independent evidence of employment outcomes. Position as practice only, not a hiring score or assurance. |
| Flowchart/concept mapping | [Miro for Education](https://miro.com/education/) lists free student/educator plans (student eligibility for two years; educator plan free) and custom institution plans; it provides collaborative whiteboards/templates. [Lucidchart Education](https://lucid.co/lucidchart/education) offers eligible students and educators a free Education account, with quote-based Education Premium; it describes flowcharts, collaboration and LMS integrations. [Coggle](https://coggle.it/) offers a free tier and an Awesome plan listed at US$5/month, plus organization pricing; it supports mind maps/flowcharts and collaboration. [draw.io](https://www.drawio.com/) is a manual diagramming alternative. | Public learning-efficacy evidence specific to these diagramming products was not located. Verify education eligibility, privacy, and language support; no product should be assumed to provide learning analytics or curriculum mapping without confirmation. |
| Prompt/AI literacy | India’s [AI for All](https://ai-for-all.in/) is a free self-paced awareness program and states 11 Indian languages. [Learn Prompting](https://learnprompting.org/) offers free and paid prompt/AI courses; its page lists monthly/annual/lifetime plans and team seats (prices are dynamic; verify at purchase). [Elements of AI](https://www.elementsofai.com/) offers free introductory AI courses and organizational LMS delivery. [Google AI Essentials](https://grow.google/ai-essentials/) is a self-paced course with certificate via Coursera; current India pricing was not verified. | These are learning-content alternatives rather than a school-integrated prompt tool. Completion/badges and provider testimonials are not proof of transfer to responsible, effective prompt use. AI for All is the clearest India-language comparator in this scan. |
| Manual/institutional alternatives | Teacher-designed rubric in [Google Classroom](https://support.google.com/edu/classroom/answer/9335069); human mock interviews; instructor feedback on project videos; manual flowcharts in draw.io; normal speaking clubs/tutoring. | Often lower-risk and already integrated into workflow. Compare against these as the baseline, not just against other AI products. Include educator time and learner outcome in total cost. |

### Competitive implications

1. The differentiating case should not be “AI in education” alone. Test whether the portfolio’s advantage is an integrated, curriculum-mappable practice loop—learner produces artifact, receives specific feedback, revises, and educator sees evidence—plus institution-level customization.
2. The current breadth is potentially valuable but increases implementation and governance burden. A buyer may prefer a coherent bundle around one course outcome over six loosely connected tools.
3. Verify data handling, language performance, integration, accessibility and pricing directly with vendors before procurement decisions. Where a product page did not substantiate a detail, this report marks it unknown rather than assuming absence or presence.
4. No competitor figure in this scan should be read as a market share, adoption comparison or head-to-head efficacy result.

## 18. Scale operating model and outcome design

### Standardize across institutions

- Tenant isolation, role-based access, auditability, consent/notice flows, data retention/deletion, and incident management.
- Core event definitions and outcome reporting schema, while preserving institution-specific denominators.
- Versioned rubrics/prompts, feedback quality checks, human review/appeal and AI/provider change logs.
- A repeatable onboarding package: course mapping template, educator training, learner orientation, support process, and accessibility checklist.
- Tool-level reliability, cost, educator workload and safety measures.

### Localize by institution

- Syllabus/outcome map, task wording, examples, acceptable evidence, rubric level descriptors, and assessment calendar.
- Language(s), speech/accents, reading level, accessibility, device/connectivity constraints, and learner age.
- LMS/SSO, roster synchronization, academic-integrity rules, grading/credit policy, retention requirements, and procurement/vendor review.
- Educator role and workload, feedback escalation, course pacing, and whether use is optional, recommended, or assigned.

### Evaluation design

For each tool, select one primary learning outcome and task-specific rubric before deployment. Use a comparable baseline and follow-up task; blind trained human raters to exposure where feasible; report sample size, score distribution, attrition, missingness and uncertainty. If partner operations permit, use a staggered rollout or matched comparison with usual practice. Account for learners clustered within courses/campuses. A simple pre/post comparison can indicate change but cannot rule out maturation, selection, instructor effects, or concurrent learning.

**Proposed decision gates (to be agreed in advance, not claimed as results):**

- Measurement gate: rubric version and task fixed; human rater agreement reaches a pre-agreed threshold (e.g. weighted kappa/ICC ≥0.75 for exploratory use, ≥0.80 before using automated scores in a scale decision); investigate disagreement and subgroup performance.
- Learning gate: primary outcome improvement is positive and practically meaningful with uncertainty reported. A planning benchmark such as ≥0.20 SD and confidence interval excluding zero may be used only if study power and design support it; otherwise extend or redesign rather than declare success/failure.
- Safety gate: no unresolved severe privacy/safeguarding incident; appropriate action, notices/consent, and deletion processes documented.
- Delivery gate: educator workload and support demand fit an agreed operational budget; service reliability, cost per completed activity, and learner access meet partner-approved targets.
- Equity gate: no material harm or systematic scoring disparity across relevant language, gender, disability/access, or campus groups where lawful and adequately powered to assess.

These are proposed management thresholds, not validated universal benchmarks. Define practical minimums with the partner before seeing outcomes. Publish null/negative findings internally and use them to change, pause, or stop.

## 19. Refined 30/60/90-day scale action plan

| Period | Workstream and concrete output | Accountable roles | Decision gate |
|---|---|---|---|
| Days 1–30 | Reconcile tool event exports; publish metric dictionary; verify dashboard query version/definitions; audit score/rubric history; create technical/data-flow inventory for all six tools; de-identify research extracts | Product/data/engineering, learning lead, privacy/security reviewer | Counts reproducible; denominators and unknowns documented; sensitive-data handling approved |
| Days 31–60 | Run structured interviews with learners, educators, campus leaders and prospective partners; collect current Navgurukul module documents plus one vocational and one higher-ed candidate curriculum; complete outcome mapping and competitor/procurement diligence; score named partner candidates | Research/partnership/academic leads | Named sponsor and course; educator-approved mapping; access, readiness and approvals documented |
| Days 61–90 | Finalize localized configuration, training, evaluation protocol, consent/notices, support and incident procedures; pre-register primary outcome/thresholds; produce launch-ready deployment plan | Product/engineering/partner/evaluation/privacy leads | Written partner approval; lawful data plan; cohort and baseline task ready; cost/support capacity accepted |

The 90-day target is a **launch-ready, approved replication plan**, not a guaranteed live deployment. If procurement, legal review, child safeguarding, or institutional approval is incomplete, do not collect learner data or start the external cohort.

## 20. Final recommendation

Navgurukul has a credible **existing-use case** to build on: reported six-month activity across five tools, a sixth prompt-tool family, and dashboard instrumentation that can support an evidence program. The next step is not a broad national rollout or a board-level pitch claiming proven impact. It is an evidence-led replication sequence:

1. Reconcile internal counts and correct dashboard semantics—especially the weekly “active” denominator, source tool coverage, module-time assumptions, and score construction.
2. Validate one or two learning outcomes per tool using comparable tasks and human-reviewed scoring; maintain a clear distinction between product activity, learner progression, and causal impact.
3. Select one vocational/skilling partner and one applied university course with named owners, accessible syllabi, real learner need, and a feasible educator workflow. Add one school/board-level comparator only after child-safety, curriculum, and procurement readiness are demonstrated.
4. Localize the curriculum/rubric and delivery model, run a controlled replication cohort, and expand only after learning, safety, educator workload, reliability, and unit-cost gates are met.

**Evidence still required before broad scale:** auditable usage exports and definitions; unique learner/eligible cohort denominators; comparable learning outcomes with rubric/version records and missingness; human–AI agreement and subgroup checks; partner-confirmed syllabus mappings and approvals; privacy/security/vendor review for each tool; and support/cost data. Current counts justify taking the scale opportunity seriously, but do not alone prove effectiveness or generalizability.

## 21. Additional source register for the completed desk scan

All public links in this section were reviewed for this study on **5 December 2026**; websites and pricing are dynamic. For a published external report, re-open every linked page, capture the exact page/document version and access date, and archive permitted references.

### India system, curriculum, vocational and university sources

- [UDISE+ live dashboard](https://dashboard.udiseplus.gov.in/) — Ministry of Education; dynamic 2025–26 school-system snapshot. Validate against final downloadable report before publication.
- [AISHE final reports](https://aishe.gov.in/aishe-final-report/) — Ministry of Education; report portal showed data through 2023–24; use report-year definitions.
- [National Education Policy 2020 entry point](https://www.education.gov.in/nep) — Ministry of Education; policy dated 29 July 2020. Retrieve and cite a working official PDF/version before quoting sections.
- [National Curriculum Framework for School Education 2023](https://ncert.nic.in/pdf/NCFSE-2023-August_2023.pdf) — NCERT, 2023.
- [CBSE Curriculum 2026–27](https://cbseacademic.nic.in/curriculum_2027.html) and [CBSE Skill Education curriculum](https://cbseacademic.nic.in/skill-education-curriculum.html) — CBSE; verify exact subject-level document/version.
- [CISCE Regulations and Syllabuses](https://cisce.org/regulations-and-syllabuses/) and [ICSE 2027 syllabus collection](https://cisce.org/regulations-and-syllabus-icse-2027/) — CISCE; retrieve selected subject documents.
- [NIOS Online Course Material](https://www.nios.ac.in/online-course-material.aspx) and [vocational materials](https://www.nios.ac.in/online-course-material/vocational-courses.aspx) — NIOS; copyright warning applies.
- [Karnataka DSERT 2026–27 outcome-based question bank](https://dsert.karnataka.gov.in/50/learning-outcome-based-assesment-question-bank-2026-27/kn) and [KSEAB](https://kseab.karnataka.gov.in/english) — state sources; question bank is not a full syllabus.
- [MSDE](https://www.msde.gov.in/) and [NCVET](https://ncvet.gov.in/) — official skilling and vocational qualification entry points; use specific qualification/awarding-body documents.
- [UGC Guidelines](https://www.ugc.gov.in/Guideline) and [UGC Regulations](https://www.ugc.gov.in/regulations) — verify current instruments and institution-specific academic rules.
- [NCERT textbooks and terms](https://ncert.nic.in/textbook.php) — page states copyright and restrictions on republication/digital package inclusion.
- [NIOS copyright warning and course materials](https://www.nios.ac.in/online-course-material.aspx) — site warns digital materials are protected by copyright.

### Data protection and responsible AI references

- [India Code: Digital Personal Data Protection Act, 2023](https://www.indiacode.nic.in/handle/123456789/20062) and [MeitY Data Protection Framework](https://www.meity.gov.in/data-protection-framework) — verify Gazette rules, commencement notifications, and current applicability with qualified counsel before any deployment; the 2025 Rules/commencement status were not independently validated from Gazette records in this desk scan.
- [UNESCO, Guidance for Generative AI in Education and Research](https://unesdoc.unesco.org/ark:/48223/pf0000386693), 2023 — non-binding international guidance; not Indian law or product-efficacy evidence.
- [PIB: IndiaAI Mission](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2012355), 7 March 2024 — government AI ecosystem context, not an endorsement of this platform.

### Competitor product sources

- Video: [GoReact](https://get.goreact.com/), [Bongo](https://bongolearn.com/ai-video-assessments/), [Edthena VC3](https://www.edthena.com/video-coaching-for-teachers/), [Edthena peer-reviewed study](https://www.nature.com/articles/s41599-023-02260-2), [Google Classroom rubrics](https://support.google.com/edu/classroom/answer/9335069).
- Projects/coding: [Gradescope](https://www.turnitin.com/products/gradescope), [CodeGrade](https://www.codegrade.com/), [CodeHS](https://codehs.com/), [GitHub Classroom retirement notice and alternatives](https://github.com/orgs/community/discussions/205975).
- English: [ELSA Schools](https://elsaspeak.com/en/enterprise/schools), [ELSA pricing](https://elsaspeak.com/en/elsa-subscription), [Duolingo for Schools](https://schools.duolingo.com/), [British Council LearnEnglish](https://www.britishcouncil.org/english/learn-online/resources-apps).
- Interview: [Huru](https://huru.ai/), [InterviewBuddy](https://interviewbuddy.net/), [Big Interview](https://www.biginterview.com/), [Yoodli](https://yoodli.ai/).
- Flowcharts: [Miro Education](https://miro.com/education/), [Lucidchart Education](https://lucid.co/lucidchart/education), [Coggle](https://coggle.it/), [draw.io](https://www.drawio.com/).
- Prompt/AI literacy: [AI for All](https://ai-for-all.in/), [Learn Prompting](https://learnprompting.org/), [Elements of AI](https://www.elementsofai.com/), [Google AI Essentials](https://grow.google/ai-essentials/).

**Desk-scan limitations:** competitor pages are vendor sources and may change; pricing, supported languages, AI data processing, and education controls require direct confirmation. No systematic market census, hands-on product test, tender analysis, security audit, or full literature review was conducted. The study does not claim competitor efficacy unless a linked independent study is specifically identified and its population/outcome match the use case.

## 13. Research prompt for a full market study

Copy the following prompt into a research workflow after confirming the internal baseline and access to source materials:

> Act as a senior education-market research, learning-science, responsible-AI, and product strategy team specializing in India. Produce a cited market and scale-up study for Navgurukul’s existing AI learning portfolio: YouTube Analyzer, Project Analyzer (PA), English Learning App, AI Interviewer, Flowchart tool, and Prompt tools.
>
> **This is a scale-up study, not a first-pilot proposal.** Navgurukul reports six months of live use. Internal-reported counts are 3,000+ YouTube evaluations, 5,500+ PA evaluations, 500+ English-learning interactions, 500+ AI interviews, and 500+ Flowchart users. Prompt-tool volume was not supplied. Two campus-learning dashboard exports were provided and visibly include module progress, writing/speaking grades, module counts, average completion time and score, weekly active students/learning events, project-explanation feedback, submission/missing-module details, attendance-related fields, and current/expected modules. Treat all internal figures as organization-reported until definitions and source records are verified. Distinguish usage, engagement, learning outcomes, and causal impact. Do not invent missing outcome findings.
>
> **Research scope:** compare current Navgurukul campuses/programs with a representative, feasible set of potential expansion segments: vocational/skills providers, CBSE, CISCE, NIOS, selected state-board contexts, and universities/colleges. Explain why each is included. Prioritize partners with curriculum access, a committed academic sponsor, a reachable learner cohort, and a feasible educator workflow. Do not assume a board-level partnership or endorsement.
>
> **For each segment and tool:** identify learner/educator/institution needs; map current official curriculum outcomes to tool-supported activities; label fit strong/partial/weak and confidence; recommend the exact current syllabus/outcome materials to collect with issuing body, version/academic year, source URL, and reuse terms. Do not reproduce substantial copyrighted syllabus or textbook content. Require educator review of mappings and rubrics.
>
> **Competitor and alternative analysis:** compare verifiable Indian/international products and non-AI workflows across video/rubric evaluation, projects, English learning, interview preparation, flowcharts/concept mapping, and prompt/AI literacy. Record target user, features, localization/languages, business model/pricing only if public or confirmed, educator controls, privacy/safety, and evidence quality. Separate marketing claims from independent efficacy evidence. Mark undisclosed facts as unknown.
>
> **Scale case:** analyze the Navgurukul dashboard evidence after obtaining metric definitions. Report counts and denominators, cohort/time window, missingness, repeated learners, rubric versions, and aggregation caveats. Identify whether the data supports adoption, progression, or measured learning; do not claim causation without a credible comparison design. Keep learner-level identifiers out of the report.
>
> **Scale strategy:** recommend what can be standardized and what must be localized by institution, syllabus, language, learner level, and pedagogy. Specify product/technical requirements, integrations, training, educator oversight, support, connectivity/accessibility, reliability, staffing, costs, and operational risks. Distinguish scale-ready tools from product gaps; repository scope alone is not the full product inventory.
>
> **Outcomes and evaluation:** propose primary, tool-specific learning measures and secondary adoption/engagement measures. Recommend a feasible baseline/follow-up or staggered/matched design, trained/blinded scoring where practical, AI-human agreement checks, equity analysis, limitations, and explicit expand/change/stop thresholds. Include educator workload, reliability, cost per completed activity, and learner safety/privacy indicators.
>
> **Responsible operations:** cover age-appropriate design, consent/guardian requirements where applicable, privacy notices, data minimization, retention/deletion, vendor/model review, security, accessibility, language/accent bias, human oversight, appeals/corrections, academic integrity, content licensing, and institutional/legal approvals. This is not legal advice; identify issues for qualified counsel.
>
> **Deliverables:** executive decision memo; market segmentation; stakeholder/use-case map; competitor matrix; partner shortlist and transparent weighted scoring; curriculum-to-tool mapping table; syllabus source register; interpretation of internal dashboard evidence with limitations; target operating model; staged scale roadmap; outcome measurement plan; risks and mitigations; interview questions; and prioritized 30/60/90-day action plan. Cite factual claims with direct links, source dates, and access dates. Separate evidence, interpretation, and assumptions. End with the recommended next expansion cohort and the evidence/approvals required before committing to a wider rollout.
