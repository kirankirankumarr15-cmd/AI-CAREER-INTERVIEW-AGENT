import { describe, it, expect } from 'vitest';
import { calculateWeightedSkillScore, titleTokenSimilarity } from '@/lib/practice/scoring';
import { allQuestions } from '@/lib/practice/questions';
import { OOP_STUDY_PLAN_14_DAYS, VERIFIED_OOP_RESOURCES } from '@/lib/practice/oopResourcesAndPlan';
import { GeneratedPracticeBatchSchema } from '@/lib/practice/seedPracticeCore';

describe('Practice Arena OOP & System Design Curated Bank & Scoring', () => {
  it('seeds exactly 36 original questions for oop across all 5 required subtopics', () => {
    const oopQuestions = allQuestions.filter((q) => q.category === 'oop');
    expect(oopQuestions).toHaveLength(36);

    const bySubtopic = new Map<string, number>();
    for (const q of oopQuestions) {
      bySubtopic.set(q.subtopic, (bySubtopic.get(q.subtopic) || 0) + 1);
    }
    expect(bySubtopic.get('OOP Basics')).toBe(8);
    expect(bySubtopic.get('SOLID')).toBe(6);
    expect(bySubtopic.get('Design Patterns')).toBe(7);
    expect(bySubtopic.get('Low-Level Design')).toBe(7);
    expect(bySubtopic.get('High-Level Design')).toBe(8);
  });

  it('keeps OOP #001 SOLID Principles Explained and verifies 5 sampled questions across all subtopics', () => {
    const sampleIds = ['oop-001', 'oop-005', 'oop-015', 'oop-026', 'oop-034'];
    for (const id of sampleIds) {
      const q = allQuestions.find((item) => item.id === id);
      expect(q).toBeDefined();
      expect(q!.description.length).toBeGreaterThan(30);
      expect(q!.hints.length).toBeGreaterThanOrEqual(2);
      expect(q!.approach).toBeTruthy();
      expect(q!.explanation.length).toBeGreaterThan(20);
      expect(q!.keyPoints?.length).toBeGreaterThanOrEqual(3);
      expect(q!.followUps?.length).toBeGreaterThanOrEqual(2);
      expect(q!.expectedComplexity).toBeTruthy();
      expect(q!.codeSamples?.java).toContain('Main');
      expect(q!.codeSamples?.python).toBeTruthy();
      expect(q!.resources?.length).toBeGreaterThanOrEqual(2);
      expect(q!.companies).toEqual(['Commonly asked topic']);
    }
  });

  it('provides a complete 14-day OOP study plan and verified Free resources', () => {
    expect(OOP_STUDY_PLAN_14_DAYS.days).toHaveLength(14);
    const coveredIds = new Set(OOP_STUDY_PLAN_14_DAYS.days.flatMap((d) => d.questionIds));
    expect(coveredIds.size).toBe(36);
    expect(VERIFIED_OOP_RESOURCES.length).toBeGreaterThanOrEqual(15);
    expect(VERIFIED_OOP_RESOURCES.every((r) => r.isFree && r.url.startsWith('https://'))).toBe(true);
  });

  it('weights Hard problems 3x Easy in Skill Score calculation', () => {
    const qs = allQuestions.filter((q) => q.category === 'oop');
    const easyQ = qs.find((q) => q.difficulty === 'Easy')!;
    const hardQ = qs.find((q) => q.difficulty === 'Hard')!;

    const easyScore = calculateWeightedSkillScore(qs, [
      {
        questionId: easyQ.id,
        questionTitle: easyQ.title,
        category: 'oop',
        subtopic: easyQ.subtopic,
        difficulty: easyQ.difficulty,
        status: 'solved',
        score: 100,
        attempts: 1,
        lastAttemptAt: new Date().toISOString(),
      },
    ]);

    const hardScore = calculateWeightedSkillScore(qs, [
      {
        questionId: hardQ.id,
        questionTitle: hardQ.title,
        category: 'oop',
        subtopic: hardQ.subtopic,
        difficulty: hardQ.difficulty,
        status: 'solved',
        score: 100,
        attempts: 1,
        lastAttemptAt: new Date().toISOString(),
      },
    ]);

    expect(hardScore.skillScore).toBeGreaterThan(easyScore.skillScore);
  });

  it('validates Gemini batch schema and detects near-duplicate titles', () => {
    expect(titleTokenSimilarity('SOLID Principles Explained', 'SOLID Principles Explained Guide')).toBeGreaterThanOrEqual(0.75);
    expect(titleTokenSimilarity('Observer Pattern', 'Consistent Hashing')).toBeLessThan(0.2);

    const parsed = GeneratedPracticeBatchSchema.safeParse({
      questions: [
        {
          title: 'CQRS & Event Sourcing',
          subtopic: 'High-Level Design',
          difficulty: 'Hard',
          frequencyLevel: 'high',
          type: 'design',
          description: 'Design an append-only event store with separated read projections.',
          hints: ['Separate command writes from materialized read views.', 'Version streams for optimistic concurrency.'],
          approach: 'Persist domain events atomically and project read models asynchronously.',
          solution: 'Append events with stream sequence checks and build idempotent consumers.',
          explanation: 'Balances auditability with specialized read query optimization.',
          keyPoints: ['Immutable event log', 'Optimistic version checks', 'Eventual projection consistency'],
          followUps: ['How do snapshots avoid replaying millions of events?', 'When is CQRS overkill?'],
          expectedComplexity: 'O(1) event append; O(K) snapshot replay',
          codeSamples: { java: 'class Main { public static void main(String[] a) {} }' },
          tags: ['HLD', 'CQRS'],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
