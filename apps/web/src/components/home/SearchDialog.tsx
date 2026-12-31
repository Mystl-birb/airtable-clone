'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BaseSummary } from '@airtable/contract';
import { timeAgo } from '@/lib/format/timeAgo';
import { useBases } from '@/lib/bases/useBases';
import { useBaseSearch } from '@/lib/bases/useBaseSearch';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useStarBase } from '@/lib/bases/useStarBase';
import { AppIcon } from '@/components/ui/AppIcon';
import { BaseIcon } from './BaseIcon';
import { Skeleton } from '@/components/ui/Skeleton';
import { useRouter } from 'next/navigation';

// The top-bar search box (airtable.com's "quick switcher"), measured on airtable.com:
// - a floating box at the top of the window, no dimmed backdrop; the input has focus.
// - empty input: "Recently opened" = the bases by last opened (from the shared ['bases'] cache, no request).
// - typing: our server's full-text search (Airtable filters in the browser instead), debounced 200 ms.
// - it is a combobox: focus stays in the input, ↓/↑ move a highlight through the options (wrapping), and the input's
//   aria-activedescendant tells screen readers which option is highlighted. The mouse does not move the highlight.
// - Enter / click = open that base (the base page is lesson 28: for now it just closes).
// - Esc closes and focus goes back to the top-bar button; a click outside closes too.
export function SearchDialog({ onClose }: { onClose: (refocusTrigger: boolean) => void }) {
  const titleId = useId();
  const listId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);

  const typed = text.trim();
  const debounced = useDebouncedValue(typed, 200);
  // Emptying the box shows "Recently opened" at once (no 200 ms wait); typing waits for the debounce.
  const q = typed === '' ? '' : debounced;
  const searching = typed !== '';

  const recent = useBases();
  const results = useBaseSearch(q);
  const query = searching ? results : recent;

  // Recent list: the 20 most recently opened (useBases is already sorted that way); 20 = our own cap, like the
  // server's LIMIT 20.
  const items: BaseSummary[] = (searching ? results.data : recent.data?.slice(0, 20)) ?? [];
  // While a search waits for the debounce, its query is disabled AND has no data: isPending, so skeletons show.
  const loading = query.isPending;
  const activeIndex = Math.min(active, items.length - 1); // the list can shrink under the highlight
  const optionId = (i: number) => `${listId}-${i}`;
  const now = Date.now();

  // Esc anywhere (input or the filter button) closes; listening on document like the Trash dialog
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose(true);
    }
    // A press that starts outside the box closes it (the top-bar button is ignored: it opens the box anyway)
    function onPointerDown(e: PointerEvent) {
      const target = e.target as Element;
      if (dialogRef.current?.contains(target) || target.closest('.app-search')) return;
      onClose(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  // Keep the highlighted option visible when ↓/↑ reach the edge of the scroll area
  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, listId]);

  function choose(base: BaseSummary | undefined) {
    if (!base) return;
    // Enter or a click opens the base page (lesson 28). No focus back to the pill: we are leaving the page.
    router.push(`/base/${base.id}`);
    onClose(false);
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const count = items.length;
    if (e.key === 'ArrowDown' && count > 0) {
      e.preventDefault(); // otherwise the caret jumps to the end of the text
      setActive((activeIndex + 1) % count); // % count = wrap from the last back to the first
    } else if (e.key === 'ArrowUp' && count > 0) {
      e.preventDefault();
      setActive((activeIndex - 1 + count) % count);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(items[activeIndex]);
    }
  }

  return createPortal(
    <div className="search-dialog" role="dialog" aria-labelledby={titleId} ref={dialogRef}>
      <h1 className="visually-hidden" id={titleId}>
        Search
      </h1>

      <div className="search-dialog__head">
        <AppIcon name="MagnifyingGlass" size={32} />
        <input
          className="search-dialog__input"
          type="text"
          placeholder="Search..."
          autoFocus
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={items.length > 0 ? optionId(activeIndex) : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0); // new text = new list: highlight the first result again
          }}
          onKeyDown={onInputKeyDown}
        />
      </div>

      <div className="search-dialog__body">
        {searching ? (
          <div className="search-dialog__heading">
            {/* "Show all types" (bases / interfaces / workspaces...): decorative, we only have bases */}
            <button type="button" className="search-dialog__filter" aria-label="Filter items" aria-haspopup="true" aria-expanded="false">
              <span>Show all types</span>
              <AppIcon name="ChevronDown" size={16} />
            </button>
          </div>
        ) : (
          <h2 className="search-dialog__heading">Recently opened</h2>
        )}

        <div className="search-results" id={listId} role="listbox" aria-label={searching ? 'Search results' : 'Recently opened'}>
          {loading && <SkeletonRows />}
          {!loading && items.length > 0 && (
            <div className="search-results__scroll">
              {items.map((base, i) => (
                <SearchOption
                  key={base.id}
                  id={optionId(i)}
                  base={base}
                  active={i === activeIndex}
                  now={now}
                  onChoose={() => choose(base)}
                />
              ))}
            </div>
          )}
        </div>
        {/* Outside the listbox: on airtable.com this text is not indented by the list's 12px */}
        {!loading && query.isError && <p className="search-dialog__empty">{query.error.message}</p>}
        {!loading && !query.isError && items.length === 0 && (
          <p className="search-dialog__empty">{searching ? 'No matching results' : 'Nothing opened yet'}</p>
        )}
      </div>

      <div className="search-dialog__foot">
        <p>
          Press{' '}
          <span className="search-dialog__keys">
            <kbd>ctrl</kbd>
            <kbd>k</kbd>
          </span>{' '}
          any time to search
        </p>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}

// The tooltip on "Last opened …": "December 24, 2026 at 10:55 AM" (airtable.com's title attribute)
function fullDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// One result row: icon, name • Base (+ star on hover), workspace, "Last opened …" on the right.
function SearchOption({
  id,
  base,
  active,
  now,
  onChoose,
}: {
  id: string;
  base: BaseSummary;
  active: boolean;
  now: number;
  onChoose: () => void;
}) {
  const starBase = useStarBase();
  const starred = base.starredAt !== null;

  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      className={active ? 'search-option is-active' : 'search-option'}
      onMouseDown={(e) => e.preventDefault()} // keep focus (and the caret) in the input
      onClick={onChoose}
    >
      <div className="search-option__main">
        <BaseIcon name={base.name} color={base.color} search />
        <div className="search-option__text">
          <div className="search-option__line">
            <span className="search-option__name" title={base.name}>
              {base.name}
            </span>
            <span className="search-option__type" title="Base">
              <span aria-hidden="true">• </span>Base
            </span>
            <button
              type="button"
              className="search-option__star"
              tabIndex={-1} // like Airtable: the mouse can use it, the keyboard stays in the input
              aria-label={starred ? 'Click to remove from starred' : 'Click to add to starred'}
              onClick={(e) => {
                e.stopPropagation(); // starring is not "open this base"
                starBase.mutate({ id: base.id, starred: !starred });
              }}
            >
              <AppIcon name={starred ? 'StarFill' : 'Star'} size={12} className={starred ? 'base-star-on' : ''} />
            </button>
          </div>
          <p className="search-option__workspace" title={base.workspace.name}>
            {base.workspace.name}
          </p>
        </div>
      </div>
      <p className="search-option__opened" title={fullDate(base.lastOpenedAt)}>
        Last opened {timeAgo(base.lastOpenedAt, now)}
      </p>
    </div>
  );
}

// Our own loading state (airtable.com never waits: it searches in the browser): three rows shaped like results,
// in Airtable's skeleton style. Screen readers get one "Loading…" instead of empty boxes.
function SkeletonRows() {
  return (
    <div className="search-results__scroll">
      <span className="visually-hidden" role="status">
        Loading…
      </span>
      {[0, 1, 2].map((i) => (
        <div className="search-skeleton" key={i}>
          <Skeleton width={40} height={40} className="search-skeleton__icon" />
          <div className="search-skeleton__text">
            <Skeleton width={160} height={13} />
            <Skeleton width={100} height={11} />
          </div>
        </div>
      ))}
    </div>
  );
}