import { redirect } from 'next/navigation';
import AdminShell from './AdminShell';
import { getAdminContext } from '@/lib/admin/context';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const result = await getAdminContext();
  if (!result.context) {
    redirect(result.error.reason === 'unauthenticated' ? '/login' : '/dashboard');
  }
  if (!result.context.permissions['analytics.read']) {
    redirect('/dashboard');
  }

  return <AdminShell>{children}</AdminShell>;
}
