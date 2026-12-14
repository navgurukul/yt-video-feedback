// End-to-end authorization tests against the TEST database.
//
//   cd server && node scripts/multi-tenant/test-auth.js
//
// Starts the real API (DB_TARGET=test) on port 3999 with a stub Supabase Auth on
// port 3998 that accepts tokens of the form "tok:<email>", so no real Google
// logins are needed. Creates a temporary "Auth Test Demo College" tenant and
// removes it afterwards. Never touches the main database.
import http from 'http';
import { spawn } from 'child_process';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { test as db, closeAll } from './db.js';
import { resolveGeminiKey } from '../../lib/gemini.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, '../..');
const API = 'http://127.0.0.1:3999';
const DEMO = { slug: 'auth-test-demo-college', domain: 'auth-test-demo.edu' };
const publicLearner = 'public-user@unknown-roadmap.test';
const otherPublicLearner = 'other-public-user@unknown-roadmap.test';
const stubUserId = (email) => {
  const hex = crypto.createHash('sha256').update(email).digest('hex').slice(0, 32);
  const variant = ((Number.parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20)}`;
};

let pass = 0, fail = 0;
const REPORT_LINES = [];
const _log = console.log.bind(console);
console.log = (...a) => { REPORT_LINES.push(a.join(' ')); _log(...a); };
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); cond ? pass++ : fail++; };

// ---- stub Supabase Auth ------------------------------------------------------
const stub = http.createServer((req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (req.url === '/auth/v1/user' && token.startsWith('tok:')) {
    const email = token.slice(4);
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ id: stubUserId(email), email }));
  }
  res.writeHead(401); res.end('{}');
});

const call = async (method, url, email, { headers = {}, body } = {}) => {
  const h = { 'content-type': 'application/json', ...headers };
  if (email) h.authorization = `Bearer tok:${email}`;
  const r = await fetch(API + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  let json = null; try { json = await r.json(); } catch {}
  return { status: r.status, json };
};

let server;
try {
  // ---- fixtures in TEST ------------------------------------------------------
  const ng = (await db.query(`SELECT id FROM institutions WHERE slug = 'navgurukul'`)).rows[0].id;
  // Students A and B must be plain students (no evaluator/admin/super_admin role anywhere).
  const [a, b] = (await db.query(
    `SELECT lower(e.email) email, COUNT(*)::int n, MIN(e.id) id FROM tbl_ailabs_ytfeedback_concept_evaluations e
      WHERE e.institution_id = $1
        AND NOT EXISTS (SELECT 1 FROM user_memberships m
                         WHERE m.email = lower(e.email) AND m.role <> 'student')
      GROUP BY 1 ORDER BY 2 DESC LIMIT 2`, [ng])).rows;
  const evaluator = (await db.query(
    `SELECT email FROM user_memberships WHERE institution_id = $1 AND role = 'evaluator' LIMIT 1`, [ng])).rows[0]?.email;
  const superAdmin = (await db.query(`SELECT email FROM user_memberships WHERE role = 'super_admin' LIMIT 1`)).rows[0]?.email;
  if (!a || !b || !evaluator) throw new Error('Test DB needs 2 students with concept evaluations and 1 evaluator (run run.js first)');

  await db.query(`DELETE FROM institutions WHERE slug = $1`, [DEMO.slug]);
  const demo = (await db.query(
    `INSERT INTO institutions (name, slug, type, allowed_email_domains)
     VALUES ('Auth Test Demo College', $1, 'college', $2) RETURNING id`, [DEMO.slug, [DEMO.domain]])).rows[0].id;
  const bFixture = (await db.query(
    `INSERT INTO tbl_ailabs_ytfeedback_concept_evaluations (email, project_name, page_name, video_url, institution_id)
     VALUES ($1, 'AUTH-TEST fixture', 'AUTH-TEST fixture', 'https://youtu.be/auth-test', $2) RETURNING id`, [b.email, ng])).rows[0].id;
  const demoStudent = `student1@${DEMO.domain}`;
  await db.query(`INSERT INTO user_memberships (email, institution_id, role) VALUES ($1, $2, 'student')`, [demoStudent, demo]);
  const demoEval = (await db.query(
    `INSERT INTO tbl_ailabs_ytfeedback_concept_evaluations (email, project_name, page_name, video_url, institution_id)
     VALUES ($1, 'Demo Phase', 'Demo Video', 'https://youtu.be/demo', $2) RETURNING id`, [demoStudent, demo])).rows[0].id;

  const publicUserIds = [stubUserId(publicLearner), stubUserId(otherPublicLearner)];
  await db.query('DELETE FROM learner_roadmaps WHERE user_id = ANY($1::uuid[])', [publicUserIds]);
  const publicVideoRoadmap = {
    milestones: [{
      id: 'M1', title: 'Practice', outcome: 'Explain the practice topic', required: true,
      competencies: ['Clear explanation'],
      activities: [{
        id: 'M1A1', title: 'Video practice', tool: 'self_practice', objective: 'Explain the topic clearly',
        lessonContent: 'A short practice lesson', practicePrompt: 'Explain one idea', instructions: ['Record an explanation'],
        evidence: 'A public YouTube video', passCriteria: 'Clear and accurate explanation', passThreshold: 70,
      }],
    }],
  };
  const publicRoadmap = (await db.query(
    `INSERT INTO learner_roadmaps (user_id, institution_id, target_role, learner_context, generated_roadmap, current_roadmap)
     VALUES ($1, NULL, 'Public test roadmap', '{}'::jsonb, $2::jsonb, $2::jsonb)
     RETURNING id`, [publicUserIds[0], JSON.stringify(publicVideoRoadmap)])).rows[0].id;
  await db.query('INSERT INTO roadmap_milestone_progress (roadmap_id, milestone_id) VALUES ($1, $2)', [publicRoadmap, 'M1']);
  const otherPublicRoadmap = (await db.query(
    `INSERT INTO learner_roadmaps (user_id, institution_id, target_role, learner_context, generated_roadmap, current_roadmap)
     VALUES ($1, NULL, 'Other public test roadmap', '{}'::jsonb, '{"milestones":[]}'::jsonb, '{"milestones":[]}'::jsonb)
     RETURNING id`, [publicUserIds[1]])).rows[0].id;

  // ---- start stub + API ------------------------------------------------------
  await new Promise((r) => stub.listen(3998, '127.0.0.1', r));
  server = spawn(process.execPath, ['index.js'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      DB_TARGET: 'test', PORT: '3999',
      SUPABASE_URL: 'http://127.0.0.1:3998', SUPABASE_ANON_KEY: 'stub',
      GEMINI_API_KEY: '', VITE_GEMINI_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => { log += d; });
  server.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(API + '/health')).ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  for (let i = 0; i < 25 && !/Connected to PostgreSQL/.test(log); i++) await new Promise((r) => setTimeout(r, 200));
  check(/target=test database=/.test(log), 'API started against the TEST database');

  // ---- tests ---------------------------------------------------------------------
  const suppliedGeminiKey = await resolveGeminiKey(null, 'frontend-test-key');
  check(suppliedGeminiKey.key === 'frontend-test-key' && suppliedGeminiKey.source === 'user',
    'explicit frontend Gemini key is selected for public learners');

  check((await call('GET', '/health')).status === 200, '/health is public');
  check((await call('GET', '/concept-history')).status === 401, 'no token → 401');
  check((await fetch(API + '/concept-history', { headers: { authorization: 'Bearer garbage' } })).status === 401, 'invalid token → 401');

  let r = await call('GET', '/concept-history', a.email);
  check(r.status === 200 && r.json.data.length === a.n && r.json.data.every((x) => x.email.toLowerCase() === a.email),
    `student A sees exactly their own ${a.n} concept evaluations`);

  r = await call('GET', `/concept-history?email=${encodeURIComponent(b.email)}`, a.email);
  check(r.status === 200 && r.json.data.every((x) => x.email.toLowerCase() === a.email),
    'student A passing ?email=<B> still gets only A\'s rows');

  check((await call('GET', `/concept-evaluation/${b.id}`, a.email)).status === 404, 'student A cannot read student B\'s evaluation by id');
  check((await call('DELETE', `/concept-evaluation/${bFixture}`, a.email)).status === 404, 'student A cannot delete student B\'s evaluation');
  check((await db.query(`SELECT 1 FROM tbl_ailabs_ytfeedback_concept_evaluations WHERE id = $1`, [bFixture])).rowCount === 1,
    'student B\'s evaluation still exists');
  check((await call('GET', `/concept-evaluation/${a.id}`, a.email)).status === 200, 'student A can read their own evaluation');

  check((await call('GET', '/all-evaluations', a.email)).status === 403, 'student → 403 on /all-evaluations');
  check((await call('GET', '/manual-eval-videos', a.email)).status === 403, 'student → 403 on /manual-eval-videos');
  check((await call('POST', '/manual-evaluation', a.email, { body: { projectEvaluationId: 1, evaluationJson: {} } })).status === 403,
    'student → 403 on POST /manual-evaluation');

  const ngNow = Number((await db.query(
    `SELECT (SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_concept_evaluations WHERE institution_id = $1)
          + (SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_project_evaluation WHERE institution_id = $1)
          + (SELECT COUNT(*) FROM tbl_ailabs_ytfeedback_custom_evaluations WHERE institution_id = $1) AS n`, [ng])).rows[0].n);
  r = await call('GET', '/all-evaluations?limit=500', evaluator);
  check(r.status === 200 && Number(r.json.pagination.total) === ngNow, `Navgurukul evaluator sees all ${ngNow} Navgurukul evaluations`);
  r = await call('GET', '/all-evaluations?search=Demo%20Phase', evaluator);
  check(r.status === 200 && r.json.data.length === 0, 'Navgurukul evaluator cannot see Demo College rows');
  check((await call('GET', `/concept-evaluation/${demoEval}`, evaluator)).status === 404, 'Navgurukul evaluator cannot open a Demo College evaluation');
  check((await call('GET', `/concept-evaluation/${b.id}`, evaluator)).status === 200, 'Navgurukul evaluator can open a Navgurukul student\'s evaluation');
  check((await call('GET', '/manual-eval-videos', evaluator)).status === 200, 'evaluator can load the manual-evaluation queue');

  r = await call('GET', '/concept-history', demoStudent);
  check(r.status === 200 && r.json.data.length === 1 && r.json.data[0].id === demoEval, 'Demo College student sees only their own row');
  check((await call('GET', `/concept-evaluation/${a.id}`, demoStudent)).status === 404, 'Demo College student cannot open a Navgurukul evaluation');
  check((await call('GET', '/concept-history', demoStudent, { headers: { 'x-institution-id': ng } })).json?.data?.every((x) => x.id === demoEval),
    'X-Institution-Id for an institution you don\'t belong to is ignored');

  r = await call('GET', '/api/me', 'stranger@unknown-school.org');
  check(r.status === 403 && r.json?.code === 'NOT_ENROLLED', 'unknown email domain → 403 NOT_ENROLLED');

  r = await call('GET', '/api/roadmaps/access', publicLearner);
  check(r.status === 200 && r.json?.isPublicLearner === true, 'verified user without institution membership can access the public roadmap flow');
  r = await call('GET', '/api/roadmaps', publicLearner);
  check(r.status === 200 && r.json.length === 1 && r.json[0].id === publicRoadmap,
    'public learner lists only their own roadmap');
  check((await call('GET', `/api/roadmaps/${publicRoadmap}`, publicLearner)).status === 200,
    'public learner can open their own roadmap');
  check((await call('GET', `/api/roadmaps/${otherPublicRoadmap}`, publicLearner)).status === 404,
    'public learner cannot open another public user\'s roadmap');
  check((await call('DELETE', `/api/roadmaps/${otherPublicRoadmap}`, publicLearner)).status === 404,
    'public learner cannot delete another public user\'s roadmap');
  check((await call('GET', '/concept-history', publicLearner)).status === 403,
    'public learner access remains limited to roadmap APIs');
  check((await call('GET', '/api/roadmaps/review-queue', publicLearner)).status === 403,
    'public learner cannot access the institution evaluator queue');
  check((await call('POST', `/api/roadmaps/${publicRoadmap}/attempts/${stubUserId('attempt@unknown-roadmap.test')}/review`, publicLearner,
    { body: { score: 100, feedback: 'test' } })).status === 403,
    'public learner cannot submit evaluator scores');

  r = await call('POST', `/api/roadmaps/${publicRoadmap}/milestones/M1/activities/M1A1/attempts`, publicLearner, {
    body: {
      evidenceText: 'I recorded a video explanation of the practice topic.',
      evidenceUrl: 'https://youtu.be/Hp8dD9X9h1s',
      trustedReceiptIds: [stubUserId('receipt@unknown-roadmap.test')],
    },
  });
  check(r.status === 400 && r.json?.details?.code === 'INSTITUTION_LINKS_NOT_ALLOWED_FOR_SELF_PRACTICE',
    'public self-practice attempts reject institution-only analyzer receipts clearly');

  r = await call('POST', `/api/roadmaps/${publicRoadmap}/milestones/M1/activities/M1A1/attempts`, publicLearner, {
    body: {
      evidenceText: 'I recorded a video explanation of the practice topic.',
      evidenceUrl: 'https://youtu.be/Hp8dD9X9h1s',
    },
  });
  check(r.status === 503 && r.json?.details?.code === 'GEMINI_KEY_MISSING',
    'video attempt returns a structured missing-key diagnostic without calling Gemini');

  const underageProfile = {
    profileName: 'Underage public profile', relationship: 'self',
    profile: {
      name: 'Test Learner', age: 17, gender: 'unspecified', education: 'Test education', currentStatus: 'student',
      currentAbility: 'beginner', currentStrengths: 'Basic reading', biggestChallenges: 'Speaking confidence',
      dailyHours: 1, practicePreference: 'mixed', supportEnvironment: 'Solo', constraints: '',
    },
  };
  r = await call('POST', '/api/roadmaps/profiles', publicLearner, { body: underageProfile });
  check(r.status === 403 && r.json?.details?.code === 'PUBLIC_ADULTS_ONLY',
    'public learner cannot save a profile under 18');
  r = await call('POST', '/api/roadmaps/profiles', publicLearner, { body: {
    ...underageProfile, profileName: 'Child public profile', relationship: 'child',
    profile: { ...underageProfile.profile, age: 18 },
  } });
  check(r.status === 403 && r.json?.details?.code === 'PUBLIC_ADULTS_ONLY',
    'public learner cannot save a child profile even when the profile age is 18');
  r = await call('POST', '/api/roadmaps/profiles', demoStudent, { body: underageProfile });
  check(r.status === 201, 'institution learners retain existing profile age behavior');
  if (r.status === 201 && r.json?.id) await call('DELETE', `/api/roadmaps/profiles/${r.json.id}`, demoStudent);

  const underageIntake = {
    profileName: 'Underage public learner', relationship: 'self', name: 'Test Learner', age: 17, gender: 'unspecified',
    education: 'Test education', currentStatus: 'student', goalScope: 'personal', goalCategory: 'communication',
    specificGoal: 'Improve spoken communication in everyday situations', targetSituations: '',
    targetDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    currentAbility: 'beginner', currentStrengths: 'Basic reading', biggestChallenges: 'Speaking confidence',
    weeklyHours: 7, practicePreference: 'mixed', supportEnvironment: 'Solo', constraints: '',
    successEvidence: 'Complete a five minute conversation', salesContext: '', consentToAIProcessing: true,
  };
  r = await call('POST', '/api/roadmaps/generate', publicLearner, { body: underageIntake });
  check(r.status === 403 && r.json?.details?.code === 'PUBLIC_ADULTS_ONLY',
    'public learner cannot generate a roadmap under 18');

  r = await call('GET', '/api/me', `newcomer@${DEMO.domain}`);
  check(r.status === 200 && r.json.role === 'student' && r.json.activeInstitution?.id === demo,
    'new user with an allowed email domain is auto-joined as a student');

  r = await call('GET', '/api/me', a.email);
  check(r.status === 200 && r.json.activeInstitution?.slug === 'navgurukul', '/api/me returns the active institution');

  if (superAdmin) {
    r = await call('GET', `/all-evaluations?institutionId=${demo}`, superAdmin);
    check(r.status === 200 && r.json.data.some((x) => x.id === demoEval), 'super admin can view another institution');
  }

  // ---- failed-request recovery (merged from master) ---------------------------------
  r = await call('POST', '/failed-requests', a.email, { body: {
    userId: 'stub', userEmail: b.email, videoUrl: 'https://youtu.be/auth-test-failed', videoType: 'project',
    selectedPhase: 'AUTH-TEST', errorType: 'GEMINI_ERROR', errorMessage: 'busy',
    request_payload: { videoUrl: 'https://youtu.be/auth-test-failed', videoType: 'project', evaluationKind: 'project', apiKey: 'SECRET-KEY' } } });
  const failedId = r.json?.data?.id;
  check(r.status === 201 && r.json.data.user_email === a.email && r.json.data.institution_id === ng,
    'failed request is saved for the signed-in user (not the email in the body) with institution_id', r.json);
  check(!JSON.stringify(r.json?.data?.request_payload || {}).includes('SECRET-KEY'), 'API keys are stripped from saved failed requests');
  r = await call('GET', '/failed-requests', a.email);
  check(r.status === 200 && r.json.data.some((x) => x.id === failedId), 'owner sees their failed request');
  r = await call('GET', `/failed-requests?email=${encodeURIComponent(a.email)}`, b.email);
  check(r.status === 200 && !r.json.data.some((x) => x.id === failedId), "another student can't list it (even with ?email=)");
  check((await call('GET', `/failed-requests/${failedId}`, b.email)).status === 404, "another student can't open it");
  check((await call('DELETE', `/failed-requests/${failedId}`, b.email)).status === 404, "another student can't delete it");
  check((await call('POST', `/failed-requests/${failedId}/retry`, b.email, { body: {} })).status === 404, "another student can't retry it");
  check((await call('DELETE', `/failed-requests/${failedId}`, a.email)).status === 200, 'owner can delete their failed request');
  check((await call('GET', '/failed-requests')).status === 401, 'failed requests need a login');

  if (fail) console.log('\n--- server log (last 40 lines) ---\n' + log.split('\n').slice(-40).join('\n'));
} catch (e) {
  console.error('ERROR:', e.message);
  fail++;
} finally {
  if (server) server.kill();
  stub.close();
  await db.query(`DELETE FROM tbl_ailabs_ytfeedback_concept_evaluations WHERE institution_id IN (SELECT id FROM institutions WHERE slug = $1)`, [DEMO.slug]);
  await db.query(`DELETE FROM tbl_ailabs_ytfeedback_concept_evaluations WHERE project_name = 'AUTH-TEST fixture'`);
  await db.query(`DELETE FROM user_memberships WHERE email LIKE $1`, [`%@${DEMO.domain}`]);
  await db.query(`DELETE FROM tbl_failed_requests WHERE video_url = 'https://youtu.be/auth-test-failed'`).catch(() => {});
  await db.query('DELETE FROM learner_roadmaps WHERE user_id = ANY($1::uuid[])', [[stubUserId(publicLearner), stubUserId(otherPublicLearner)]]).catch(() => {});
  await db.query(`DELETE FROM institutions WHERE slug = $1`, [DEMO.slug]);
  await closeAll();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
  try {
    const fs = await import('fs');
    fs.writeFileSync(path.join(__dirname, 'last-test-auth.txt'), `${new Date().toISOString()}\n` + REPORT_LINES.join('\n') + '\n');
  } catch { /* report file is optional */ }
}
