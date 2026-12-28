import { describe, expect, it } from 'vitest';
import { DSA_BATCH_100 } from '../lib/practice/dsaBatch100';
import { allQuestions } from '../lib/practice/questions';

describe('DSA Question Bank Expansion (100 New Problems)', () => {
  it('contains exactly 100 new problems matching the exact topic & difficulty distribution', () => {
    expect(DSA_BATCH_100.length).toBe(100);

    const byTopic = DSA_BATCH_100.reduce<Record<string, number>>((acc, q) => {
      acc[q.subtopic] = (acc[q.subtopic] || 0) + 1;
      return acc;
    }, {});
    expect(byTopic).toEqual({
      Arrays: 15,
      Strings: 12,
      'Linked Lists': 8,
      'Stacks & Queues': 10,
      'Trees & BST': 10,
      Graphs: 10,
      'Dynamic Programming': 10,
      'Greedy Algorithms': 7,
      Backtracking: 6,
      'Bit Manipulation': 5,
      'Searching & Sorting': 7,
    });

    const byDiff = DSA_BATCH_100.reduce<Record<string, number>>((acc, q) => {
      acc[q.difficulty] = (acc[q.difficulty] || 0) + 1;
      return acc;
    }, {});
    expect(byDiff).toEqual({ Easy: 40, Medium: 40, Hard: 20 });
  });

  it('has valid schema, starterCode, referenceSolution, public & hidden testCases, and zero duplicate IDs', () => {
    const dsaQuestions = allQuestions.filter((q) => q.category === 'dsa');
    const dsaIds = dsaQuestions.map((q) => q.id);
    expect(new Set(dsaIds).size).toBe(dsaIds.length);

    const existingNonBatchIds = new Set(
      allQuestions.filter((q) => !q.id.startsWith('dsa-hr-')).map((q) => q.id)
    );
    for (const q of DSA_BATCH_100) {
      expect(existingNonBatchIds.has(q.id)).toBe(false);
    }

    const batchTitles = DSA_BATCH_100.map((q) => q.title.toLowerCase());
    expect(new Set(batchTitles).size).toBe(100);

    for (const q of DSA_BATCH_100) {
      expect(q.description.length).toBeGreaterThan(20);
      expect(q.constraints && q.constraints.length).toBeGreaterThan(0);
      expect(q.examples.length).toBeGreaterThanOrEqual(2);
      expect(q.testCases.filter((t) => !t.isHidden).length).toBe(2);
      expect(q.testCases.filter((t) => t.isHidden).length).toBe(2);
      expect(q.starterCode?.python).toBeTruthy();
      expect(q.starterCode?.javascript).toBeTruthy();
      expect(q.starterCode?.java).toBeTruthy();
      expect(q.starterCode?.cpp).toBeTruthy();
      expect(q.referenceSolution).toBeTruthy();
    }
  });

  it('preserves existing 115 DSA questions and brings total DSA questions to 215', () => {
    const allDsa = allQuestions.filter((q) => q.category === 'dsa');
    expect(allDsa.length).toBe(215);
    expect(allQuestions.filter((q) => q.category === 'aptitude').length).toBeGreaterThan(0);
  });
});
