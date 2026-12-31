'use client';

import { useEffect, useRef } from 'react';
import { clearFind, setFindQuery, stepFind, useFindState } from '@/lib/views/useFindInView';
import { AppIcon } from '@/components/ui/AppIcon';

// "Find in view" bar (🔍 in the toolbar, or Ctrl/⌘+F). airtable.com: role=search, 370x40 under the toolbar's right
// end; input "Find in view..." focused, then (lesson 49, measured) "N of M" / "No results" at .5, the Previous /
// Next arrows (hidden with no results), a black "Ask Omni" (decorative) and × "Close find bar". Enter = next match,
// Shift+Enter = previous, both wrap; the focus stays in the input and the grid's selection never moves. Esc closes.
// The text lives in the find store (useFindInView), so the grid can mark the matches.
// `focusKey` changes every time Ctrl+F is pressed while the bar is already open, so the input takes the focus again.
export function FindBar({ viewId, focusKey, onClose }: { viewId: string; focusKey: number; onClose: () => void }) {
  const find = useFindState(viewId);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, [focusKey]);
  // closing the bar ends the search: the marks and colours go (the text isn't kept for next time = ours)
  useEffect(() => () => clearFind(viewId), [viewId]);

  const typed = find.query.trim() !== '';
  const counted = typed && (!find.loading || find.count > 0); // nothing to count until the first answer
  const keepFocus = (e: React.MouseEvent) => e.preventDefault(); // a press on an arrow leaves the focus in the input

  return (
    <div
      className="find-bar"
      role="search"
      aria-label="Find in view"
      onKeyDown={(e) => {
        // Esc anywhere in the bar: the input, the arrows, Ask Omni or the ×
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <input
        ref={inputRef}
        className="find-bar__input"
        placeholder="Find in view..."
        aria-label="Find in view"
        maxLength={200} // the API's limit
        value={find.query}
        onChange={(e) => setFindQuery(viewId, e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          stepFind(viewId, e.shiftKey ? -1 : 1);
        }}
      />
      {counted && (
        <div className="find-bar__count" aria-live="polite">
          {find.count > 0 ? `${find.current + 1} of ${find.count}${find.truncated ? '+' : ''}` : 'No results'}
        </div>
      )}
      {counted && find.count > 0 && (
        <div className="find-bar__arrows">
          <button
            type="button"
            className="find-bar__arrow find-bar__arrow--prev"
            aria-label="Previous match"
            onMouseDown={keepFocus}
            onClick={() => stepFind(viewId, -1)}
          >
            <AppIcon name="ChevronDown" size={12} />
          </button>
          <button
            type="button"
            className="find-bar__arrow find-bar__arrow--next"
            aria-label="Next match"
            onMouseDown={keepFocus}
            onClick={() => stepFind(viewId, 1)}
          >
            <AppIcon name="ChevronDown" size={12} />
          </button>
        </div>
      )}
      <button type="button" className="find-bar__omni">
        Ask Omni
      </button>
      <button type="button" className="find-bar__close" aria-label="Close find bar" onClick={onClose}>
        <AppIcon name="X" size={12} />
      </button>
    </div>
  );
}