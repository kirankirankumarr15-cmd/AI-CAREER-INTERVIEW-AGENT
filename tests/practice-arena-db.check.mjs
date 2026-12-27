import test from 'node:test';
import assert from 'node:assert/strict';
import { getSqliteDb } from '../lib/db/nodeDb.ts';
import {
  getArenaQuestionsForCategory,
  getLiveCategoryCounts,
  insertGeneratedPracticeQuestions,
  recordArenaSubmission,
  toggleStudyPlanDay,
  getStudyPlanWithProgress,
  updateAdminPracticeQuestion,
} from '../lib/practice/practiceStoreServer.ts';

test('SQLite Practice Store: OOP count, reviewed gate, submission weighting, and study plan persistence', () => {
  const db = getSqliteDb();
  const testUser = `test-user-${Date.now()}`;
  const testQid = `test-ai-db-${Date.now()}`;

  try {
    const oop = getArenaQuestionsForCategory('oop');
    assert.ok(oop.length >= 36, `Expected >= 36 OOP questions, got ${oop.length}`);

    const counts = getLiveCategoryCounts();
    assert.ok(counts.oop >= 36);

    // 1. Insert unreviewed AI question -> hidden from student queries until approved
    const insertRes = insertGeneratedPracticeQuestions([
      {
        id: testQid,
        number: 999,
        title: `Unique Practice Check ${Date.now()}`,
        slug: testQid,
        type: 'design',
        category: 'oop',
        topic: 'High-Level Design',
        subtopic: 'High-Level Design',
        difficulty: 'Medium',
        description: 'Design an idempotent payment webhook receiver with retry backoff.',
        examples: [],
        hints: [{ level: 1, text: 'Store webhook event ID uniquely.' }, { level: 2, text: 'Return 200 on duplicate ID.' }],
        solution: 'Deduplicate via unique event ID constraint.',
        explanation: 'Ensures at-least-once webhooks produce at-most-once side effects.',
        testCases: [],
        companies: ['Commonly asked topic'],
        frequencyLevel: 'medium',
        frequencyNote: 'DB integration test',
        tags: ['Webhooks'],
        roleRelevance: ['Backend Developer'],
        points: 120,
      },
    ]);
    assert.equal(insertRes.inserted.length, 1);

    const studentBefore = getArenaQuestionsForCategory('oop');
    assert.equal(studentBefore.some((q) => q.id === testQid), false, 'Unreviewed AI question must be hidden from students');

    updateAdminPracticeQuestion(testQid, { reviewed: true, isActive: true });
    const studentAfter = getArenaQuestionsForCategory('oop');
    assert.equal(studentAfter.some((q) => q.id === testQid), true, 'Approved question must appear to students');

    // 2. Submission & weighted skill score update
    const subRes = recordArenaSubmission({
      userId: testUser,
      questionId: 'oop-027',
      category: 'oop',
      passed: true,
      score: 100,
      language: 'java',
    });
    assert.equal(subRes.stats.solvedCount, 1);
    assert.ok(subRes.stats.skillScore > 0);

    // 3. Study plan day toggle persistence
    const days = toggleStudyPlanDay({
      userId: testUser,
      planId: 'plan-oop-14-day',
      dayNumber: 1,
      completed: true,
    });
    assert.deepEqual(days, [1]);
    const loadedPlan = getStudyPlanWithProgress('oop', testUser);
    assert.deepEqual(loadedPlan.completedDays, [1]);
  } finally {
    db.prepare('DELETE FROM practice_arena_questions WHERE id = ?').run(testQid);
    db.prepare('DELETE FROM user_question_progress WHERE user_id = ?').run(testUser);
    db.prepare('DELETE FROM practice_study_plan_progress WHERE user_id = ?').run(testUser);
  }
});
