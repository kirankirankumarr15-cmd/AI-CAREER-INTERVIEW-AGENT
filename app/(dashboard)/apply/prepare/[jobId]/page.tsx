import { notFound } from 'next/navigation';
import { resolveVaultUser } from '@/lib/vault/resolveUser';
import { localVaultStore } from '@/lib/vault/localVaultStore';
import {
  getJobListingById,
  getPrepRecord,
  DEFAULT_CHECKLIST,
} from '@/lib/jobs/jobListingsStore';
import { ApplyPrepareWorkspace } from '@/components/jobs/ApplyPrepareWorkspace';

export const dynamic = 'force-dynamic';

export default async function ApplyPreparePage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  const decodedId = decodeURIComponent(String(jobId || '')).trim();
  const job = await getJobListingById(decodedId);

  if (!job) {
    notFound();
  }

  const resolved = await resolveVaultUser();
  let primaryResume: { id: string; name: string; isPrimary: boolean } | null = null;
  let prep = null;

  if (resolved.user) {
    prep = await getPrepRecord(resolved.user.id, job.id);

    if (resolved.mode === 'local') {
      const doc = localVaultStore.getPrimaryResume(resolved.user.id);
      if (doc) {
        primaryResume = { id: doc.id, name: doc.name, isPrimary: doc.is_primary };
      }
    } else {
      try {
        const { data } = await resolved.supabase
          .from('documents')
          .select('id, name, is_primary')
          .eq('user_id', resolved.user.id)
          .eq('type', 'resume')
          .order('is_primary', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(1);
        const row = data?.[0];
        if (row) {
          primaryResume = {
            id: String(row.id),
            name: String(row.name || 'Resume'),
            isPrimary: Boolean(row.is_primary),
          };
        }
      } catch {
        // non-fatal resume metadata check
      }
    }
  }

  return (
    <ApplyPrepareWorkspace
      job={job}
      initialPrimaryResume={primaryResume}
      initialKit={(prep?.kit_json as any) || null}
      initialChecklist={prep?.checklist_json || DEFAULT_CHECKLIST}
      initialTrackerStatus={prep?.tracker_status || 'Saved'}
      initialCoverLetter={prep?.cover_letter || ''}
    />
  );
}
