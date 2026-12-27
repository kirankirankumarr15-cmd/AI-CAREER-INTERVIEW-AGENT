export interface PreparableJob {
  id: string;
  company: string;
  title: string;
  applyUrl?: string;
  location?: string;
  source?: string;
  description?: string;
  requiredSkills?: string[];
  match?: { explanation?: string; whyMatches?: string };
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

  // Navigate immediately (<1s perceived latency) while recording the application in background
  router.push(`/apply/prepare/${encodeURIComponent(job.id)}`);

  void fetch('/api/applications', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'prepare',
      jobId: job.id,
      company: job.company,
      jobTitle: job.title,
      applyUrl: job.applyUrl || '',
      source: job.source || 'Apply for Jobs',
      idempotencyKey: `prepare:${job.id}:${status}`,
      status,
      autonomyMode,
      notes: job.match?.whyMatches || job.match?.explanation || `Prepared from ${job.source || 'Job Feed'}`,
    }),
  }).catch((err: unknown) => {
    onError?.(err instanceof Error ? err.message : 'Failed to prepare application');
  });
}
