import { NextRequest, NextResponse } from 'next/server';
import { TOP_COMPANIES } from '@/lib/jobs/topCompanies';
import { fetchJSearchJobs } from '@/lib/jobs/jsearch';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const companyName = (searchParams.get('company') || '').trim();
    const role = (searchParams.get('role') || 'Software Developer').trim();
    const cursor = searchParams.get('cursor')?.trim() || null;

    if (!companyName) {
      return NextResponse.json({ error: 'Company name is required.' }, { status: 400 });
    }

    const companyMeta = TOP_COMPANIES.find(
      (c) => c.name.toLowerCase() === companyName.toLowerCase()
    );

    const query = `${companyName} ${role} jobs in India`;
    const result = await fetchJSearchJobs({
      query,
      country: 'in',
      numPages: 1,
      cursor,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.error,
          provider: result.provider,
          careersUrl: companyMeta?.careersUrl || null,
        },
        { status: result.status >= 400 ? result.status : 502 }
      );
    }

    const target = companyName.toLowerCase();
    const matchedJobs = result.jobs.filter((j) => {
      const emp = j.company.toLowerCase();
      return emp.includes(target) || target.includes(emp);
    });

    return NextResponse.json({
      company: companyName,
      careersUrl: companyMeta?.careersUrl || null,
      jobs: matchedJobs,
      cursor: result.cursor,
      provider: result.provider,
      cached: result.cached,
      source: `jsearch_${result.provider}`,
    });
  } catch (err) {
    console.error('[/api/jobs/company] Error:', err);
    return NextResponse.json(
      { error: 'Failed to fetch company openings. Please retry.' },
      { status: 500 }
    );
  }
}
