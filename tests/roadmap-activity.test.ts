import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/db/nodeDb', () => ({
  getSqliteDb: () => {
    throw new Error('Use in-memory store in Vitest');
  },
}));

import {
  generateDynamic12WeekPlan,
  startRoadmapTask,
  completeRoadmapTask,
  skipRoadmapTask,
  getActiveRoadmap,
  recordTaskExerciseProgress,
} from '../lib/roadmap/dynamic-roadmap';
import { resolveRoadmapActivity } from '../lib/roadmap/activityRouter';

describe('Learning Roadmap Activity Routing, Persistence & Security', () => {
  it('resolves all Weeks 1-12 tasks to valid PRISM routes with topic and roadmapTaskId', () => {
    const plan = generateDynamic12WeekPlan({
      userId: 'test_roadmap_user_1',
      targetRole: 'Full Stack Developer',
      weakTopics: ['Graphs', 'Operating Systems'],
    });

    expect(plan.weeks.length).toBe(12);

    for (const week of plan.weeks) {
      expect(week.tasks.length).toBeGreaterThanOrEqual(2);
      for (const task of week.tasks) {
        const res = resolveRoadmapActivity(task, week.weekNumber, plan.targetRole);
        expect(res.basePath).not.toBe('/practice');
        expect(res.basePath).not.toBe('/practice/technical');
        expect(res.fullUrl).toContain(`roadmapTaskId=${encodeURIComponent(task.id)}`);
        expect(res.fullUrl).toContain(`week=${week.weekNumber}`);
        expect(res.fullUrl).toContain('returnTo=%2Froadmap');
      }
    }

    expect(resolveRoadmapActivity(plan.weeks[3].tasks[0], 4).basePath).toBe('/practice/os');
    expect(resolveRoadmapActivity(plan.weeks[4].tasks[0], 5).basePath).toBe('/practice/cn');
    expect(resolveRoadmapActivity(plan.weeks[5].tasks[0], 6).basePath).toBe('/practice/dsa');
    expect(resolveRoadmapActivity(plan.weeks[6].tasks[0], 7).basePath).toBe('/interview/gd');
    expect(resolveRoadmapActivity(plan.weeks[7].tasks[0], 8).basePath).toBe('/practice/dsa');
    expect(resolveRoadmapActivity(plan.weeks[7].tasks[0], 8).topic).toBe('Graphs');
    expect(resolveRoadmapActivity(plan.weeks[8].tasks[0], 9).basePath).toBe('/practice/oop');
    expect(resolveRoadmapActivity(plan.weeks[10].tasks[0], 11).basePath).toBe('/practice/packs/tcs-nqt');
    expect(resolveRoadmapActivity(plan.weeks[11].tasks[0], 12).basePath).toBe('/interview/room');
  });

  it('tracks in_progress, idempotent completion, skip, and <50% revision without duplication', () => {
    const userId = 'test_roadmap_user_2';
    const plan = generateDynamic12WeekPlan({ userId, targetRole: 'SDE' });
    const w8 = plan.weeks.find((w) => w.weekNumber === 8)!;
    const t1 = w8.tasks[0];
    const t2 = w8.tasks[1];

    const started = startRoadmapTask(userId, t1.id);
    expect(started.success).toBe(true);
    expect(started.task?.status).toBe('in_progress');

    const lowScoreComplete = completeRoadmapTask(userId, t1.id, { score: 40, attemptId: 'att-low' });
    expect(lowScoreComplete.success).toBe(true);
    expect(lowScoreComplete.alreadyCompleted).toBe(false);
    expect(lowScoreComplete.revisionAdded).toBe(true);
    expect(lowScoreComplete.weekProgress).toBe(50);

    const dupComplete = completeRoadmapTask(userId, t1.id, { score: 90 });
    expect(dupComplete.alreadyCompleted).toBe(true);
    expect(dupComplete.weekProgress).toBe(50);

    const skipped = skipRoadmapTask(userId, t2.id, 'Already mastered');
    expect(skipped.success).toBe(true);
    expect(skipped.task?.status).toBe('skipped');
    expect(skipped.task?.skipReason).toBe('Already mastered');

    expect(getActiveRoadmap(userId, 'SDE')?.weeks.find((w) => w.weekNumber === 8)?.tasks.filter((t) => t.taskType === 'revision').length).toBe(1);
  });

  it('enforces user ownership isolation on start/complete/skip', () => {
    const planA = generateDynamic12WeekPlan({ userId: 'user_A_isolation', targetRole: 'SDE' });
    const taskA = planA.weeks[0].tasks[0];

    expect(startRoadmapTask('user_B_isolation', taskA.id).success).toBe(false);
    expect(completeRoadmapTask('user_B_isolation', taskA.id, { score: 100 }).success).toBe(false);
    expect(skipRoadmapTask('user_B_isolation', taskA.id, 'hack').success).toBe(false);
  });

  it('generates distinct per-domain roadmaps and preserves progress independently across domains', () => {
    const userId = 'multi_domain_user';
    const cyberPlan = generateDynamic12WeekPlan({ userId, targetRole: 'Cybersecurity Analyst' });
    const dataPlan = generateDynamic12WeekPlan({ userId, targetRole: 'Data Analyst' });
    const mlPlan = generateDynamic12WeekPlan({ userId, targetRole: 'AI/ML Engineer' });
    const cloudPlan = generateDynamic12WeekPlan({ userId, targetRole: 'Cloud/DevOps' });

    expect(cyberPlan.weeks[1].objective).toContain('Network Security');
    expect(cyberPlan.weeks[6].objective).toContain('OWASP Top 10');
    expect(dataPlan.weeks[1].objective).toContain('SQL Mastery');
    expect(mlPlan.weeks[5].objective).toContain('Deep Learning');
    expect(cloudPlan.weeks[4].objective).toContain('Kubernetes');

    // Never falls back to Full Stack Developer for non-Full Stack roles
    expect(cyberPlan.targetRole).toBe('Cybersecurity Analyst');
    expect(cyberPlan.weeks.some((w) => w.objective.includes('OWASP'))).toBe(true);
    expect(dataPlan.weeks.some((w) => w.objective.includes('Window Functions'))).toBe(true);

    // Complete 1 task in Cybersecurity Analyst, switch to Data Analyst, verify isolation
    const cyberTask = cyberPlan.weeks[0].tasks[0];
    completeRoadmapTask(userId, cyberTask.id, { score: 92 });

    expect(getActiveRoadmap(userId, 'Cybersecurity Analyst')?.weeks[0].tasks[0].isCompleted).toBe(true);
    expect(getActiveRoadmap(userId, 'Data Analyst')?.weeks[0].tasks[0].isCompleted).toBe(false);
  });

  it('requires all exercises for multi-problem DSA tasks, prevents duplicate counting, and flags needs_revision on failing scores', () => {
    const userId = 'verified_completion_user';
    const plan = generateDynamic12WeekPlan({ userId, targetRole: 'Full Stack Developer' });
    const dsaTask = plan.weeks[7].tasks[0]; // Week 8 DSA task (requiredCount = 2)
    expect(dsaTask.requiredCount).toBe(2);

    // Launching sets In Progress (never Completed)
    const started = startRoadmapTask(userId, dsaTask.id, 'Full Stack Developer');
    expect(started.task?.status).toBe('in_progress');
    expect(started.task?.isCompleted).toBe(false);

    // Failing score sets Needs Revision
    const failed = recordTaskExerciseProgress(userId, dsaTask.id, {
      exerciseId: 'dsa-1',
      score: 30,
      passed: false,
      passingThreshold: 50,
    });
    expect(failed.task?.status).toBe('needs_revision');
    expect(failed.task?.isCompleted).toBe(false);

    // 1st solved problem -> 50% (In Progress)
    const first = recordTaskExerciseProgress(userId, dsaTask.id, {
      exerciseId: 'dsa-1',
      score: 100,
      passed: true,
    });
    expect(first.task?.completedCount).toBe(1);
    expect(first.task?.progressPercent).toBe(50);
    expect(first.task?.status).toBe('in_progress');
    expect(first.task?.isCompleted).toBe(false);

    // Duplicate submission of same problem -> still 50%
    const dup = recordTaskExerciseProgress(userId, dsaTask.id, {
      exerciseId: 'dsa-1',
      score: 100,
      passed: true,
    });
    expect(dup.duplicateExercise).toBe(true);
    expect(dup.task?.completedCount).toBe(1);
    expect(dup.task?.isCompleted).toBe(false);

    // 2nd distinct problem -> 100% Completed
    const second = recordTaskExerciseProgress(userId, dsaTask.id, {
      exerciseId: 'dsa-2',
      score: 100,
      passed: true,
      attemptId: 'att-2',
    });
    expect(second.task?.completedCount).toBe(2);
    expect(second.task?.progressPercent).toBe(100);
    expect(second.task?.status).toBe('completed');
    expect(second.task?.isCompleted).toBe(true);
  });
});
