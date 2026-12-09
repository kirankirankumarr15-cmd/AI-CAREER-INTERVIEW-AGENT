import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth/serverAuth';
import { discoverRealJobs, JOB_SOURCES_REGISTRY } from '@/lib/placement/jobDiscovery';
import { evaluateJobMatch } from '@/lib/placement/jobMatcher';
import { placementStore } from '@/lib/placement/placementStore';

export async function GET() {
  const jobs = placementStore.listActiveJobs(120);
  return NextResponse.json({
    jobs,
    sources: JOB_SOURCES_REGISTRY,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const authUser = await getAuthenticatedUser();
    const userId = authUser?.id || 'student-demo';

    const discovery = await discoverRealJobs({
      query: typeof body.query === 'string' ? body.query : '',
      locations: Array.isArray(body.locations) ? body.locations : [],
      maxResults: typeof body.maxResults === 'number' ? body.maxResults : 60,
    });

    if (discovery.jobs.length > 0) {
      placementStore.upsertJobListings(discovery.jobs);
    }

    const studentProfile = {
      fullName: body.student?.fullName || authUser?.fullName || 'Student',
      cgpa: typeof body.student?.cgpa === 'number' ? body.student.cgpa : undefined,
      graduationYear: typeof body.student?.graduationYear === 'number' ? body.student.graduationYear : undefined,
      backlogs: typeof body.student?.backlogs === 'number' ? body.student.backlogs : 0,
      skills: Array.isArray(body.student?.skills) ? body.student.skills : [],
      preferredLocations: Array.isArray(body.student?.preferredLocations) ? body.student.preferredLocations : [],
      targetRoles: Array.isArray(body.student?.targetRoles) ? body.student.targetRoles : [],
      projectsCount: typeof body.student?.projectsCount === 'number' ? body.student.projectsCount : 0,
      internshipsCount: typeof body.student?.internshipsCount === 'number' ? body.student.internshipsCount : 0,
    };

    const matchedJobs = discovery.jobs.map((job) => {
      const match = evaluateJobMatch(job, studentProfile);
      placementStore.saveJobMatch({
        userId,
        jobId: job.id,
        eligibilityStatus: match.eligibilityStatus,
        matchCategory: match.matchCategory,
        skillsMatchPct: match.skillsMatchPct,
        resumeMatchPct: match.resumeMatchPct,
        relevanceScore: match.relevanceScore,
        missingSkills: match.missingSkills,
        explanation: match.explanation,
      });
      return { ...job, match };
    });

    matchedJobs.sort((a, b) => b.match.relevanceScore - a.match.relevanceScore);

    return NextResponse.json({
      ok: true,
      jobs: matchedJobs,
      sourcesChecked: discovery.sourcesChecked,
      sourcesRegistry: JOB_SOURCES_REGISTRY,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Job discovery failed' }, { status: 500 });
  }
}
