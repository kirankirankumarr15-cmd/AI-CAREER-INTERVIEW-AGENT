/**
 * lib/roadmap/dynamic-roadmap.ts
 *
 * PRISM Dynamic 12-Week Roadmap Engine:
 * - Generates personalized 12-week placement roadmaps keyed by (userId, canonicalRoleId)
 * - Preserves progress independently for every career domain
 * - Persists to SQLite (dynamic_roadmaps_by_role) + in-memory cache
 * - Supports start/complete/skip/toggle and intelligent weekly replanning
 */

import { DynamicRoadmapPlan, RoadmapWeekItem, RoadmapTaskItem, ReadinessIndexReport } from '@/types';
import { getSqliteDb } from '../db/nodeDb.ts';
import { canonicalizeRoleId, getDomain12WeekBlueprint } from './domainBlueprints.ts';

const globalRoadmapStore = globalThis as unknown as { __prismRoadmapsStore?: Map<string, DynamicRoadmapPlan> };
const localRoadmapsStore = globalRoadmapStore.__prismRoadmapsStore || new Map<string, DynamicRoadmapPlan>();
if (!globalRoadmapStore.__prismRoadmapsStore) {
  globalRoadmapStore.__prismRoadmapsStore = localRoadmapsStore;
}

function storeKey(userId: string, role?: string | null): string {
  return `${userId}::${canonicalizeRoleId(role)}`;
}

function ensureDynamicRoadmapTable() {
  try {
    const db = getSqliteDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS dynamic_roadmaps_by_role (
        user_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, role_id)
      );
    `);
    return db;
  } catch {
    return null;
  }
}

function persistRoadmap(plan: DynamicRoadmapPlan): void {
  const roleId = canonicalizeRoleId(plan.targetRole);
  localRoadmapsStore.set(storeKey(plan.userId, roleId), plan);
  const db = ensureDynamicRoadmapTable();
  if (!db) return;
  try {
    db.prepare(
      `INSERT INTO dynamic_roadmaps_by_role (user_id, role_id, plan_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, role_id) DO UPDATE SET plan_json = excluded.plan_json, updated_at = excluded.updated_at`
    ).run(plan.userId, roleId, JSON.stringify(plan), plan.updatedAt);
  } catch {}
}

function loadRoadmap(userId: string, targetRole?: string | null): DynamicRoadmapPlan | null {
  const roleId = canonicalizeRoleId(targetRole);
  const key = storeKey(userId, roleId);
  const cached = localRoadmapsStore.get(key);
  if (cached) return cached;
  const db = ensureDynamicRoadmapTable();
  if (!db) return null;
  try {
    const row = db
      .prepare('SELECT plan_json FROM dynamic_roadmaps_by_role WHERE user_id = ? AND role_id = ?')
      .get(userId, roleId) as { plan_json: string } | undefined;
    if (row?.plan_json) {
      const parsed = JSON.parse(row.plan_json) as DynamicRoadmapPlan;
      localRoadmapsStore.set(key, parsed);
      return parsed;
    }
  } catch {}
  return null;
}

function loadAllUserRoadmaps(userId: string): DynamicRoadmapPlan[] {
  const byRole = new Map<string, DynamicRoadmapPlan>();
  for (const [k, plan] of localRoadmapsStore.entries()) {
    if (k.startsWith(`${userId}::`)) {
      byRole.set(canonicalizeRoleId(plan.targetRole), plan);
    }
  }
  const db = ensureDynamicRoadmapTable();
  if (db) {
    try {
      const rows = db
        .prepare('SELECT role_id, plan_json FROM dynamic_roadmaps_by_role WHERE user_id = ?')
        .all(userId) as Array<{ role_id: string; plan_json: string }>;
      for (const row of rows) {
        if (!byRole.has(row.role_id) && row.plan_json) {
          const parsed = JSON.parse(row.plan_json) as DynamicRoadmapPlan;
          localRoadmapsStore.set(storeKey(userId, row.role_id), parsed);
          byRole.set(row.role_id, parsed);
        }
      }
    } catch {}
  }
  return Array.from(byRole.values());
}

function findPlanContainingTask(userId: string, taskId: string, targetRole?: string | null): DynamicRoadmapPlan | null {
  if (targetRole) {
    const exact = loadRoadmap(userId, targetRole);
    if (exact && exact.weeks.some((w) => w.tasks.some((t) => t.id === taskId))) {
      return exact;
    }
  }
  for (const plan of loadAllUserRoadmaps(userId)) {
    if (plan.weeks.some((w) => w.tasks.some((t) => t.id === taskId))) {
      return plan;
    }
  }
  return null;
}

export interface RoadmapGenerationInput {
  userId: string;
  targetRole: string;
  targetCompany?: string;
  readiness?: ReadinessIndexReport;
  weakTopics?: string[];
  verifiedSkills?: string[];
}

export function generateDynamic12WeekPlan(input: RoadmapGenerationInput): DynamicRoadmapPlan {
  const {
    userId,
    targetRole = 'Full Stack Developer',
    targetCompany = 'Top Tier IT / Product Firm',
    readiness,
    weakTopics = [],
  } = input;

  const roleId = canonicalizeRoleId(targetRole);
  const planId = `plan_${roleId}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const startingReadiness = readiness?.overallScore || 65;

  const domainBlueprint = getDomain12WeekBlueprint(targetRole);
  const weeks: RoadmapWeekItem[] = domainBlueprint.map((wo) => {
    const wId = `wk_${planId}_${wo.num}`;
    const isWeekOne = wo.num === 1;
    const focusSuffix =
      isWeekOne && weakTopics.length > 0
        ? ` Priority focus on weak areas: ${weakTopics.slice(0, 2).join(', ')}.`
        : '';
    return {
      id: wId,
      planId,
      weekNumber: wo.num,
      objective: wo.obj,
      milestoneName: wo.mil,
      estimatedHours: 8,
      status: isWeekOne ? 'in_progress' : 'pending',
      tasks: [
        {
          id: `tsk_${planId}_${wo.num}_1`,
          weekId: wId,
          planId,
          title: `Milestone Core Task: ${wo.obj}`,
          description: `${wo.coreDesc}${focusSuffix}`,
          category: wo.cat,
          taskType: isWeekOne ? 'assessment' : 'milestone',
          topic: wo.topic,
          subtopic: wo.subtopic,
          difficulty: isWeekOne ? 'Easy' : 'Medium',
          estimatedMinutes: 45,
          priority: 'high',
          dayOfWeek: 1,
          isCompleted: false,
          status: 'pending',
          requiredCount: wo.cat === 'dsa' ? 2 : 1,
          completedCount: 0,
          completedExerciseIds: [],
          progressPercent: 0,
          verificationMethod:
            wo.cat === 'interview'
              ? 'auto_interview'
              : wo.cat === 'gd'
              ? 'auto_gd'
              : wo.cat === 'aptitude'
              ? 'auto_assessment'
              : 'auto_submission',
          resources: [{ title: wo.mil, url: wo.coreUrl, type: 'internal' }],
          sourceModule: wo.cat,
        },
        {
          id: `tsk_${planId}_${wo.num}_2`,
          weekId: wId,
          planId,
          title: `Practice Drill: ${wo.topic}`,
          description: wo.drillDesc,
          category: wo.cat === 'gd' ? 'communication' : wo.cat === 'interview' ? 'resume' : wo.cat,
          taskType: 'daily',
          topic: wo.topic,
          subtopic: wo.subtopic,
          difficulty: 'Easy',
          estimatedMinutes: 30,
          priority: 'medium',
          dayOfWeek: 2,
          isCompleted: false,
          status: 'pending',
          requiredCount: wo.cat === 'dsa' ? 2 : 1,
          completedCount: 0,
          completedExerciseIds: [],
          progressPercent: 0,
          verificationMethod: wo.cat === 'aptitude' ? 'auto_assessment' : 'auto_submission',
          resources: [{ title: `Practice: ${wo.topic}`, url: wo.drillUrl, type: 'internal' }],
          sourceModule: 'practice',
        },
      ],
    };
  });

  const plan: DynamicRoadmapPlan = {
    id: planId,
    userId,
    targetRole,
    targetCompany,
    startingReadiness,
    currentReadiness: startingReadiness,
    currentWeek: 1,
    totalWeeks: 12,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    weeks,
  };

  persistRoadmap(plan);
  return plan;
}

export function getActiveRoadmap(userId: string, targetRole?: string | null): DynamicRoadmapPlan | null {
  return loadRoadmap(userId, targetRole);
}

export function toggleRoadmapTask(
  userId: string,
  taskId: string,
  targetRole?: string | null
): { success: boolean; task?: RoadmapTaskItem; weekProgress?: number } {
  const plan = findPlanContainingTask(userId, taskId, targetRole);
  if (!plan) return { success: false };

  for (const week of plan.weeks) {
    const task = week.tasks.find((t) => t.id === taskId);
    if (task) {
      task.isCompleted = !task.isCompleted;
      task.completedAt = task.isCompleted ? new Date().toISOString() : undefined;
      task.status = task.isCompleted ? 'completed' : 'pending';

      const nonRevisionTasks = week.tasks.filter((t) => t.taskType !== 'revision');
      const denom = nonRevisionTasks.length || week.tasks.length;
      const completedCount = nonRevisionTasks.filter((t) => t.isCompleted).length;
      const weekProgress = Math.round((completedCount / denom) * 100);
      if (weekProgress === 100) week.status = 'completed';
      else if (weekProgress > 0) week.status = 'in_progress';
      else week.status = 'pending';

      plan.updatedAt = new Date().toISOString();
      persistRoadmap(plan);
      return { success: true, task, weekProgress };
    }
  }

  return { success: false };
}

export function startRoadmapTask(
  userId: string,
  taskId: string,
  targetRole?: string | null
): { success: boolean; task?: RoadmapTaskItem } {
  const plan = findPlanContainingTask(userId, taskId, targetRole);
  if (!plan) return { success: false };

  for (const week of plan.weeks) {
    const task = week.tasks.find((t) => t.id === taskId);
    if (task) {
      if (!task.isCompleted) {
        task.status = 'in_progress';
        task.startedAt = task.startedAt || new Date().toISOString();
        if (week.status === 'pending') week.status = 'in_progress';
      }
      plan.updatedAt = new Date().toISOString();
      persistRoadmap(plan);
      return { success: true, task };
    }
  }
  return { success: false };
}

export function completeRoadmapTask(
  userId: string,
  taskId: string,
  opts?: { score?: number; attemptId?: string; targetRole?: string | null }
): { success: boolean; alreadyCompleted?: boolean; task?: RoadmapTaskItem; weekProgress?: number; revisionAdded?: boolean } {
  const plan = findPlanContainingTask(userId, taskId, opts?.targetRole);
  if (!plan) return { success: false };

  for (const week of plan.weeks) {
    const task = week.tasks.find((t) => t.id === taskId);
    if (task) {
      if (task.isCompleted) {
        const nonRevisionTasks = week.tasks.filter((t) => t.taskType !== 'revision');
        const denom = nonRevisionTasks.length || week.tasks.length;
        const completedCount = nonRevisionTasks.filter((t) => t.isCompleted).length;
        return {
          success: true,
          alreadyCompleted: true,
          task,
          weekProgress: Math.round((completedCount / denom) * 100),
        };
      }
      task.isCompleted = true;
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
      if (opts?.score !== undefined) task.resultScore = opts.score;
      if (opts?.attemptId) task.attemptId = opts.attemptId;

      let revisionAdded = false;
      if (opts?.score !== undefined && opts.score < 50) {
        const revId = `rev_${task.id}`;
        if (!week.tasks.some((t) => t.id === revId)) {
          week.tasks.push({
            id: revId,
            weekId: week.id,
            planId: week.planId,
            title: `Revision: ${task.topic || task.title}`,
            description: `Score was ${opts.score}%. Review key concepts and retry ${task.topic || 'this topic'}.`,
            category: task.category,
            taskType: 'revision',
            topic: task.topic,
            subtopic: task.subtopic,
            difficulty: 'Easy',
            estimatedMinutes: 25,
            priority: 'high',
            dayOfWeek: Math.min(7, task.dayOfWeek + 1),
            isCompleted: false,
            status: 'pending',
            resources: task.resources,
            sourceModule: task.sourceModule,
          });
          revisionAdded = true;
        }
      }

      const nonRevisionTasks = week.tasks.filter((t) => t.taskType !== 'revision');
      const denom = nonRevisionTasks.length || week.tasks.length;
      const completedCount = nonRevisionTasks.filter((t) => t.isCompleted).length;
      const weekProgress = Math.round((completedCount / denom) * 100);
      week.status = weekProgress === 100 ? 'completed' : 'in_progress';
      plan.updatedAt = new Date().toISOString();
      persistRoadmap(plan);
      return { success: true, alreadyCompleted: false, task, weekProgress, revisionAdded };
    }
  }
  return { success: false };
}

export function skipRoadmapTask(
  userId: string,
  taskId: string,
  reason?: string,
  targetRole?: string | null
): { success: boolean; task?: RoadmapTaskItem } {
  const plan = findPlanContainingTask(userId, taskId, targetRole);
  if (!plan) return { success: false };

  for (const week of plan.weeks) {
    const task = week.tasks.find((t) => t.id === taskId);
    if (task) {
      task.status = 'skipped';
      task.skipReason = reason?.trim() || 'Skipped by student';
      plan.updatedAt = new Date().toISOString();
      persistRoadmap(plan);
      return { success: true, task };
    }
  }
  return { success: false };
}

export function recordTaskExerciseProgress(
  userId: string,
  taskId: string,
  opts: {
    exerciseId: string;
    score: number;
    passed: boolean;
    attemptId?: string;
    passingThreshold?: number;
  }
): { success: boolean; alreadyCompleted?: boolean; duplicateExercise?: boolean; task?: RoadmapTaskItem; weekProgress?: number } {
  const plan = findPlanContainingTask(userId, taskId);
  if (!plan) return { success: false };

  const threshold = opts.passingThreshold ?? 50;

  for (const week of plan.weeks) {
    const task = week.tasks.find((t) => t.id === taskId);
    if (!task) continue;

    if (task.isCompleted) {
      const nonRevision = week.tasks.filter((t) => t.taskType !== 'revision');
      const denom = nonRevision.length || week.tasks.length;
      const doneCount = nonRevision.filter((t) => t.isCompleted).length;
      return {
        success: true,
        alreadyCompleted: true,
        task,
        weekProgress: Math.round((doneCount / denom) * 100),
      };
    }

    if (!opts.passed || opts.score < threshold) {
      task.status = 'needs_revision';
      task.isCompleted = false;
      task.resultScore = opts.score;
      if (opts.attemptId) task.attemptId = opts.attemptId;
      plan.updatedAt = new Date().toISOString();
      persistRoadmap(plan);
      return { success: true, alreadyCompleted: false, task };
    }

    const required = Math.max(1, task.requiredCount || 1);
    const ids = Array.isArray(task.completedExerciseIds) ? [...task.completedExerciseIds] : [];
    const duplicateExercise = ids.includes(opts.exerciseId);
    if (!duplicateExercise) {
      ids.push(opts.exerciseId);
    }

    task.completedExerciseIds = ids;
    task.completedCount = Math.min(required, ids.length);
    task.progressPercent = Math.min(100, Math.round((task.completedCount / required) * 100));
    task.resultScore = opts.score;
    if (opts.attemptId) task.attemptId = opts.attemptId;

    if (task.completedCount >= required) {
      task.isCompleted = true;
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
    } else {
      task.status = 'in_progress';
      task.startedAt = task.startedAt || new Date().toISOString();
    }

    const nonRevision = week.tasks.filter((t) => t.taskType !== 'revision');
    const denom = nonRevision.length || week.tasks.length;
    const doneCount = nonRevision.filter((t) => t.isCompleted).length;
    const weekProgress = Math.round((doneCount / denom) * 100);
    week.status = weekProgress === 100 ? 'completed' : 'in_progress';
    plan.updatedAt = new Date().toISOString();
    persistRoadmap(plan);
    return { success: true, alreadyCompleted: false, duplicateExercise, task, weekProgress };
  }

  return { success: false };
}

export function replanWeeklySchedule(
  userId: string,
  updatedReadiness: number,
  newWeakTopics: string[],
  targetRole?: string | null
): { success: boolean; plan?: DynamicRoadmapPlan; replanSummary?: string } {
  const plan = loadRoadmap(userId, targetRole);
  if (!plan) return { success: false };

  const currentWk = plan.currentWeek;
  plan.currentReadiness = updatedReadiness;

  if (currentWk < 12) {
    plan.currentWeek = currentWk + 1;
    const nextWeek = plan.weeks.find((w) => w.weekNumber === plan.currentWeek);
    if (nextWeek) {
      nextWeek.status = 'in_progress';
      if (newWeakTopics.length > 0) {
        nextWeek.objective = `Adaptive Focus: ${newWeakTopics.slice(0, 2).join(' & ')} Mastery`;
        nextWeek.tasks.unshift({
          id: `tsk_replan_${Date.now()}`,
          weekId: nextWeek.id,
          planId: plan.id,
          title: `Adaptive Remediation: Practice ${newWeakTopics[0]} Drills`,
          description: `Automatically prioritized for ${plan.targetRole} based on recent assessment accuracy.`,
          category: 'aptitude',
          taskType: 'daily',
          topic: newWeakTopics[0],
          estimatedMinutes: 30,
          priority: 'high',
          dayOfWeek: 1,
          isCompleted: false,
          status: 'pending',
          resources: [{ title: `Practice: ${newWeakTopics[0]}`, url: '/practice/aptitude', type: 'internal' }],
          sourceModule: 'practice',
        });
      }
    }
  }

  plan.updatedAt = new Date().toISOString();
  persistRoadmap(plan);
  return {
    success: true,
    plan,
    replanSummary: `Week ${plan.currentWeek} for ${plan.targetRole} replanned with updated readiness (${updatedReadiness}%). Completed history strictly preserved.`,
  };
}
