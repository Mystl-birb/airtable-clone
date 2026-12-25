'use client';

import { useEffect, useRef, useState } from 'react';
import { AppIcon } from './AppIcon';

// "Find in view" bar (🔍 in the toolbar, or Ctrl/⌘+F). airtable.com: role=search, 370x40, hanging under the
// toolbar's right end (8px from the window edge), white with a 2px .1 border on the sides and bottom and rounded
// bottom corners; the input "Find in view..." gets the focus, then a black "Ask Omni" button and an × "Close find bar".
// Esc closes it (focus back on 🔍). A click outside does NOT close it (ours, not captured).
// The text is kept here only: searching the records is lesson 49. Ask Omni is decorative.
// `focusKey` changes every time Ctrl+F is pressed while the bar is already open, so the input takes the focus again.
export function FindBar({ focusKey, onClose }: { focusKey: number; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, [focusKey]);

  return (
    <div
      className="find-bar"
      role="search"
      aria-label="Find in view"
      onKeyDown={(e) => {
        // Esc anywhere in the bar: the input, Ask Omni or the ×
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
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button type="button" className="find-bar__omni">
        Ask Omni
      </button>
      <button type="button" className="find-bar__close" aria-label="Close find bar" onClick={onClose}>
        <AppIcon name="X" size={12} />
      </button>
    </div>
  );
}