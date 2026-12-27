import 'server-only';

export type JSearchProvider = 'openwebninja' | 'rapidapi';

export interface JSearchJobItem {
  id: string;
  title: string;
  company: string;
  location: string;
  remote: boolean;
  employment_type: string;
  posted_at: string;
  apply_url: string;
  publisher: string;
  salary: string | null;
  snippet: string;
}

export interface JSearchResult {
  ok: true;
  jobs: JSearchJobItem[];
  cursor: string | null;
  provider: JSearchProvider;
  cached: boolean;
}

export interface JSearchError {
  ok: false;
  error: string;
  status: number;
  provider: JSearchProvider;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const cache = new Map<string, { data: JSearchResult; expiresAt: number }>();

export function resolveJSearchProvider(): JSearchProvider {
  const configured = process.env.JSEARCH_PROVIDER?.trim().toLowerCase();
  if (configured === 'openwebninja') return 'openwebninja';
  if (configured === 'rapidapi') return 'rapidapi';
  return process.env.JSEARCH_API_KEY ? 'openwebninja' : 'rapidapi';
}

export async function fetchJSearchJobs(params: {
  query: string;
  country?: string;
  numPages?: number;
  cursor?: string | null;
}): Promise<JSearchResult | JSearchError> {
  const provider = resolveJSearchProvider();
  const country = params.country || 'in';
  const numPages = params.numPages || 1;
  const cursor = params.cursor || null;

  const cacheKey = `${provider}:${params.query.toLowerCase()}:${country}:${numPages}:${cursor || ''}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return { ...hit.data, cached: true };
  }

  const baseUrl =
    provider === 'openwebninja'
      ? 'https://api.openwebninja.com/jsearch/search-v2'
      : 'https://jsearch.p.rapidapi.com/search-v2';

  const url = new URL(baseUrl);
  url.searchParams.set('query', params.query);
  url.searchParams.set('country', country);
  url.searchParams.set('num_pages', String(numPages));
  if (cursor) url.searchParams.set('cursor', cursor);

  const headers: Record<string, string> = {};
  if (provider === 'openwebninja') {
    const key = process.env.JSEARCH_API_KEY;
    if (!key) {
      return { ok: false, error: 'JSEARCH_API_KEY is not configured.', status: 503, provider };
    }
    headers['X-API-Key'] = key;
  } else {
    const key = process.env.RAPIDAPI_KEY;
    if (!key) {
      return { ok: false, error: 'RAPIDAPI_KEY is not configured.', status: 503, provider };
    }
    headers['X-RapidAPI-Key'] = key;
    headers['X-RapidAPI-Host'] = 'jsearch.p.rapidapi.com';
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(url.toString(), { headers, cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) {
      const msg =
        res.status === 401 || res.status === 403
          ? 'JSearch API authentication failed. Check your API key or subscription.'
          : res.status === 429
            ? 'JSearch API rate limit exceeded. Please try again shortly.'
            : `JSearch API request failed (${res.status}).`;
      return { ok: false, error: msg, status: res.status, provider };
    }

    const json = await res.json();
    const rawJobs = Array.isArray(json?.data?.jobs)
      ? json.data.jobs
      : Array.isArray(json?.data)
        ? json.data
        : [];
    const nextCursor = json?.data?.cursor ? String(json.data.cursor) : null;

    const jobs: JSearchJobItem[] = rawJobs
      .filter((item: Record<string, unknown>) => item && item.job_apply_link && item.job_title)
      .map((item: Record<string, unknown>) => {
        const city = String(item.job_city || '').trim();
        const countryCode = String(item.job_country || '').trim();
        const location = [city, countryCode].filter(Boolean).join(', ') || (item.job_is_remote ? 'Remote' : 'India');
        const minSal = item.job_min_salary;
        const maxSal = item.job_max_salary;
        const currency = String(item.job_salary_currency || '');
        const salary =
          minSal && maxSal
            ? `${currency} ${minSal} - ${maxSal}`.trim()
            : minSal
              ? `${currency} ${minSal}+`.trim()
              : null;

        return {
          id: String(item.job_id || `${item.employer_name}-${item.job_title}`),
          title: String(item.job_title || '').trim(),
          company: String(item.employer_name || '').trim(),
          location,
          remote: Boolean(item.job_is_remote) || /remote/i.test(location),
          employment_type: String(item.job_employment_type || 'Full-time'),
          posted_at: String(item.job_posted_at_datetime_utc || ''),
          apply_url: String(item.job_apply_link || '').trim(),
          publisher: String(item.job_publisher || '').trim() || 'Verified Job Board',
          salary,
          snippet: String(item.job_description || '').replace(/\s+/g, ' ').trim().slice(0, 260),
        };
      });

    const result: JSearchResult = {
      ok: true,
      jobs,
      cursor: nextCursor,
      provider,
      cached: false,
    };

    cache.set(cacheKey, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
    return result;
  } catch {
    return {
      ok: false,
      error: 'Unable to reach JSearch API. Please check your connection and retry.',
      status: 502,
      provider,
    };
  }
}
