import { describe, expect, it } from 'vitest';
import {
  buildDeterministicCompanyPrep,
  CompanyPrepDataSchema,
} from '@/lib/jobs/companyPrepEngine';

describe('Company Prep Engine', () => {
  it('generates complete structured company prep with exact question counts for GitLab', () => {
    const prep = buildDeterministicCompanyPrep({
      jobId: 'job-gitlab-1',
      title: 'Associate Backend Engineer',
      company: 'GitLab',
      location: 'Remote, United Kingdom',
      description: 'Work on Ruby on Rails, Go, PostgreSQL, Redis, Docker, and DevSecOps pipelines.',
      requiredSkills: ['Ruby on Rails', 'Go', 'PostgreSQL', 'Docker'],
      studentName: 'Kiran',
      studentSkills: ['Go', 'Docker'],
      studentProjects: ['PRISM Career Platform'],
      hasResume: true,
    });

    const parsed = CompanyPrepDataSchema.safeParse(prep);
    expect(parsed.success).toBe(true);
    expect(prep.overview.name).toBe('GitLab');
    expect(prep.overview.domain).toBe('gitlab.com');
    expect(prep.questionBank.technical).toHaveLength(15);
    expect(prep.questionBank.coding).toHaveLength(10);
    expect(prep.questionBank.hr).toHaveLength(10);
    expect(prep.questionBank.behavioral).toHaveLength(5);
    expect(prep.questionBank.companySpecific).toHaveLength(5);
    expect(prep.questionBank.toAskInterviewer).toHaveLength(5);
    expect(prep.personalizedPrep).toHaveLength(7);
    expect(prep.techStackAndGap.matchedSkills).toContain('Go');
    expect(prep.techStackAndGap.matchedSkills).toContain('Docker');
    expect(prep.techStackAndGap.missingSkills).toContain('PostgreSQL');
    expect(prep.techStackAndGap.matchPercentage).toBeGreaterThan(0);
    expect(prep.interviewProcess.length).toBeGreaterThanOrEqual(4);
    expect(prep.interviewProcess.every((r) => r.sourceType === 'Estimated Practice')).toBe(true);
  });

  it('produces distinct company-specific data when switching to another company and handles empty profile skills', () => {
    const prep = buildDeterministicCompanyPrep({
      jobId: 'job-ms-2',
      title: 'Cybersecurity Analyst',
      company: 'Microsoft',
      location: 'Bengaluru, India',
      description: 'Monitor SIEM alerts, OWASP vulnerabilities, IAM controls, and Linux security.',
      requiredSkills: ['SIEM', 'OWASP', 'IAM', 'Linux'],
      studentName: 'Candidate',
      studentSkills: [],
      hasResume: false,
    });

    const parsed = CompanyPrepDataSchema.safeParse(prep);
    expect(parsed.success).toBe(true);
    expect(prep.overview.name).toBe('Microsoft');
    expect(prep.overview.domain).toBe('microsoft.com');
    expect(prep.techStackAndGap.hasResumeOrProfile).toBe(false);
    expect(prep.techStackAndGap.matchPercentage).toBe(0);
    expect(prep.techStackAndGap.matchedSkills).toHaveLength(0);
    expect(prep.techStackAndGap.missingSkills).toContain('SIEM');
  });
});
