'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AppIcon } from '@/components/ui/AppIcon';

// "Are you sure you want to delete …?" Opens from ⋯ → Delete, just under the base's name; the ⋯ menu stays open
// behind it (airtable.com). Measured: focus starts on the red Delete, Tab cycles inside the box (? link, Cancel,
// Delete), Esc or a click outside closes only this box. Delete moves the base to the trash.
// Lesson 29b: the table ⌄ menu's "Delete table" uses the same box with its own two lines, so the text comes in
// as props (title, note) instead of being built from a base name here.
// The ? link goes to an airtable.com help page on the real site: decorative here (#), like every page we don't build.
export function BaseDeletePopover({
  title,
  note,
  at,
  onCancel,
  onConfirm,
}: {
  title: string; // "Are you sure you want to delete Untitled Base?"
  note: string; // "Recently deleted apps can be restored from trash."
  at: { top: number; left: number };
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const titleId = useId(); // unique ids so aria-labelledby / aria-describedby point at the right text
  const noteId = useId();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if (e.key !== 'Tab') return;
      // Focus trap: Tab past the last button goes back to the first, Shift+Tab before the first goes to the last
      e.preventDefault();
      const list = Array.from(boxRef.current?.querySelectorAll<HTMLElement>('a, button') ?? []);
      const i = list.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : (i + 1) % list.length;
      list[next]?.focus();
    }
    function onPointerDown(e: PointerEvent) {
      if (!boxRef.current?.contains(e.target as Node)) onCancel();
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onCancel]);

  return createPortal(
    <div
      ref={boxRef}
      className="base-delete"
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={noteId}
      style={{ top: at.top, left: at.left }}
    >
      <p id={titleId} className="base-delete__title">
        {title}
      </p>
      <p id={noteId} className="base-delete__note">
        {note}
        <a className="base-delete__help" href="#" aria-label="Learn more about the trash">
          <AppIcon name="Question" size={16} />
        </a>
      </p>
      <div className="base-delete__actions">
        <button type="button" className="base-delete__btn base-delete__btn--cancel" onClick={onCancel}>
          <span>Cancel</span>
        </button>
        {/* autoFocus: React focuses it when the popover appears (Enter = delete, like airtable.com) */}
        <button type="button" className="base-delete__btn base-delete__btn--danger" autoFocus onClick={onConfirm}>
          <span>Delete</span>
        </button>
      </div>
    </div>,
    document.querySelector('.app') ?? document.body,
  );
}