'use client';

import { useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';

// "Don't show this message again" is remembered in this browser (localStorage, ours: airtable.com keeps it in the
// user's account). try/catch: localStorage throws when the browser blocks storage.
const SKIP_KEY = 'airtable-clone:skip-convert-confirm';
export function skipConvertConfirm() {
  try {
    return localStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

// Lesson 44: Edit field → another type → Save asks this first (measured: a text field → Single select, scratchpad
// base23/ w117 + w118). A 500-wide box in the middle of the window over a grey layer (the screenshot's grey looks like
// the CSV import's .25 black layer: not measured): a title with a line under it, two lines of text (Ctrl Z as two
// small keys), a "Don't show this message again" box, Cancel / Confirm change. airtable.com bounces it in (0.24 s):
// not copied. Ours: Esc, Cancel or a click on the grey layer = back to the form; Confirm change has the focus.
export function ConvertConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const [dontShow, setDontShow] = useState(false);

  return (
    <>
      <div className="convert-confirm__backdrop" onClick={onCancel} />
      <div className="convert-confirm__layer">
        <div
          className="convert-confirm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="convert-confirm-title"
          onKeyDown={(e) => {
            // preventDefault tells usePopup (the field dialog's Esc) that this Esc is handled: only the confirm closes
            if (e.key === 'Escape') {
              e.preventDefault();
              onCancel();
            }
          }}
        >
          <div className="convert-confirm__head">
            <h2 id="convert-confirm-title" className="convert-confirm__title">
              Are you sure you want to convert to this field type?
            </h2>
          </div>
          <div className="convert-confirm__body">
            <p className="convert-confirm__text">Converting to this field type may clear cell data in this field.</p>
            <p className="convert-confirm__text">
              Pressing{' '}
              <span className="convert-confirm__keys">
                <kbd className="convert-confirm__kbd">ctrl</kbd>
                <kbd className="convert-confirm__kbd">z</kbd>
              </span>{' '}
              will undo changes to the field.
            </p>
            <label className="convert-confirm__check">
              <input
                type="checkbox"
                className="convert-confirm__input"
                checked={dontShow}
                onChange={(e) => setDontShow(e.target.checked)}
              />
              <span className={dontShow ? 'convert-confirm__box is-checked' : 'convert-confirm__box'} aria-hidden="true">
                {dontShow && <AppIcon name="CheckBold" size={9} />}
              </span>
              <span className="convert-confirm__check-label">Don’t show this message again</span>
            </label>
            <div className="convert-confirm__foot">
              <button type="button" className="add-field__button" onClick={onCancel}>
                Cancel
              </button>
              <button
                type="button"
                className="add-field__button add-field__create"
                autoFocus
                onClick={() => {
                  if (dontShow) {
                    try {
                      localStorage.setItem(SKIP_KEY, '1');
                    } catch {
                      // storage blocked: it just asks again next time
                    }
                  }
                  onConfirm();
                }}
              >
                Confirm change
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}