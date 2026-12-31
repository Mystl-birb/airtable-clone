'use client';

import { useState } from 'react';
import { useBases } from '@/lib/bases/useBases';
import { AppIcon } from '@/components/ui/AppIcon';
import { Skeleton } from '@/components/ui/Skeleton';
import { BaseFilterMenu, matchesFilter, type OpenedFilter } from './BaseFilterMenu';
import { BaseCard } from './BaseCard';
import { BaseList } from './BaseList';
import { useDeleteBase } from '@/lib/bases/useDeleteBase';

// The lower half of Home: toolbar ("Opened ..." filter + list/grid toggle) and the bases.
// Data comes from GET /api/bases through TanStack Query (useBases, shared with the sidebar); while it loads,
// 6 skeleton blocks pulse like airtable.com's.
export function HomeBases() {
  const [filter, setFilter] = useState<OpenedFilter>('anytime');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const bases = useBases();
  // Lives here, not in the card: the card disappears on delete, HomeBases stays (the toast's UNDO needs it)
  const deleteBase = useDeleteBase();
  const onDelete = (id: string) => deleteBase.mutate(id);

  const now = Date.now();
  const shown = (bases.data ?? []).filter((b) => matchesFilter(b.lastOpenedAt, filter, now));

  return (
    <>
      <div className="home__toolbar">
        <BaseFilterMenu value={filter} onChange={setFilter} />
        <div className="home__views" role="tablist" aria-label="View">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'list'}
            className={view === 'list' ? 'home__view is-selected' : 'home__view'}
            aria-label="View items in a list"
            onClick={() => setView('list')}
          >
            <AppIcon name="List" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'grid'}
            className={view === 'grid' ? 'home__view is-selected' : 'home__view'}
            aria-label="View items in a grid"
            onClick={() => setView('grid')}
          >
            <AppIcon name="GridFour" />
          </button>
        </div>
      </div>

      {bases.isPending ? (
        <div className="base-grid base-grid--loading" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={92} className="base-skeleton" />
          ))}
          <span className="visually-hidden">Loading your bases…</span>
        </div>
      ) : bases.isError ? (
        <p className="home__bases">{bases.error.message}</p>
      ) : (
        <div className="home__bases">
          {view === 'grid' ? (
            <div className="base-grid">
              {shown.map((base) => (
                  <BaseCard key={base.id} base={base} now={now} onDelete={onDelete} />
              ))}
            </div>
          ) : (
                 <BaseList bases={shown} now={now} onDelete={onDelete} />
          )}
        </div>
      )}
    </>
  );
}