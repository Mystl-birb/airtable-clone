import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/session';
import { BaseFrame } from '@/components/base/BaseFrame';

// /base/{id}: the base page. A layout (not just a page) because the rail and the top bar stay the same while
// later lessons add pages under it. Next 16: params is a Promise, so it is awaited.
// Same login check as the (app) layout: no user → the login page.
export default async function BaseLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ baseId: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const { baseId } = await params;
  return (
    <BaseFrame baseId={baseId} user={user}>
      {children}
    </BaseFrame>
  );
}