'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { TableSummary } from '@airtable/contract';
import { AppIcon } from '@/components/ui/AppIcon';

// Table ⌄ menu → Duplicate table (lesson 29b). airtable.com (measured): a 384px dialog centred on a dim page, the
// same header/footer as the Trash dialog; focus starts on the ×. One setting: the "Duplicate records" switch (off).
// Esc, ×, Cancel and a click on the dim backdrop close it. "Duplicate table" sends the request; the bar then opens
// the copy (TableBar does that in onDuplicated).
export function TableDuplicateDialog({
  table,
  busy,
  onClose,
  onDuplicate,
}: {
  table: TableSummary;
  busy: boolean; // the request is running: the button waits
  onClose: () => void;
  onDuplicate: (records: boolean) => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [records, setRecords] = useState(false);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <>
      <div className="create-dialog__backdrop" onClick={onClose} />
      <div className="create-dialog__layer">
        <div className="trash-dialog dup-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div className="trash-dialog__head">
            <h2 className="trash-dialog__title dup-dialog__title" id={titleId}>
              Duplicate {table.name}
            </h2>
            <button
              ref={closeRef}
              type="button"
              className="trash-dialog__close"
              aria-label="Close dialog"
              onClick={onClose}
            >
              <AppIcon name="X" size={16} />
            </button>
          </div>

          <div className="trash-dialog__body">
            {/* A switch is a checkbox that looks like a little slider: aria-checked tells screen readers on/off */}
            <button
              type="button"
              role="checkbox"
              aria-checked={records}
              className="dup-switch"
              onClick={() => setRecords((on) => !on)}
            >
              <span className="dup-switch__track">
                <span className="dup-switch__knob" />
              </span>
              <span>Duplicate records</span>
            </button>
          </div>

          <div className="dup-dialog__foot">
            <button type="button" className="dup-dialog__cancel" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="dup-dialog__ok" disabled={busy} onClick={() => onDuplicate(records)}>
              Duplicate table
            </button>
          </div>
        </div>
      </div>
    </>,
    document.querySelector('.app') ?? document.body,
  );
}