import type { Metadata } from 'next';
import { DevLogin } from '../../../components/DevLogin';
import { LoginEmailStep } from '../../../components/LoginEmailStep';
import { LoginPasswordStep } from '../../../components/LoginPasswordStep';
import { looksLikeEmail } from '../../../lib/email';

export const metadata: Metadata = { title: 'Sign in - Airtable' }; // airtable.com's tab title

// Server component, same idea as /signup: the step comes from the URL. /login → email, /login?email=… → password.
// Two halves like airtable.com/login: the form on the left, a promo picture on the right.
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const { email } = await searchParams;
  const typed = typeof email === 'string' ? email.trim() : '';

  return (
    <main className="auth-page">
      <div className="login-grid">
        <div className="login-side">
          <div className="login-column">
            <div className="login-logo">
              <img src="/auth/logo.svg" alt="Airtable" />
            </div>
            {looksLikeEmail(typed) ? <LoginPasswordStep key={typed} email={typed} /> : <LoginEmailStep />}
            <p className="login-legal">
              By signing up, you agree to the{' '}
              <a className="login-legal__link" href="#">
                Terms of Service
              </a>{' '}
              and{' '}
              <a className="login-legal__link" href="#">
                Privacy Policy
              </a>
              .
            </p>
            <p className="login-legal">
              Manage your cookie preferences{' '}
              <button type="button" className="auth-legal__here">
                here
              </button>
            </p>
            {(process.env.NODE_ENV === 'development' || process.env.DEV_LOGIN === 'true') && <DevLogin />}
          </div>
        </div>
        {/* Airtable's "Meet Omni" promo: one picture, decorative here */}
        <div className="login-promo" aria-hidden="true">
          <div className="login-promo__card" />
        </div>
      </div>
    </main>
  );
}