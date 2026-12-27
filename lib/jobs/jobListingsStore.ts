import 'server-only';
import crypto from 'crypto';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { getSqliteDb } from '@/lib/db/nodeDb';
import { createClient } from '@/utils/supabase/server';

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
  // Format as valid UUID v4-compatible shape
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

function ensureJobTables() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS normalized_job_listings (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      source_job_id TEXT NOT NULL,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT 'Remote',
      remote INTEGER NOT NULL DEFAULT 0,
      work_mode TEXT NOT NULL DEFAULT 'onsite',
      description TEXT NOT NULL DEFAULT '',
      apply_url TEXT NOT NULL,
      company_logo TEXT DEFAULT '',
      required_skills TEXT NOT NULL DEFAULT '[]',
      salary TEXT DEFAULT '',
      posted_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      UNIQUE (source, source_job_id)
    );
    CREATE INDEX IF NOT EXISTS idx_norm_jobs_posted ON normalized_job_listings (posted_at DESC);

    CREATE TABLE IF NOT EXISTS role_keywords (
      role_name TEXT PRIMARY KEY,
      title_keywords TEXT NOT NULL DEFAULT '[]',
      synonym_keywords TEXT NOT NULL DEFAULT '[]',
      exclude_keywords TEXT NOT NULL DEFAULT '[]',
      nearby_roles TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS application_prep_kits_local (
      user_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      kit_json TEXT DEFAULT NULL,
      checklist_json TEXT NOT NULL,
      tracker_status TEXT NOT NULL DEFAULT 'Saved',
      cover_letter TEXT DEFAULT '',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_id, job_id)
    );
  `);

  const upsertRole = db.prepare(`
    INSERT INTO role_keywords (role_name, title_keywords, synonym_keywords, exclude_keywords, nearby_roles)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(role_name) DO UPDATE SET
      title_keywords = excluded.title_keywords,
      synonym_keywords = excluded.synonym_keywords,
      exclude_keywords = excluded.exclude_keywords,
      nearby_roles = excluded.nearby_roles
  `);
  for (const r of BUILTIN_ROLE_KEYWORDS) {
    upsertRole.run(
      r.role_name,
      JSON.stringify(r.title_keywords),
      JSON.stringify(r.synonym_keywords),
      JSON.stringify(r.exclude_keywords),
      JSON.stringify(r.nearby_roles)
    );
  }
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createAdminClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function rowToStoredJob(row: Record<string, any>): StoredJobListing {
  let skills: string[] = [];
  if (Array.isArray(row.required_skills)) {
    skills = row.required_skills.map(String);
  } else if (typeof row.required_skills === 'string') {
    try {
      const parsed = JSON.parse(row.required_skills);
      if (Array.isArray(parsed)) skills = parsed.map(String);
    } catch {
      skills = [];
    }
  }
  return {
    id: String(row.id),
    source: String(row.source || 'Job Feed'),
    source_job_id: String(row.source_job_id || row.id),
    title: sanitizeJobText(row.title, 300),
    company: sanitizeJobText(row.company, 200),
    location: sanitizeJobText(row.location || 'Remote', 200),
    remote: Boolean(row.remote),
    work_mode: row.remote ? 'remote' : row.work_mode === 'hybrid' ? 'hybrid' : 'onsite',
    description: sanitizeJobText(row.description, 8000),
    apply_url: String(row.apply_url || ''),
    company_logo: String(row.company_logo || ''),
    required_skills: skills,
    salary: sanitizeJobText(row.salary || '', 120),
    posted_at: String(row.posted_at || new Date().toISOString()),
    fetched_at: String(row.fetched_at || new Date().toISOString()),
    expires_at: String(row.expires_at || new Date(Date.now() + 7 * 86400 * 1000).toISOString()),
  };
}

export async function getRoleKeywordsForTarget(targetRole: string): Promise<RoleKeywordRule> {
  ensureJobTables();
  const cleanRole = (targetRole || 'Software Developer (SDE)').trim();
  const lower = cleanRole.toLowerCase();

  // Check Supabase first if configured & reachable quickly
  try {
    const sb = await createClient();
    const { data } = await Promise.race([
      sb.from('role_keywords').select('*'),
      new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 1500)),
    ]);
    if (Array.isArray(data) && data.length > 0) {
      const exact = data.find((r: any) => String(r.role_name).toLowerCase() === lower);
      const partial = data.find(
        (r: any) =>
          lower.includes(String(r.role_name).toLowerCase()) ||
          String(r.role_name).toLowerCase().includes(lower)
      );
      const hit = exact || partial;
      if (hit) {
        return {
          role_name: String(hit.role_name),
          title_keywords: Array.isArray(hit.title_keywords) ? hit.title_keywords : [],
          synonym_keywords: Array.isArray(hit.synonym_keywords) ? hit.synonym_keywords : [],
          exclude_keywords: Array.isArray(hit.exclude_keywords) ? hit.exclude_keywords : [],
          nearby_roles: Array.isArray(hit.nearby_roles) ? hit.nearby_roles : [],
        };
      }
    }
  } catch {
    // Fall through to SQLite role_keywords
  }

  const db = getSqliteDb();
  const rows = db.prepare('SELECT * FROM role_keywords').all() as Array<Record<string, any>>;
  const parsed: RoleKeywordRule[] = rows.map((r) => ({
    role_name: String(r.role_name),
    title_keywords: JSON.parse(String(r.title_keywords || '[]')),
    synonym_keywords: JSON.parse(String(r.synonym_keywords || '[]')),
    exclude_keywords: JSON.parse(String(r.exclude_keywords || '[]')),
    nearby_roles: JSON.parse(String(r.nearby_roles || '[]')),
  }));

  const match =
    parsed.find((r) => r.role_name.toLowerCase() === lower) ||
    parsed.find(
      (r) =>
        lower.includes(r.role_name.toLowerCase()) ||
        r.role_name.toLowerCase().includes(lower) ||
        r.title_keywords.some((kw) => lower.includes(kw))
    );

  if (match) return match;

  // Dynamic fallback for custom roles like "Embedded Systems Engineer"
  const tokens = lower.split(/[\s,/()]+/).filter((t) => t.length >= 3);
  return {
    role_name: cleanRole,
    title_keywords: [lower, ...tokens],
    synonym_keywords: tokens,
    exclude_keywords: ['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter', 'payroll'],
    nearby_roles: ['Software Developer (SDE)', 'Backend Developer', 'Cloud / DevOps Engineer'],
  };
}

export async function upsertNormalizedJobListings(
  jobs: Array<{
    source: string;
    source_job_id: string;
    title: string;
    company: string;
    location: string;
    remote: boolean;
    work_mode?: 'remote' | 'hybrid' | 'onsite';
    description: string;
    apply_url: string;
    company_logo?: string;
    required_skills?: string[];
    salary?: string;
    posted_at?: string;
  }>
): Promise<StoredJobListing[]> {
  ensureJobTables();
  const db = getSqliteDb();
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 7 * 86400 * 1000).toISOString();

  const valid = jobs.filter((j) => isValidApplyUrl(j.apply_url) && j.title.trim() && j.company.trim());
  const stored: StoredJobListing[] = [];

  const stmt = db.prepare(`
    INSERT INTO normalized_job_listings (
      id, source, source_job_id, title, company, location, remote, work_mode,
      description, apply_url, company_logo, required_skills, salary, posted_at, fetched_at, expires_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source, source_job_id) DO UPDATE SET
      title = excluded.title,
      company = excluded.company,
      location = excluded.location,
      remote = excluded.remote,
      work_mode = excluded.work_mode,
      description = excluded.description,
      apply_url = excluded.apply_url,
      company_logo = excluded.company_logo,
      required_skills = excluded.required_skills,
      salary = excluded.salary,
      posted_at = excluded.posted_at,
      fetched_at = excluded.fetched_at,
      expires_at = excluded.expires_at
  `);

  for (const j of valid) {
    const cleanSource = sanitizeJobText(j.source, 120) || 'Job Feed';
    const cleanSourceJobId = String(j.source_job_id || '').slice(0, 240);
    const id = deterministicUuidFromSource(cleanSource, cleanSourceJobId);
    const cleanTitle = sanitizeJobText(j.title, 300);
    const cleanCompany = sanitizeJobText(j.company, 200);
    const cleanLocation = sanitizeJobText(j.location || (j.remote ? 'Remote' : 'India'), 200);
    const cleanDesc = sanitizeJobText(j.description, 8000);
    const cleanSalary = sanitizeJobText(j.salary || '', 120);
    const postedAt = j.posted_at || nowIso;
    const workMode = j.work_mode || (j.remote ? 'remote' : 'onsite');
    const skills = Array.isArray(j.required_skills) ? j.required_skills.slice(0, 15) : [];

    stmt.run(
      id,
      cleanSource,
      cleanSourceJobId,
      cleanTitle,
      cleanCompany,
      cleanLocation,
      j.remote ? 1 : 0,
      workMode,
      cleanDesc,
      j.apply_url.trim(),
      j.company_logo || '',
      JSON.stringify(skills),
      cleanSalary,
      postedAt,
      nowIso,
      expiresIso
    );

    stored.push({
      id,
      source: cleanSource,
      source_job_id: cleanSourceJobId,
      title: cleanTitle,
      company: cleanCompany,
      location: cleanLocation,
      remote: Boolean(j.remote),
      work_mode: workMode,
      description: cleanDesc,
      apply_url: j.apply_url.trim(),
      company_logo: j.company_logo || '',
      required_skills: skills,
      salary: cleanSalary,
      posted_at: postedAt,
      fetched_at: nowIso,
      expires_at: expiresIso,
    });
  }

  // Best-effort sync into Supabase public.job_listings when service role is configured
  const admin = getSupabaseAdmin();
  if (admin && stored.length > 0) {
    try {
      await Promise.race([
        admin.from('job_listings').upsert(
          stored.map((s) => ({
            id: s.id,
            source: s.source,
            source_job_id: s.source_job_id,
            title: s.title,
            company: s.company,
            location: s.location,
            remote: s.remote,
            work_mode: s.work_mode,
            description: s.description,
            apply_url: s.apply_url,
            company_logo: s.company_logo,
            required_skills: s.required_skills,
            salary: s.salary,
            posted_at: s.posted_at,
            fetched_at: s.fetched_at,
            expires_at: s.expires_at,
          })),
          { onConflict: 'source,source_job_id' }
        ),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      // SQLite store remains durable if Supabase is unreachable
    }
  }

  return stored;
}

export async function listActiveNormalizedJobs(limit = 150): Promise<StoredJobListing[]> {
  ensureJobTables();
  const db = getSqliteDb();
  const rows = db
    .prepare('SELECT * FROM normalized_job_listings ORDER BY posted_at DESC LIMIT ?')
    .all(limit) as Array<Record<string, any>>;
  if (rows.length > 0) {
    return rows.map(rowToStoredJob).filter((j) => isValidApplyUrl(j.apply_url));
  }

  // Fallback read from Supabase if SQLite cache is cold
  try {
    const sb = await createClient();
    const { data } = await Promise.race([
      sb.from('job_listings').select('*').order('posted_at', { ascending: false }).limit(limit),
      new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 2000)),
    ]);
    if (Array.isArray(data)) {
      return data.map(rowToStoredJob).filter((j) => isValidApplyUrl(j.apply_url));
    }
  } catch {
    // ignore
  }
  return [];
}

export async function getJobListingById(jobId: string): Promise<StoredJobListing | null> {
  ensureJobTables();
  const cleanId = decodeURIComponent(String(jobId || '')).trim();
  if (!cleanId) return null;

  const db = getSqliteDb();
  const row = db
    .prepare('SELECT * FROM normalized_job_listings WHERE id = ? OR source_job_id = ? LIMIT 1')
    .get(cleanId, cleanId) as Record<string, any> | undefined;
  if (row && isValidApplyUrl(row.apply_url)) {
    return rowToStoredJob(row);
  }

  try {
    const sb = await createClient();
    const { data } = await Promise.race([
      sb.from('job_listings').select('*').eq('id', cleanId).maybeSingle(),
      new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 2000)),
    ]);
    if (data && isValidApplyUrl(data.apply_url)) {
      return rowToStoredJob(data);
    }
  } catch {
    // ignore
  }

  return null;
}

export async function getPrepRecord(userId: string, jobId: string): Promise<StoredPrepRecord | null> {
  ensureJobTables();
  const db = getSqliteDb();
  const local = db
    .prepare('SELECT * FROM application_prep_kits_local WHERE user_id = ? AND job_id = ?')
    .get(userId, jobId) as Record<string, any> | undefined;
  if (local) {
    return {
      user_id: String(local.user_id),
      job_id: String(local.job_id),
      kit_json: local.kit_json ? JSON.parse(String(local.kit_json)) : null,
      checklist_json: local.checklist_json
        ? { ...DEFAULT_CHECKLIST, ...JSON.parse(String(local.checklist_json)) }
        : DEFAULT_CHECKLIST,
      tracker_status: (local.tracker_status as TrackerStatus) || 'Saved',
      cover_letter: String(local.cover_letter || ''),
      updated_at: String(local.updated_at),
    };
  }

  if (process.env.DATABASE_ENGINE === 'sqlite' && process.env.NODE_ENV !== 'production') {
    return null;
  }

  try {
    const sb = await createClient();
    const { data } = await Promise.race([
      sb.from('application_prep_kits').select('*').eq('user_id', userId).eq('job_id', jobId).maybeSingle(),
      new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), 1200)),
    ]);
    if (data) {
      return {
        user_id: String(data.user_id),
        job_id: String(data.job_id),
        kit_json: data.kit_json || null,
        checklist_json: { ...DEFAULT_CHECKLIST, ...(data.checklist_json || {}) },
        tracker_status: (data.tracker_status as TrackerStatus) || 'Saved',
        cover_letter: String(data.cover_letter || ''),
        updated_at: String(data.updated_at),
      };
    }
  } catch {
    // ignore
  }

  return null;
}

export async function upsertPrepRecord(params: {
  userId: string;
  jobId: string;
  kitJson?: Record<string, any> | null;
  checklistJson?: ChecklistState;
  trackerStatus?: TrackerStatus;
  coverLetter?: string;
}): Promise<StoredPrepRecord> {
  ensureJobTables();
  const existing = await getPrepRecord(params.userId, params.jobId);
  const now = new Date().toISOString();
  const next: StoredPrepRecord = {
    user_id: params.userId,
    job_id: params.jobId,
    kit_json: params.kitJson !== undefined ? params.kitJson : existing?.kit_json ?? null,
    checklist_json: params.checklistJson ?? existing?.checklist_json ?? DEFAULT_CHECKLIST,
    tracker_status: params.trackerStatus ?? existing?.tracker_status ?? 'Saved',
    cover_letter: params.coverLetter !== undefined ? params.coverLetter : existing?.cover_letter ?? '',
    updated_at: now,
  };

  const db = getSqliteDb();
  db.prepare(`
    INSERT INTO application_prep_kits_local (
      user_id, job_id, kit_json, checklist_json, tracker_status, cover_letter, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, job_id) DO UPDATE SET
      kit_json = excluded.kit_json,
      checklist_json = excluded.checklist_json,
      tracker_status = excluded.tracker_status,
      cover_letter = excluded.cover_letter,
      updated_at = excluded.updated_at
  `).run(
    next.user_id,
    next.job_id,
    next.kit_json ? JSON.stringify(next.kit_json) : null,
    JSON.stringify(next.checklist_json),
    next.tracker_status,
    next.cover_letter,
    next.updated_at
  );

  try {
    const sb = await createClient();
    await Promise.race([
      sb.from('application_prep_kits').upsert(
        {
          user_id: next.user_id,
          job_id: next.job_id,
          kit_json: next.kit_json || {},
          checklist_json: next.checklist_json,
          tracker_status: next.tracker_status,
          cover_letter: next.cover_letter,
          updated_at: next.updated_at,
        },
        { onConflict: 'user_id,job_id' }
      ),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch {
    // non-blocking when Supabase schema is pending or offline
  }

  return next;
}
