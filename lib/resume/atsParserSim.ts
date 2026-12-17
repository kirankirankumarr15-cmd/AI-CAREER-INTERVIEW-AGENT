export type FieldStatus = 'found' | 'missing' | 'unclear';

export interface ParsedFieldItem {
  label: string;
  status: FieldStatus;
  value?: string;
  fix?: string;
}

export interface DetectedProblem {
  issue: string;
  severity: 'high' | 'medium' | 'low';
  fix: string;
}

export interface AtsSimulationResult {
  wordCount: number;
  charCount: number;
  sectionsParsed: number;
  totalSections: number;
  fields: {
    contact: ParsedFieldItem[];
    education: ParsedFieldItem[];
    skills: ParsedFieldItem[];
    projects: ParsedFieldItem[];
    experience: ParsedFieldItem[];
    extras: ParsedFieldItem[];
  };
  problems: DetectedProblem[];
}

const SKILL_SYNONYMS: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  'react.js': 'React',
  reactjs: 'React',
  react: 'React',
  'next.js': 'Next.js',
  nextjs: 'Next.js',
  'node.js': 'Node.js',
  nodejs: 'Node.js',
  python: 'Python',
  java: 'Java',
  'c++': 'C++',
  sql: 'SQL',
  postgresql: 'PostgreSQL',
  postgres: 'PostgreSQL',
  mongodb: 'MongoDB',
  docker: 'Docker',
  aws: 'AWS',
  git: 'Git',
  html: 'HTML',
  css: 'CSS',
  tailwind: 'Tailwind CSS',
};

export function parseResumeForAts(rawText: string): AtsSimulationResult {
  const text = (rawText || '').trim();
  const words = text ? text.split(/\s+/).filter(Boolean) : [];
  const lower = text.toLowerCase();

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}/);
  const linkedinMatch = text.match(/linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/github\.com\/[a-zA-Z0-9_-]+/i);
  const firstLine = text.split('\n').map((l) => l.trim()).find(Boolean) || '';

  const hasDegree = /\b(b\.?tech|b\.?e|bachelor|m\.?tech|m\.?ca|b\.?sc|master|degree)\b/i.test(text);
  const yearMatch = text.match(/\b(20[1-3]\d)\b/);
  const cgpaMatch = text.match(/\b(?:cgpa|gpa|percentage)[:\s]*([0-9]+(?:\.[0-9]+)?%?)/i);

  const detectedSkills = Array.from(
    new Set(
      Object.entries(SKILL_SYNONYMS)
        .filter(([k]) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))
        .map(([, norm]) => norm)
    )
  );

  const hasProjects = /\b(projects?|built|developed|implemented)\b/i.test(text);
  const hasExperience = /\b(experience|intern|internship|worked at|engineer|developer)\b/i.test(text);
  const hasCerts = /\b(certific|aws certified|coursera|udemy|nptel)\b/i.test(text);
  const hasAchievements = /\b(achievement|award|hackathon|winner|rank|scholarship)\b/i.test(text);

  const contact: ParsedFieldItem[] = [
    { label: 'Name', status: firstLine.length >= 2 ? 'found' : 'missing', value: firstLine || undefined, fix: 'Place your full name at the very top.' },
    { label: 'Email', status: emailMatch ? 'found' : 'missing', value: emailMatch?.[0], fix: 'Add a plain-text email address.' },
    { label: 'Phone', status: phoneMatch ? 'found' : 'missing', value: phoneMatch?.[0], fix: 'Include a reachable phone number.' },
    { label: 'LinkedIn', status: linkedinMatch ? 'found' : 'missing', value: linkedinMatch?.[0], fix: 'Add your linkedin.com/in/... URL.' },
    { label: 'GitHub', status: githubMatch ? 'found' : 'missing', value: githubMatch?.[0], fix: 'Add your github.com/... profile link.' },
  ];

  const education: ParsedFieldItem[] = [
    { label: 'Degree', status: hasDegree ? 'found' : 'missing', fix: 'State your degree (e.g., B.E. / B.Tech in CSE).' },
    { label: 'Graduation Year', status: yearMatch ? 'found' : 'missing', value: yearMatch?.[1], fix: 'Add your graduation year.' },
    { label: 'CGPA / %', status: cgpaMatch ? 'found' : 'unclear', value: cgpaMatch?.[1], fix: 'Include your CGPA or percentage clearly.' },
  ];

  const skills: ParsedFieldItem[] = [
    {
      label: 'Technical Skills',
      status: detectedSkills.length > 0 ? 'found' : 'missing',
      value: detectedSkills.join(', ') || undefined,
      fix: 'List skills as plain comma-separated text (not inside images or bars).',
    },
  ];

  const projects: ParsedFieldItem[] = [
    { label: 'Projects Section', status: hasProjects ? 'found' : 'missing', fix: 'Add a "Projects" heading with tech stack and impact.' },
  ];

  const experience: ParsedFieldItem[] = [
    { label: 'Experience / Internships', status: hasExperience ? 'found' : 'unclear', fix: 'Include internships or relevant practical work.' },
  ];

  const extras: ParsedFieldItem[] = [
    { label: 'Certifications', status: hasCerts ? 'found' : 'missing', fix: 'Add verified certifications if applicable.' },
    { label: 'Achievements', status: hasAchievements ? 'found' : 'missing', fix: 'Mention hackathons, awards, or rankings.' },
  ];

  const sectionChecks = [
    Boolean(emailMatch),
    Boolean(phoneMatch),
    hasDegree,
    Boolean(yearMatch),
    detectedSkills.length > 0,
    hasProjects,
    hasExperience,
    hasCerts,
    hasAchievements,
  ];
  const sectionsParsed = sectionChecks.filter(Boolean).length;

  const problems: DetectedProblem[] = [];
  if (/\|/.test(text) || /\t{2,}/.test(text)) {
    problems.push({
      issue: 'Possible multi-column or table layout detected',
      severity: 'high',
      fix: 'Use a single-column layout without tables so ATS reads top-to-bottom.',
    });
  }
  if (/[★☆●○■□▪▫]/.test(text)) {
    problems.push({
      issue: 'Unusual bullet symbols or skill-rating bars detected',
      severity: 'medium',
      fix: 'Replace rating bars and special symbols with standard "-" or "•" bullets.',
    });
  }
  if (words.length < 80) {
    problems.push({
      issue: 'Very short or sparse extracted text',
      severity: 'high',
      fix: 'Ensure your resume is text-based (not an image) and includes full project/skill details.',
    });
  }
  if (problems.length === 0) {
    problems.push({
      issue: 'No major structural parser blockers detected',
      severity: 'low',
      fix: 'Keep using standard headings and single-column formatting.',
    });
  }

  return {
    wordCount: words.length,
    charCount: text.length,
    sectionsParsed,
    totalSections: sectionChecks.length,
    fields: { contact, education, skills, projects, experience, extras },
    problems,
  };
}
