'use client';

import type { BaseSummary } from '@airtable/contract';
import { useStarBase } from '@/lib/bases/useStarBase';
import { AppIcon } from '@/components/ui/AppIcon';

// ☆ / ★ on a card or list row. Labels are airtable.com's. Starred = filled yellow star that stays visible
// without hover (the is-starred class; the CSS does the rest).
export function BaseStarButton({ base, className }: { base: BaseSummary; className: string }) {
  const starBase = useStarBase();
  const starred = base.starredAt !== null;

  return (
    <button
      type="button"
      className={starred ? `${className} is-starred` : className}
      aria-label={starred ? 'Click to remove from starred' : 'Click to add to starred'}
      aria-pressed={starred}
      onClick={() => starBase.mutate({ id: base.id, starred: !starred })}
    >
      <AppIcon name={starred ? 'StarFill' : 'Star'} size={16} className={starred ? 'base-star-on' : ''} />
    </button>
  );
}