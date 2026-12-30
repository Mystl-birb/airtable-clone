'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { browserApi } from '../lib/api';

// Our own developer shortcut (not on airtable.com): log in as any email, no password.
// Rendered by `next dev` or when the web service has DEV_LOGIN=true (Railway); the API refuses it unless its own
// DEV_LOGIN=true, and on the public site only for accounts without a password or Google.
export function DevLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');

  const login = useMutation({
    mutationFn: async (value: string) => {
      const res = await browserApi.auth.devLogin({ body: { email: value } });
      if (res.status === 200) return res.body;
      if (res.status === 404) throw new Error('Dev login is off: set DEV_LOGIN=true on the API');
      if (res.status === 403) throw new Error(res.body.message);
      if (res.status === 400) throw new Error('Enter a valid email');
      throw new Error('Dev login failed');
    },
    onSuccess: () => {
      router.push('/'); // the session cookie is set; the home page (lesson 18) will show your bases
      router.refresh(); // re-render server components, which can now read the cookie
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    login.mutate(email.trim());
  }

  return (
    <section className="dev-login" aria-labelledby="dev-login-title">
      <p id="dev-login-title" className="dev-login__title">
        Dev login (local only): any email, no password
      </p>
      <form className="dev-login__form" onSubmit={handleSubmit}>
        <input
          className="auth-input"
          type="email"
          aria-label="Email for dev login"
          placeholder="anyone@example.com"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="auth-provider dev-login__button" disabled={login.isPending}>
          {login.isPending ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      {login.isError && (
        <p className="dev-login__error" role="alert">
          {login.error.message}
        </p>
      )}
    </section>
  );
}
