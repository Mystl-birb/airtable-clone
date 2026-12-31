import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { AppShell } from '@/components/home/AppShell';

// Every logged-in page sits in this route group: one login check here instead of in every page.
// No user (no cookie, expired, or deleted) → the login page.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <AppShell user={user}>{children}</AppShell>;
}