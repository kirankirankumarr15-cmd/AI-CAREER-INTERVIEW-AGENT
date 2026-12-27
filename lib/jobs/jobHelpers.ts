import crypto from 'crypto';

export interface StoredJobListing {
  id: string;
  source: string;
  source_job_id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  work_mode: 'remote' | 'hybrid' | 'onsite';
  description: string;
  apply_url: string;
  company_logo: string;
  required_skills: string[];
  salary: string;
  posted_at: string;
  fetched_at: string;
  expires_at: string;
}

export interface RoleKeywordRule {
  role_name: string;
  title_keywords: string[];
  synonym_keywords: string[];
  exclude_keywords: string[];
  nearby_roles: string[];
}

export interface ChecklistState {
  resume_updated: boolean;
  cover_letter_ready: boolean;
  portfolio_link: boolean;
  applied: boolean;
}

export type TrackerStatus = 'Saved' | 'Applied' | 'Interview' | 'Offer' | 'Rejected';

export interface StoredPrepRecord {
  user_id: string;
  job_id: string;
  kit_json: Record<string, any> | null;
  checklist_json: ChecklistState;
  tracker_status: TrackerStatus;
  cover_letter: string;
  updated_at: string;
}

export const DEFAULT_CHECKLIST: ChecklistState = {
  resume_updated: false,
  cover_letter_ready: false,
  portfolio_link: false,
  applied: false,
};

export function sanitizeJobText(raw: string | null | undefined, maxLen = 4000): string {
  const input = String(raw || '');
  const stripped = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.slice(0, maxLen);
}

export function isValidApplyUrl(raw: string | null | undefined): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function deterministicUuidFromSource(source: string, sourceJobId: string): string {
  const hex = crypto
    .createHash('sha256')
    .update(`${source.toLowerCase()}::${sourceJobId}`)
    .digest('hex')
    .slice(0, 32)
    .split('');
  hex[12] = '4';
  const variant = parseInt(hex[16], 16);
  hex[16] = ((variant & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
}

export const BUILTIN_ROLE_KEYWORDS: RoleKeywordRule[] = [
  {
    role_name: 'Cybersecurity Analyst',
    title_keywords: [
      'cybersecurity',
      'cyber security',
      'security analyst',
      'soc analyst',
      'information security',
      'infosec',
      'penetration tester',
      'pentester',
      'vulnerability analyst',
      'threat analyst',
      'grc',
      'application security',
      'appsec',
      'devsecops',
      'cloud security',
      'network security',
      'incident response',
      'security engineer',
      'security operations',
    ],
    synonym_keywords: [
      'siem',
      'soc',
      'owasp',
      'nessus',
      'burp suite',
      'nmap',
      'splunk',
      'wireshark',
      'iso 27001',
      'nist',
      'iam',
      'zero trust',
      'firewall',
      'malware',
      'penetration testing',
      'threat hunting',
      'vulnerability management',
    ],
    exclude_keywords: [
      'inside sales',
      'copywriter',
      'supply chain',
      'account executive',
      'recruiter',
      'payroll',
      'bookkeeper',
      'graphic designer',
      'cam-ingenieur',
      'mechanical',
      'sales representative',
      'physical security guard',
    ],
    nearby_roles: [
      'SOC Analyst',
      'Information Security Analyst',
      'Cloud Security Engineer',
      'Network Security Engineer',
    ],
  },
  {
    role_name: 'Software Developer (SDE)',
    title_keywords: [
      'software developer',
      'software engineer',
      'sde',
      'full stack',
      'full-stack',
      'backend developer',
      'frontend developer',
      'web developer',
      'application developer',
      'associate engineer',
      'graduate engineer',
      'engineer',
      'developer',
    ],
    synonym_keywords: [
      'typescript',
      'javascript',
      'react',
      'node.js',
      'python',
      'java',
      'c++',
      'sql',
      'rest api',
      'git',
      'data structures',
      'microservices',
    ],
    exclude_keywords: [
      'inside sales',
      'copywriter',
      'supply chain',
      'account executive',
      'recruiter',
      'payroll',
      'cam-ingenieur',
      'mechanical',
      'operations specialist',
      'payments operations',
      'patient care',
      'office assistant',
    ],
    nearby_roles: ['Full Stack Developer', 'Backend Developer', 'Frontend Developer', 'Cloud / DevOps Engineer'],
  },
  {
    role_name: 'Frontend Developer',
    title_keywords: [
      'frontend',
      'front-end',
      'front end',
      'react',
      'next.js',
      'ui engineer',
      'web developer',
      'javascript developer',
    ],
    synonym_keywords: ['react', 'next.js', 'typescript', 'javascript', 'tailwind', 'css', 'html', 'redux'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter', 'payroll'],
    nearby_roles: ['Full Stack Developer', 'Software Developer (SDE)', 'UI/UX Designer'],
  },
  {
    role_name: 'Backend Developer',
    title_keywords: [
      'backend',
      'back-end',
      'back end',
      'api developer',
      'server engineer',
      'node.js',
      'java developer',
      'python developer',
      'go developer',
    ],
    synonym_keywords: ['node.js', 'python', 'java', 'spring boot', 'go', 'postgresql', 'mysql', 'redis', 'docker', 'rest api', 'graphql'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Full Stack Developer', 'Software Developer (SDE)', 'Cloud / DevOps Engineer'],
  },
  {
    role_name: 'Full Stack Developer',
    title_keywords: ['full stack', 'full-stack', 'fullstack', 'software engineer', 'software developer', 'mern', 'next.js'],
    synonym_keywords: ['react', 'next.js', 'node.js', 'typescript', 'postgresql', 'mongodb', 'sql', 'rest api', 'docker'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Frontend Developer', 'Backend Developer', 'Software Developer (SDE)'],
  },
  {
    role_name: 'Data Analyst',
    title_keywords: ['data analyst', 'business intelligence', 'bi analyst', 'analytics engineer', 'reporting analyst', 'product analyst'],
    synonym_keywords: ['sql', 'python', 'power bi', 'tableau', 'excel', 'pandas', 'looker', 'data visualization', 'etl'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Data Scientist', 'Business Analyst', 'Analytics Engineer'],
  },
  {
    role_name: 'Data Scientist',
    title_keywords: ['data scientist', 'applied scientist', 'machine learning', 'ml engineer', 'ai engineer', 'quantitative analyst'],
    synonym_keywords: ['python', 'pandas', 'scikit-learn', 'pytorch', 'tensorflow', 'sql', 'nlp', 'llm', 'deep learning'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Machine Learning Engineer', 'Data Analyst', 'AI Engineer'],
  },
  {
    role_name: 'Cloud / DevOps Engineer',
    title_keywords: ['devops', 'cloud engineer', 'site reliability', 'sre', 'platform engineer', 'infrastructure engineer', 'cloudops'],
    synonym_keywords: ['aws', 'azure', 'gcp', 'kubernetes', 'docker', 'terraform', 'ci/cd', 'linux', 'prometheus'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Backend Developer', 'Cybersecurity Analyst', 'Site Reliability Engineer'],
  },
  {
    role_name: 'QA / Test Engineer',
    title_keywords: ['qa engineer', 'quality assurance', 'sdet', 'test engineer', 'automation tester', 'quality engineer'],
    synonym_keywords: ['selenium', 'playwright', 'cypress', 'api testing', 'postman', 'pytest', 'jest', 'ci/cd'],
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    nearby_roles: ['Software Developer (SDE)', 'Frontend Developer', 'Cloud / DevOps Engineer'],
  },
];
