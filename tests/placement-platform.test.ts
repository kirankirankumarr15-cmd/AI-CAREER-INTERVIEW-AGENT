import { describe, it, expect, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('../lib/db/nodeDb', () => ({
  getSqliteDb: () => ({
    exec: () => {},
    prepare: () => ({ run: () => {}, get: () => undefined, all: () => [] }),
  }),
}));

import { extractSkillsFromText, JOB_SOURCES_REGISTRY, type DiscoveredJob } from '../lib/placement/jobDiscovery';
import { evaluateJobMatch } from '../lib/placement/jobMatcher';
import { parseInstructionDeterministically } from '../lib/placement/autonomousAgent';

const sampleJob: DiscoveredJob = {
  id: 'job-test-1',
  title: 'Software Developer (Fresher)',
  company: 'Acme Tech',
  description: 'Build REST APIs with TypeScript, Node.js, React, and PostgreSQL.',
  requiredSkills: ['TypeScript', 'Node.js', 'React', 'PostgreSQL'],
  preferredSkills: ['Docker'],
  experienceRequirement: '0-1 years',
  educationRequirement: 'B.Tech / B.E.',
  cgpaMin: 7.0,
  backlogsAllowed: false,
  location: 'Bangalore, India',
  workMode: 'hybrid',
  applicationDeadline: null,
  postedAt: new Date().toISOString(),
  applyUrl: 'https://boards.greenhouse.io/acme/jobs/1',
  source: 'Greenhouse',
  applicationMethod: 'manual_external',
  status: 'active',
};

describe('PRISM Autonomous Placement Platform (Modules 1-14)', () => {
  it('parses natural-language job instructions accurately', () => {
    const parsed = parseInstructionDeterministically(
      'Find 100 fresher software developer jobs for me in Bangalore, Hyderabad and Pune.'
    );
    expect(parsed.requestedCount).toBe(100);
    expect(parsed.locations).toEqual(expect.arrayContaining(['Bangalore', 'Hyderabad', 'Pune']));
    expect(parsed.roles).toContain('Software Developer');
  });

  it('enforces hard eligibility rules without fabricating qualifications', () => {
    const lowCgpa = evaluateJobMatch(sampleJob, { cgpa: 6.2, backlogs: 0, skills: ['TypeScript', 'React'] });
    expect(lowCgpa.eligibilityStatus).toBe('Not Eligible');

    const withBacklog = evaluateJobMatch(sampleJob, { cgpa: 8.5, backlogs: 1, skills: ['TypeScript', 'React'] });
    expect(withBacklog.eligibilityStatus).toBe('Not Eligible');

    const noSkills = evaluateJobMatch(sampleJob, { cgpa: 8.5, backlogs: 0, skills: [] });
    expect(noSkills.eligibilityStatus).toBe('Insufficient Information');

    const strong = evaluateJobMatch(sampleJob, {
      cgpa: 8.5,
      backlogs: 0,
      skills: ['TypeScript', 'Node.js', 'React', 'PostgreSQL'],
      preferredLocations: ['Bangalore'],
      targetRoles: ['Software Developer'],
      projectsCount: 3,
      internshipsCount: 1,
    });
    expect(strong.eligibilityStatus).toBe('Eligible');
    expect(strong.matchCategory).toBe('Excellent Match');
    expect(strong.skillsMatchPct).toBe(100);
  });

  it('extracts skills from job descriptions and marks restricted portals honestly', () => {
    const skills = extractSkillsFromText('Looking for Python, SQL, Docker, and React experience.');
    expect(skills).toEqual(expect.arrayContaining(['Python', 'SQL', 'Docker', 'React']));

    const restricted = JOB_SOURCES_REGISTRY.find((s) => s.sourceType === 'portal_restricted');
    expect(restricted?.automationPermitted).toBe(false);
    expect(restricted?.apiAvailable).toBe(false);
  });
});
