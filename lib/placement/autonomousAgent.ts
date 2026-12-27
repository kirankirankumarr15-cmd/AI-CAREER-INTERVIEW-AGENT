import 'server-only';
import { generateText } from '@/lib/ai/gemini';
import { discoverRealJobs, type DiscoveredJob } from './jobDiscovery';
import { evaluateJobMatch, type StudentMatchProfile, type JobMatchResult } from './jobMatcher';
import { placementStore, type AutonomyMode } from './placementStore';

export interface ParsedAgentInstruction {
  requestedCount: number;
  query: string;
  locations: string[];
  roles: string[];
}

export function parseInstructionDeterministically(instruction: string): ParsedAgentInstruction {
  const text = (instruction || '').trim();
  const countMatch = text.match(/\b(\d{1,3})\b/);
  const requestedCount = countMatch ? Math.max(5, Math.min(Number(countMatch[1]), 100)) : 25;

  const knownCities = ['bangalore', 'bengaluru', 'hyderabad', 'pune', 'chennai', 'mumbai', 'delhi', 'noida', 'gurugram', 'remote'];
  const locations = knownCities
    .filter((c) => text.toLowerCase().includes(c))
    .map((c) => c.charAt(0).toUpperCase() + c.slice(1));

  const roles: string[] = [];
  if (/software|sde|developer|engineer/i.test(text)) roles.push('Software Developer');
  if (/frontend|react|ui/i.test(text)) roles.push('Frontend Developer');
  if (/backend|node|java|python/i.test(text)) roles.push('Backend Developer');
  if (/full[- ]?stack/i.test(text)) roles.push('Full Stack Developer');
  if (/data|analyst|ml|ai/i.test(text)) roles.push('Data / AI');
  if (/qa|test/i.test(text)) roles.push('QA Engineer');

  return {
    requestedCount,
    query: roles.length > 0 ? roles.join(' ') : text.slice(0, 120),
    locations,
    roles: roles.length > 0 ? roles : ['Software Developer'],
  };
}

export async function generateTailoredCoverLetter(params: {
  job: DiscoveredJob;
  student: StudentMatchProfile & { email?: string; college?: string; branch?: string; topProject?: string };
  matchedSkills: string[];
}): Promise<string> {
  const name = params.student.fullName || 'Candidate';
  const skillsStr = params.matchedSkills.length > 0 ? params.matchedSkills.join(', ') : params.student.skills.slice(0, 6).join(', ');
  const fallback = `Dear Hiring Team at ${params.job.company},

I am writing to express my interest in the ${params.job.title} position. ${
    params.student.college ? `I am pursuing ${params.student.branch || 'Engineering'} at ${params.student.college}. ` : ''
  }${skillsStr ? `My verified technical skills include ${skillsStr}. ` : ''}${
    params.student.topProject ? `Recently, I worked on ${params.student.topProject}. ` : ''
  }I would welcome the opportunity to contribute to ${params.job.company} and discuss how my background aligns with this role.

Sincerely,
${name}`;

  try {
    const prompt = `Write a concise, honest, 130-word cover letter for ${name} applying to "${params.job.title}" at "${params.job.company}".
VERIFIED FACTS ONLY (do NOT invent any degree, company, experience, or skill not listed):
- College/Branch: ${params.student.college || 'Not specified'} / ${params.student.branch || 'Not specified'}
- CGPA: ${params.student.cgpa || 'Not specified'}
- Verified Skills: ${skillsStr || 'Software fundamentals'}
- Top Project: ${params.student.topProject || 'Academic software projects'}
- Job Location: ${params.job.location}
Return plain text only.`;

    const out = await generateText(prompt, { temperature: 0.4, maxOutputTokens: 320, timeoutMs: 8000 });
    return out.trim() || fallback;
  } catch {
    return fallback;
  }
}

export async function runAutonomousPlacementAgent(params: {
  userId: string;
  instruction: string;
  autonomyMode?: AutonomyMode;
  student: StudentMatchProfile & { email?: string; college?: string; branch?: string; topProject?: string };
}) {
  const rules = placementStore.getAutomationRules(params.userId);
  const mode = params.autonomyMode || rules.autonomyMode || 'approval';
  const taskId = placementStore.createAgentTask(params.userId, params.instruction, mode);

  try {
    const parsed = parseInstructionDeterministically(params.instruction);
    placementStore.logAudit({
      userId: params.userId,
      eventType: 'AGENT_JOB_SEARCH',
      entityType: 'agent',
      entityId: taskId,
      taskId,
      jobTitle: parsed.roles[0] || parsed.query || 'Target roles',
      metadata: {
        result: `Started autonomous job search for "${parsed.query || 'matching roles'}"`,
      },
    });

    const discovery = await discoverRealJobs({
      query: parsed.query,
      locations: parsed.locations.length > 0 ? parsed.locations : rules.preferredCities,
      maxResults: parsed.requestedCount,
    });

    if (discovery.jobs.length > 0) {
      placementStore.upsertJobListings(discovery.jobs);
    }
    placementStore.logAudit({
      userId: params.userId,
      eventType: 'AGENT_JOB_SEARCH',
      entityType: 'agent',
      entityId: taskId,
      taskId,
      jobTitle: parsed.roles[0] || parsed.query || 'Target roles',
      metadata: {
        result: `Scanned job feeds and found ${discovery.jobs.length} active openings`,
      },
    });

    const matches: Array<{ job: DiscoveredJob; match: JobMatchResult }> = [];
    for (const job of discovery.jobs) {
      const match = evaluateJobMatch(job, {
        ...params.student,
        targetRoles: parsed.roles.length > 0 ? parsed.roles : params.student.targetRoles,
        preferredLocations: parsed.locations.length > 0 ? parsed.locations : params.student.preferredLocations,
      });
      placementStore.saveJobMatch({
        userId: params.userId,
        jobId: job.id,
        eligibilityStatus: match.eligibilityStatus,
        matchCategory: match.matchCategory,
        skillsMatchPct: match.skillsMatchPct,
        resumeMatchPct: match.resumeMatchPct,
        relevanceScore: match.relevanceScore,
        missingSkills: match.missingSkills,
        explanation: match.explanation,
      });
      matches.push({ job, match });
    }

    matches.sort((a, b) => b.match.relevanceScore - a.match.relevanceScore);

    const eligibleMatches = matches.filter(
      (m) => m.match.eligibilityStatus === 'Eligible' && m.match.relevanceScore >= Math.min(rules.minMatchScore, 50)
    );

    const maxToPrepare = Math.min(rules.maxApplications || 25, 10);
    const preparedApps: any[] = [];

    for (const item of eligibleMatches.slice(0, maxToPrepare)) {
      const coverLetter = await generateTailoredCoverLetter({
        job: item.job,
        student: params.student,
        matchedSkills: item.match.matchedSkills,
      });

      const status =
        mode === 'assisted'
          ? 'Prepared'
          : mode === 'approval'
          ? 'Awaiting Approval'
          : // Even in pre_authorised mode, external boards without automated API submission require user action on the official URL
            'Awaiting Approval';

      const saved = placementStore.upsertApplicationRecord({
        userId: params.userId,
        jobId: item.job.id,
        company: item.job.company,
        jobTitle: item.job.title,
        applyUrl: item.job.applyUrl,
        status,
        autonomyMode: mode,
        coverLetter,
        formResponses: {
          fullName: params.student.fullName || '',
          email: params.student.email || '',
          college: params.student.college || '',
          branch: params.student.branch || '',
          cgpa: params.student.cgpa || null,
          skills: item.match.matchedSkills,
        },
        nextAction:
          item.job.applicationMethod === 'manual_external'
            ? 'Review prepared cover letter & submit on official company URL (CAPTCHA/form protection respected)'
            : 'Approve to submit',
        notes: `Match ${item.match.relevanceScore}% (${item.match.matchCategory}) — ${item.match.explanation}`,
      });

      if (saved.created) {
        placementStore.logAudit({
          userId: params.userId,
          eventType: 'APPLICATION_CREATED',
          entityType: 'application',
          entityId: saved.record?.id,
          applicationId: saved.record?.id,
          jobId: item.job.id,
          taskId,
          company: item.job.company,
          jobTitle: item.job.title,
          toStatus: status,
          metadata: {
            source: item.job.source,
            match_score: item.match.relevanceScore,
          },
        });
      } else if (saved.statusChanged) {
        placementStore.logAudit({
          userId: params.userId,
          eventType: 'APPLICATION_UPDATED',
          entityType: 'application',
          entityId: saved.record?.id,
          applicationId: saved.record?.id,
          jobId: item.job.id,
          taskId,
          company: item.job.company,
          jobTitle: item.job.title,
          fromStatus: saved.previousStatus,
          toStatus: status,
          metadata: { source: item.job.source },
        });
      }

      placementStore.logAudit({
        userId: params.userId,
        eventType: 'AGENT_APPLICATION_PREPARED',
        entityType: 'agent',
        entityId: saved.record?.id || item.job.id,
        applicationId: saved.record?.id,
        jobId: item.job.id,
        taskId,
        company: item.job.company,
        jobTitle: item.job.title,
        toStatus: status,
        metadata: {
          source: item.job.source,
          match_score: item.match.relevanceScore,
          result: `AI agent prepared cover letter & tailored match (${item.match.relevanceScore}%) for ${item.job.company}`,
        },
      });

      preparedApps.push({
        ...saved.record,
        match: item.match,
      });
    }

    const report = {
      parsedIntent: parsed,
      sourcesChecked: discovery.sourcesChecked,
      discoveredCount: discovery.jobs.length,
      eligibleCount: eligibleMatches.length,
      preparedCount: preparedApps.length,
      submittedCount: 0,
      submissionNote:
        'External job boards (Greenhouse, Lever, Remotive, Arbeitnow) require candidate form submission on their official URLs; PRISM prepared tailored applications without bypassing site protections.',
    };

    placementStore.finishAgentTask(taskId, {
      status: 'completed',
      discovered: discovery.jobs.length,
      matched: eligibleMatches.length,
      prepared: preparedApps.length,
      submitted: 0,
      report,
    });

    return {
      taskId,
      autonomyMode: mode,
      report,
      topMatches: matches.slice(0, 20),
      preparedApplications: preparedApps,
    };
  } catch (err: any) {
    placementStore.finishAgentTask(taskId, {
      status: 'failed',
      discovered: 0,
      matched: 0,
      prepared: 0,
      submitted: 0,
      report: { error: err?.message || 'Agent execution failed' },
    });
    throw err;
  }
}
