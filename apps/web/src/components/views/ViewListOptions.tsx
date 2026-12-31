'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { usePopup } from '@/lib/hooks/usePopup';

// The ⚙ "View list options" popup (airtable.com: role=dialog, padding 16, 8px under the ⚙). It takes the focus
// itself when it opens; Esc closes it and focuses the ⚙ again (usePopup).
// The switch only flips (decorative): we have no personal views, so there is nothing to show or hide.
export function ViewListOptions({
  at,
  anchorRef,
  onClose,
}: {
  at: { top: number; left: number };
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const [showPersonal, setShowPersonal] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  usePopup({ popupRef: boxRef, anchorRef, onClose });

  useEffect(() => {
    boxRef.current?.focus();
  }, []);

  return createPortal(
    <div
      ref={boxRef}
      className="view-options"
      role="dialog"
      aria-label="Options"
      tabIndex={-1}
      style={{ top: at.top, left: at.left }}
    >
      <div className="view-options__title">Options</div>
      {/* The switch from the Duplicate table dialog (lesson 29b), with smaller text */}
      <button
        type="button"
        role="checkbox"
        aria-checked={showPersonal}
        className="dup-switch view-options__switch"
        onClick={() => setShowPersonal((on) => !on)}
      >
        <span className="dup-switch__track">
          <span className="dup-switch__knob" />
        </span>
        <span>Show everyone’s personal views</span>
      </button>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}