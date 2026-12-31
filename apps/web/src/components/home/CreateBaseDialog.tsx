'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useCreateBase } from '@/lib/bases/useCreateBase';
import { AppIcon } from '@/components/ui/AppIcon';

// airtable.com's "How do you want to start?" dialog. Opened by the sidebar's Create button.
// Like Airtable: the first option has focus when it opens; Esc, the ×, or a click on the dim backdrop close it.
// "Build an app on your own" creates a base; "Build an app with Omni" is decorative (the chatbot comes in lessons 57-62).
export function CreateBaseDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId(); // a unique id, so the dialog can point at its own title (aria-labelledby)
  const firstRef = useRef<HTMLButtonElement>(null);
  const createBase = useCreateBase();

  // Focus the first option once, when the dialog appears
  useEffect(() => {
    firstRef.current?.focus();
  }, []);

  // Esc closes. A separate effect, so a new onClose function doesn't steal focus back to the first option.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function createBlank() {
    if (createBase.isPending) return; // a double click must not create two bases
    createBase.mutate(undefined, { onSuccess: onClose });
  }

  // A portal renders the dialog at the top of .app instead of inside the sidebar. The sidebar has its own
  // z-index layer, so anything inside it could never cover the top bar.
  return createPortal(
    <>
      <div className="create-dialog__backdrop" onClick={onClose} />
      <div className="create-dialog__layer">
        <div className="create-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
          <div className="create-dialog__head">
            <h2 className="create-dialog__title" id={titleId}>How do you want to start?</h2>
          </div>

          <div className="create-dialog__body">
            <button ref={firstRef} type="button" className="create-option">
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size illustration, already 2x */}
              <img className="create-option__img" src="/app/create/omni.png" alt="" />
              <span className="create-option__text">
                <span className="create-option__title-row">
                  <span className="create-option__title">Build an app with Omni</span>
                  <span className="create-option__pill">New</span>
                </span>
                <span className="create-option__desc">Use AI to build a custom app tailored to your workflow.</span>
              </span>
            </button>
            <button type="button" className="create-option" onClick={createBlank} aria-busy={createBase.isPending}>
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size illustration, already 2x */}
              <img className="create-option__img" src="/app/create/blank.png" alt="" />
              <span className="create-option__text">
                <span className="create-option__title-row">
                  <span className="create-option__title">Build an app on your own</span>
                </span>
                <span className="create-option__desc">Start with a blank app and build your ideal workflow.</span>
              </span>
            </button>
          </div>

          {createBase.isError && <p className="create-dialog__error">{createBase.error.message}</p>}

          <button type="button" className="create-dialog__close" aria-label="Close dialog" onClick={onClose}>
            <AppIcon name="X" size={16} />
          </button>
        </div>
      </div>
    </>,
    document.querySelector('.app') ?? document.body,
  );
}