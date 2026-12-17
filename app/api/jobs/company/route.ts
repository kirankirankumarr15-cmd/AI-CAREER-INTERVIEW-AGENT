import { NextRequest, NextResponse } from 'next/server';
import { TOP_COMPANIES } from '@/lib/jobs/topCompanies';

export const dynamic = 'force-dynamic';

const companyCache = new Map<string, { jobs: any[]; fetchedAt: number }>();
const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyName = (searchParams.get('company') || '').trim();
    const role = (searchParams.get('role') || 'Software Developer').trim();

    if (!companyName) {
      return NextResponse.json({ error: 'company is required' }, { status: 400 });
    }

    const companyMeta = TOP_COMPANIES.find(
      (c) => c.name.toLowerCase() === companyName.toLowerCase()
    );
    const careersUrl = companyMeta?.careersUrl || `https://www.google.com/search?q=${encodeURIComponent(companyName + ' careers India')}`;

    const cacheKey = `${companyName.toLowerCase()}:${role.toLowerCase()}`;
    const cached = companyCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < TWELVE_HOURS_MS) {
      return NextResponse.json({
        company: companyName,
        jobs: cached.jobs,
        careersUrl,
        source: cached.jobs.length > 0 ? 'jsearch_cached' : 'careers_fallback',
      });
    }

    const rapidKey = process.env.RAPIDAPI_KEY;
    let jobs: any[] = [];

    if (rapidKey) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        const q = `${companyName} ${role} India fresher`;
        const res = await fetch(
          `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(q)}&num_pages=1`,
          {
            headers: {
              'X-RapidAPI-Key': rapidKey,
              'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
            },
            signal: ctrl.signal,
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data?.data) ? data.data : [];
          jobs = items
            .filter((item: any) =>
              (item.employer_name || '').toLowerCase().includes(companyName.toLowerCase())
            )
            .slice(0, 12)
            .map((item: any) => ({
              id: `jsearch_${item.job_id || Math.random().toString(36).slice(2)}`,
              company: item.employer_name || companyName,
              title: item.job_title || role,
              location: [item.job_city, item.job_country].filter(Boolean).join(', ') || 'India',
              workMode: item.job_is_remote ? 'Remote' : 'Onsite',
              source: 'JSearch (RapidAPI)',
              applyUrl: item.job_apply_link || careersUrl,
              description: item.job_description || '',
              requiredSkills: [],
            }));
        }
      } catch (err) {
        console.warn('[/api/jobs/company] JSearch fetch warning:', err);
      }
    }

    companyCache.set(cacheKey, { jobs, fetchedAt: Date.now() });

    return NextResponse.json({
      company: companyName,
      jobs,
      careersUrl,
      source: jobs.length > 0 ? 'jsearch' : 'careers_fallback',
    });
  } catch (err) {
    console.error('[/api/jobs/company] Error:', err);
    return NextResponse.json({ error: 'Failed to load company openings' }, { status: 500 });
  }
}
