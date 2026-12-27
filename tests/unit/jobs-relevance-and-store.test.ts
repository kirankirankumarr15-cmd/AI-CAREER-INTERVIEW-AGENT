import { describe, it, expect } from 'vitest';
import { filterAndRankByTargetRole, isWithinMaxAgeDays, isValidExternalUrl } from '@/lib/jobs/relevance';
import {
  BUILTIN_ROLE_KEYWORDS,
  deterministicUuidFromSource,
  sanitizeJobText,
  isValidApplyUrl,
} from '@/lib/jobs/jobHelpers';

describe('Job Relevance Filtering, Security Sanitization & Persistence', () => {
  it('filters out non-matching roles (Inside Sales, Copywriter, Supply Chain) for Cybersecurity Analyst', () => {
    const cyberRule = BUILTIN_ROLE_KEYWORDS.find((r) => r.role_name === 'Cybersecurity Analyst')!;
    const nowIso = new Date().toISOString();

    const sampleJobs = [
      {
        id: '1',
        company: 'Credit Wellness, LLC',
        title: 'Inside Sales Contractor',
        location: 'Worldwide',
        source: 'Remotive',
        remote: true,
        postedAt: nowIso,
        applyUrl: 'https://example.com/sales',
        description: 'Outbound KPI-driven B2C sales representative.',
      },
      {
        id: '2',
        company: 'Coalition Technologies',
        title: 'Freelance Copywriter',
        location: 'Worldwide',
        source: 'Remotive',
        remote: true,
        postedAt: nowIso,
        applyUrl: 'https://example.com/copy',
        description: 'Write SEO marketing copy and blog articles.',
      },
      {
        id: '3',
        company: 'Isembard',
        title: 'Supply Chain Analyst (m/w/d)',
        location: 'Hamburg',
        source: 'Arbeitnow',
        remote: false,
        postedAt: nowIso,
        applyUrl: 'https://example.com/supply',
        description: 'Logistics procurement and warehouse scheduling.',
      },
      {
        id: '4',
        company: 'SecOps India',
        title: 'Junior SOC Analyst / Cybersecurity Analyst',
        location: 'Bangalore, India',
        source: 'JSearch',
        remote: false,
        postedAt: nowIso,
        applyUrl: 'https://example.com/soc',
        description: 'Monitor SIEM alerts, Splunk, Wireshark, and incident response for fresher analysts.',
        requiredSkills: ['SIEM', 'Splunk', 'Linux'],
      },
    ];

    const res = filterAndRankByTargetRole(sampleJobs, {
      targetRole: 'Cybersecurity Analyst',
      roleRule: cyberRule,
      studentSkills: ['SIEM', 'Linux'],
      hideSenior: true,
      locationFilter: 'all',
    });

    expect(res.jobs.map((j) => j.title)).toEqual(['Junior SOC Analyst / Cybersecurity Analyst']);
    expect(res.jobs[0].relevanceScore).toBeGreaterThanOrEqual(75);
    expect(res.jobs[0].whyMatches).toContain('Title matches');
    expect(res.fewMatches).toBe(true); // fewer than 3 matches -> suggest nearbyRoles
    expect(res.nearbyRoles).toContain('SOC Analyst');
  });

  it('drops jobs older than 60 days and invalid/unsafe apply URLs', () => {
    const oldDate = new Date(Date.now() - 65 * 24 * 60 * 60 * 1000).toISOString();
    expect(isWithinMaxAgeDays(oldDate, 60)).toBe(false);
    expect(isWithinMaxAgeDays(new Date().toISOString(), 60)).toBe(true);

    expect(isValidExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isValidExternalUrl('')).toBe(false);
    expect(isValidApplyUrl('https://boards.greenhouse.io/company/jobs/123')).toBe(true);
  });

  it('sanitizes HTML/script payloads and generates stable UUIDs per (source, source_job_id)', () => {
    const cleaned = sanitizeJobText('<p>Hello</p><script>alert(1)</script> Security &amp; Cloud');
    expect(cleaned).toBe('Hello Security & Cloud');

    const uuid1 = deterministicUuidFromSource('Remotive Public API', 'remotive_2091138');
    const uuid2 = deterministicUuidFromSource('Remotive Public API', 'remotive_2091138');
    expect(uuid1).toBe(uuid2);
    expect(uuid1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
