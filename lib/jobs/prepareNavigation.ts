export interface PreparableJob {
  id: string;
  company: string;
  title: string;
  applyUrl?: string;
  location?: string;
  source?: string;
  description?: string;
  requiredSkills?: string[];
  match?: { explanation?: string };
}

export async function prepareAndOpenJob(params: {
  job: PreparableJob;
  router: { push: (href: string) => void };
  autonomyMode?: string;
  status?: string;
  onError?: (msg: string) => void;
}): Promise<void> {
  const { job, router, autonomyMode = 'assisted', status = 'Prepared', onError } = params;
  if (!job?.id) {
    onError?.('Invalid job selected.');
    return;
  }

  try {
    try {
      sessionStorage.setItem(`prepare_job_${job.id}`, JSON.stringify(job));
    } catch {
      // Ignore storage quota errors
    }

    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'prepare',
        jobId: job.id,
        company: job.company,
        jobTitle: job.title,
        applyUrl: job.applyUrl || '',
        status,
        autonomyMode,
        notes: job.match?.explanation || `Prepared from ${job.source || 'Job Feed'}`,
      }),
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to prepare application');
    }

    router.push(`/applications/prepare/${encodeURIComponent(job.id)}`);
  } catch (err: unknown) {
    onError?.(err instanceof Error ? err.message : 'Failed to prepare application');
  }
}
