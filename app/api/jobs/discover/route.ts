import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { discoverRealJobs, JOB_SOURCES_REGISTRY } from '@/lib/placement/jobDiscovery';
import { evaluateJobMatch } from '@/lib/placement/jobMatcher';
import { placementStore } from '@/lib/placement/placementStore';
import {
  getRoleKeywordsForTarget,
  listActiveNormalizedJobs,
  upsertNormalizedJobListings,
} from '@/lib/jobs/jobListingsStore';
import { filterAndRankByTargetRole } from '@/lib/jobs/relevance';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const targetRole = (searchParams.get('targetRole') || '').trim();
  const locationFilter = (searchParams.get('locationFilter') || 'all') as 'all' | 'india' | 'remote';
  const hideSenior = searchParams.get('hideSenior') !== 'false';

  const stored = await listActiveNormalizedJobs(150);

  if (!targetRole) {
    return NextResponse.json({
      jobs: stored.map((j) => ({
        id: j.id,
        source: j.source,
        sourceJobId: j.source_job_id,
        title: j.title,
        company: j.company,
        location: j.location,
        remote: j.remote,
        workMode: j.work_mode,
        description: j.description,
        applyUrl: j.apply_url,
        companyLogo: j.company_logo,
        requiredSkills: j.required_skills,
        salary: j.salary,
        postedAt: j.posted_at,
      })),
      sources: JOB_SOURCES_REGISTRY,
    });
  }

  const roleRule = await getRoleKeywordsForTarget(targetRole);
  const raw = stored.map((j) => ({
    id: j.id,
    source: j.source,
    title: j.title,
    company: j.company,
    location: j.location,
    remote: j.remote,
    workMode: j.work_mode,
    description: j.description,
    applyUrl: j.apply_url,
    companyLogo: j.company_logo,
    requiredSkills: j.required_skills,
    salary: j.salary,
    postedAt: j.posted_at,
  }));

  const ranked = filterAndRankByTargetRole(raw, {
    targetRole,
    roleRule,
    hideSenior,
    locationFilter,
  });

  return NextResponse.json({
    targetRole,
    jobs: ranked.jobs,
    fewMatches: ranked.fewMatches,
    nearbyRoles: ranked.nearbyRoles,
    sources: JOB_SOURCES_REGISTRY,
  });
}

const recentSearchAudit = new Map<string, number>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || null;

    const targetRole = String(
      body.targetRole ||
        body.query ||
        (Array.isArray(body.student?.targetRoles) ? body.student.targetRoles[0] : '') ||
        'Software Developer (SDE)'
    ).trim();

    const roleRule = await getRoleKeywordsForTarget(targetRole);
    const locationFilter = (body.locationFilter || 'all') as 'all' | 'india' | 'remote';
    const hideSenior = body.hideSenior !== false;

    const discovery = await discoverRealJobs({
      query: targetRole,
      synonymQueries: roleRule.title_keywords,
      locations: Array.isArray(body.locations) ? body.locations : ['India', 'Remote'],
      maxResults: typeof body.maxResults === 'number' ? body.maxResults : 80,
    });

    const normalizedStored = await upsertNormalizedJobListings(
      discovery.jobs.map((j) => ({
        source: j.source,
        source_job_id: j.id,
        title: j.title,
        company: j.company,
        location: j.location,
        remote: j.workMode === 'remote',
        work_mode: j.workMode,
        description: j.description,
        apply_url: j.applyUrl,
        required_skills: j.requiredSkills,
        salary: j.salary,
        posted_at: j.postedAt,
      }))
    );

    if (discovery.jobs.length > 0) {
      placementStore.upsertJobListings(
        discovery.jobs.map((j, idx) => ({
          ...j,
          id: normalizedStored[idx]?.id || j.id,
        }))
      );
    }

    const studentSkills = Array.isArray(body.student?.skills) ? body.student.skills : [];
    const studentProfile = {
      fullName: body.student?.fullName || authUser?.fullName || 'Student',
      cgpa: typeof body.student?.cgpa === 'number' ? body.student.cgpa : undefined,
      graduationYear: typeof body.student?.graduationYear === 'number' ? body.student.graduationYear : undefined,
      backlogs: typeof body.student?.backlogs === 'number' ? body.student.backlogs : 0,
      skills: studentSkills,
      preferredLocations: Array.isArray(body.student?.preferredLocations) ? body.student.preferredLocations : [],
      targetRoles: [targetRole],
      projectsCount: typeof body.student?.projectsCount === 'number' ? body.student.projectsCount : 0,
      internshipsCount: typeof body.student?.internshipsCount === 'number' ? body.student.internshipsCount : 0,
    };

    const ranked = filterAndRankByTargetRole(
      normalizedStored.map((s) => ({
        id: s.id,
        source: s.source,
        title: s.title,
        company: s.company,
        location: s.location,
        remote: s.remote,
        workMode: s.work_mode,
        postedAt: s.posted_at,
        applyUrl: s.apply_url,
        description: s.description,
        requiredSkills: s.required_skills,
        companyLogo: s.company_logo,
        salary: s.salary,
      })),
      {
        targetRole,
        roleRule,
        studentSkills,
        hideSenior,
        locationFilter,
      }
    );

    const jobsWithMatch = ranked.jobs.map((job) => {
      const match = evaluateJobMatch(
        {
          id: job.id,
          title: job.title,
          company: job.company,
          description: job.description || '',
          requiredSkills: job.requiredSkills || [],
          preferredSkills: [],
          experienceRequirement: 'See description',
          educationRequirement: 'See description',
          cgpaMin: null,
          backlogsAllowed: null,
          salary: job.salary,
          location: job.location,
          workMode: job.workMode || (job.remote ? 'remote' : 'onsite'),
          applicationDeadline: null,
          postedAt: job.postedAt || new Date().toISOString(),
          applyUrl: job.applyUrl || '',
          source: job.source,
          applicationMethod: 'manual_external',
          status: 'active',
        },
        studentProfile
      );
      return { ...job, match };
    });

    if (userId) {
      const dedupKey = `${userId}:${targetRole.toLowerCase()}`;
      const lastLogged = recentSearchAudit.get(dedupKey) || 0;
      if (Date.now() - lastLogged > 60_000) {
        recentSearchAudit.set(dedupKey, Date.now());
        placementStore.logAudit({
          userId,
          eventType: 'AGENT_JOB_SEARCH',
          entityType: 'agent',
          jobTitle: targetRole,
          metadata: {
            result: `Found ${jobsWithMatch.length} matching role(s) for ${targetRole}`,
            source: 'Job Discovery',
          },
        });
      }
    }

    return NextResponse.json({
      ok: true,
      targetRole,
      jobs: jobsWithMatch,
      fewMatches: ranked.fewMatches,
      nearbyRoles: ranked.nearbyRoles,
      sourcesChecked: discovery.sourcesChecked,
      sourcesRegistry: JOB_SOURCES_REGISTRY,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Job discovery failed' }, { status: 500 });
  }
}
