import { describe, it, expect } from 'vitest';
import {
  buildInterviewPlan,
  getRoleBlueprint,
  resolveCompanyMode,
  type CandidateBrief,
} from '@/lib/interview/blueprints';
import { validateInterviewerOutput } from '@/lib/interview/guard';

describe('Personalized Interview Planner & Output Guard', () => {
  it('selects role blueprint weights accurately', () => {
    const fe = getRoleBlueprint('Frontend');
    expect(fe['JS/TS']).toBe(25);
    expect(fe['React']).toBe(20);

    const da = getRoleBlueprint('Data Analyst');
    expect(da['SQL']).toBe(30);
  });

  it('resolves service vs product company modes', () => {
    expect(resolveCompanyMode('TCS')).toBe('service');
    expect(resolveCompanyMode('Infosys')).toBe('service');
    expect(resolveCompanyMode('Google')).toBe('product');
    expect(resolveCompanyMode(null)).toBe('generic');
  });

  it('weights weak topics into technical slots and uses only real resume items', () => {
    const brief: CandidateBrief = {
      name: 'Kiran',
      role: 'Software Developer',
      company: 'Infosys',
      level: 'fresher',
      skills: ['TypeScript', 'React'],
      projects: [{ title: 'PRISM Placement Portal', stack: ['Next.js', 'Supabase'] }],
      strong_topics: ['OOP & SYSTEM DESIGN'],
      weak_topics: ['DBMS & SQL', 'OPERATING SYSTEMS'],
      mastered_topics: ['Language fundamentals'],
      untested_resume_claims: ['Next.js'],
      interview_history_summary: 'Needs work on DBMS',
    };

    const plan = buildInterviewPlan(brief);
    const resumeSlot = plan.find((s) => s.type === 'resume');
    expect(resumeSlot?.topic).toBe('PRISM Placement Portal');

    const techSlots = plan.filter((s) => s.type === 'technical');
    const weakCount = techSlots.filter(
      (s) => s.topic === 'DBMS & SQL' || s.topic === 'OPERATING SYSTEMS'
    ).length;
    expect(weakCount).toBeGreaterThanOrEqual(2);
  });

  it('rejects "you said", 4-word overlap, >2 sentences, >1 question mark, and same opening word', () => {
    const cand = 'i used fifo in stack for my project';

    const banned = validateInterviewerOutput('You said fifo in stack. Why?', cand, []);
    expect(banned.valid).toBe(false);

    const overlap = validateInterviewerOutput('In your project, fifo in stack for my was used?', cand, []);
    expect(overlap.valid).toBe(false);

    const tooManyQ = validateInterviewerOutput('What is a stack? And what is a queue?', cand, []);
    expect(tooManyQ.valid).toBe(false);

    const sameStart = validateInterviewerOutput('Okay. How does hashing work?', cand, ['Okay. Tell me about yourself.']);
    expect(sameStart.valid).toBe(false);

    const clean = validateInterviewerOutput('Right. How does a hash map handle collisions?', cand, ['Okay. Tell me about yourself.']);
    expect(clean.valid).toBe(true);
  });
});
