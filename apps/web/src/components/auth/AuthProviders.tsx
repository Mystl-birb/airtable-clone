import { Fragment } from 'react';

type Provider = { name: string; icon?: string; iconHeight?: number; href?: string };

// The "Continue with …" buttons on /signup and /login. Only Google works (lesson 16): like airtable.com
// (<form action="/auth/googleLogin" method="get">) it's a tiny GET form, so a click is a plain page
// navigation to our API, which redirects on to Google. No JavaScript, no fetch. The rest are decorative.
// No hooks, so this works inside client components and server components alike.
export function AuthProviders({ className, appleName }: { className: string; appleName: string }) {
  const providers: Provider[] = [
    { name: 'Single Sign On' },
    { name: 'Google', icon: '/auth/google.svg', href: '/api/auth/google' },
    { name: appleName, icon: '/auth/apple.svg', iconHeight: 56 }, // "Apple" on /signup, "Apple ID" on /login
    { name: 'ChatGPT', icon: '/auth/chatgpt.svg' },
    { name: 'Claude', icon: '/auth/claude.svg' },
  ];

  return (
    <div className={className}>
      {providers.map((provider) => {
        const button = (
          <button type={provider.href ? 'submit' : 'button'} className="auth-provider">
            <span className="auth-provider__inner">
              {provider.icon && (
                <span className="auth-provider__icon">
                  <img src={provider.icon} width={16} height={provider.iconHeight ?? 16} alt="" />
                </span>
              )}
              <p className="auth-provider__text">
                Continue with <strong>{provider.name}</strong>
              </p>
            </span>
          </button>
        );
        return provider.href ? (
          <form key={provider.name} action={provider.href} method="get">
            {button}
          </form>
        ) : (
          <Fragment key={provider.name}>{button}</Fragment>
        );
      })}
    </div>
  );
}