'use client';

import { useState } from 'react';
import { contract } from '@airtable/contract';
import type { CurrentUser } from '@/lib/session';
import { useUpdateEmail, useUpdateName, useUpdatePassword } from '@/lib/useAccount';
import { AppIcon } from './AppIcon';

// Lesson 19b: Account overview (measured, scratchpad acct19b/). Working (user's scope): the name row, the email
// row and Update password each open a form INLINE under the profile (one at a time; the first box gets the focus;
// that row's "Edit …" hint hides while its form is open). Everything else is decorative: no hover, normal cursor.
// "Set up two-factor authentication" is shown at full strength and does nothing (user's choice).
type FormName = 'name' | 'email' | 'password';

const PRIVACY_LINKS = [
  'Cookie Preferences',
  'Do Not Sell/Share My Personal Information',
  'Privacy Policy',
  'Cookie Policy',
];

export function AccountOverview({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState<FormName | null>(null);
  const close = () => setOpen(null);
  const initial = (user.name || user.email).charAt(0).toUpperCase();

  return (
    <>
      <h1 className="acct-main__title">Account overview</h1>
      <div className="acct-profile">
        <div className="acct-profile__row">
          {/* the photo and its pencil: decorative (no photo upload) */}
          <div className="acct-profile__photo">
            {initial}
            <span className="acct-profile__photo-edit">
              <AppIcon name="PencilSimple" size={16} />
            </span>
          </div>
          <div className="acct-profile__text">
            <button
              type="button"
              className="acct-profile__line acct-profile__line--name"
              onClick={() => setOpen('name')}
            >
              <span className="acct-profile__name">{user.name}</span>
              {open !== 'name' && <EditHint label="Edit name" />}
            </button>
            <button type="button" className="acct-profile__line" onClick={() => setOpen('email')}>
              <span className="acct-profile__email">{user.email}</span>
              {open !== 'email' && <EditHint label="Edit email" />}
            </button>
            <div className="acct-profile__actions">
              <button type="button" className="acct-profile__link" onClick={() => setOpen('password')}>
                <AppIcon name="PencilSimple" size={16} />
                Update password
              </button>
              <span className="acct-profile__link acct-profile__link--static">Set up two-factor authentication</span>
            </div>
          </div>
        </div>
        {open === 'name' && <NameForm user={user} onClose={close} />}
        {open === 'email' && <EmailForm onClose={close} />}
        {open === 'password' && <PasswordForm onClose={close} />}
      </div>
      <DecorativeSections />
    </>
  );
}

function EditHint({ label }: { label: string }) {
  return (
    <span className="acct-profile__edit">
      <AppIcon name="PencilSimple" size={16} />
      {label}
    </span>
  );
}

// The prefilled boxes: our one name split at the first space ("Ava Nguyen" → Ava / Nguyen)
function NameForm({ user, onClose }: { user: CurrentUser; onClose: () => void }) {
  const space = user.name.indexOf(' ');
  const [firstName, setFirstName] = useState(space < 0 ? user.name : user.name.slice(0, space));
  const [lastName, setLastName] = useState(space < 0 ? '' : user.name.slice(space + 1));
  const [error, setError] = useState('');
  const save = useUpdateName();

  function submit() {
    // the contract's own zod schema, before anything is sent (same as the sign-up form)
    const checked = contract.auth.updateName.body.safeParse({ firstName, lastName });
    if (!checked.success) {
      setError(checked.error.issues[0].message);
      return;
    }
    save.mutate(checked.data, { onSuccess: onClose, onError: (e) => setError(e.message) });
  }

  return (
    <FormFrame title="What's your name?" saveLabel="Save name" error={error} pending={save.isPending} onSubmit={submit} onCancel={onClose}>
      <Field label="First name" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoFocus autoComplete="given-name" />
      <Field label="Last name" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
    </FormFrame>
  );
}

function EmailForm({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const save = useUpdateEmail();

  function submit() {
    const checked = contract.auth.updateEmail.body.safeParse({ email, password });
    if (!checked.success) {
      setError(checked.error.issues[0].message);
      return;
    }
    save.mutate(checked.data, { onSuccess: onClose, onError: (e) => setError(e.message) });
  }

  return (
    <FormFrame title="Update your email address" saveLabel="Save email" error={error} pending={save.isPending} onSubmit={submit} onCancel={onClose}>
      <Field label="New email address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="email" />
      <Field label="Current password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
    </FormFrame>
  );
}

function PasswordForm({ onClose }: { onClose: () => void }) {
  const [newPassword, setNewPassword] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const save = useUpdatePassword();

  function submit() {
    const checked = contract.auth.updatePassword.body.safeParse({ newPassword, password });
    if (!checked.success) {
      setError(checked.error.issues[0].message);
      return;
    }
    save.mutate(checked.data, { onSuccess: onClose, onError: (e) => setError(e.message) });
  }

  return (
    <FormFrame title="Update your password" saveLabel="Save new password" error={error} pending={save.isPending} onSubmit={submit} onCancel={onClose}>
      <Field label="New password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoFocus autoComplete="new-password" />
      <Field label="Current password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
    </FormFrame>
  );
}

// The shared form: title, the boxes, an error line (ours), Cancel + the blue Save. A real <form>, so Enter in a box
// saves (ours); Esc = Cancel (ours).
function FormFrame({
  title,
  saveLabel,
  error,
  pending,
  onSubmit,
  onCancel,
  children,
}: {
  title: string;
  saveLabel: string;
  error: string;
  pending: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  return (
    <form
      className="acct-form"
      onSubmit={(e) => {
        e.preventDefault(); // no page reload: we send it ourselves
        onSubmit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div className="acct-form__title">{title}</div>
      {children}
      {error && (
        <p className="acct-form__error" role="alert">
          {error}
        </p>
      )}
      <div className="acct-form__buttons">
        <button type="button" className="acct-form__cancel" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="acct-form__save" disabled={pending}>
          {saveLabel}
        </button>
      </div>
    </form>
  );
}

// One labelled box. {...input} passes every other prop (value, onChange, type, autoFocus…) to the <input>.
function Field({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="acct-form__field">
      <span className="acct-form__label">{label}</span>
      <input className="acct-form__input" {...input} />
    </label>
  );
}

// Everything under the profile: looks only (user's rule: no hover, no clicks)
function DecorativeSections() {
  return (
    <>
      <section className="acct-section">
        <h2 className="acct-section__title">Referral credits</h2>
        <div className="acct-section__muted">You have $0.00 in referral credit.</div>
        <div className="acct-section__line">
          Get $10 in credit for every person you <span className="acct-understroke">invite</span>.
        </div>
        <div className="acct-section__line acct-section__line--last">
          Get $2 in credit for <span className="acct-understroke">installing the mobile app</span>.
        </div>
        <span className="acct-pill-button">
          Learn more about referral credits
          <AppIcon name="ArrowRight" size={16} />
        </span>
      </section>

      <section className="acct-section">
        <h2 className="acct-section__title">API</h2>
        <div className="acct-notice">
          <div className="acct-notice__body">
            <span className="acct-notice__icon">
              <AppIcon name="Warning" size={16} />
            </span>
            <div>
              <p className="acct-notice__title">
                API keys have been deprecated as of 2024 in favor of personal access tokens
              </p>
              <p className="acct-notice__text">
                Personal access tokens allow you to more securely grant API access to Airtable data.{' '}
                <span className="acct-notice__link">Learn more</span>
              </p>
            </div>
          </div>
          <span className="acct-notice__button">Go to developer hub</span>
        </div>
      </section>

      <section className="acct-section">
        <h2 className="acct-section__title">Google Drive integration</h2>
        <div className="acct-switch-row">
          <span className="acct-switch" />
          <div className="acct-switch-row__text">
            <div>Link your Airtable account to Google Drive.</div>
            <div className="acct-switch-row__sub">
              You’ll be able to create and open Airtable bases from Google Drive
            </div>
          </div>
        </div>
      </section>

      <section className="acct-section">
        <h2 className="acct-section__title">Privacy</h2>
        <div className="acct-section__muted">Manage your cookie preferences and privacy settings.</div>
        {PRIVACY_LINKS.map((label) => (
          <div key={label} className="acct-section__line">
            <span className="acct-understroke">{label}</span>
          </div>
        ))}
      </section>

      <section className="acct-section">
        <span className="acct-delete">
          <AppIcon name="Trash" size={16} />
          Delete your Airtable user account
        </span>
      </section>
    </>
  );
}