import 'server-only';

export interface JobSourceStatus {
  id: string;
  name: string;
  sourceType: 'rapidapi_jsearch' | 'greenhouse' | 'lever' | 'remotive' | 'arbeitnow' | 'portal_restricted';
  apiAvailable: boolean;
  automationPermitted: boolean;
  notes: string;
}

export const JOB_SOURCES_REGISTRY: JobSourceStatus[] = [
  {
    id: 'src-rapidapi-jsearch',
    name: 'RapidAPI JSearch (Live Job Aggregator)',
    sourceType: 'rapidapi_jsearch',
    apiAvailable: Boolean(process.env.RAPIDAPI_KEY),
    automationPermitted: false,
    notes: 'Authorized RapidAPI job search feed covering India & global fresher/SDE roles; links to official apply URLs.',
  },
  {
    id: 'src-greenhouse',
    name: 'Greenhouse Public Job Boards API',
    sourceType: 'greenhouse',
    apiAvailable: true,
    automationPermitted: false,
    notes: 'Public unauthenticated JSON job feed; applications submitted via official Greenhouse URL (or candidate-assisted browser).',
  },
  {
    id: 'src-lever',
    name: 'Lever Public Postings API',
    sourceType: 'lever',
    apiAvailable: true,
    automationPermitted: false,
    notes: 'Public unauthenticated JSON job feed; applications link to official Lever posting.',
  },
  {
    id: 'src-remotive',
    name: 'Remotive Public Remote Jobs API',
    sourceType: 'remotive',
    apiAvailable: true,
    automationPermitted: false,
    notes: 'Public software-dev & data remote jobs API.',
  },
  {
    id: 'src-arbeitnow',
    name: 'Arbeitnow Public Job Board API',
    sourceType: 'arbeitnow',
    apiAvailable: true,
    automationPermitted: false,
    notes: 'Public JSON job board API for software engineering roles.',
  },
  {
    id: 'src-portals-restricted',
    name: 'LinkedIn / Naukri / Indeed / Internshala',
    sourceType: 'portal_restricted',
    apiAvailable: false,
    automationPermitted: false,
    notes: 'Requires official partner API or user login/CAPTCHA; PRISM never scrapes or bypasses authentication/CAPTCHA.',
  },
];

export interface DiscoveredJob {
  id: string;
  title: string;
  company: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequirement: string;
  educationRequirement: string;
  cgpaMin: number | null;
  backlogsAllowed: boolean | null;
  salary?: string;
  location: string;
  workMode: 'remote' | 'hybrid' | 'onsite';
  applicationDeadline: string | null;
  postedAt: string;
  applyUrl: string;
  source: string;
  applicationMethod: 'api' | 'browser_assisted' | 'manual_external';
  status: 'active' | 'expired';
}

const KNOWN_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Express', 'Python', 'Django', 'Flask',
  'Java', 'Spring Boot', 'C++', 'C#', 'Go', 'SQL', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis',
  'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Git', 'REST API', 'GraphQL', 'HTML', 'CSS',
  'Tailwind', 'Machine Learning', 'Data Analysis', 'Pandas', 'PyTorch', 'TensorFlow', 'QA', 'Testing',
  'Selenium', 'Playwright', 'CI/CD', 'Linux', 'Microservices', 'DSA',
];

export function extractSkillsFromText(text: string): string[] {
  const lower = (text || '').toLowerCase();
  const found: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(lower)) {
      found.push(skill);
    }
  }
  return Array.from(new Set(found)).slice(0, 12);
}

function stripHtml(html: string): string {
  return (html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferWorkMode(location: string, text: string): 'remote' | 'hybrid' | 'onsite' {
  const hay = `${location} ${text}`.toLowerCase();
  if (hay.includes('remote')) return 'remote';
  if (hay.includes('hybrid')) return 'hybrid';
  return 'onsite';
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'PRISM-Placement-Agent/1.0' },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

const GREENHOUSE_BOARDS = ['stripe', 'figma', 'cloudflare', 'databricks', 'gitlab', 'postman'];
const LEVER_BOARDS = ['atlassian', 'plaid', 'netflix'];

export async function discoverRealJobs(options?: {
  query?: string;
  locations?: string[];
  maxResults?: number;
}): Promise<{
  jobs: DiscoveredJob[];
  sourcesChecked: Array<{ source: string; fetched: number; status: 'ok' | 'unavailable' }>;
}> {
  const maxResults = Math.max(5, Math.min(options?.maxResults ?? 60, 120));
  const query = (options?.query || '').toLowerCase();
  const locations = (options?.locations || []).map((l) => l.toLowerCase());

  const collected: DiscoveredJob[] = [];
  const sourcesChecked: Array<{ source: string; fetched: number; status: 'ok' | 'unavailable' }> = [];

  // 0. RapidAPI JSearch (Authorized Live Job Search API for India & Global roles)
  const rapidApiKey = process.env.RAPIDAPI_KEY;
  if (rapidApiKey) {
    const locHint = locations.length > 0 ? locations[0] : 'India';
    const jsearchQuery = `${options?.query || 'fresher software developer'} in ${locHint}`.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const jsRes = await fetch(
        `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(jsearchQuery)}&page=1&num_pages=2`,
        {
          headers: {
            'x-rapidapi-key': rapidApiKey,
            'x-rapidapi-host': 'jsearch.p.rapidapi.com',
          },
          signal: ctrl.signal,
        }
      );
      clearTimeout(timer);
      if (jsRes.ok) {
        const jsData = await jsRes.json();
        const items = Array.isArray(jsData?.data) ? jsData.data : [];
        for (const j of items) {
          const desc = stripHtml(j.job_description || '');
          const loc = [j.job_city, j.job_state, j.job_country].filter(Boolean).join(', ') || (j.job_is_remote ? 'Remote' : 'Unspecified');
          const salary =
            j.job_min_salary && j.job_max_salary
              ? `${j.job_salary_currency || ''} ${j.job_min_salary} - ${j.job_max_salary} / ${j.job_salary_period || 'year'}`.trim()
              : undefined;
          collected.push({
            id: `jsearch_${j.job_id || Math.random().toString(36).slice(2, 9)}`,
            title: String(j.job_title || 'Software Developer'),
            company: String(j.employer_name || 'Company'),
            description: desc.slice(0, 2500),
            requiredSkills: Array.isArray(j.job_required_skills) && j.job_required_skills.length > 0
              ? j.job_required_skills.slice(0, 10)
              : extractSkillsFromText(`${j.job_title} ${desc}`),
            preferredSkills: [],
            experienceRequirement: j.job_required_experience?.required_experience_in_months
              ? `${Math.round(j.job_required_experience.required_experience_in_months / 12)} yrs`
              : 'See description',
            educationRequirement: 'See description',
            cgpaMin: null,
            backlogsAllowed: null,
            salary,
            location: loc,
            workMode: j.job_is_remote ? 'remote' : inferWorkMode(loc, desc),
            applicationDeadline: j.job_offer_expiration_datetime_utc || null,
            postedAt: j.job_posted_at_datetime_utc || new Date().toISOString(),
            applyUrl: String(j.job_apply_link || ''),
            source: `RapidAPI JSearch (${j.job_publisher || 'Feed'})`,
            applicationMethod: 'manual_external',
            status: 'active',
          });
        }
        sourcesChecked.push({ source: 'RapidAPI JSearch', fetched: items.length, status: 'ok' });
      } else {
        sourcesChecked.push({ source: 'RapidAPI JSearch', fetched: 0, status: 'unavailable' });
      }
    } catch {
      clearTimeout(timer);
      sourcesChecked.push({ source: 'RapidAPI JSearch', fetched: 0, status: 'unavailable' });
    }
  }

  // 0b. Serper Google Search API (Discovers public Greenhouse/Lever/Career job postings)
  const serperKey = process.env.SERPER_API_KEY;
  if (serperKey) {
    const locHint = locations.length > 0 ? locations.join(' OR ') : 'Bangalore Hyderabad Pune Remote';
    const q = `${options?.query || 'fresher software developer'} (${locHint}) (site:boards.greenhouse.io OR site:jobs.lever.co OR site:jobs.ashbyhq.com)`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const sRes = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q, num: 15 }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (sRes.ok) {
        const sData = await sRes.json();
        const organic = Array.isArray(sData?.organic) ? sData.organic : [];
        for (const o of organic) {
          const url = String(o.link || '');
          if (!url) continue;
          const titleRaw = String(o.title || 'Software Developer');
          const parts = titleRaw.split(/\s+[-|@]\s+/);
          const title = parts[0] || titleRaw;
          const company = parts[1] || new URL(url).hostname.replace(/^boards\.|^jobs\./, '').split('.')[0] || 'Company';
          const snippet = String(o.snippet || titleRaw);
          collected.push({
            id: `serper_${Buffer.from(url).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 14)}`,
            title,
            company,
            description: snippet,
            requiredSkills: extractSkillsFromText(`${title} ${snippet}`),
            preferredSkills: [],
            experienceRequirement: /fresher|intern|new grad|entry|0-1|0-2/i.test(`${title} ${snippet}`) ? 'Fresher / Entry' : 'See posting',
            educationRequirement: 'See posting',
            cgpaMin: null,
            backlogsAllowed: null,
            location: locHint,
            workMode: inferWorkMode(locHint, snippet),
            applicationDeadline: null,
            postedAt: new Date().toISOString(),
            applyUrl: url,
            source: 'Serper Public Job Search',
            applicationMethod: 'manual_external',
            status: 'active',
          });
        }
        sourcesChecked.push({ source: 'Serper Public Job Search', fetched: organic.length, status: 'ok' });
      } else {
        sourcesChecked.push({ source: 'Serper Public Job Search', fetched: 0, status: 'unavailable' });
      }
    } catch {
      clearTimeout(timer);
      sourcesChecked.push({ source: 'Serper Public Job Search', fetched: 0, status: 'unavailable' });
    }
  }

  // 1. Remotive Public Software Dev Feed
  const remotive = await fetchJsonWithTimeout('https://remotive.com/api/remote-jobs?category=software-dev&limit=35');
  if (remotive && Array.isArray(remotive.jobs)) {
    let count = 0;
    for (const j of remotive.jobs) {
      const desc = stripHtml(j.description || '');
      collected.push({
        id: `remotive_${j.id}`,
        title: String(j.title || 'Software Developer'),
        company: String(j.company_name || 'Company'),
        description: desc.slice(0, 2500),
        requiredSkills: extractSkillsFromText(`${j.title} ${desc}`),
        preferredSkills: Array.isArray(j.tags) ? j.tags.slice(0, 5) : [],
        experienceRequirement: desc.toLowerCase().includes('intern') ? 'Internship / Fresher' : 'Not specified',
        educationRequirement: 'Bachelor / Engineering (or equivalent)',
        cgpaMin: null,
        backlogsAllowed: null,
        salary: j.salary || undefined,
        location: String(j.candidate_required_location || 'Remote'),
        workMode: 'remote',
        applicationDeadline: null,
        postedAt: j.publication_date || new Date().toISOString(),
        applyUrl: String(j.url || ''),
        source: 'Remotive Public API',
        applicationMethod: 'manual_external',
        status: 'active',
      });
      count += 1;
    }
    sourcesChecked.push({ source: 'Remotive Public API', fetched: count, status: 'ok' });
  } else {
    sourcesChecked.push({ source: 'Remotive Public API', fetched: 0, status: 'unavailable' });
  }

  // 2. Arbeitnow Public Job Board API
  const arbeitnow = await fetchJsonWithTimeout('https://www.arbeitnow.com/api/job-board-api');
  if (arbeitnow && Array.isArray(arbeitnow.data)) {
    let count = 0;
    for (const j of arbeitnow.data.slice(0, 35)) {
      const desc = stripHtml(j.description || '');
      collected.push({
        id: `arbeitnow_${j.slug || Math.random().toString(36).slice(2, 9)}`,
        title: String(j.title || 'Software Engineer'),
        company: String(j.company_name || 'Company'),
        description: desc.slice(0, 2500),
        requiredSkills: extractSkillsFromText(`${j.title} ${desc}`),
        preferredSkills: Array.isArray(j.tags) ? j.tags.slice(0, 5) : [],
        experienceRequirement: desc.toLowerCase().includes('junior') || desc.toLowerCase().includes('fresher') ? '0-2 years / Fresher' : 'Not specified',
        educationRequirement: 'Not specified',
        cgpaMin: null,
        backlogsAllowed: null,
        location: String(j.location || (j.remote ? 'Remote' : 'Unspecified')),
        workMode: j.remote ? 'remote' : inferWorkMode(String(j.location || ''), desc),
        applicationDeadline: null,
        postedAt: j.created_at ? new Date(Number(j.created_at) * 1000).toISOString() : new Date().toISOString(),
        applyUrl: String(j.url || ''),
        source: 'Arbeitnow Public API',
        applicationMethod: 'manual_external',
        status: 'active',
      });
      count += 1;
    }
    sourcesChecked.push({ source: 'Arbeitnow Public API', fetched: count, status: 'ok' });
  } else {
    sourcesChecked.push({ source: 'Arbeitnow Public API', fetched: 0, status: 'unavailable' });
  }

  // 3. Greenhouse Public Job Boards API (parallel)
  const ghResults = await Promise.all(
    GREENHOUSE_BOARDS.map(async (board) => {
      const data = await fetchJsonWithTimeout(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`, 7000);
      return { board, data };
    })
  );
  for (const { board, data } of ghResults) {
    if (data && Array.isArray(data.jobs)) {
      let count = 0;
      for (const j of data.jobs.slice(0, 15)) {
        const desc = stripHtml(j.content || '');
        const loc = String(j.location?.name || 'Global');
        collected.push({
          id: `gh_${board}_${j.id}`,
          title: String(j.title || 'Engineer'),
          company: board.charAt(0).toUpperCase() + board.slice(1),
          description: desc.slice(0, 2500) || String(j.title),
          requiredSkills: extractSkillsFromText(`${j.title} ${desc}`),
          preferredSkills: [],
          experienceRequirement: /intern|new grad|early career|entry|fresher|junior/i.test(String(j.title))
            ? 'Early Career / Fresher'
            : 'See job description',
          educationRequirement: 'Bachelor in CS/Engineering or equivalent',
          cgpaMin: null,
          backlogsAllowed: null,
          location: loc,
          workMode: inferWorkMode(loc, desc),
          applicationDeadline: null,
          postedAt: j.updated_at || new Date().toISOString(),
          applyUrl: String(j.absolute_url || ''),
          source: `Greenhouse (${board})`,
          applicationMethod: 'manual_external',
          status: 'active',
        });
        count += 1;
      }
      sourcesChecked.push({ source: `Greenhouse (${board})`, fetched: count, status: 'ok' });
    } else {
      sourcesChecked.push({ source: `Greenhouse (${board})`, fetched: 0, status: 'unavailable' });
    }
  }

  // 4. Lever Public Postings API (parallel)
  const leverResults = await Promise.all(
    LEVER_BOARDS.map(async (board) => {
      const data = await fetchJsonWithTimeout(`https://api.lever.co/v0/postings/${board}?mode=json`, 7000);
      return { board, data };
    })
  );
  for (const { board, data } of leverResults) {
    if (Array.isArray(data)) {
      let count = 0;
      for (const j of data.slice(0, 15)) {
        const desc = stripHtml(j.descriptionPlain || j.description || '');
        const loc = String(j.categories?.location || 'Global');
        collected.push({
          id: `lever_${board}_${j.id}`,
          title: String(j.text || 'Engineer'),
          company: board.charAt(0).toUpperCase() + board.slice(1),
          description: desc.slice(0, 2500) || String(j.text),
          requiredSkills: extractSkillsFromText(`${j.text} ${desc}`),
          preferredSkills: [],
          experienceRequirement: /intern|new grad|associate|junior|entry/i.test(String(j.text))
            ? 'Early Career / Entry'
            : 'See job description',
          educationRequirement: 'See job description',
          cgpaMin: null,
          backlogsAllowed: null,
          location: loc,
          workMode: inferWorkMode(loc, desc),
          applicationDeadline: null,
          postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : new Date().toISOString(),
          applyUrl: String(j.hostedUrl || j.applyUrl || ''),
          source: `Lever (${board})`,
          applicationMethod: 'manual_external',
          status: 'active',
        });
        count += 1;
      }
      sourcesChecked.push({ source: `Lever (${board})`, fetched: count, status: 'ok' });
    } else {
      sourcesChecked.push({ source: `Lever (${board})`, fetched: 0, status: 'unavailable' });
    }
  }

  // Deduplicate by applyUrl + title + company
  const seen = new Set<string>();
  const deduped = collected.filter((j) => {
    if (!j.applyUrl) return false;
    const key = `${j.company.toLowerCase()}|${j.title.toLowerCase()}|${j.applyUrl.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Score by query & location preference if provided (keep all if filter is broad)
  const scored = deduped.map((j) => {
    let boost = 0;
    const hay = `${j.title} ${j.description} ${j.requiredSkills.join(' ')}`.toLowerCase();
    if (query) {
      const terms = query.split(/\s+/).filter((t) => t.length > 2);
      for (const t of terms) {
        if (hay.includes(t)) boost += 2;
      }
    }
    if (locations.length > 0) {
      const locLower = j.location.toLowerCase();
      if (locations.some((l) => locLower.includes(l) || (l === 'remote' && j.workMode === 'remote'))) {
        boost += 3;
      }
    }
    return { job: j, boost };
  });

  scored.sort((a, b) => b.boost - a.boost);
  return {
    jobs: scored.slice(0, maxResults).map((s) => s.job),
    sourcesChecked,
  };
}
