'use client';

import { useEffect, useRef, useState } from 'react';

// The box a view's name turns into while it is renamed (lesson 30b): in the sidebar row (View menu → Rename view)
// or in the view header (right after Duplicate view, like airtable.com). The whole name is selected at first.
// Enter or clicking away saves, Esc cancels (ours: airtable.com's Esc was not captured). An empty name cancels.
// onDone(name) once: the new name, or null for "keep the old one".
export function ViewNameInput({
  initial,
  label,
  className,
  onDone,
}: {
  initial: string;
  label: string;
  className: string;
  onDone: (name: string | null) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false); // Enter saves, then the box disappears and fires blur: only the first counts

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function finish(name: string | null) {
    if (done.current) return;
    done.current = true;
    const trimmed = name?.trim();
    onDone(trimmed && trimmed !== initial ? trimmed : null);
  }

  return (
    <input
      ref={ref}
      className={className}
      aria-label={label}
      value={value}
      maxLength={255}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onClick={(e) => e.stopPropagation()} // a click inside the box must not open the row's view
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value);
        if (e.key === 'Escape') finish(null);
      }}
    />
  );
}