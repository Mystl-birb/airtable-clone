'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppIcon } from './AppIcon';

// The dark toast in the bottom-left corner ("Base moved to trash  UNDO  ×"), like airtable.com's "snackbar".
// One toast at a time; a new one replaces the old. It stays until × or the action is clicked
// (airtable.com's was still there after 15 s). Ctrl-Z (Cmd-Z on a Mac) runs the action too, like Airtable.
export type Toast = {
  message: string; // "Base moved to trash"
  hint?: string; // extra words for screen readers only: "Press Ctrl-Z to undo."
  actionLabel?: string; // "undo" (CSS shows it in capitals)
  onAction?: () => void;
};

// Context = a value any component below the provider can read without passing props down every level.
// Here the value is one function: "show this toast". Python comparison: a module-level function everyone imports,
// except React decides which provider's state it writes to.
const ShowToastContext = createContext<(toast: Toast) => void>(() => {});

export function useShowToast() {
  return useContext(ShowToastContext);
}

export function SnackbarProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);

  // useCallback: the same function object every render, so components using it don't re-run effects for nothing
  const show = useCallback((next: Toast) => setToast({ ...next, id: Date.now() }), []);

  function runAction() {
    toast?.onAction?.();
    setToast(null);
  }

  // Ctrl-Z / Cmd-Z = the action, while a toast with an action is showing
  useEffect(() => {
    const action = toast?.onAction;
    if (!action) return;
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if ((e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) return; // undo typing instead
      e.preventDefault();
      action?.();
      setToast(null);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [toast]);

  return (
    <ShowToastContext.Provider value={show}>
      {children}
      {toast && (
        // key: a new toast is a new element, so the slide-in (CSS @starting-style) plays again
        <div key={toast.id} className="snackbar">
          <div>{toast.message}</div>
          {toast.actionLabel && (
            <button type="button" className="snackbar__action" onClick={runAction}>
              {toast.actionLabel}
            </button>
          )}
          <button type="button" className="snackbar__dismiss" aria-label="Dismiss" onClick={() => setToast(null)}>
            <AppIcon name="X" size={16} />
          </button>
        </div>
      )}
      {/* Screen readers: airtable.com announces "Base moved to trash. Press Ctrl-Z to undo." */}
      <div className="visually-hidden" aria-live="polite">
        {toast ? `${toast.message}. ${toast.hint ?? ''}` : ''}
      </div>
    </ShowToastContext.Provider>
  );
}