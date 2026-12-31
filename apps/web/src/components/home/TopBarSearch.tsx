'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { SearchDialog } from './SearchDialog';

// The "Search..." pill in the top bar + the search box it opens. Ctrl+K (Cmd+K on a Mac) opens it from anywhere,
// like airtable.com ("Press CTRL K any time to search").
export function TopBarSearch() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); // Ctrl+K is also the browser's "search the web" shortcut
        setOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // useCallback = the same function on every render, so SearchDialog's effect (which lists onClose as a
  // dependency) doesn't remove and re-add its listeners on every keystroke.
  const close = useCallback((refocusTrigger: boolean) => {
    setOpen(false);
    if (refocusTrigger) triggerRef.current?.focus(); // Esc / Enter: back to the pill (blue ring), like Airtable
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="app-search"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <AppIcon name="MagnifyingGlass" size={16} />
        <span className="app-search__text">Search...</span>
        <span className="app-search__keys">ctrl K</span>
      </button>
      {open && <SearchDialog onClose={close} />}
    </>
  );
}