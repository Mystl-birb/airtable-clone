'use client';

import { contract } from '@airtable/contract';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { z } from 'zod';
import { browserApi } from '../lib/api';
import { PasswordMeter } from './PasswordMeter';

type SignupBody = z.infer<typeof contract.auth.signup.body>;

// An Error that also remembers "the email is taken", so we can offer a link to log in.
class SignupError extends Error {
  constructor(
    message: string,
    readonly emailTaken = false,
  ) {
    super(message);
  }
}

// Step 2, "Create your profile": full name + password. Both are `required`, so the browser itself says
// "Please fill out this field" on an empty submit (Airtable does the same). Sign up → POST /api/auth/signup.
export function SignupProfileStep({ email }: { email: string }) {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null); // caught before sending

  const signup = useMutation({
    mutationFn: async (body: SignupBody) => {
      const res = await browserApi.auth.signup({ body });
      if (res.status === 201) return res.body;
      if (res.status === 409) throw new SignupError(res.body.message, true);
      throw new SignupError('Something went wrong. Please try again.');
    },
    onSuccess: () => {
      router.push('/'); // logged in: the session cookie is set (the home page with your bases is lesson 18)
      router.refresh(); // re-render server components, which can now read the cookie
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // The same zod schema the API checks with (from the contract), so the two can never disagree
    const parsed = contract.auth.signup.body.safeParse({ email, name: fullName, password });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0].message);
      return;
    }
    setFormError(null);
    signup.mutate(parsed.data); // parsed.data is already trimmed / lower-cased
  }

  const error = formError ?? signup.error?.message ?? null;
  const emailTaken = !formError && signup.error instanceof SignupError && signup.error.emailTaken;

  return (
    <form className="auth-profile" onSubmit={handleSubmit}>
      <h1 className="auth-title">Create your profile</h1>
      {/* Hidden copy of the email, so password managers save "email + password" together (Airtable has one too) */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />

      <div className="auth-profile__field">
        <div className="auth-profile__box">
          <label className="auth-label" htmlFor="fullName">
            <span className="auth-label__text">Full name</span>
          </label>
          <input
            id="fullName"
            className="auth-input"
            type="text"
            name="fullName"
            autoComplete="name"
            spellCheck={false}
            placeholder="First and last"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
      </div>

      <div className="auth-profile__field">
        <label className="auth-label" htmlFor="password">
          <span className="auth-label__text">Password</span>
        </label>
        <div className="auth-profile__box">
          <input
            id="password"
            className="auth-input"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="*****************"
            required
            maxLength={3000}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </div>

      {/* Disabled while sending, so a double click can't send two sign-ups */}
      <button type="submit" className="auth-submit" disabled={signup.isPending}>
        <span className="auth-submit__label">Sign up</span>
      </button>

      {error && (
        <p className="auth-error" role="alert">
          {error}
          {emailTaken && (
            <>
              {' '}
              <Link href="/login">Log in instead?</Link>
            </>
          )}
        </p>
      )}

      <div className="auth-signing-as">
        Signing up as <strong>{email}</strong>.{' '}
        <Link href="/login" className="auth-not-you">
          Not you?
        </Link>
      </div>

      <PasswordMeter password={password} />
    </form>
  );
}