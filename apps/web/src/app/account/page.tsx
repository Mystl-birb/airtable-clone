import { getCurrentUser } from '@/lib/session';
import { AccountOverview } from '@/components/account/AccountOverview';

export const metadata = { title: 'Account overview' }; // the tab title (ours: airtable.com's wasn't captured)

export default async function AccountPage() {
  // cache() in getCurrentUser: the layout already asked during this render, so this costs no second API call
  const user = await getCurrentUser();
  if (!user) return null; // the layout has already sent you to /login
  return <AccountOverview user={user} />;
}