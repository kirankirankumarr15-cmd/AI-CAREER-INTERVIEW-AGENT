import type { DiscoveredJob } from './jobDiscovery';

export interface StudentMatchProfile {
  fullName?: string;
  cgpa?: number;
  graduationYear?: number;
  backlogs?: number;
  skills: string[];
  preferredLocations?: string[];
  targetRoles?: string[];
  hasResume?: boolean;
  projectsCount?: number;
  internshipsCount?: number;
}

export interface JobMatchResult {
  jobId: string;
  eligibilityStatus: 'Eligible' | 'Not Eligible' | 'Insufficient Information';
  matchCategory: 'Excellent Match' | 'Good Match' | 'Partial Match' | 'Not Eligible' | 'Insufficient Information';
  skillsMatchPct: number;
  resumeMatchPct: number;
  relevanceScore: number;
  missingSkills: string[];
  matchedSkills: string[];
  locationCompatible: boolean;
  explanation: string;
}

export function evaluateJobMatch(job: DiscoveredJob, student: StudentMatchProfile): JobMatchResult {
  const studentSkillsLower = student.skills.map((s) => s.toLowerCase().trim()).filter(Boolean);
  const required = job.requiredSkills || [];

  // Hard eligibility checks (never invent requirements)
  if (typeof job.cgpaMin === 'number' && typeof student.cgpa === 'number' && student.cgpa > 0 && student.cgpa < job.cgpaMin) {
    return {
      jobId: job.id,
      eligibilityStatus: 'Not Eligible',
      matchCategory: 'Not Eligible',
      skillsMatchPct: 0,
      resumeMatchPct: 0,
      relevanceScore: 0,
      missingSkills: required,
      matchedSkills: [],
      locationCompatible: true,
      explanation: `Minimum CGPA requirement is ${job.cgpaMin}, while your profile CGPA is ${student.cgpa}.`,
    };
  }

  if (job.backlogsAllowed === false && typeof student.backlogs === 'number' && student.backlogs > 0) {
    return {
      jobId: job.id,
      eligibilityStatus: 'Not Eligible',
      matchCategory: 'Not Eligible',
      skillsMatchPct: 0,
      resumeMatchPct: 0,
      relevanceScore: 0,
      missingSkills: required,
      matchedSkills: [],
      locationCompatible: true,
      explanation: 'Job states no active backlogs are permitted.',
    };
  }

  if (studentSkillsLower.length === 0) {
    return {
      jobId: job.id,
      eligibilityStatus: 'Insufficient Information',
      matchCategory: 'Insufficient Information',
      skillsMatchPct: 0,
      resumeMatchPct: 0,
      relevanceScore: 20,
      missingSkills: required,
      matchedSkills: [],
      locationCompatible: true,
      explanation: 'Add verified skills or upload your resume so PRISM can calculate an accurate skills match.',
    };
  }

  const matchedSkills = required.filter((req) =>
    studentSkillsLower.some((s) => s === req.toLowerCase() || s.includes(req.toLowerCase()) || req.toLowerCase().includes(s))
  );
  const missingSkills = required.filter((req) => !matchedSkills.includes(req));

  const skillsMatchPct = required.length > 0
    ? Math.round((matchedSkills.length / required.length) * 100)
    : 70;

  const prefLocs = (student.preferredLocations || []).map((l) => l.toLowerCase());
  const jobLoc = (job.location || '').toLowerCase();
  const locationCompatible =
    prefLocs.length === 0 ||
    job.workMode === 'remote' ||
    prefLocs.some((p) => jobLoc.includes(p) || jobLoc.includes('india') || jobLoc.includes('global'));

  const roleText = `${job.title} ${job.description}`.toLowerCase();
  const roleMatches = (student.targetRoles || []).some((r) => roleText.includes(r.toLowerCase()));

  const projectBonus = Math.min(12, (student.projectsCount || 0) * 4);
  const internshipBonus = Math.min(10, (student.internshipsCount || 0) * 5);
  const resumeMatchPct = Math.min(100, Math.round(skillsMatchPct * 0.75 + projectBonus + internshipBonus + (roleMatches ? 8 : 0)));
  const relevanceScore = Math.min(100, Math.round(skillsMatchPct * 0.65 + resumeMatchPct * 0.25 + (locationCompatible ? 10 : 0)));

  let matchCategory: JobMatchResult['matchCategory'] = 'Partial Match';
  if (relevanceScore >= 80) matchCategory = 'Excellent Match';
  else if (relevanceScore >= 65) matchCategory = 'Good Match';

  const explanation = [
    matchedSkills.length > 0
      ? `Matched ${matchedSkills.length}/${Math.max(1, required.length)} detected skills (${matchedSkills.slice(0, 4).join(', ')}).`
      : 'No direct keyword overlap with detected required skills.',
    missingSkills.length > 0 ? `Missing keywords: ${missingSkills.slice(0, 4).join(', ')}.` : 'Strong skill alignment.',
    locationCompatible ? 'Location/remote preference compatible.' : `Location (${job.location}) differs from your preferred cities.`,
  ].join(' ');

  return {
    jobId: job.id,
    eligibilityStatus: 'Eligible',
    matchCategory,
    skillsMatchPct,
    resumeMatchPct,
    relevanceScore,
    missingSkills,
    matchedSkills,
    locationCompatible,
    explanation,
  };
}
