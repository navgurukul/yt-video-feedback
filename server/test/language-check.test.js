// Mandatory language check (lib/language-check.js). No database and no network: Gemini and
// the database are stubs, and lib/language-check.js loads db.js only when no stub is given.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REJECTION, rejectionResult, isRejection, decide, parseScope, inScope, languageCheckEnabled, DEFAULT_SCOPE,
  languageGate, clearLanguageCheckMemory, rejectionCodeOf, runLanguageCheck, resolveEvaluationProgram, CHECK_PROMPT,
} from '../lib/language-check.js';

test('the rejection is exactly the agreed result', () => {
  assert.deepEqual(rejectionResult(), {
    submission_status: 'REJECTED',
    evaluation_performed: false,
    rejection_type: 'NON_ENGLISH_VIDEO',
    reason: 'The video is not in English.',
    validation_error: 'The submitted video must use English as its main spoken language.',
    resubmission_message: 'Please re-submit the video in English. English is accepted at any level, from A1 to C2.',
  });
  // the exact text, key order included
  assert.equal(JSON.stringify(rejectionResult()), '{"submission_status":"REJECTED","evaluation_performed":false,"rejection_type":"NON_ENGLISH_VIDEO","reason":"The video is not in English.","validation_error":"The submitted video must use English as its main spoken language.","resubmission_message":"Please re-submit the video in English. English is accepted at any level, from A1 to C2."}');
  assert.equal(JSON.stringify(rejectionResult()), JSON.stringify(REJECTION));
  assert.equal(rejectionCodeOf(rejectionResult()), 'NON_ENGLISH_VIDEO');
  assert.equal(rejectionCodeOf({ submission_status: 'REJECTED', evaluation_performed: false }), 'VIDEO_REJECTED');
  assert.equal(rejectionCodeOf({ rejection_type: 'drop table; --' }), 'VIDEO_REJECTED');
  assert.ok(Object.isFrozen(REJECTION));
  assert.equal(isRejection(rejectionResult()), true);
  assert.equal(isRejection({ submission_status: 'REJECTED', evaluation_performed: true }), false);
  assert.equal(isRejection({ 'Accuracy Level': 'Beginner' }), false);
  assert.equal(isRejection(null), false);
});

test('decide: English as the main spoken language passes; anything else is rejected', () => {
  assert.equal(decide({ has_spoken_explanation: true, main_spoken_language: 'English', english_is_main_language: true }), true);
  assert.equal(decide({ has_spoken_explanation: true, main_spoken_language: 'Hindi', english_is_main_language: false }), false);
  // no spoken explanation (silent screencast, music only): not evaluated on text or code alone
  assert.equal(decide({ has_spoken_explanation: false, main_spoken_language: 'none', english_is_main_language: false }), false);
  assert.equal(decide({ has_spoken_explanation: false, main_spoken_language: 'none', english_is_main_language: true }), false);
  for (const bad of [null, 'yes', {}, { has_spoken_explanation: 'true', english_is_main_language: true }]) {
    assert.throws(() => decide(bad), /no usable result/);
  }
});

test('scope: NavGurukul School of Programming and School of Business by default, any case', () => {
  assert.deepEqual(parseScope(undefined), parseScope(DEFAULT_SCOPE));
  assert.equal(inScope({ institutionSlug: 'navgurukul', programName: 'School of Programming' }), true);
  assert.equal(inScope({ institutionSlug: 'NavGurukul', programName: ' school of business ' }), true);
  assert.equal(inScope({ institutionSlug: 'navgurukul', programName: 'School of Design' }), false);
  assert.equal(inScope({ institutionSlug: 'other-college', programName: 'School of Programming' }), false);
  assert.equal(inScope({ institutionSlug: 'navgurukul', programName: null }), false);
  const custom = parseScope('acme:Bootcamp; navgurukul:School of Programming');
  assert.equal(inScope({ institutionSlug: 'acme', programName: 'bootcamp' }, custom), true);
  assert.equal(inScope({ institutionSlug: 'navgurukul', programName: 'School of Business' }, custom), false);
  assert.throws(() => parseScope('no-colon-here'), /institution-slug:Program name/);
});

test('switch: on unless LANGUAGE_CHECK=off', () => {
  assert.equal(languageCheckEnabled({}), true);
  assert.equal(languageCheckEnabled({ LANGUAGE_CHECK: 'on' }), true);
  assert.equal(languageCheckEnabled({ LANGUAGE_CHECK: ' OFF ' }), false);
});

test('gate: checks once per attempt and video, remembers the outcome, never remembers an error', async () => {
  clearLanguageCheckMemory();
  let calls = 0;
  const hindi = async () => { calls += 1; return { answer: { has_spoken_explanation: true, main_spoken_language: 'Hindi', english_is_main_language: false }, usage: { totalTokenCount: 10 } }; };
  const first = await languageGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: hindi });
  assert.deepEqual([first.accepted, first.fromMemory, calls], [false, false, 1]);
  const second = await languageGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: hindi }); // e.g. ability to explain
  assert.deepEqual([second.accepted, second.fromMemory, calls], [false, true, 1]);
  await languageGate({ institutionId: 'i1', attemptId: 'a2', videoId: 'v1', run: hindi }); // a new attempt is checked again
  assert.equal(calls, 2);

  const failing = async () => { calls += 1; throw Object.assign(new Error('RESOURCE_EXHAUSTED quota'), { status: 429 }); };
  await assert.rejects(languageGate({ institutionId: 'i1', attemptId: 'a3', videoId: 'v3', run: failing }), /RESOURCE_EXHAUSTED/);
  const english = async () => ({ answer: { has_spoken_explanation: true, main_spoken_language: 'English', english_is_main_language: true } });
  assert.equal((await languageGate({ institutionId: 'i1', attemptId: 'a3', videoId: 'v3', run: english })).accepted, true);

  // memory expires with the duplicate-video reservation (30 minutes)
  const later = Date.now() + 31 * 60 * 1000;
  const again = await languageGate({ institutionId: 'i1', attemptId: 'a1', videoId: 'v1', run: english, now: later });
  assert.deepEqual([again.accepted, again.fromMemory], [true, false]);

  // without an attempt (admin test), nothing is remembered
  calls = 0;
  await languageGate({ institutionId: 'i1', attemptId: null, videoId: null, run: hindi });
  await languageGate({ institutionId: 'i1', attemptId: null, videoId: null, run: hindi });
  assert.equal(calls, 2);
  await languageGate({ institutionId: 'i1', attemptId: null, videoId: 'v9', run: hindi });
  await languageGate({ institutionId: 'i1', attemptId: null, videoId: 'v9', run: hindi });
  assert.equal(calls, 4);
});

test('the Gemini call: the video, the rules, a small schema, low resolution, temperature 0', async () => {
  let seen = null;
  const ai = { models: { generateContent: async (req) => { seen = req; return { text: '```json\n{"has_spoken_explanation":true,"main_spoken_language":"English","english_is_main_language":true}\n```', usageMetadata: { totalTokenCount: 42 } }; } } };
  const out = await runLanguageCheck({ ai, model: 'gemini-3.5-flash-lite', videoUrl: 'https://youtu.be/dQw4w9WgXcQ' });
  assert.deepEqual(out, { answer: { has_spoken_explanation: true, main_spoken_language: 'English', english_is_main_language: true }, usage: { totalTokenCount: 42 } });
  assert.equal(seen.model, 'gemini-3.5-flash-lite');
  assert.equal(seen.config.temperature, 0);
  assert.equal(seen.config.responseMimeType, 'application/json');
  assert.equal(seen.config.mediaResolution, 'MEDIA_RESOLUTION_LOW');
  assert.deepEqual(seen.config.responseSchema.required, ['has_spoken_explanation', 'main_spoken_language', 'english_is_main_language']);
  assert.deepEqual(seen.contents[0].parts[0], { fileData: { fileUri: 'https://youtu.be/dQw4w9WgXcQ', mimeType: 'video/*' } });
  const prompt = seen.contents[0].parts[1].text;
  assert.equal(prompt, CHECK_PROMPT);
  for (const rule of ['A1, A2, B1, B2, C1, and C2', 'accent, pronunciation, grammar, or speaking speed', 'written text or code', 'technical terms, names, or quotations', 'Do not evaluate the video']) {
    assert.ok(prompt.includes(rule), `prompt mentions: ${rule}`);
  }
  const bad = await runLanguageCheck({ ai: { models: { generateContent: async () => ({ text: 'sorry' }) } }, model: 'm', videoUrl: 'u' });
  assert.equal(bad.answer, null);
});

test('the program of a request: from the configuration, the video, or the phase name; custom has none', async () => {
  const queries = [];
  const db = (rows) => ({ query: async (sql, params) => { queries.push({ sql, params }); return { rows: rows.shift() ?? [] }; } });
  const row = { institution_slug: 'navgurukul', program_name: 'School of Programming' };

  assert.equal(await resolveEvaluationProgram({ body: { evaluationKind: 'custom' }, institutionId: 'i1' }, db([[row]])), null);
  assert.equal(await resolveEvaluationProgram({ body: { videoType: 'other' }, institutionId: 'i1' }, db([[row]])), null);
  assert.equal(queries.length, 0);

  assert.deepEqual(await resolveEvaluationProgram({ body: {}, institutionId: 'i1', evaluationConfig: { programId: 'p1' } }, db([[row]])),
    { institutionSlug: 'navgurukul', programName: 'School of Programming' });
  assert.match(queries.at(-1).sql, /p\.id::text = \$1 AND p\.institution_id = \$2/);
  assert.deepEqual(queries.at(-1).params, ['p1', 'i1']);

  await resolveEvaluationProgram({ body: { videoAssignmentId: 'va1' }, institutionId: 'i1' }, db([[row]]));
  assert.match(queries.at(-1).sql, /va\.id::text = \$1/);

  const byPhase = await resolveEvaluationProgram({ body: { selectedPhase: 'Phase 1' }, institutionId: 'i1' }, db([[{ institution_slug: 'navgurukul', program_name: 'School of Business' }]]));
  assert.equal(byPhase.programName, 'School of Business');
  assert.match(queries.at(-1).sql, /lower\(ph\.name\) = lower\(\$2\)/);

  assert.equal(await resolveEvaluationProgram({ body: { videoAssignmentId: 'gone' }, institutionId: 'i1' }, db([[]])), null);
});
