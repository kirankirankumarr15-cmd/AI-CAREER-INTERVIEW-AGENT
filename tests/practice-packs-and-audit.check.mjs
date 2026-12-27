import test from 'node:test';
import assert from 'node:assert/strict';
import { getSqliteDb } from '../lib/db/nodeDb.ts';
import {
  getArenaQuestionsForCategory,
  getLiveCategoryCounts,
  insertGeneratedPracticeQuestions,
  updateAdminPracticeQuestion,
} from '../lib/practice/practiceStoreServer.ts';
import {
  autosavePackAttempt,
  evaluatePackCodingSubmission,
  finalizePackAttempt,
  startOrResumePackAttempt,
} from '../lib/practice/packs/packEngineServer.ts';
import { filterLiveResources, VERIFIED_PRACTICE_RESOURCES } from '../lib/practice/resourcesCatalog.ts';

test('Part G: DB category counts, server timer auto-submit & resume, sanitized payloads, coding hidden test failure, solver-verification gate, and dead resource filtering', async () => {
  const db = getSqliteDb();
  const userId = `part-g-user-${Date.now()}`;
  const badSolverQid = `bad-solver-${Date.now()}`;

  try {
    // 1. Category totals match the database (active + reviewed + verified_by_solver)
    const counts = getLiveCategoryCounts();
    assert.ok(counts.dbms >= 30, `Expected dbms >= 30, got ${counts.dbms}`);
    assert.ok(counts.dsa >= 30, `Expected dsa >= 30, got ${counts.dsa}`);
    assert.ok(counts.oop >= 36, `Expected oop >= 36, got ${counts.oop}`);
    assert.ok(counts.os >= 30, `Expected os >= 30, got ${counts.os}`);
    assert.ok(counts.cn >= 29, `Expected cn >= 29, got ${counts.cn}`);
    assert.ok(counts.web >= 20, `Expected web >= 20, got ${counts.web}`);
    assert.ok(counts.backend >= 30, `Expected backend >= 30, got ${counts.backend}`);
    assert.ok(counts.aptitude >= 30, `Expected aptitude >= 30, got ${counts.aptitude}`);

    // 2. Answer keys are NOT in the client payload before submit + resume restores answers & remaining time
    const session = startOrResumePackAttempt({
      userId,
      packSlug: 'tcs-nqt',
      blueprintSlug: 'tcs-nqt-pattern',
      setLabel: 'A',
      forceNew: true,
    });
    assert.equal(session.expiredAutoSubmitted, false);
    assert.ok('questions' in session && session.questions.length === 82);

    const firstQ = session.questions[0];
    assert.equal('correctOption' in firstQ, false, 'correctOption must NOT be sent to client before submit');
    assert.equal('workedSolution' in firstQ, false, 'workedSolution must NOT be sent to client before submit');
    assert.equal('hiddenTestCases' in firstQ, false, 'hiddenTestCases must NOT be sent to client before submit');

    // Autosave an answer, then resume and confirm restored
    const qId = String(firstQ.id);
    const saveRes = autosavePackAttempt({
      attemptId: session.attemptId,
      userId,
      answers: { [qId]: { questionId: qId, selectedOption: 'A', isMarkedReview: true } },
    });
    assert.equal(saveRes.status, 200);

    const resumed = startOrResumePackAttempt({
      userId,
      packSlug: 'tcs-nqt',
      forceNew: false,
    });
    assert.equal(resumed.expiredAutoSubmitted, false);
    if ('answers' in resumed) {
      assert.equal(resumed.answers[qId]?.selectedOption, 'A');
      assert.equal(resumed.answers[qId]?.isMarkedReview, true);
      assert.ok(resumed.remainingSeconds > 0);
    }

    // 3. Server timer auto-submits when server_deadline has passed
    db.prepare("UPDATE test_attempts SET server_deadline = datetime('now', '-5 minutes') WHERE id = ?").run(
      session.attemptId
    );
    const expiredResume = startOrResumePackAttempt({
      userId,
      packSlug: 'tcs-nqt',
      forceNew: false,
    });
    assert.equal(expiredResume.expiredAutoSubmitted, true);
    assert.ok('evaluation' in expiredResume && expiredResume.evaluation?.attempt.status === 'auto_submitted');

    // 4. Coding submit runs hidden tests; a wrong/stub solution fails
    const wrongCodeRes = await evaluatePackCodingSubmission({
      userId,
      questionId: 'tcs-A-code-1',
      language: 'java',
      code: 'class Solution { public int countEquilibrium(int[] nums) { return 0; } }',
      mode: 'submit',
    });
    assert.equal(wrongCodeRes.passed, false);
    assert.equal(wrongCodeRes.score, 0);

    // 5. Verification pass hides a question whose answer disagrees (verified_by_solver = false)
    insertGeneratedPracticeQuestions([
      {
        id: badSolverQid,
        number: 999,
        title: `Disputed Math Question ${Date.now()}`,
        slug: badSolverQid,
        type: 'mcq',
        category: 'aptitude',
        topic: 'Percentages',
        subtopic: 'Percentages',
        difficulty: 'Easy',
        description: 'What is 10% of 200?',
        examples: [],
        hints: [{ level: 1, text: 'Multiply 200 * 0.10' }, { level: 2, text: 'Result is 20' }],
        solution: '35',
        explanation: 'Wrong stored answer',
        testCases: [],
        companies: ['Commonly asked topic'],
        frequencyLevel: 'medium',
        frequencyNote: 'Test',
        tags: ['Percentages'],
        roleRelevance: ['All'],
        points: 80,
        isActive: true,
        reviewed: true,
        verifiedBySolver: false,
        aiGenerated: true,
      },
    ]);
    // Even if reviewed=true, verified_by_solver=false MUST hide it from students
    updateAdminPracticeQuestion(badSolverQid, { reviewed: true, verifiedBySolver: false, isActive: true });
    const studentAptitude = getArenaQuestionsForCategory('aptitude');
    assert.equal(studentAptitude.some((q) => q.id === badSolverQid), false, 'Unverified solver question must stay hidden');

    // 6. Dead resource links are dropped
    const sampleWithDead = [
      VERIFIED_PRACTICE_RESOURCES[0],
      {
        ...VERIFIED_PRACTICE_RESOURCES[0],
        id: 'dead-link-test',
        url: 'https://example.invalid/dead-resource',
      },
    ];
    const filtered = await filterLiveResources(sampleWithDead, async (url) =>
      url.includes('dead-resource') ? { ok: false, status: 404 } : { ok: true, status: 200 }
    );
    assert.equal(filtered.active.length, 1);
    assert.equal(filtered.dropped.length, 1);
    assert.equal(filtered.dropped[0].status, 404);
  } finally {
    db.prepare('DELETE FROM test_attempts WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM user_weak_topics_sync WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM practice_arena_questions WHERE id = ?').run(badSolverQid);
  }
});
