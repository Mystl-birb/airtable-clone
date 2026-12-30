import type { Metadata } from 'next';
import { DevLogin } from '../../../components/DevLogin';
import { SignupEmailStep } from '../../../components/SignupEmailStep';
import { SignupProfileStep } from '../../../components/SignupProfileStep';
import { looksLikeEmail } from '../../../lib/email';

// "(auth)" is a route group: not part of the URL, just keeps sign-up (and login in lesson 15) together.
// Outside (marketing), so there's no site header/footer, like airtable.com/signup.
export const metadata: Metadata = { title: 'Sign up - Airtable' }; // airtable.com's tab title

// A server component. Which step shows comes from the URL: /signup → step 1, /signup?email=… → step 2.
// So reload, Back and a shared link all land on the right step, with no extra state to keep in sync.
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>; // Next 15+: searchParams arrives as a Promise
}) {
  const { email } = await searchParams;
  const typed = typeof email === 'string' ? email.trim() : ''; // ?email=a&email=b would give an array: ignore it

  return (
    <main className="auth-page">
      <div className="auth-column">
        <div className="auth-logo">
          <img src="/auth/logo.svg" width={40} height={34} alt="Airtable" />
        </div>
        {looksLikeEmail(typed) ? <SignupProfileStep key={typed} email={typed} /> : <SignupEmailStep />}
        {/* Developer shortcut: `next dev`, or DEV_LOGIN=true on the web service (Railway). Read at request time: this
            page reads searchParams, so it is rendered per request, never at build time */}
        {(process.env.NODE_ENV === 'development' || process.env.DEV_LOGIN === 'true') && <DevLogin />}
      </div>
    </main>
  );
}