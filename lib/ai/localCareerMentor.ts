import 'server-only';
import { BUILTIN_ROLE_KEYWORDS } from '@/lib/jobs/jobHelpers';
import { placementStore } from '@/lib/placement/placementStore';
import { localVaultStore } from '@/lib/vault/localVaultStore';

export interface LocalMentorInput {
  userId: string;
  message: string;
  attachedContent?: string;
  profileState?: {
    fullName?: string;
    targetRole?: string;
    readinessScore?: number;
    skills?: Array<{ name?: string; proficiency?: string; verificationStatus?: string }>;
    projects?: Array<{ title?: string; techStack?: string[] | string; description?: string }>;
    experiences?: Array<{ role?: string; company?: string }>;
  };
}

export interface LocalMentorOutput {
  text: string;
  grounding: string[];
  deepLinks: Array<{ label: string; href: string }>;
}

export function buildLocalCareerMentorReply(input: LocalMentorInput): LocalMentorOutput {
  const msg = (input.message || '').trim();
  const lower = msg.toLowerCase();

  const targetRole = (input.profileState?.targetRole || 'Software Developer (SDE)').trim();
  const readiness = Number(input.profileState?.readinessScore ?? 0);
  const rawSkills = Array.isArray(input.profileState?.skills) ? input.profileState!.skills : [];
  const skillNames = rawSkills.map((s) => String(s?.name || '').trim()).filter(Boolean);
  const verifiedSkills = rawSkills
    .filter((s) => s?.verificationStatus === 'Verified')
    .map((s) => String(s?.name || '').trim())
    .filter(Boolean);
  const projects = Array.isArray(input.profileState?.projects) ? input.profileState!.projects : [];

  const roleRule =
    BUILTIN_ROLE_KEYWORDS.find((r) => r.role_name.toLowerCase() === targetRole.toLowerCase()) ||
    BUILTIN_ROLE_KEYWORDS.find((r) => targetRole.toLowerCase().includes(r.role_name.toLowerCase())) ||
    BUILTIN_ROLE_KEYWORDS.find((r) => r.title_keywords.some((k) => targetRole.toLowerCase().includes(k)));

  const benchmarkSkills = roleRule
    ? [...roleRule.synonym_keywords.slice(0, 8)]
    : ['Data Structures & Algorithms', 'SQL', 'Git', 'REST APIs', 'System Design', 'Testing'];

  const lowerUserSkills = skillNames.map((s) => s.toLowerCase());
  const matchedBench = benchmarkSkills.filter((b) =>
    lowerUserSkills.some((u) => u.includes(b.toLowerCase()) || b.toLowerCase().includes(u))
  );
  const missingBench = benchmarkSkills.filter((b) => !matchedBench.includes(b));

  let appCount = 0;
  let resumeName: string | null = null;
  try {
    appCount = placementStore.listApplications(input.userId).length;
    const primaryRes = localVaultStore.getPrimaryResume(input.userId);
    if (primaryRes) resumeName = primaryRes.name;
  } catch {
    // non-fatal local lookup
  }

  const grounding = [
    `Target Role: ${targetRole}`,
    `Readiness: ${readiness}%`,
    `${verifiedSkills.length} verified / ${skillNames.length} total skills`,
    `${projects.length} projects`,
    ...(resumeName ? [`Resume: ${resumeName}`] : []),
  ];

  const deepLinks: Array<{ label: string; href: string }> = [];

  if (input.attachedContent && input.attachedContent.trim().length > 20) {
    const wordCount = input.attachedContent.trim().split(/\s+/).length;
    const detectedTerms = benchmarkSkills.filter((b) =>
      input.attachedContent!.toLowerCase().includes(b.toLowerCase())
    );
    deepLinks.push({ label: 'Run 34-Point ATS Audit', href: '/resume/ats' });
    return {
      text: [
        `### Attached Document Review (${wordCount} words)`,
        `- **Target Role:** ${targetRole}`,
        `- **Benchmark Terms Detected:** ${detectedTerms.length > 0 ? detectedTerms.join(', ') : 'None of the core target-role keywords were detected yet.'}`,
        `- **Missing Benchmark Keywords:** ${benchmarkSkills.filter((b) => !detectedTerms.includes(b)).slice(0, 5).join(', ')}`,
        '',
        '**Recommended Next Step:** Open the **ATS Analyzer** to score keyword density and layout against a real job description.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  if (lower.includes('skill') || lower.includes('gap') || lower.includes('benchmark') || lower.includes('missing')) {
    deepLinks.push({ label: 'Add Verified Skills', href: '/profile' });
    deepLinks.push({ label: 'Practice Target Drills', href: '/practice' });
    const top3Gaps = missingBench.slice(0, 3);
    return {
      text: [
        `### Skill Gap Analysis for **${targetRole}**`,
        `- **Current Verified Data:** ${verifiedSkills.length} verified skill(s) (${skillNames.length} listed total) • **Readiness:** ${readiness}% • **Projects:** ${projects.length}`,
        skillNames.length === 0
          ? `- **Status:** You have **0 skills added/verified** in your profile yet, so benchmark alignment starts at 0%.`
          : `- **Matched Benchmarks:** ${matchedBench.join(', ') || 'None yet'}`,
        '',
        `**Top 3 Industry Benchmark Gaps for ${targetRole}:**`,
        ...top3Gaps.map((g, idx) => `${idx + 1}. **${g.toUpperCase()}** — core hiring requirement for entry-level ${targetRole} roles.`),
        '',
        '**Next Action:** Add your existing technical skills & projects in **Student Profile**, then complete a drill in **Practice Arena** to raise your verified readiness score.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  if (lower.includes('interview') || lower.includes('mock') || lower.includes('score') || lower.includes('gd')) {
    deepLinks.push({ label: 'Start Mock Interview', href: '/interview' });
    deepLinks.push({ label: 'Practice Group Discussion', href: '/interview/gd' });
    return {
      text: [
        `### Interview Coaching for **${targetRole}**`,
        `- **Readiness Score:** ${readiness}% | **Verified Skills:** ${verifiedSkills.length}`,
        '- Focus on structured answers using **Situation → Action → Measurable Result (STAR)** for behavioural questions and clear trade-off explanations for technical probes.',
        `- **Key Topics to Prepare for ${targetRole}:** ${benchmarkSkills.slice(0, 5).join(', ')}.`,
        '',
        '**Next Action:** Launch a targeted **Mock Interview** for `' + targetRole + '` to establish a scored baseline.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  if (lower.includes('resume') || lower.includes('ats') || lower.includes('document') || lower.includes('vault')) {
    deepLinks.push({ label: 'Open ATS Analyzer', href: '/resume/ats' });
    deepLinks.push({ label: 'Documents Vault', href: '/documents' });
    return {
      text: [
        `### Resume & Job Readiness Check (**${targetRole}**)`,
        `- **Primary Vault Resume:** ${resumeName || 'Not uploaded yet'}`,
        `- **Current Readiness Score:** ${readiness}% | **Tracked Applications:** ${appCount}`,
        resumeName
          ? `- Ensure **${resumeName}** highlights real projects using **${benchmarkSkills.slice(0, 4).join(', ')}** with measurable outcomes.`
          : '- Upload your resume in **Documents Vault** so PRISM can match you accurately against live roles.',
        '',
        '**Next Action:** Run your resume through the **ATS Analyzer** before clicking **Prepare** on live job postings.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  if (lower.includes('job') || lower.includes('apply') || lower.includes('company') || lower.includes('hiring')) {
    deepLinks.push({ label: 'Apply for Jobs', href: '/applications' });
    deepLinks.push({ label: 'Job Matching', href: '/jobs' });
    return {
      text: [
        `### Job Application Strategy for **${targetRole}**`,
        `- **Tracked Applications:** ${appCount} | **Primary Resume:** ${resumeName || 'Not uploaded yet'}`,
        `- Open **Apply for Jobs** to view live openings filtered specifically for **${targetRole}** (plus nearby role suggestions when live feeds have fewer than 3 matches).`,
        `- Use **Prepare** on any job card to inspect required skills, checklist items, and mock interview practice.`,
        '',
        '**Next Action:** Open **Apply for Jobs** and run **Prepare** on your top matching opening.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  if (lower.includes('mission') || lower.includes('today') || lower.includes('roadmap') || lower.includes('streak') || lower.includes('learn') || lower.includes('study')) {
    deepLinks.push({ label: 'Open Learning Roadmap', href: '/learn' });
    deepLinks.push({ label: 'Practice Arena', href: '/practice' });
    return {
      text: [
        `### Today's Career Mission (**${targetRole}**)`,
        `- **Readiness:** ${readiness}% | **Skills Listed:** ${skillNames.length} | **Projects:** ${projects.length}`,
        `1. Complete **1 timed drill** in Practice Arena focusing on **${missingBench[0] || benchmarkSkills[0]}**.`,
        `2. Verify or add **1 project** showcasing ${benchmarkSkills.slice(0, 2).join(' & ')} in Student Profile.`,
        `3. Review **Learning Roadmap** milestones for ${targetRole}.`,
        '',
        '**Next Action:** Start a quick drill in **Practice Arena** right now to build your streak.',
      ].join('\n'),
      grounding,
      deepLinks,
    };
  }

  // General CareerPilot response tailored to the question + verified student context
  deepLinks.push({ label: 'Student Profile', href: '/profile' });
  deepLinks.push({ label: 'Apply for Jobs', href: '/applications' });
  return {
    text: [
      `Here is a focused plan for **"${msg.slice(0, 120)}"** based on your **${targetRole}** profile:`,
      `- **Verified Snapshot:** ${readiness}% readiness • ${skillNames.length} skills listed (${verifiedSkills.length} verified) • ${projects.length} project(s) • ${appCount} tracked application(s).`,
      `- **Priority Focus Areas for ${targetRole}:** ${missingBench.slice(0, 4).join(', ')}.`,
      '- **How to make immediate progress today:** Verify your core skills & projects in **Student Profile**, audit your resume in **ATS Analyzer**, and practice role-specific questions in **Mock Interview**.',
      '',
      '**Next Action:** Update your verified skills in **Student Profile** or launch a **Mock Interview** to get real benchmark scores.',
    ].join('\n'),
    grounding,
    deepLinks,
  };
}
