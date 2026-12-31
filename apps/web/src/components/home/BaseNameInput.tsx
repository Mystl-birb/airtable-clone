'use client';

import { useEffect, useRef } from 'react';
import type { BaseSummary } from '@airtable/contract';
import { useRenameBase } from '@/lib/bases/useRenameBase';

// The name while renaming. Like airtable.com: all text selected, Enter or a click outside saves, Esc cancels.
// Uncontrolled (defaultValue + ref): we only need the text once, when editing ends.
export function BaseNameInput({ base, onDone }: { base: BaseSummary; onDone: () => void }) {
  const renameBase = useRenameBase();
  const inputRef = useRef<HTMLInputElement>(null);
  const finishedRef = useRef(false); // Enter/Esc remove the input, which can also fire blur: finish only once

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  function finish(save: boolean) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const name = inputRef.current?.value.trim() ?? '';
    // Empty or unchanged: nothing to send, the old name stays (our choice; not measured on airtable.com)
    if (save && name && name !== base.name) renameBase.mutate({ id: base.id, name });
    onDone();
  }

  return (
    <input
      ref={inputRef}
      className="base-rename"
      aria-label="Name"
      defaultValue={base.name}
      maxLength={255}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
      onBlur={() => finish(true)}
    />
  );
}