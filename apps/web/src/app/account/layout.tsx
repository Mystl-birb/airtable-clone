import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { AccountShell } from '@/components/account/AccountShell';

// Lesson 19b: /account has its own frame, not Home's sidebar (so it is NOT in the (app) route group).
// Same login check as (app)/layout.tsx: no user → the login page.
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <AccountShell user={user}>{children}</AccountShell>;
}