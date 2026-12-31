import type { Collaborator } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';

// Lesson 44b: how a user looks in a User cell and in the User form (measured, scratchpad base24/):
// - UserAvatar: a blue circle rgb(22,110,225) with the name's first letter in white. 20px in a pill (letter
//   10px/10px), 36px in the cell editor's list (letter 18px/36px). Every user is blue on airtable.com's capture
//   (one user only: whether colours differ per user wasn't seen, so ours are all blue).
// - UserPill: 22 tall, round, grey rgb(242,244,248) with a faint .05 line, the avatar at its left (1px in, with a
//   thin white ring) and the name 13px/19.5 after it (4px gap, 8px on the right).
// - CurrentUserToken: the same pill in blue (bg rgb(241,245,255), line + text rgb(13,82,172)), a white circle with
//   the User icon 14px instead of a letter. "Current user" = whoever adds the record.
export function UserAvatar({ user, size }: { user: Pick<Collaborator, 'name'>; size: 20 | 24 | 36 }) {
  return (
    <span className={`user-avatar user-avatar--${size}`} role="img" aria-label={user.name}>
      {user.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

export function UserPill({ user }: { user: Pick<Collaborator, 'name'> }) {
  return (
    <span className="user-pill">
      <UserAvatar user={user} size={20} />
      <span className="user-pill__name">{user.name}</span>
    </span>
  );
}

export function CurrentUserToken() {
  return (
    <span className="user-pill user-pill--current">
      <span className="user-pill__icon">
        <AppIcon name="User" size={14} />
      </span>
      <span className="user-pill__name">Current user</span>
    </span>
  );
}

// A User cell holds one user id, or a list of them when the field allows several (lesson 44b)
export const cellUserIds = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
